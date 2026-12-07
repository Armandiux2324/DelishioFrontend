import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Inject, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, Subscription } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  AdminReportData,
  AdminReportFilter,
  AdminReportKind,
  AdminReportRow,
  adminReportKinds,
} from '../../../services/admin-reports.models';
import { CatalogPage, Category, SuperCategory } from '../../../services/catalog.models';
import { CourtesiesData } from '../../../services/courtesies.models';
import { Employee, EmployeeRole } from '../../../services/employee.models';
import {
  OrdersReportFilter,
  OrdersReportPage,
  OrdersReportType,
  ReportOrder,
} from '../../../services/orders-report.models';
import { PaymentTransactionsData, PaymentReportType } from '../../../services/payment-transactions.models';
import { ProductsReportData, ProductsReportFilter } from '../../../services/products-report.models';
import { SalesSummaryData, SalesSummaryFilter } from '../../../services/sales-summary.models';
import { TaxAssociationsPage } from '../../../services/tax-associations.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';

export const reportKinds = [
  'payment-transactions',
  'orders',
  'tax-associations',
  'sales-summary',
  'products',
  'courtesies',
  ...adminReportKinds,
] as const;
export type ReportKind = (typeof reportKinds)[number];
type LocalizedText = [string, string];
interface ReportFilters extends AdminReportFilter {
  type?: OrdersReportType;
  payment_type?: PaymentReportType;
  from_time?: string;
  to_time?: string;
  super_category_id?: number | string;
  category_id?: number | string;
  modifier?: string;
}
interface ReportTable {
  key: string;
  title: LocalizedText;
  columns: ReportColumn[];
  rows: AdminReportRow[];
  page: number;
  lastPage: number;
  total: number;
  serverPaged: boolean;
}
interface ReportResult {
  kind: ReportKind;
  filters: ReportFilters;
  timezone: string;
  currency: 'USD' | 'MXN';
  totals: AdminReportRow;
  tables: ReportTable[];
  orders?: ReportOrder[];
  note?: string;
}
interface LookupOption {
  id: number;
  name: string;
}
type ReportForm = FormGroup<{
  from: FormControl<string>;
  to: FormControl<string>;
  type: FormControl<OrdersReportType>;
  payment_type: FormControl<string>;
  from_time: FormControl<string>;
  to_time: FormControl<string>;
  employee_id: FormControl<number | null>;
  role: FormControl<string>;
  cash_register_id: FormControl<number | null>;
  menu_item_id: FormControl<number | null>;
  inventory_item_id: FormControl<number | null>;
  super_category_id: FormControl<number | null>;
  category_id: FormControl<number | null>;
  modifier: FormControl<string>;
}>;

function validDate(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { date: true };
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? { date: true }
    : null;
}
function validTime(control: AbstractControl): ValidationErrors | null {
  return !control.value || /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(control.value)
    ? null
    : { time: true };
}
function seconds(value: string): string {
  return value.length === 5 ? value + ':00' : value;
}

@Component({
  selector: 'app-admin-reports',
  standalone: false,
  templateUrl: './admin-reports.component.html',
  styleUrl: './admin-reports.component.scss',
  host: { '[class.menu-audit]': 'menuWorkspace' },
})
export class AdminReportsComponent implements OnInit, OnDestroy {
  @ViewChild('orderDialog', { static: true }) private orderDialog!: ElementRef<HTMLDialogElement>;
  private subscription?: Subscription;
  private filterSubscription?: Subscription;
  private lastFilterRequest: string | null = null;
  private version: number = 0;
  private destroyed: boolean = false;
  private readonly pageSize: number = 8;

  protected readonly locale: 'es' | 'en';
  protected readonly english: boolean;
  protected readonly reports: readonly ReportKind[] = reportKinds;
  protected readonly definitions: Record<ReportKind, ReportDefinition> = reportDefinitions;
  protected readonly roles: EmployeeRole[] = ['admin', 'waiter', 'chef'];
  protected readonly paymentTypes: PaymentReportType[] = ['cash', 'card', 'transfer', 'online'];
  protected readonly orderTypes: OrdersReportType[] = ['paid', 'open', 'online'];
  protected readonly reportControl: FormControl<ReportKind> = new FormControl<ReportKind>(
    'payment-transactions',
    { nonNullable: true },
  );
  protected readonly form: ReportForm;
  protected kind: ReportKind = 'payment-transactions';
  protected menuWorkspace: boolean = false;
  protected state: ApiFormState;
  protected exportState: ApiFormState;
  protected lookupState: ApiFormState;
  protected result: ReportResult | null = null;
  protected employees: Employee[] = [];
  protected options: LookupOption[] = [];
  protected superCategories: SuperCategory[] = [];
  protected categories: Category[] = [];
  protected query: string = '';
  protected orderEmployee: string = 'all';
  protected selectedOrder: ReportOrder | null = null;
  protected orderDetails: { label: string; value: string }[] = [];

  constructor(
    private readonly api: ApiService,
    private readonly session: SessionService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly builder: NonNullableFormBuilder,
    @Inject(DOCUMENT) private readonly document: Document,
    private readonly zone: NgZone,
  ) {
    this.locale = this.session.user?.locale === 'en' ? 'en' : 'es';
    this.english = this.locale === 'en';
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.lookupState = new ApiFormState(() => this.locale);
    const optionalId = () =>
      this.builder.control<number | null>(null, [Validators.min(1), Validators.pattern(/^\d+$/)]);
    this.form = this.builder.group(
      {
        from: ['', [Validators.required, validDate]],
        to: ['', [Validators.required, validDate]],
        type: this.builder.control<OrdersReportType>('paid', [
          Validators.required,
          Validators.pattern(/^(paid|open|online)$/),
        ]),
        payment_type: ['', Validators.pattern(/^(|cash|card|transfer|online)$/)],
        from_time: ['', validTime],
        to_time: ['', validTime],
        employee_id: optionalId(),
        role: ['', Validators.pattern(/^(|admin|waiter|chef)$/)],
        cash_register_id: optionalId(),
        menu_item_id: optionalId(),
        inventory_item_id: optionalId(),
        super_category_id: optionalId(),
        category_id: optionalId(),
        modifier: ['', Validators.maxLength(255)],
      },
      { validators: (control) => this.validateRange(control) },
    );
  }

