import { DOCUMENT } from '@angular/common';
import {
  Component,
  NgZone,
  OnDestroy,
  OnInit,
  signal,
  Inject,
  WritableSignal,
} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  Validators,
  FormGroup,
  FormControl,
  ValidationErrors,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  AdminReportData,
  AdminReportFilter,
  AdminReportKind,
  AdminReportRow,
  adminReportKinds,
} from '../../../services/admin-reports.models';
import { Employee, EmployeeRole } from '../../../services/employee.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import {
  adminReportDefinitions,
  ReportColumn,
  ReportSection,
  ReportDefinition,
} from './admin-report-definitions';

function date(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { date: true };
  }
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? { date: true }
    : null;
}

@Component({
  selector: 'app-admin-report-detail',
  standalone: false,
  templateUrl: './admin-report-detail.component.html',
  styleUrl: './admin-report-detail.component.scss',
  host: { '[class.menu-audit]': "kind === 'menu-audit'" },
})
export class AdminReportDetailComponent implements OnInit, OnDestroy {
  private subscription?: Subscription;
  private version: number = 0;
  private destroyed: boolean = false;
  protected readonly auditColumns: ReportColumn[] = [
    'created_at',
    'employee_name',
    'action',
    'menu_item_name',
    'old_value',
    'new_value',
  ].map((key) =>
    adminReportDefinitions['menu-audit'].sections[0].columns.find((column) => column.key === key)!,
  );
  protected readonly locale: 'es' | 'en';
  protected readonly english: boolean;
  protected readonly index: 0 | 1;
  protected kind: AdminReportKind = 'discounts';
  protected definition: ReportDefinition = adminReportDefinitions.discounts;
  protected state: ApiFormState;
  protected exportState: ApiFormState;
  protected employeeState: ApiFormState;
  protected lookupState: ApiFormState;
  protected readonly options: WritableSignal<
    {
      id: number;
      name: string;
    }[]
  > = signal<
    {
      id: number;
      name: string;
    }[]
  >([]);
  protected readonly data: WritableSignal<AdminReportData | null> = signal<AdminReportData | null>(
    null,
  );
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
  protected readonly employees: WritableSignal<Employee[]> = signal<Employee[]>([]);
  protected readonly roles: EmployeeRole[] = ['admin', 'waiter', 'chef'];
  protected readonly form: FormGroup<{
    from: FormControl<string>;
    to: FormControl<string>;
    employee_id: FormControl<number | null>;
    cash_register_id: FormControl<number | null>;
    menu_item_id: FormControl<number | null>;
    inventory_item_id: FormControl<number | null>;
    role: FormControl<string>;
  }>;

  constructor(
    private readonly api: ApiService,
    private readonly session: SessionService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly builder: NonNullableFormBuilder,
    @Inject(DOCUMENT)
    private readonly document: Document,
    private readonly zone: NgZone,
  ) {
    this.locale = this.session.user?.locale === 'en' ? 'en' : 'es';
    this.english = this.locale === 'en';
    this.index = this.english ? 1 : 0;
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.employeeState = new ApiFormState(() => this.locale);
    this.lookupState = new ApiFormState(() => this.locale);
    this.form = this.builder.group(
      {
        from: ['', [Validators.required, date]],
        to: ['', [Validators.required, date]],
        employee_id: this.builder.control<number | null>(null, [
          Validators.min(1),
          Validators.pattern(/^\d+$/),
        ]),
        cash_register_id: this.builder.control<number | null>(null, [
          Validators.min(1),
          Validators.pattern(/^\d+$/),
        ]),
        menu_item_id: this.builder.control<number | null>(null, [
          Validators.min(1),
          Validators.pattern(/^\d+$/),
        ]),
        inventory_item_id: this.builder.control<number | null>(null, [
          Validators.min(1),
          Validators.pattern(/^\d+$/),
        ]),
        role: ['', [Validators.pattern(/^(|admin|waiter|chef)$/)]],
      },
      {
        validators: (control) => {
          const from = control.get('from'),
            to = control.get('to');
          return from?.valid && to?.valid && from.value > to.value ? { range: true } : null;
        },
      },
    );
  }

