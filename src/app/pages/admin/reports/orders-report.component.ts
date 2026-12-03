import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  NgZone,
  OnDestroy,
  signal,
  ViewChild,
  Inject,
  Signal,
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
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  OrdersReportFilter,
  OrdersReportPage,
  OrdersReportType,
  ReportOrder,
} from '../../../services/orders-report.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { DialogComponent } from '../../../shared/dialog/dialog.component';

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
  selector: 'app-orders-report',
  standalone: false,
  templateUrl: './orders-report.component.html',
  styleUrl: './orders-report.component.scss',
})
export class OrdersReportComponent implements OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof ordersReportCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<OrdersReportPage | null> =
    signal<OrdersReportPage | null>(null);
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
  protected readonly selected: WritableSignal<ReportOrder | null> = signal<ReportOrder | null>(
    null,
  );
  protected readonly types: OrdersReportType[] = ['paid', 'open', 'online'];
  protected readonly dates: readonly ['created_at', 'sent_at', 'closed_at'] = [
    'created_at',
    'sent_at',
    'closed_at',
  ] as const;
  protected readonly amounts: readonly [
    'subtotal',
    'discount_total',
    'loyalty_redeemed_amount',
    'tax_total',
    'delivery_fee',
    'surcharge_total',
    'tip_amount',
    'total',
  ] = [
    'subtotal',
    'discount_total',
    'loyalty_redeemed_amount',
    'tax_total',
    'delivery_fee',
    'surcharge_total',
    'tip_amount',
    'total',
  ] as const;

  protected readonly query: WritableSignal<string> = signal('');
  protected readonly employeeFilter: WritableSignal<string> = signal('all');
  protected readonly employees: Signal<string[]>;
  protected readonly rows: Signal<ReportOrder[]>;
  protected readonly pageTotal: Signal<number>;
  protected readonly activeFilters: Signal<number>;

  protected readonly form: FormGroup<{
    type: FormControl<OrdersReportType>;
    from: FormControl<string>;
    to: FormControl<string>;
  }>;
  @ViewChild('detailDialog', { static: true })
  protected detailDialog!: DialogComponent;

  constructor(
    private readonly api: ApiService,
    private readonly session: SessionService,
    private readonly router: Router,
    private readonly builder: NonNullableFormBuilder,
    @Inject(DOCUMENT)
    private readonly document: Document,
    private readonly zone: NgZone,
  ) {
    this.locale = this.session.user?.locale === 'en' ? 'en' : 'es';
    this.text = ordersReportCopy[this.locale];
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.employees = computed(() => {
      const ids = new Set<string>();
      for (const order of this.data()?.data ?? []) {
        if (order.waiter_employee_id !== null && order.waiter_employee_id !== undefined) {
          ids.add(String(order.waiter_employee_id));
        }
      }
      return [...ids].sort((a, b) => Number(a) - Number(b));
    });
    this.rows = computed(() => {
      const data = this.data();
      if (!data) {
        return [];
      }
      const term = this.query().trim().toLowerCase(),
        employee = this.employeeFilter();
      return data.data.filter(
        (order) =>
          (employee === 'all' || String(order.waiter_employee_id ?? '') === employee) &&
          (!term ||
            [
              '#' + order.id,
              String(order.id),
              this.text.sources[order.source],
              this.text.states[order.status],
              this.text.services[order.service_type],
              String(order.table_number ?? ''),
            ].some((value) =>
              String(value ?? '')
                .toLowerCase()
                .includes(term),
            )),
      );
    });
    this.pageTotal = computed(() =>
      (this.data()?.data ?? []).reduce((sum, order) => sum + (Number(order.total) || 0), 0),
    );
    this.activeFilters = computed(
      () => (this.query().trim() ? 1 : 0) + (this.employeeFilter() !== 'all' ? 1 : 0),
    );
    this.form = this.builder.group(
      {
        type: this.builder.control<OrdersReportType>('paid', [
          Validators.required,
          Validators.pattern(/^(paid|open|online)$/),
        ]),
        from: ['', [Validators.required, date]],
        to: ['', [Validators.required, date]],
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

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected busy(): boolean {
    return this.state.busy() || this.exportState.busy();
  }

  protected async load(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    await this.loadReportPage(this.form.getRawValue(), 1);
  }

  protected async page(page: number): Promise<void> {
    const data = this.data();
    if (
      this.destroyed ||
      this.busy() ||
      !data ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > data.meta.last_page
    ) {
      return;
    }
    const { type, from, to } = data.filters;
    await this.loadReportPage(
      {
        type,
        from,
        to,
      },
      page,
    );
  }

  private async loadReportPage(filter: OrdersReportFilter, page: number): Promise<void> {
    this.exportState.success.set('');
    this.exportState.error.set(null);
    await this.run(this.state, async (current) => {
      let [report, settings] = await Promise.all([
        this.api.getOrdersReport(filter, page),
        this.api.getRestaurantSettings(),
      ]);
      if (!current()) {
        return;
      }
      if (report.data.meta.current_page > report.data.meta.last_page) {
        report = await this.api.getOrdersReport(filter, report.data.meta.last_page);
      }
      if (current()) {
        this.currency.set(settings.data.data.currency);
        this.data.set(report.data);
        this.query.set('');
        this.employeeFilter.set('all');
      }
    });
  }

  protected show(order: ReportOrder): void {
    if (this.busy() || !this.data()?.data.some((row) => row.id === order.id)) {
      return;
    }
    this.selected.set(order);
    this.detailDialog.open();
  }

  protected async download(): Promise<void> {
    const data = this.data();
    if (this.destroyed || this.busy() || !data) {
      return;
    }
    const { type, from, to } = data.filters;
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportOrdersReport({
        type,
        from,
        to,
      });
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
      anchor.download = 'orders_' + type + '_' + from + '_' + to + '.xlsx';
      this.document.body.appendChild(anchor);
      try {
        anchor.click();
        this.exportState.success.set(this.text.downloaded);
      } finally {
        anchor.remove();
        this.zone.runOutsideAngular(() => setTimeout(() => URL.revokeObjectURL(url), 1000));
      }
    });
  }

  private async run(
    state: ApiFormState,
    work: (current: () => boolean) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(() => !this.destroyed && this.session.token === token));
    if (
      !this.destroyed &&
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.session.clear();
      this.data.set(null);
      await this.router.navigate(['/login']);
    }
  }
}
const ordersReportCopy = {
  es: {
    title: 'Reporte de órdenes',
    type: 'Tipo de órdenes',
    types: {
      paid: 'Pagadas',
      open: 'Abiertas',
      online: 'En línea',
    },
    from: 'Desde',
    to: 'Hasta',
    apply: 'Consultar',
    export: 'Exportar todas las órdenes del periodo (XLSX)',
    invalid: 'Introduce fechas válidas; la fecha final debe ser igual o posterior a la inicial.',
    choose: 'Selecciona un tipo y rango de fechas.',
    timezone: 'Zona horaria',
    order: 'Orden',
    source: 'Origen',
    sources: {
      pos: 'POS',
      customer_app: 'Cliente en línea',
    },
    state: 'Estado',
    states: {
      open: 'Abierta',
      sent: 'Enviada',
      closed: 'Pagada',
      cancelled: 'Cancelada',
    },
    service: 'Servicio',
    services: {
      dine_in: 'Comer aquí',
      takeout: 'Para llevar',
      delivery: 'A domicilio',
    },
    table: 'Mesa',
    created_at: 'Fecha de creación',
    sent_at: 'Fecha de envío',
    closed_at: 'Fecha de cierre',
    total: 'Total',
    detail: 'Ver detalle',
    close: 'Cerrar',
    employee: 'Mesero',
    cash: 'Caja',
    payment: 'Pago en línea',
    payments: {
      pending: 'Pendiente',
      authorized: 'Autorizado',
      captured: 'Cobrado',
      voided: 'Anulado',
      refund_pending: 'Reembolso pendiente',
      refunded: 'Reembolsado',
      refund_failed: 'Reembolso en reintento',
    },
    subtotal: 'Subtotal',
    discount_total: 'Descuentos',
    loyalty_redeemed_amount: 'Canje de puntos',
    tax_total: 'Impuestos',
    delivery_fee: 'Tarifa de envío',
    surcharge_total: 'Ajuste por tarjeta',
    tip_amount: 'Propina',
    empty: 'No hay órdenes para estos filtros.',
    stale: 'No se pudo actualizar. Se conserva la última consulta correcta.',
    hints: {
      paid: 'Filtra por fecha de cierre de las ventas pagadas.',
      open: 'Incluye abiertas y enviadas, por fecha de creación.',
      online: 'Incluye los estados de pedidos del Cliente, por fecha de creación.',
    },
    exportHint:
      'El XLSX incluye todas las filas del tipo y rango mostrados, sin limitarse a esta página.',
    downloaded: 'Descarga XLSX iniciada.',
    page: 'Página',
    of: 'de',
    previous: 'Anterior',
    next: 'Siguiente',
    records: 'órdenes',
    transactions: 'Transacciones por pago',
  },
  en: {
    title: 'Orders report',
    type: 'Order type',
    types: {
      paid: 'Paid',
      open: 'Open',
      online: 'Online',
    },
    from: 'From',
    to: 'To',
    apply: 'Run report',
    export: 'Export all orders in period (XLSX)',
    invalid: 'Enter valid dates; the end date must be on or after the start date.',
    choose: 'Choose an order type and date range.',
    timezone: 'Time zone',
    order: 'Order',
    source: 'Source',
    sources: {
      pos: 'POS',
      customer_app: 'Online customer',
    },
    state: 'Status',
    states: {
      open: 'Open',
      sent: 'Sent',
      closed: 'Paid',
      cancelled: 'Cancelled',
    },
    service: 'Service',
    services: {
      dine_in: 'Dine in',
      takeout: 'Takeout',
      delivery: 'Delivery',
    },
    table: 'Table',
    created_at: 'Created at',
    sent_at: 'Sent at',
    closed_at: 'Closed at',
    total: 'Total',
    detail: 'View details',
    close: 'Close',
    employee: 'Waiter',
    cash: 'Cash register',
    payment: 'Online payment',
    payments: {
      pending: 'Pending',
      authorized: 'Authorized',
      captured: 'Captured',
      voided: 'Voided',
      refund_pending: 'Refund pending',
      refunded: 'Refunded',
      refund_failed: 'Refund retrying',
    },
    subtotal: 'Subtotal',
    discount_total: 'Discounts',
    loyalty_redeemed_amount: 'Points redeemed',
    tax_total: 'Taxes',
    delivery_fee: 'Delivery fee',
    surcharge_total: 'Card adjustment',
    tip_amount: 'Tip',
    empty: 'No orders match these filters.',
    stale: 'Unable to refresh. Keeping the last successful query.',
    hints: {
      paid: 'Filters paid sales by closing date.',
      open: 'Includes open and sent orders by creation date.',
      online: 'Includes customer order statuses by creation date.',
    },
    exportHint: 'XLSX includes all rows for the displayed type and range, beyond the current page.',
    downloaded: 'XLSX download started.',
    page: 'Page',
    of: 'of',
    previous: 'Previous',
    next: 'Next',
    records: 'orders',
    transactions: 'Payment transactions',
  },
};