  ngOnInit(): void {
    this.filterSubscription = this.form.valueChanges.pipe(debounceTime(250)).subscribe(() => {
      if (
        this.form.valid &&
        (this.lastFilterRequest !== JSON.stringify([this.kind, this.currentFilters()]) ||
          this.state.error())
      ) {
        void this.load();
      }
    });
    this.subscription = this.route.data.subscribe((data) => {
      const requested: unknown = data['report'];
      this.kind = reportKinds.find((kind) => kind === requested) ?? 'payment-transactions';
      this.reportControl.setValue(this.kind, { emitEvent: false });
      this.menuWorkspace = data['menuWorkspace'] === true;
      this.version++;
      this.closeOrder();
      this.result = null;
      this.lastFilterRequest = null;
      this.query = '';
      this.orderEmployee = 'all';
      this.employees = [];
      this.options = [];
      this.categories = [];
      this.superCategories = [];
      this.state = new ApiFormState(() => this.locale);
      this.exportState = new ApiFormState(() => this.locale);
      this.lookupState = new ApiFormState(() => this.locale);
      this.form.controls.from.setValidators(
        this.hasDates() ? [Validators.required, validDate] : [],
      );
      this.form.controls.to.setValidators(this.hasDates() ? [Validators.required, validDate] : []);
      this.form.reset(undefined, { emitEvent: false });
      this.form.controls.from.updateValueAndValidity({ emitEvent: false });
      this.form.controls.to.updateValueAndValidity({ emitEvent: false });
      const version = this.version,
        token = this.session.token;
      void this.loadLookups().then(() => {
        if (this.version === version && this.session.token === token && this.form.valid)
          void this.load();
      });
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
    this.subscription?.unsubscribe();
    this.filterSubscription?.unsubscribe();
    this.closeOrder();
  }

  protected label(text: LocalizedText): string {
    return text[this.english ? 1 : 0];
  }
  protected get definition(): ReportDefinition {
    return this.definitions[this.kind];
  }
  protected busy(): boolean {
    return this.state.busy() || this.exportState.busy() || this.lookupState.busy();
  }
  protected fieldErrors(): string[] {
    return Object.values(this.state.error()?.fields ?? {}).flat();
  }
  protected hasDates(): boolean {
    return !['tax-associations', 'inventory-value'].includes(this.kind);
  }
  protected hasRoleFilter(): boolean {
    return [
      'discounts',
      'tips',
      'cancellations',
      'employee-product-sales',
      'work-shifts',
      'payroll',
      'sales-vs-labor',
    ].includes(this.kind);
  }
  protected hasEmployeeFilter(): boolean {
    return (
      this.hasRoleFilter() ||
      ['courtesies', 'taxes-and-exemptions', 'cash-closures', 'menu-audit', 'inventory-losses'].includes(
        this.kind,
      )
    );
  }
  protected lookupKey(): 'cash_register_id' | 'menu_item_id' | 'inventory_item_id' | null {
    if (['cash-closures', 'sales-summary'].includes(this.kind)) return 'cash_register_id';
    if (
      ['profit-margins', 'cancellations', 'employee-product-sales', 'menu-audit'].includes(
        this.kind,
      )
    )
      return 'menu_item_id';
    if (['inventory-value', 'inventory-losses'].includes(this.kind)) return 'inventory_item_id';
    return null;
  }
  protected lookupLabel(): string {
    if (this.lookupKey() === 'cash_register_id')
      return this.english ? 'Terminal / cash register' : 'Terminal / caja';
    return this.lookupKey() === 'menu_item_id'
      ? this.english
        ? 'Menu item'
        : 'Elemento del menú'
      : this.english
        ? 'Ingredient'
        : 'Ingrediente';
  }
  protected roleName(role: string): string {
    return this.label(
      (
        {
          admin: ['Administrador', 'Administrator'],
          waiter: ['Mesero', 'Waiter'],
          chef: ['Chef', 'Chef'],
        } as Record<string, LocalizedText>
      )[role] ?? [role, role],
    );
  }
  protected paymentTypeName(type: PaymentReportType): string { return this.label(translations[type]); }
  protected orderTypeName(type: OrdersReportType): string {
    return this.label(
      (
        {
          paid: ['Pagadas', 'Paid'],
          open: ['Abiertas', 'Open'],
          online: ['En línea', 'Online'],
        } as Record<OrdersReportType, LocalizedText>
      )[type],
    );
  }
  protected employeeName(id: string | number): string {
    return (
      this.employees.find((employee) => String(employee.user_id) === String(id))?.name ?? '#' + id
    );
  }
  protected changeReport(value: string): void {
    const kind = reportKinds.find((kind) => kind === value);
    if (kind && kind !== this.kind) void this.router.navigate(['/admin/reports', kind]);
  }
  protected visibleCategories(): Category[] {
    const id = this.form.controls.super_category_id.value;
    return this.categories.filter((category) => id === null || category.super_category_id === id);
  }
  protected changeSuperCategory(): void {
    if (
      !this.visibleCategories().some(
        (category) => category.id === this.form.controls.category_id.value,
      )
    )
      this.form.controls.category_id.setValue(null);
  }

  private validateRange(control: AbstractControl): ValidationErrors | null {
    const from = control.get('from'),
      to = control.get('to');
    if (this.hasDates() && from?.valid && to?.valid && from.value > to.value)
      return { range: true };
    if (this.kind !== 'sales-summary') return null;
    const start = control.get('from_time')?.value,
      end = control.get('to_time')?.value;
    if (!!start !== !!end) return { timePair: true };
    return start && end && seconds(start) > seconds(end) ? { timeRange: true } : null;
  }

  protected async loadLookups(): Promise<void> {
    if (this.destroyed || this.busy()) return;
    const needsEmployees = this.hasEmployeeFilter();
    const key = this.lookupKey();
    const needsCatalog = this.kind === 'products';
    if (!needsEmployees && !key && !needsCatalog) return;
    await this.run(this.lookupState, async (current) => {
      if (needsEmployees) {
        const employees: Employee[] = [];
        let page = 1,
          last = 1;
        do {
          if (!current()) return;
          const response = await this.api.getEmployees(page);
          employees.push(...response.data.data);
          last = response.data.meta.last_page;
          page++;
        } while (page <= last);
        if (current()) this.employees = employees;
      }
      if (needsCatalog) {
        const supers: SuperCategory[] = [],
          categories: Category[] = [];
        let page = 1,
          last = 1;
        do {
          if (!current()) return;
          const response = await this.api.getCatalog('super-categories', page);
          supers.push(...response.data.data);
          last = response.data.meta.last_page;
          page++;
        } while (page <= last);
        page = 1;
        last = 1;
        do {
          if (!current()) return;
          const response = await this.api.getCatalog('categories', page);
          categories.push(...response.data.data);
          last = response.data.meta.last_page;
          page++;
        } while (page <= last);
        if (current()) {
          this.superCategories = supers;
          this.categories = categories;
        }
      }
      if (key) {
        const options: LookupOption[] = [];
        let page = 1,
          last = 1;
        do {
          if (!current()) return;
          const response: { data: CatalogPage<{ id: number; name?: string }> } =
            key === 'cash_register_id'
              ? await this.api.getCashRegisters(page)
              : key === 'menu_item_id'
                ? await this.api.getMenuItems(page)
                : await this.api.getInventoryItems(page);
          options.push(
            ...response.data.data.map((row) => ({ id: row.id, name: row.name ?? '#' + row.id })),
          );
          last = response.data.meta.last_page;
          page++;
        } while (page <= last);
        if (current()) this.options = options;
      }
    });
  }

  private currentFilters(): ReportFilters {
    const values = this.form.getRawValue();
    const filters: ReportFilters = this.hasDates() ? { from: values.from, to: values.to } : {};
    if (this.hasEmployeeFilter() && values.employee_id !== null)
      filters.employee_id = values.employee_id;
    if (this.hasRoleFilter() && values.role) filters.role = values.role as EmployeeRole;
    const key = this.lookupKey();
    if (key && values[key] !== null) filters[key] = values[key];
    if (this.kind === 'orders') filters.type = values.type;
    if (this.kind === 'payment-transactions' && values.payment_type) filters.payment_type = values.payment_type as PaymentReportType;
    if (this.kind === 'sales-summary' && values.from_time && values.to_time) {
      filters.from_time = seconds(values.from_time);
      filters.to_time = seconds(values.to_time);
    }
    if (this.kind === 'products') {
      if (values.super_category_id !== null) filters.super_category_id = values.super_category_id;
      if (values.category_id !== null) filters.category_id = values.category_id;
      if (values.modifier.trim()) filters.modifier = values.modifier;
    }
    return filters;
  }

  protected async load(): Promise<void> {
    if (this.destroyed || this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    await this.loadReport(this.currentFilters(), 1);
  }

  private async loadReport(filters: ReportFilters, page: number): Promise<void> {
    const kind = this.kind;
    this.lastFilterRequest = JSON.stringify([kind, filters]);
    this.exportState.error.set(null);
    this.exportState.success.set('');
    await this.run(this.state, async (current) => {
      const [view, settings] = await Promise.all([
        this.fetchReport(kind, filters, page, current),
        kind === 'tax-associations' ? Promise.resolve(null) : this.api.getRestaurantSettings(),
      ]);
      if (!current()) return;
      view.currency = settings?.data.data.currency ?? 'USD';
      this.result = view;
      this.query = '';
      this.orderEmployee = 'all';
    });
  }

  private table(
    section: ReportSection,
    rows: readonly object[],
    meta?: { current_page: number; last_page: number; total: number },
  ): ReportTable {
    return {
      ...section,
      rows: rows.map((row) => ({ ...row })),
      page: meta?.current_page ?? 1,
      lastPage: meta?.last_page ?? Math.max(1, Math.ceil(rows.length / this.pageSize)),
      total: meta?.total ?? rows.length,
      serverPaged: !!meta,
    };
  }

  private async fetchReport(
    kind: ReportKind,
    filters: ReportFilters,
    page: number,
    current: () => boolean,
  ): Promise<ReportResult> {
    const view: ReportResult = {
      kind,
      filters: { ...filters },
      timezone: 'UTC',
      currency: 'USD',
      totals: {},
      tables: [],
    };
    const definition = this.definitions[kind];
    switch (kind) {
      case 'payment-transactions': {
        const { data } = await this.api.getPaymentTransactionsReport({
          from: filters.from!,
          to: filters.to!,
          ...(filters.payment_type ? { payment_type: filters.payment_type } : {}),
        });
        const report: PaymentTransactionsData = data.data;
        view.filters = { from: report.from, to: report.to, ...(filters.payment_type ? { payment_type: filters.payment_type } : {}) };
        view.timezone = report.timezone;
        view.totals = { ...report.totals };
        view.tables = [
          this.table(
            definition.sections[0],
            this.paymentTypes.filter(type => !filters.payment_type || type === filters.payment_type).map((type) => ({
              type,
              ...report.by_type[type],
            })),
          ),
        ];
        return view;
      }
      case 'orders': {
        const request: OrdersReportFilter = {
          type: filters.type!,
          from: filters.from!,
          to: filters.to!,
        };
        let { data } = await this.api.getOrdersReport(request, page);
        if (current() && data.meta.current_page > data.meta.last_page)
          data = (await this.api.getOrdersReport(request, data.meta.last_page)).data;
        const report: OrdersReportPage = data;
        view.filters = {
          type: report.filters.type,
          from: report.filters.from,
          to: report.filters.to,
        };
        view.timezone = report.filters.timezone;
        view.totals = {
          order_count: report.meta.total,
          page_total: report.data.reduce((total, order) => total + Number(order.total), 0),
        };
        view.tables = [this.table(definition.sections[0], report.data, report.meta)];
        view.orders = report.data;
        view.note = this.label(orderDateHints[report.filters.type]);
        return view;
      }
      case 'tax-associations': {
        let { data } = await this.api.getTaxAssociationsReport(page);
        if (current() && data.meta.current_page > data.meta.last_page)
          data = (await this.api.getTaxAssociationsReport(data.meta.last_page)).data;
        const report: TaxAssociationsPage = data;
        view.filters = {};
        view.totals = { item_count: report.meta.total };
        view.tables = [this.table(definition.sections[0], report.data, report.meta)];
        return view;
      }
      case 'sales-summary': {
        const request: SalesSummaryFilter = {
          from: filters.from!,
          to: filters.to!,
          ...(filters.from_time ? { from_time: filters.from_time, to_time: filters.to_time } : {}),
          ...(filters.cash_register_id !== undefined
            ? { cash_register_id: Number(filters.cash_register_id) }
            : {}),
        };
        const { data } = await this.api.getSalesSummaryReport(request);
        const report: SalesSummaryData = data.data;
        view.filters = {
          from: report.from,
          to: report.to,
          ...(report.from_time ? { from_time: report.from_time, to_time: report.to_time! } : {}),
          ...(report.cash_register_id !== null
            ? { cash_register_id: report.cash_register_id }
            : {}),
        };
        view.timezone = report.timezone;
        view.totals = { ...report.totals };
        view.tables = [
          this.table(definition.sections[0], [report.orders]),
          this.table(definition.sections[1], [report.external_platform]),
        ];
        return view;
      }
      case 'products': {
        const request: ProductsReportFilter = {
          from: filters.from!,
          to: filters.to!,
          ...(filters.super_category_id !== undefined
            ? { super_category_id: filters.super_category_id }
            : {}),
          ...(filters.category_id !== undefined ? { category_id: filters.category_id } : {}),
          ...(filters.modifier ? { modifier: filters.modifier } : {}),
        };
        const { data } = await this.api.getProductsReport(request);
        const report: ProductsReportData = data.data;
        view.filters = { ...report.filters };
        view.timezone = report.timezone;
        view.totals = { ...report.totals };
        view.tables = [this.table(definition.sections[0], report.products)];
        return view;
      }
      case 'courtesies': {
        const { data } = await this.api.getCourtesiesReport({
          from: filters.from!,
          to: filters.to!,
          ...(filters.employee_id !== undefined ? { employee_id: filters.employee_id } : {}),
        });
        const report: CourtesiesData = data.data;
        view.filters = { ...report.filters };
        view.timezone = report.timezone;
        view.totals = { ...report.totals };
        view.tables = [this.table(definition.sections[0], report.entries)];
        return view;
      }
      default: {
        const { data } = await this.api.getAdminReport(kind, filters);
        const report: AdminReportData = data.data;
        view.filters = { ...report.filters };
        view.timezone = report.timezone ?? 'UTC';
        view.totals = { ...report.totals };
        view.tables = definition.sections.map((section) => {
          let rows: AdminReportRow[];
          if (section.key === 'payroll-shifts')
            rows = (report.employees ?? []).flatMap((employee) =>
              ((employee['shifts'] ?? []) as AdminReportRow[]).map((shift) => ({
                ...shift,
                employee_name: employee['employee_name'],
              })),
            );
          else if (section.key === 'audit-actions')
            rows = Object.entries((report.totals['by_action'] ?? {}) as Record<string, number>).map(
              ([action, count]) => ({ action, count }),
            );
          else if (section.key === 'loss-totals')
            rows = (report.totals['by_item'] ?? []) as AdminReportRow[];
          else rows = (report[section.key as keyof AdminReportData] ?? []) as AdminReportRow[];
          const columns =
            kind === 'menu-audit' && section.key === 'entries'
              ? [
                  'created_at',
                  'employee_name',
                  'action',
                  'menu_item_name',
                  'old_value',
                  'new_value',
                ].map((key) => section.columns.find((column) => column.key === key)!)
              : section.columns;
          return this.table({ ...section, columns }, rows);
        });
        if (this.menuWorkspace)
          view.tables = view.tables.filter((table) => table.key === 'entries');
        if (kind === 'payroll' && report.overtime_weekly_hours && report.overtime_multiplier)
          view.note =
            (this.english ? 'Weekly overtime threshold: ' : 'Umbral semanal de horas extra: ') +
            report.overtime_weekly_hours +
            ' h · ' +
            (this.english ? 'Multiplier: ' : 'Multiplicador: ') +
            report.overtime_multiplier +
            '× · ' +
            (this.english ? 'Week starts Monday' : 'Semana desde el lunes');
        return view;
      }
    }
  }

  protected search(value: string): void {
    this.query = value;
    for (const table of this.result?.tables ?? []) if (!table.serverPaged) table.page = 1;
  }
  protected filteredRows(table: ReportTable): AdminReportRow[] {
    const query = this.query.trim().toLocaleLowerCase(this.locale);
    const rows =
      this.kind === 'orders' && this.orderEmployee !== 'all'
        ? table.rows.filter((row) => String(row['waiter_employee_id']) === this.orderEmployee)
        : table.rows;
    return query
      ? rows.filter((row) =>
          table.columns.some((column) =>
            this.cell(row, column).toLocaleLowerCase(this.locale).includes(query),
          ),
        )
      : rows;
  }
  protected orderEmployees(): string[] {
    return [
      ...new Set(
        (this.result?.orders ?? []).flatMap((order) =>
          order.waiter_employee_id === null ? [] : [String(order.waiter_employee_id)],
        ),
      ),
    ].sort((a, b) => Number(a) - Number(b));
  }
  protected filterOrderEmployee(value: string): void {
    if (value === 'all' || this.orderEmployees().includes(value)) this.orderEmployee = value;
  }
  protected visibleRows(table: ReportTable): AdminReportRow[] {
    const rows = this.filteredRows(table);
    return table.serverPaged
      ? rows
      : rows.slice((table.page - 1) * this.pageSize, table.page * this.pageSize);
  }
  protected lastPage(table: ReportTable): number {
    return table.serverPaged
      ? table.lastPage
      : Math.max(1, Math.ceil(this.filteredRows(table).length / this.pageSize));
  }
  protected tableCount(table: ReportTable): number {
    return table.serverPaged && !this.query.trim() && this.orderEmployee === 'all'
      ? table.total
      : this.filteredRows(table).length;
  }
  protected async page(table: ReportTable, page: number): Promise<void> {
    if (
      this.destroyed ||
      this.busy() ||
      !this.result ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > this.lastPage(table)
    )
      return;
    if (table.serverPaged) await this.loadReport({ ...this.result.filters }, page);
    else table.page = page;
  }
  protected filterCount(): number {
    return Object.values(this.result?.filters ?? {}).filter(
      (value) => value !== undefined && value !== null && value !== '',
    ).length;
  }
  protected rowCount(): number {
    return this.result?.tables[0]?.total ?? 0;
  }
  protected primaryMetric(): ReportColumn {
    return (
      this.definition.totals.find((column) => column.format === 'money') ??
      this.definition.totals[0]
    );
  }
  protected appliedFilters(): string {
    const filters = this.result?.filters;
    if (!filters) return '';
    const parts: string[] = [];
    if (filters.from) parts.push(filters.from + ' — ' + filters.to);
    if (filters.from_time) parts.push(filters.from_time + ' — ' + filters.to_time);
    if (filters.type) parts.push(this.orderTypeName(filters.type));
    if (filters.payment_type) parts.push(this.label(translations[filters.payment_type]));
    if (filters.employee_id !== undefined) parts.push(this.employeeName(filters.employee_id));
    if (filters.role) parts.push(this.roleName(filters.role));
    for (const [key, label] of [
      ['cash_register_id', this.english ? 'Register' : 'Caja'],
      ['menu_item_id', this.english ? 'Menu item' : 'Elemento'],
      ['inventory_item_id', this.english ? 'Ingredient' : 'Ingrediente'],
    ] as const)
      if (filters[key] !== undefined) {
        const option = this.options.find((row) => String(row.id) === String(filters[key]));
        parts.push(label + ': ' + (option?.name ?? '#' + filters[key]));
      }
    if (filters.super_category_id !== undefined)
      parts.push(
        this.superCategories.find((row) => String(row.id) === String(filters.super_category_id))
          ?.name ?? '#' + filters.super_category_id,
      );
    if (filters.category_id !== undefined)
      parts.push(
        this.categories.find((row) => String(row.id) === String(filters.category_id))?.name ??
          '#' + filters.category_id,
      );
    if (filters.modifier) parts.push(filters.modifier);
    if (this.kind !== 'tax-associations')
      parts.push((this.english ? 'Time zone: ' : 'Zona horaria: ') + this.result!.timezone);
    return parts.join(' · ');
  }

  protected async download(): Promise<void> {
    const report = this.result;
    if (this.destroyed || this.busy() || !report) return;
    const filters = { ...report.filters },
      kind = report.kind;
    await this.run(this.exportState, async (current) => {
      let response: { data: Blob };
      switch (kind) {
        case 'payment-transactions':
          response = await this.api.exportPaymentTransactionsReport({
            from: filters.from!,
            to: filters.to!,
            ...(filters.payment_type ? { payment_type: filters.payment_type } : {}),
          });
          break;
        case 'orders':
          response = await this.api.exportOrdersReport({
            type: filters.type!,
            from: filters.from!,
            to: filters.to!,
          });
          break;
        case 'tax-associations':
          response = await this.api.exportTaxAssociationsReport();
          break;
        case 'sales-summary':
          response = await this.api.exportSalesSummaryReport({
            from: filters.from!,
            to: filters.to!,
            ...(filters.from_time
              ? { from_time: filters.from_time, to_time: filters.to_time }
              : {}),
            ...(filters.cash_register_id !== undefined
              ? { cash_register_id: Number(filters.cash_register_id) }
              : {}),
          });
          break;
        case 'products':
          response = await this.api.exportProductsReport({
            from: filters.from!,
            to: filters.to!,
            ...(filters.super_category_id !== undefined
              ? { super_category_id: filters.super_category_id }
              : {}),
            ...(filters.category_id !== undefined ? { category_id: filters.category_id } : {}),
            ...(filters.modifier ? { modifier: filters.modifier } : {}),
          });
          break;
        case 'courtesies':
          response = await this.api.exportCourtesiesReport({
            from: filters.from!,
            to: filters.to!,
            ...(filters.employee_id !== undefined ? { employee_id: filters.employee_id } : {}),
          });
          break;
        default:
          response = await this.api.exportAdminReport(kind, filters);
      }
      if (!current()) return;
      const blob = response.data;
      if (
        !(blob instanceof Blob) ||
        !blob.size ||
        blob.type.split(';')[0] !==
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
        throw Error('Invalid workbook response');
      const url = URL.createObjectURL(blob),
        anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download =
        kind +
        (filters.type ? '_' + filters.type : '') +
        (filters.from ? '_' + filters.from + '_' + filters.to : '') +
        '.xlsx';
      this.document.body.appendChild(anchor);
      try {
        anchor.click();
        this.exportState.success.set(
          this.english ? 'XLSX download started.' : 'Descarga XLSX iniciada.',
        );
      } finally {
        anchor.remove();
        this.zone.runOutsideAngular(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
      }
    });
  }

  protected showOrder(row: AdminReportRow): void {
    const order = this.result?.orders?.find((order) => order.id === row['id']);
    if (this.busy() || !order) return;
    this.selectedOrder = order;
    this.orderDetails = orderDetailColumns.map((column) => ({
      label: this.label(column.label),
      value: this.cell({ ...order }, column),
    }));
    this.orderDialog.nativeElement.showModal();
  }
  protected closeOrder(): void {
    this.orderDialog?.nativeElement.close();
    this.selectedOrder = null;
    this.orderDetails = [];
  }
  protected canReturnOrder(): boolean {
    return (
      this.selectedOrder?.status === 'closed' &&
      (this.selectedOrder.source === 'pos' ||
        this.selectedOrder.advance_payment_status === 'captured')
    );
  }

  protected cell(row: AdminReportRow, column: ReportColumn): string {
    let value: unknown = row;
    for (const key of column.key.split('.'))
      value = value !== null && typeof value === 'object' ? (value as AdminReportRow)[key] : null;
    if (column.format === 'cancelDate')
      return (
        this.formatDate(String(value ?? row['created_at'])) +
        (value
          ? this.english
            ? ' · Cancellation'
            : ' · Cancelación'
          : this.english
            ? ' · Creation (legacy)'
            : ' · Creación (antigua)')
      );
    if (column.format === 'scope')
      return value === null
        ? this.english
          ? 'Whole order'
          : 'Orden completa'
        : (this.english ? 'Line item #' : 'Partida #') + value;
    if (column.format === 'json') return JSON.stringify(value ?? null, null, 2);
    if (value === null || value === undefined) return '—';
    if (column.format === 'money' || column.format === 'money4') {
      const precision = column.format === 'money4' ? 4 : 2;
      return new Intl.NumberFormat(this.locale, {
        style: 'currency',
        currency: this.result?.currency ?? 'USD',
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
      }).format(Number(value));
    }
    if (column.format === 'duration') {
      const seconds = Number(value);
      return (
        Math.floor(seconds / 3600) +
        ':' +
        String(Math.floor((seconds % 3600) / 60)).padStart(2, '0') +
        ':' +
        String(seconds % 60).padStart(2, '0')
      );
    }
    if (column.format === 'date') return this.formatDate(String(value));
    if (column.format === 'percent') return String(value) + '%';
    if (column.format === 'id') return '#' + value;
    if (column.format === 'role') return this.roleName(String(value));
    if (column.format === 'boolean')
      return this.label(value ? ['Activo', 'Active'] : ['Inactivo', 'Inactive']);
    if (
      ['status', 'source', 'platform', 'action', 'payment', 'service', 'paymentStatus'].includes(
        column.format ?? '',
      )
    )
      return this.label(translations[String(value)] ?? [String(value), String(value)]);
    return String(value);
  }
  private formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(this.locale, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      timeZone: this.result?.timezone ?? 'UTC',
    }).format(date);
  }
  private async run(
    state: ApiFormState,
    work: (current: () => boolean) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token,
      version = this.version;
    await state.run(() =>
      work(() => !this.destroyed && this.version === version && this.session.token === token),
    );
    if (
      !this.destroyed &&
      this.version === version &&
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.session.clear();
      this.result = null;
      this.closeOrder();
      await this.router.navigate(['/login']);
    }
  }
}

interface ReportColumn {
  key: string;
  label: [string, string];
  format?:
    | 'money'
    | 'percent'
    | 'date'
    | 'id'
    | 'status'
    | 'source'
    | 'platform'
    | 'scope'
    | 'cancelDate'
    | 'role'
    | 'action'
    | 'json'
    | 'money4'
    | 'duration'
    | 'boolean'
    | 'payment'
    | 'service'
    | 'paymentStatus';
}
interface ReportSection {
  key: string;
  title: [string, string];
  columns: ReportColumn[];
}
interface ReportDefinition {
  title: [string, string];
  hint: [string, string];
  sections: ReportSection[];
  totals: ReportColumn[];
}
const column = (
  key: string,
  es: string,
  en: string,
  format?: ReportColumn['format'],
): ReportColumn => ({
  key,
  label: [es, en],
  format,
});
const order = column('order_id', 'Orden', 'Order', 'id'),
  date = column('created_at', 'Fecha de aplicación', 'Applied at', 'date'),
  status = column('order.status', 'Estado de la orden', 'Order status', 'status'),
  scope = column('order_item_id', 'Aplicación', 'Applies to', 'scope'),
  requested = column(
    'requested_by_employee_id',
    'Empleado solicitante',
    'Requesting employee',
    'id',
  ),
  authorized = column(
    'authorized_by_employee_id',
    'Administrador autorizante',
    'Authorizing administrator',
    'id',
  );
const product = column('menu_item_name', 'Elemento del menú', 'Menu item'),
  quantity = column('quantity_sold', 'Cantidad vendida', 'Quantity sold'),
  net = column('net_sales', 'Ventas netas', 'Net sales', 'money'),
  gross = column('gross_sales', 'Ventas brutas', 'Gross sales', 'money');
const genericReportDefinitions: Record<AdminReportKind, ReportDefinition> = {
  discounts: {
    title: ['Reporte de descuentos', 'Discounts report'],
    hint: [
      'Descuentos autorizados por fecha de aplicación, incluidos los de órdenes canceladas. No incluye cortesías ni canjes de puntos; el monto autorizado no representa ventas cobradas.',
      'Authorized discounts by application date, including cancelled orders. Excludes complimentary adjustments and point redemptions; authorized amounts do not represent collected sales.',
    ],
    sections: [
      {
        key: 'entries',
        title: ['Descuentos aplicados', 'Applied discounts'],
        columns: [
          date,
          order,
          status,
          scope,
          column('percentage', 'Porcentaje', 'Percentage', 'percent'),
          column('amount', 'Monto autorizado', 'Authorized amount', 'money'),
          requested,
          authorized,
          column('work_shift_id', 'Turno', 'Work shift', 'id'),
        ],
      },
    ],
    totals: [
      column('entry_count', 'Descuentos', 'Discounts'),
      column('order_count', 'Órdenes distintas', 'Distinct orders'),
      column('authorized_amount', 'Monto autorizado', 'Authorized amount', 'money'),
    ],
  },
  'profit-margins': {
    title: ['Margen de ganancia por producto', 'Product profit margins'],
    hint: [
      'Ventas cerradas del periodo. Estimación con la receta y costos actuales; — significa costo o margen desconocido, no cero. El margen total usa solo productos con costo conocido. No descuenta devoluciones.',
      'Closed sales in the period. Estimates use current recipes and costs; — means unknown cost or margin, not zero. Total margin uses only products with known cost. Returns are not deducted.',
    ],
    sections: [
      {
        key: 'products',
        title: ['Margen por elemento del menú', 'Margin by menu item'],
        columns: [
          column('menu_item_id', 'ID del elemento', 'Menu item ID', 'id'),
          product,
          quantity,
          net,
          column('estimated_cost', 'Costo estimado', 'Estimated cost', 'money'),
          column('estimated_profit', 'Ganancia estimada', 'Estimated profit', 'money'),
          column('margin_percentage', 'Margen', 'Margin', 'percent'),
        ],
      },
    ],
    totals: [
      net,
      column('costed_net_sales', 'Ventas con costo conocido', 'Sales with known cost', 'money'),
      column('uncosted_net_sales', 'Ventas sin costo conocido', 'Sales with unknown cost', 'money'),
      column('estimated_cost', 'Costo estimado', 'Estimated cost', 'money'),
      column('estimated_profit', 'Ganancia estimada', 'Estimated profit', 'money'),
      column('margin_percentage', 'Margen estimado', 'Estimated margin', 'percent'),
    ],
  },
  'taxes-and-exemptions': {
    title: ['Impuestos y exenciones fiscales', 'Taxes and tax exemptions'],
    hint: [
      'Los impuestos corresponden a órdenes cerradas por fecha de cierre. Las exenciones se consultan por fecha de aplicación, incluso si la orden sigue abierta o fue cancelada; son registros, no montos de impuesto exento.',
      'Taxes come from closed orders by closing date. Exemptions use their application date, even if the order remains open or was cancelled; they are records, not exempt tax amounts.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Impuestos de órdenes cerradas', 'Tax on closed orders'],
        columns: [
          column('id', 'Orden', 'Order', 'id'),
          column('closed_at', 'Cierre', 'Closed at', 'date'),
          column('tax_total', 'Impuesto pagado', 'Paid tax', 'money'),
        ],
      },
      {
        key: 'exemptions',
        title: ['Exenciones aplicadas', 'Applied exemptions'],
        columns: [date, order, status, scope, column('reason', 'Motivo', 'Reason'), requested],
      },
    ],
    totals: [
      column('tax_total', 'Impuesto pagado', 'Paid tax', 'money'),
      column('exemption_count', 'Exenciones', 'Exemptions'),
    ],
  },
  tips: {
    title: ['Reporte de propinas', 'Tips report'],
    hint: [
      'Propinas de órdenes cerradas en el periodo, por fecha de cierre. Solo incluye órdenes con propina mayor que cero.',
      'Tips on orders closed in the period, by closing date. Includes only orders with a positive tip.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Propinas por orden', 'Tips by order'],
        columns: [
          column('id', 'Orden', 'Order', 'id'),
          column('closed_at', 'Cierre', 'Closed at', 'date'),
          column('waiter_employee_id', 'Empleado', 'Employee', 'id'),
          column('tip_amount', 'Propina', 'Tip', 'money'),
        ],
      },
    ],
    totals: [
      column('order_count', 'Órdenes con propina', 'Orders with tips'),
      column('tip_amount', 'Propinas', 'Tips', 'money'),
    ],
  },
  cancellations: {
    title: ['Reporte de cancelaciones', 'Cancellations report'],
    hint: [
      'Órdenes y partidas canceladas por fecha de cancelación. En registros antiguos sin esa fecha, el backend usa la fecha de creación (indicada en cada fila). El monto bruto de partidas no es un reembolso ni incluye el total de órdenes canceladas.',
      'Orders and line items by cancellation date. For older records without that timestamp, the backend uses creation date (identified on each row). Gross line item amount is not a refund and does not include cancelled order totals.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Órdenes canceladas', 'Cancelled orders'],
        columns: [
          column('id', 'Orden', 'Order', 'id'),
          column('cancelled_at', 'Fecha y origen', 'Date and basis', 'cancelDate'),
          column('source', 'Origen', 'Source', 'source'),
          column('waiter_employee_id', 'Empleado', 'Employee', 'id'),
          column('cancel_reason', 'Motivo', 'Reason'),
          column(
            'cancel_authorized_by_employee_id',
            'Administrador autorizante',
            'Authorizing administrator',
            'id',
          ),
        ],
      },
      {
        key: 'items',
        title: ['Partidas canceladas', 'Cancelled line items'],
        columns: [
          column('id', 'Partida', 'Line item', 'id'),
          order,
          column('menu_item_id', 'Elemento del menú', 'Menu item', 'id'),
          column('quantity', 'Cantidad', 'Quantity'),
          column('unit_price', 'Precio unitario', 'Unit price', 'money'),
          column('cancelled_at', 'Fecha y origen', 'Date and basis', 'cancelDate'),
          column('cancel_reason', 'Motivo', 'Reason'),
          column('cancelled_by_employee_id', 'Empleado', 'Employee', 'id'),
          column(
            'cancel_authorized_by_employee_id',
            'Administrador autorizante',
            'Authorizing administrator',
            'id',
          ),
        ],
      },
    ],
    totals: [
      column('order_count', 'Órdenes canceladas', 'Cancelled orders'),
      column('item_count', 'Partidas canceladas', 'Cancelled line items'),
      column('item_quantity', 'Unidades canceladas', 'Cancelled units'),
      column('gross_item_amount', 'Monto bruto de partidas', 'Gross line item amount', 'money'),
    ],
  },
  'external-platform-sales': {
    title: ['Ventas por plataforma externa', 'External platform sales'],
    hint: [
      'Ventas agrupadas por plataforma y fecha de venta registrada. El importe neto descuenta la comisión de la plataforma; no es utilidad después de costos. No incluye los pedidos de la app del Cliente.',
      'Sales grouped by platform and recorded sale date. Net amount deducts platform commission; it is not profit after costs. Excludes orders from the customer app.',
    ],
    sections: [
      {
        key: 'platforms',
        title: ['Ventas por plataforma', 'Sales by platform'],
        columns: [
          column('platform', 'Plataforma', 'Platform', 'platform'),
          column('sale_count', 'Ventas', 'Sales'),
          column('total_amount', 'Venta bruta', 'Gross sales', 'money'),
          column('commission_amount', 'Comisión', 'Commission', 'money'),
          column('net_amount', 'Importe neto', 'Net amount', 'money'),
        ],
      },
    ],
    totals: [
      column('sale_count', 'Ventas', 'Sales'),
      column('total_amount', 'Venta bruta', 'Gross sales', 'money'),
      column('commission_amount', 'Comisión', 'Commission', 'money'),
      column('net_amount', 'Importe neto', 'Net amount', 'money'),
    ],
  },
  'employee-product-sales': {
    title: ['Ventas de elementos por empleado', 'Menu item sales by employee'],
    hint: [
      'Órdenes cerradas con empleado asociado, por fecha de cierre y rol actual del empleado. Excluye partidas canceladas y pedidos sin empleado. La venta neta descuenta descuentos, cortesías y canje; no incluye impuesto, propina, envío ni ajuste por tarjeta. No descuenta devoluciones.',
      'Closed orders with an assigned employee, by closing date and current employee role. Excludes cancelled items and orders without an employee. Net sales deduct discounts, complimentary adjustments and redemptions; excludes tax, tips, delivery fees and card adjustments. Returns are not deducted.',
    ],
    sections: [
      {
        key: 'products',
        title: ['Ventas por empleado y elemento', 'Sales by employee and menu item'],
        columns: [
          column('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          column('employee_name', 'Empleado', 'Employee'),
          column('menu_item_id', 'Elemento ID', 'Menu item ID', 'id'),
          product,
          quantity,
          gross,
          net,
        ],
      },
    ],
    totals: [quantity, gross, net],
  },
  'work-shifts': {
    title: ['Resumen de turnos de empleados', 'Employee work shifts'],
    hint: [
      'Turnos que se superponen con el periodo. El tiempo trabajado se recorta al rango consultado. Los turnos abiertos se muestran sin duración; no se estiman horas en curso.',
      'Shifts overlapping the period. Worked time is clipped to the selected range. Open shifts have no duration; ongoing hours are not estimated.',
    ],
    sections: [
      {
        key: 'shifts',
        title: ['Marcas de turno', 'Clock records'],
        columns: [
          column('id', 'Turno', 'Shift', 'id'),
          column('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          column('employee_name', 'Empleado', 'Employee'),
          column('role', 'Rol actual', 'Current role', 'role'),
          column('hourly_rate', 'Tarifa por hora actual', 'Current hourly rate', 'money'),
          column('clock_in', 'Entrada', 'Clock-in', 'date'),
          column('clock_out', 'Salida', 'Clock-out', 'date'),
          column('worked_seconds', 'Tiempo en el periodo', 'Time in period', 'duration'),
        ],
      },
    ],
    totals: [
      column('shift_count', 'Turnos', 'Shifts'),
      column('open_shift_count', 'Turnos abiertos', 'Open shifts'),
      column('worked_seconds', 'Tiempo trabajado', 'Worked time', 'duration'),
    ],
  },
  payroll: {
    title: ['Reporte de nómina', 'Payroll report'],
    hint: [
      'Estimado con la tarifa actual y la política de horas extra del restaurante. Semanas de lunes a domingo en la zona horaria mostrada; considera horas previas de la misma semana para el umbral. Excluye turnos abiertos del pago. No representa una nómina pagada.',
      'Estimate using the current hourly rate and restaurant overtime policy. Weeks run Monday to Sunday in the displayed time zone; earlier hours in the same week count toward the threshold. Open shifts are excluded from pay. This is not paid payroll.',
    ],
    sections: [
      {
        key: 'employees',
        title: ['Estimado por empleado', 'Estimate by employee'],
        columns: [
          column('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          column('employee_name', 'Empleado', 'Employee'),
          column('role', 'Rol actual', 'Current role', 'role'),
          column('hourly_rate', 'Tarifa por hora', 'Hourly rate', 'money'),
          column('worked_hours', 'Horas trabajadas', 'Worked hours'),
          column('regular_hours', 'Horas ordinarias', 'Regular hours'),
          column('overtime_hours', 'Horas extra', 'Overtime hours'),
          column('estimated_pay', 'Pago estimado', 'Estimated pay', 'money'),
        ],
      },
      {
        key: 'payroll-shifts',
        title: ['Marcas de entrada y salida', 'Clock-in and clock-out records'],
        columns: [
          column('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          column('employee_name', 'Empleado', 'Employee'),
          column('id', 'Turno', 'Shift', 'id'),
          column('clock_in', 'Entrada', 'Clock-in', 'date'),
          column('clock_out', 'Salida', 'Clock-out', 'date'),
          column('worked_seconds', 'Tiempo en el periodo', 'Time in period', 'duration'),
        ],
      },
    ],
    totals: [
      column('shift_count', 'Turnos', 'Shifts'),
      column('open_shift_count', 'Turnos abiertos', 'Open shifts'),
      column('worked_hours', 'Horas trabajadas', 'Worked hours'),
      column('regular_hours', 'Horas ordinarias', 'Regular hours'),
      column('overtime_hours', 'Horas extra', 'Overtime hours'),
      column('estimated_pay', 'Pago estimado', 'Estimated pay', 'money'),
    ],
  },
  'sales-vs-labor': {
    title: ['Ventas vs costo laboral', 'Sales vs labor cost'],
    hint: [
      'Consumo neto de órdenes cerradas más ventas externas netas de comisión. Costo laboral estimado con tarifa actual y horas extra. Usa la zona horaria del restaurante. Con filtros de empleado/rol, las órdenes se atribuyen al mesero y las ventas externas a quien las registró. — indica porcentaje indefinido si las ventas son cero.',
      'Net consumption on closed orders plus external sales after commission. Estimated labor uses current rates and overtime. Uses the restaurant time zone. Employee/role filters attribute orders to the waiter and external sales to their registrant. — means an undefined percentage when sales are zero.',
    ],
    sections: [],
    totals: [
      column('net_consumption', 'Consumo neto', 'Net consumption', 'money'),
      column('external_platform_net_sales', 'Ventas externas netas', 'Net external sales', 'money'),
      net,
      column('estimated_labor_cost', 'Costo laboral estimado', 'Estimated labor cost', 'money'),
      column('labor_cost_percentage', 'Costo laboral / ventas', 'Labor cost / sales', 'percent'),
    ],
  },
  'cash-closures': {
    title: ['Resumen de cierre de caja', 'Cash closure summary'],
    hint: [
      'Cajas cerradas por fecha de cierre. Ventas en efectivo son los pagos registrados en efectivo e incluyen las propinas pagadas en efectivo. Propinas muestra las de órdenes cerradas por todos los métodos y no se suma otra vez al efectivo esperado. Diferencia positiva indica sobrante y negativa, faltante.',
      'Registers by closing date. Cash sales are recorded cash payments, including cash-paid tips. Tips includes closed-order tips across all methods and is not added again to expected cash. A positive difference is an overage; a negative difference is a shortage.',
    ],
    sections: [
      {
        key: 'closures',
        title: ['Cierres de caja', 'Cash closures'],
        columns: [
          column('id', 'Caja / turno', 'Register / shift', 'id'),
          column('opened_at', 'Apertura', 'Opened at', 'date'),
          column('closed_at', 'Cierre', 'Closed at', 'date'),
          column('opened_by_employee_id', 'Abrió', 'Opened by', 'id'),
          column('closed_by_employee_id', 'Cerró', 'Closed by', 'id'),
          ...[
            'opening_amount',
            'cash_sales',
            'cash_in',
            'cash_out',
            'tip_amount',
            'expected_cash',
            'counted_cash',
            'difference',
          ].map((key, i) =>
            column(
              key,
              [
                'Monto inicial',
                'Ventas en efectivo',
                'Entradas',
                'Salidas',
                'Propinas',
                'Efectivo esperado',
                'Efectivo contado',
                'Diferencia',
              ][i],
              [
                'Opening amount',
                'Cash sales',
                'Cash in',
                'Cash out',
                'Tips',
                'Expected cash',
                'Counted cash',
                'Difference',
              ][i],
              'money',
            ),
          ),
        ],
      },
    ],
    totals: [
      column('closure_count', 'Cierres', 'Closures'),
      ...[
        'opening_amount',
        'cash_sales',
        'cash_in',
        'cash_out',
        'tip_amount',
        'expected_cash',
        'counted_cash',
        'difference',
      ].map((key, i) =>
        column(
          key,
          [
            'Monto inicial',
            'Ventas en efectivo',
            'Entradas',
            'Salidas',
            'Propinas',
            'Efectivo esperado',
            'Efectivo contado',
            'Diferencia',
          ][i],
          [
            'Opening amount',
            'Cash sales',
            'Cash in',
            'Cash out',
            'Tips',
            'Expected cash',
            'Counted cash',
            'Difference',
          ][i],
          'money',
        ),
      ),
    ],
  },
  'menu-audit': {
    title: ['Auditoría de elementos del menú', 'Menu item audit'],
    hint: [
      'Historial por fecha del cambio. Conserva los valores anteriores y nuevos tal como se registraron, incluso para elementos eliminados. Identifica al empleado que hizo el cambio; no muestra PIN. Los identificadores permiten filtrar registros históricos aunque ya no estén en las sugerencias.',
      'History by change date. Preserves old and new values as recorded, including deleted menu items. Identifies the employee who changed the item; no PIN is displayed. IDs allow historical records to be filtered even when they are no longer in suggestions.',
    ],
    sections: [
      {
        key: 'entries',
        title: ['Cambios registrados', 'Recorded changes'],
        columns: [
          column('id', 'Registro', 'Entry', 'id'),
          column('created_at', 'Fecha y hora', 'Date and time', 'date'),
          column('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          column('employee_name', 'Empleado', 'Employee'),
          column('username', 'Usuario', 'Username'),
          column('menu_item_id', 'Elemento ID', 'Menu item ID', 'id'),
          product,
          column('action', 'Acción', 'Action', 'action'),
          column('old_value', 'Valores anteriores', 'Old values', 'json'),
          column('new_value', 'Valores nuevos', 'New values', 'json'),
        ],
      },
      {
        key: 'audit-actions',
        title: ['Conteo por acción', 'Count by action'],
        columns: [
          column('action', 'Acción', 'Action', 'action'),
          column('count', 'Registros', 'Entries'),
        ],
      },
    ],
    totals: [column('entry_count', 'Cambios registrados', 'Recorded changes')],
  },
  'inventory-value': {
    title: ['Valor de inventario', 'Inventory valuation'],
    hint: [
      'Valor actual de existencias por costo unitario registrado; no es una valoración histórica y no admite filtros por fecha. Se conserva la precisión del costo unitario y cada valor monetario viene del backend.',
      'Current stock value at recorded unit cost; this is not a historical valuation and does not accept date filters. Unit cost precision is preserved and all monetary values come from the backend.',
    ],
    sections: [
      {
        key: 'items',
        title: ['Existencias y valoración actual', 'Current stock and valuation'],
        columns: [
          column('id', 'Clave', 'ID', 'id'),
          column('name', 'Elemento del inventario', 'Inventory item'),
          column('unit', 'Unidad', 'Unit'),
          column('current_stock', 'Existencia actual', 'Current stock'),
          column('unit_cost', 'Costo unitario', 'Unit cost', 'money4'),
          column('value', 'Valor', 'Value', 'money'),
        ],
      },
    ],
    totals: [
      column('item_count', 'Elementos', 'Items'),
      column('value', 'Valor del inventario', 'Inventory value', 'money'),
    ],
  },
  'inventory-losses': {
    title: ['Reporte de pérdidas', 'Inventory losses'],
    hint: [
      'Pérdidas por fecha de registro. Las cantidades se agrupan por elemento y unidad; no se suman unidades distintas ni se inventa un costo de pérdida que la API no devuelve.',
      'Losses by recording date. Quantities are grouped by item and unit; different units are not summed and no loss cost is invented when the API does not provide one.',
    ],
    sections: [
      {
        key: 'losses',
        title: ['Pérdidas registradas', 'Recorded losses'],
        columns: [
          column('id', 'Registro', 'Entry', 'id'),
          column('created_at', 'Fecha y hora', 'Date and time', 'date'),
          column('inventory_item_id', 'Elemento ID', 'Item ID', 'id'),
          column('name', 'Elemento del inventario', 'Inventory item'),
          column('unit', 'Unidad', 'Unit'),
          column('quantity', 'Cantidad', 'Quantity'),
          column('reason', 'Motivo', 'Reason'),
          column('registered_by_employee_id', 'Registró', 'Recorded by', 'id'),
        ],
      },
      {
        key: 'loss-totals',
        title: ['Totales por elemento y unidad', 'Totals by item and unit'],
        columns: [
          column('inventory_item_id', 'Elemento ID', 'Item ID', 'id'),
          column('name', 'Elemento del inventario', 'Inventory item'),
          column('unit', 'Unidad', 'Unit'),
          column('loss_count', 'Registros', 'Entries'),
          column('quantity', 'Cantidad perdida', 'Quantity lost'),
        ],
      },
    ],
    totals: [column('loss_count', 'Pérdidas registradas', 'Recorded losses')],
  },
};
const paymentColumns: ReportColumn[] = [
  column('type', 'Tipo de pago', 'Payment type', 'payment'),
  column('transaction_count', 'Transacciones', 'Transactions'),
  column('amount', 'Monto base', 'Base amount', 'money'),
  column('surcharge_amount', 'Ajuste por tarjeta', 'Card adjustment', 'money'),
  column('total_amount', 'Total cobrado', 'Total charged', 'money'),
];
const orderColumns: ReportColumn[] = [
  column('id', 'Orden', 'Order', 'id'),
  column('source', 'Origen', 'Source', 'source'),
  column('status', 'Estado', 'Status', 'status'),
  column('service_type', 'Servicio', 'Service', 'service'),
  column('table_number', 'Mesa', 'Table'),
  column('waiter_employee_id', 'Mesero', 'Waiter', 'id'),
  column('cash_register_id', 'Caja', 'Register', 'id'),
  column('created_at', 'Creación', 'Created at', 'date'),
  column('closed_at', 'Cierre', 'Closed at', 'date'),
  column('advance_payment_status', 'Pago en línea', 'Online payment', 'paymentStatus'),
  column('total', 'Total', 'Total', 'money'),
];
const orderDetailColumns: ReportColumn[] = [
  ...orderColumns.filter((column) => column.key !== 'total'),
  column('sent_at', 'Envío a preparación', 'Sent for preparation', 'date'),
  column('subtotal', 'Subtotal', 'Subtotal', 'money'),
  column(
    'discount_total',
    'Descuentos y cortesías',
    'Discounts and complimentary amounts',
    'money',
  ),
  column('loyalty_redeemed_amount', 'Canje de puntos', 'Points redeemed', 'money'),
  column('tax_total', 'Impuestos', 'Tax', 'money'),
  column('delivery_fee', 'Tarifa de envío', 'Delivery fee', 'money'),
  column('surcharge_total', 'Ajuste por tarjeta', 'Card adjustment', 'money'),
  column('tip_amount', 'Propina', 'Tip', 'money'),
  column('total', 'Total', 'Total', 'money'),
];
const productAmounts: ReportColumn[] = [
  column('gross_sales', 'Ventas brutas', 'Gross sales', 'money'),
  column(
    'discount_total',
    'Descuentos y cortesías',
    'Discounts and complimentary amounts',
    'money',
  ),
  column('loyalty_redeemed_amount', 'Canje de puntos', 'Points redeemed', 'money'),
  column('returns_amount', 'Devoluciones sin impuesto', 'Returns before tax', 'money'),
  column('returns_tax_amount', 'Impuesto devuelto', 'Tax returned', 'money'),
  column('net_sales', 'Ventas netas', 'Net sales', 'money'),
  column('tax_total', 'Impuesto neto', 'Net tax', 'money'),
  column('total_sales', 'Total con impuesto', 'Total with tax', 'money'),
];
const reportDefinitions: Record<ReportKind, ReportDefinition> = {
  ...genericReportDefinitions,
  'payment-transactions': {
    title: ['Transacciones por tipo de pago', 'Transactions by payment type'],
    hint: [
      'Los pedidos en línea se agrupan aparte de tarjeta y no se cuentan dos veces. El ajuste por tarjeta se muestra separado del monto base. No incluye ventas por plataformas externas.',
      'Online orders are grouped separately from card payments and are not counted twice. Card adjustments are shown separately from base amounts. External platform sales are excluded.',
    ],
    sections: [
      {
        key: 'payment-types',
        title: ['Transacciones por tipo de pago', 'Transactions by payment type'],
        columns: paymentColumns,
      },
    ],
    totals: [paymentColumns[4], paymentColumns[2], paymentColumns[3], paymentColumns[1]],
  },
  orders: {
    title: ['Reporte de órdenes', 'Orders report'],
    hint: [
      'Órdenes pagadas por fecha de cierre; abiertas y en línea por fecha de creación. El XLSX incluye todas las órdenes del tipo y rango consultados. La búsqueda se aplica a la página cargada.',
      'Paid orders use the closing date; open and online orders use creation date. XLSX includes every order for the displayed type and range. Search applies to the loaded page.',
    ],
    sections: [
      { key: 'orders', title: ['Órdenes del periodo', 'Orders in period'], columns: orderColumns },
    ],
    totals: [
      column('order_count', 'Órdenes', 'Orders'),
      column('page_total', 'Total de esta página', 'Total on this page', 'money'),
    ],
  },
  'tax-associations': {
    title: ['Asociación de impuestos', 'Tax associations'],
    hint: [
      'Asociación vigente de elementos activos e inactivos. El porcentaje se obtiene de su categoría y súper categoría; no corresponde a un historial de ventas. El XLSX incluye todos los elementos, no solo esta página.',
      'Current associations for active and inactive items. The rate comes from their category and super category; this is not historical sales data. XLSX includes all items, beyond this page.',
    ],
    sections: [
      {
        key: 'items',
        title: ['Impuestos por elemento del menú', 'Tax by menu item'],
        columns: [
          column('menu_item_name', 'Elemento del menú', 'Menu item'),
          column('active', 'Estado', 'Status', 'boolean'),
          column('category.name', 'Categoría', 'Category'),
          column('super_category.name', 'Súper categoría', 'Super category'),
          column('tax_class.name', 'Clase de impuesto', 'Tax class'),
          column('tax_class.percentage', 'Porcentaje', 'Rate', 'percent'),
        ],
      },
    ],
    totals: [column('item_count', 'Elementos del menú', 'Menu items')],
  },
  'sales-summary': {
    title: ['Resumen de ventas', 'Sales summary'],
    hint: [
      'Órdenes cerradas por fecha de cierre y ventas externas por fecha registrada. Venta total incluye impuestos, envío, propina y ajuste por tarjeta; no equivale a consumo neto. El horario se aplica a cada día del periodo. Filtrar por caja excluye ventas externas y órdenes sin esa caja.',
      'Orders use their closing date and external sales use their recorded date. Total sales include taxes, delivery, tips and card adjustments; this is not net consumption. Time windows apply to every day in the period. Filtering by register excludes external sales and orders without that register.',
    ],
    sections: [
      {
        key: 'orders-summary',
        title: ['Ventas de órdenes', 'Order sales'],
        columns: [
          column('order_count', 'Órdenes', 'Orders'),
          column('subtotal', 'Subtotal', 'Subtotal', 'money'),
          column(
            'discount_total',
            'Descuentos y cortesías',
            'Discounts and complimentary amounts',
            'money',
          ),
          column('loyalty_redeemed_amount', 'Canje de puntos', 'Points redeemed', 'money'),
          column('net_consumption', 'Consumo neto', 'Net consumption', 'money'),
          column('tax_total', 'Impuestos', 'Tax', 'money'),
          column('delivery_fee', 'Tarifa de envío', 'Delivery fee', 'money'),
          column('tip_amount', 'Propina', 'Tip', 'money'),
          column('surcharge_total', 'Ajuste por tarjeta', 'Card adjustment', 'money'),
          column('total', 'Total de órdenes', 'Order total', 'money'),
        ],
      },
      {
        key: 'platform-summary',
        title: ['Plataformas externas', 'External platforms'],
        columns: [
          column('sale_count', 'Ventas', 'Sales'),
          column('total_amount', 'Venta bruta', 'Gross sales', 'money'),
          column('commission_amount', 'Comisión', 'Commission', 'money'),
          column('net_amount', 'Importe después de comisión', 'Amount after commission', 'money'),
        ],
      },
    ],
    totals: [
      column('total_amount', 'Venta total', 'Total sales', 'money'),
      column(
        'amount_after_platform_commission',
        'Importe después de comisión',
        'Amount after platform commission',
        'money',
      ),
      column('sale_count', 'Ventas', 'Sales'),
    ],
  },
  products: {
    title: ['Reporte de productos', 'Products report'],
    hint: [
      'Ventas por fecha de cierre y devoluciones por fecha de devolución, aunque la venta sea de otro periodo. El total excluye propina, envío y ajuste por tarjeta. El costo estimado usa la receta y costos actuales; — indica que no hay receta. El impuesto pagado se distribuye usando las tasas actuales como ponderación. No incluye ventas por plataformas externas.',
      'Sales use closing dates and returns use return dates, even for sales from another period. Totals exclude tips, delivery and card adjustments. Estimated cost uses current recipes and costs; — means no recipe. Paid tax is allocated using current rates as weights. External platform sales are excluded.',
    ],
    sections: [
      {
        key: 'products',
        title: ['Ventas y devoluciones por elemento del menú', 'Menu item sales and returns'],
        columns: [
          column('menu_item_name', 'Elemento del menú', 'Menu item'),
          column('super_category.name', 'Súper categoría', 'Super category'),
          column('category.name', 'Categoría', 'Category'),
          column('estimated_unit_cost', 'Costo unitario estimado', 'Estimated unit cost', 'money4'),
          column('quantity_sold', 'Cantidad vendida', 'Quantity sold'),
          column('quantity_returned', 'Cantidad devuelta', 'Quantity returned'),
          ...productAmounts,
        ],
      },
    ],
    totals: [
      column('quantity_sold', 'Cantidad vendida', 'Quantity sold'),
      column('quantity_returned', 'Cantidad devuelta', 'Quantity returned'),
      ...productAmounts,
    ],
  },
  courtesies: {
    title: ['Reporte de cortesías', 'Complimentary orders report'],
    hint: [
      'Filtra por fecha de aplicación de la cortesía, no de cierre de la orden. Incluye todos los estados; el monto autorizado no representa ventas cobradas. Varias cortesías de la misma orden se cuentan como una orden.',
      'Filters by the date the complimentary adjustment was granted, not the order closing date. Includes all statuses; authorized amounts do not represent collected sales. Several adjustments on one order count as one order.',
    ],
    sections: [
      {
        key: 'entries',
        title: ['Cortesías aplicadas', 'Complimentary adjustments'],
        columns: genericReportDefinitions.discounts.sections[0].columns,
      },
    ],
    totals: [
      column('entry_count', 'Cortesías', 'Complimentary adjustments'),
      column('order_count', 'Órdenes distintas', 'Distinct orders'),
      column('authorized_amount', 'Monto autorizado', 'Authorized amount', 'money'),
    ],
  },
};
const orderDateHints: Record<OrdersReportType, LocalizedText> = {
  paid: [
    'Filtra por fecha de cierre de las ventas pagadas.',
    'Filters paid sales by closing date.',
  ],
  open: [
    'Incluye abiertas y enviadas, por fecha de creación.',
    'Includes open and sent orders by creation date.',
  ],
  online: [
    'Incluye los estados de pedidos del Cliente, por fecha de creación.',
    'Includes customer order statuses by creation date.',
  ],
};
const translations: Record<string, LocalizedText> = {
  open: ['Abierta', 'Open'],
  sent: ['Enviada', 'Sent'],
  closed: ['Cerrada', 'Closed'],
  cancelled: ['Cancelada', 'Cancelled'],
  pos: ['POS', 'POS'],
  customer_app: ['App del Cliente', 'Customer app'],
  doordash: ['DoorDash', 'DoorDash'],
  ubereats: ['Uber Eats', 'Uber Eats'],
  didi: ['Didi', 'Didi'],
  rappi: ['Rappi', 'Rappi'],
  create: ['Creación', 'Creation'],
  edit: ['Edición', 'Edit'],
  price_change: ['Cambio de precio', 'Price change'],
  activate: ['Activación', 'Activation'],
  deactivate: ['Desactivación', 'Deactivation'],
  delete: ['Eliminación', 'Deletion'],
  cash: ['Efectivo', 'Cash'],
  card: ['Tarjeta', 'Card'],
  transfer: ['Transferencia', 'Transfer'],
  online: ['Pedidos en línea', 'Online orders'],
  dine_in: ['Comer aquí', 'Dine in'],
  takeout: ['Para llevar', 'Takeout'],
  delivery: ['A domicilio', 'Delivery'],
  pending: ['Pendiente', 'Pending'],
  authorized: ['Autorizado', 'Authorized'],
  captured: ['Cobrado', 'Captured'],
  voided: ['Anulado', 'Voided'],
  refund_pending: ['Reembolso pendiente', 'Refund pending'],
  refunded: ['Reembolsado', 'Refunded'],
  refund_failed: ['Reembolso en reintento', 'Refund retrying'],
};