  ngOnInit(): void {
    this.subscription = this.route.data.subscribe((data) => {
      const kind = data['report'] as AdminReportKind;
      if (!adminReportKinds.includes(kind)) {
        return;
      }
      this.version++;
      this.kind = kind;
      this.definition = adminReportDefinitions[kind];
      this.data.set(null);
      this.employees.set([]);
      this.form.reset();
      this.state = new ApiFormState(() => this.locale);
      this.exportState = new ApiFormState(() => this.locale);
      this.employeeState = new ApiFormState(() => this.locale);
      this.lookupState = new ApiFormState(() => this.locale);
      this.options.set([]);
      for (const name of ['from', 'to'] as const) {
        this.form.controls[name].setValidators(
          kind === 'inventory-value' ? [] : [Validators.required, date],
        );
        this.form.controls[name].updateValueAndValidity();
      }
      void this.loadInitialFilters();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
    this.subscription?.unsubscribe();
  }

  protected busy(): boolean {
    return (
      this.state.busy() ||
      this.exportState.busy() ||
      this.employeeState.busy() ||
      this.lookupState.busy()
    );
  }

  protected hasDates(): boolean {
    return this.kind !== 'inventory-value';
  }

  protected hasRoleFilter(): boolean {
    return ['employee-product-sales', 'work-shifts', 'payroll', 'sales-vs-labor'].includes(
      this.kind,
    );
  }

  protected hasEmployeeFilter(): boolean {
    return this.hasRoleFilter() || this.kind === 'menu-audit';
  }

  protected lookupKey(): 'cash_register_id' | 'menu_item_id' | 'inventory_item_id' | null {
    return this.kind === 'cash-closures'
      ? 'cash_register_id'
      : this.kind === 'menu-audit'
        ? 'menu_item_id'
        : ['inventory-value', 'inventory-losses'].includes(this.kind)
          ? 'inventory_item_id'
          : null;
  }

  protected lookupLabel():
    | 'Cash register / shift ID'
    | 'ID de caja / turno'
    | 'Menu item ID'
    | 'ID del elemento del men\u00FA'
    | 'Inventory item ID'
    | 'ID del elemento del inventario' {
    return this.kind === 'cash-closures'
      ? this.english
        ? 'Cash register / shift ID'
        : 'ID de caja / turno'
      : this.kind === 'menu-audit'
        ? this.english
          ? 'Menu item ID'
          : 'ID del elemento del menú'
        : this.english
          ? 'Inventory item ID'
          : 'ID del elemento del inventario';
  }

  private async loadInitialFilters(): Promise<void> {
    const version = this.version,
      token = this.session.token;
    if (this.hasEmployeeFilter()) {
      await this.loadEmployees();
    }
    if (this.version === version && this.session.token === token && this.lookupKey()) {
      await this.loadLookup();
    }
  }

  protected async loadLookup(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    const kind = this.kind;
    await this.run(this.lookupState, async (current) => {
      const rows: {
        id: number;
        name: string;
      }[] = [];
      let page = 1,
        last = 1;
      do {
        if (!current()) {
          return;
        }
        const response =
          kind === 'cash-closures'
            ? await this.api.getCashRegisters(page)
            : kind === 'menu-audit'
              ? await this.api.getMenuItems(page)
              : await this.api.getInventoryItems(page);
        rows.push(
          ...response.data.data.map((row) => ({
            id: row.id,
            name: 'name' in row ? String(row.name) : '#' + row.id,
          })),
        );
        last = response.data.meta.last_page;
        page++;
      } while (page <= last);
      if (current()) {
        this.options.set(rows);
      }
    });
  }

  protected label(value: [string, string]): string {
    return value[this.index];
  }

  protected roleName(value: string): string {
    return (
      (
        {
          admin: ['Administrador', 'Administrator'],
          waiter: ['Mesero', 'Waiter'],
          chef: ['Chef', 'Chef'],
        } as Record<string, string[]>
      )[value]?.[this.index] ?? value
    );
  }

  protected employeeName(id: number | string): string {
    return this.employees().find((row) => String(row.user_id) === String(id))?.name ?? '#' + id;
  }

  protected rows(section: ReportSection): AdminReportRow[] {
    const data = this.data();
    if (!data) {
      return [];
    }
    if (section.key === 'payroll-shifts') {
      return (data.employees ?? []).flatMap((employee) =>
        (employee['shifts'] as AdminReportRow[]).map((shift) => ({
          ...shift,
          employee_name: employee['employee_name'],
        })),
      );
    }
    if (section.key === 'audit-actions') {
      return Object.entries((data.totals['by_action'] ?? {}) as Record<string, number>).map(
        ([action, count]) => ({
          action,
          count,
        }),
      );
    }
    if (section.key === 'loss-totals') {
      return (data.totals['by_item'] ?? []) as AdminReportRow[];
    }
    return data[section.key] ?? [];
  }

  protected async loadEmployees(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    await this.run(this.employeeState, async (current) => {
      const rows: Employee[] = [];
      let page = 1,
        last = 1;
      do {
        if (!current()) {
          return;
        }
        const { data } = await this.api.getEmployees(page);
        rows.push(...data.data);
        last = data.meta.last_page;
        page++;
      } while (page <= last);
      if (current()) {
        this.employees.set(rows);
      }
    });
  }

  protected async load(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const values = this.form.getRawValue();
    const filter: AdminReportFilter = this.hasDates()
      ? {
          from: values.from,
          to: values.to,
        }
      : {};
    if (this.hasEmployeeFilter() && values.employee_id !== null) {
      filter.employee_id = values.employee_id;
    }
    if (this.hasRoleFilter() && values.role) {
      filter.role = values.role as EmployeeRole;
    }
    const key = this.lookupKey();
    if (key && values[key] !== null) {
      filter[key] = values[key];
    }
    this.exportState.success.set('');
    this.exportState.error.set(null);
    const kind = this.kind;
    await this.run(this.state, async (current) => {
      const [report, settings] = await Promise.all([
        this.api.getAdminReport(kind, filter),
        this.api.getRestaurantSettings(),
      ]);
      if (current()) {
        this.currency.set(settings.data.data.currency);
        this.data.set(report.data.data);
      }
    });
  }

  protected async download(): Promise<void> {
    const report = this.data();
    if (this.destroyed || this.busy() || !report) {
      return;
    }
    const filter = { ...report.filters },
      kind = this.kind;
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportAdminReport(kind, filter);
      if (!current()) {
        return;
      }
      const blob = response.data;
      if (
        !(blob instanceof Blob) ||
        !blob.size ||
        blob.type.split(';')[0] !==
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      ) {
        throw Error('Invalid workbook response');
      }
      const url = URL.createObjectURL(blob),
        anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = kind + (filter.from ? '_' + filter.from + '_' + filter.to : '') + '.xlsx';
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

  protected cell(row: Record<string, unknown>, column: ReportColumn): string {
    let value: unknown = row;
    for (const key of column.key.split('.'))
      value =
        value !== null && typeof value === 'object'
          ? (value as Record<string, unknown>)[key]
          : null;
    if (column.format === 'cancelDate') {
      const fallback = !value;
      return (
        this.formatDate(String(value ?? row['created_at'])) +
        (fallback
          ? this.english
            ? ' · Creation (legacy)'
            : ' · Creación (antigua)'
          : this.english
            ? ' · Cancellation'
            : ' · Cancelación')
      );
    }
    if (column.format === 'scope') {
      return value === null
        ? this.english
          ? 'Whole order'
          : 'Orden completa'
        : (this.english ? 'Line item #' : 'Partida #') + value;
    }
    if (column.format === 'json') {
      return JSON.stringify(value ?? null, null, 2);
    }
    if (value === null || value === undefined) {
      return '—';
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
    if (column.format === 'role') {
      return this.roleName(String(value));
    }
    if (column.format === 'action') {
      const actions: Record<string, [string, string]> = {
        create: ['Creación', 'Creation'],
        edit: ['Edición', 'Edit'],
        price_change: ['Cambio de precio', 'Price change'],
        activate: ['Activación', 'Activation'],
        deactivate: ['Desactivación', 'Deactivation'],
        delete: ['Eliminación', 'Deletion'],
      };
      return actions[String(value)]?.[this.index] ?? String(value);
    }
    if (column.format === 'money4') {
      return new Intl.NumberFormat(this.locale, {
        style: 'currency',
        currency: this.currency(),
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      }).format(Number(value));
    }
    if (column.format === 'money') {
      return new Intl.NumberFormat(this.locale, {
        style: 'currency',
        currency: this.currency(),
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(value));
    }
    if (column.format === 'percent') {
      return String(value) + '%';
    }
    if (column.format === 'date') {
      return this.formatDate(String(value));
    }
    if (column.format === 'id') {
      return '#' + value;
    }
    const translations: Record<string, [string, string]> = {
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
    };
    if (['status', 'source', 'platform'].includes(column.format ?? '')) {
      return translations[String(value)]?.[this.index] ?? String(value);
    }
    return String(value);
  }

  private formatDate(value: string): string {
    return new Intl.DateTimeFormat(this.locale, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      timeZone: this.data()?.timezone ?? 'UTC',
    }).format(new Date(value));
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
      this.data.set(null);
      await this.router.navigate(['/login']);
    }
  }
}
