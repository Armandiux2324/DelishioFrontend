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
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { SalesSummaryData, SalesSummaryFilter } from '../../../services/sales-summary.models';
import { CashRegister } from '../../../services/operations.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function time(control: AbstractControl): ValidationErrors | null {
  return !control.value || /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(control.value)
    ? null
    : { time: true };
}
const seconds = (value: string) => (value.length === 5 ? value + ':00' : value);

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
  selector: 'app-sales-summary',
  standalone: false,
  templateUrl: './sales-summary.component.html',
  styleUrl: './sales-summary.component.scss',
})
export class SalesSummaryComponent implements OnInit, OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof salesSummaryCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<SalesSummaryData | null> =
    signal<SalesSummaryData | null>(null);
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
  protected readonly cashState: ApiFormState;
  protected readonly registers: WritableSignal<CashRegister[]> = signal<CashRegister[]>([]);
  protected readonly orderFields: readonly [
    'subtotal',
    'discount_total',
    'loyalty_redeemed_amount',
    'net_consumption',
    'tax_total',
    'delivery_fee',
    'tip_amount',
    'surcharge_total',
    'total',
  ] = [
    'subtotal',
    'discount_total',
    'loyalty_redeemed_amount',
    'net_consumption',
    'tax_total',
    'delivery_fee',
    'tip_amount',
    'surcharge_total',
    'total',
  ] as const;
  protected readonly platformFields: readonly ['total_amount', 'commission_amount', 'net_amount'] =
    ['total_amount', 'commission_amount', 'net_amount'] as const;
  protected readonly form: FormGroup<{
    from: FormControl<string>;
    to: FormControl<string>;
    from_time: FormControl<string>;
    to_time: FormControl<string>;
    cash_register_id: FormControl<number | null>;
  }>;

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
    this.text = salesSummaryCopy[this.locale];
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.cashState = new ApiFormState(() => this.locale);
    this.form = this.builder.group(
      {
        from: ['', [Validators.required, date]],
        to: ['', [Validators.required, date]],
        from_time: ['', time],
        to_time: ['', time],
        cash_register_id: this.builder.control<number | null>(null, [
          Validators.min(1),
          Validators.pattern(/^\d+$/),
        ]),
      },
      {
        validators: (control) => {
          const from = control.get('from'),
            to = control.get('to');
          const start = control.get('from_time')?.value,
            end = control.get('to_time')?.value;
          return from?.valid && to?.valid && from.value > to.value
            ? { range: true }
            : !!start !== !!end
              ? { timePair: true }
              : start && end && seconds(start) > seconds(end)
                ? { timeRange: true }
                : null;
        },
      },
    );
  }

  ngOnInit(): void {
    void this.loadRegisters();
  }

  protected async loadRegisters(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    await this.run(this.cashState, async (current) => {
      const rows: CashRegister[] = [];
      let page = 1,
        last = 1;
      do {
        if (!current()) {
          return;
        }
        const { data } = await this.api.getCashRegisters(page);
        rows.push(...data.data);
        last = data.meta.last_page;
        page++;
      } while (page <= last);
      if (current()) {
        this.registers.set(rows);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected busy(): boolean {
    return this.state.busy() || this.exportState.busy() || this.cashState.busy();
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
    const filter: SalesSummaryFilter = {
      from: values.from,
      to: values.to,
      ...(values.from_time
        ? {
            from_time: seconds(values.from_time),
            to_time: seconds(values.to_time),
          }
        : {}),
      ...(values.cash_register_id !== null ? { cash_register_id: values.cash_register_id } : {}),
    };
    this.exportState.success.set('');
    this.exportState.error.set(null);
    await this.run(this.state, async (current) => {
      const [report, settings] = await Promise.all([
        this.api.getSalesSummaryReport(filter),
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
    const filter: SalesSummaryFilter = {
      from: report.from,
      to: report.to,
      ...(report.from_time !== null && report.to_time !== null
        ? {
            from_time: report.from_time,
            to_time: report.to_time,
          }
        : {}),
      ...(report.cash_register_id !== null ? { cash_register_id: report.cash_register_id } : {}),
    };
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportSalesSummaryReport(filter);
      if (!current()) {
        return;
      }
      const blob = response.data;
      if (!(blob instanceof Blob) || !blob.size || blob.type.split(';')[0] !== xlsxType) {
        throw Error('Invalid workbook response');
      }
      const url = URL.createObjectURL(blob);
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = 'sales-summary_' + filter.from + '_' + filter.to + '.xlsx';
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
const salesSummaryCopy = {
  es: {
    fromTime: 'Hora inicial',
    toTime: 'Hora final',
    cash: 'Terminal / caja',
    all: 'Todas',
    allDay: 'Todo el día',
    opened: 'Apertura',
    closed: 'Cerrada',
    open: 'Abierta',
    retry: 'Reintentar carga de cajas',
    timeHint:
      'Horario opcional: completa ambas horas. Se aplica a cada día del periodo, incluida la hora final; la hora final debe ser igual o posterior a la inicial.',
    cashHint:
      'Al filtrar por caja se excluyen las ventas externas y las órdenes sin esa caja asignada.',
    title: 'Resumen de ventas',
    subtitle: 'Órdenes cerradas y plataformas externas',
    from: 'Desde',
    to: 'Hasta',
    apply: 'Consultar',
    export: 'Exportar periodo mostrado (XLSX)',
    invalid:
      'Revisa las fechas, el par de horas y la caja seleccionada; los rangos deben estar en orden.',
    choose: 'Selecciona un rango de fechas para consultar el reporte.',
    timezone: 'Zona horaria',
    sales: 'Ventas',
    total: 'Importe total',
    afterCommission: 'Importe después de comisiones de plataformas',
    orders: 'Órdenes',
    platforms: 'Plataformas externas',
    count: 'Cantidad de ventas',
    detail: 'Concepto',
    amount: 'Importe',
    empty: 'No hay ventas en este periodo.',
    hint: 'Incluye órdenes POS cerradas, pedidos en línea cerrados con pago capturado y ventas por plataformas externas. Las órdenes con pagos mixtos se cuentan una sola vez. El importe total incluye impuestos, propina, envío y ajuste por tarjeta; no es utilidad.',
    stale:
      'No se pudo actualizar. El reporte visible conserva el último periodo consultado correctamente.',
    exportHint:
      'El archivo se genera en el servidor con las fechas, horario y caja del reporte visible.',
    downloaded: 'Descarga XLSX iniciada.',
    orderFields: {
      subtotal: 'Subtotal',
      discount_total: 'Descuentos y cortesías',
      loyalty_redeemed_amount: 'Canje de puntos',
      net_consumption: 'Consumo neto',
      tax_total: 'Impuestos',
      delivery_fee: 'Tarifa de envío',
      tip_amount: 'Propina',
      surcharge_total: 'Ajuste por tarjeta',
      total: 'Total de órdenes',
    },
    platformFields: {
      total_amount: 'Venta bruta',
      commission_amount: 'Comisión',
      net_amount: 'Importe después de comisión',
    },
  },
  en: {
    fromTime: 'Start time',
    toTime: 'End time',
    cash: 'Terminal / cash register',
    all: 'All',
    allDay: 'All day',
    opened: 'Opened',
    closed: 'Closed',
    open: 'Open',
    retry: 'Retry loading registers',
    timeHint:
      'Optional time window: enter both times. Applies to every day in the period, including the end time; the end time must be on or after the start time.',
    cashHint:
      'Filtering by register excludes external platform sales and orders without that register assigned.',
    title: 'Sales summary',
    subtitle: 'Closed orders and external platforms',
    from: 'From',
    to: 'To',
    apply: 'Run report',
    export: 'Export displayed period (XLSX)',
    invalid: 'Check the dates, paired times and selected register; ranges must be in order.',
    choose: 'Choose a date range to load the report.',
    timezone: 'Time zone',
    sales: 'Sales',
    total: 'Total amount',
    afterCommission: 'Amount after platform commissions',
    orders: 'Orders',
    platforms: 'External platforms',
    count: 'Sale count',
    detail: 'Item',
    amount: 'Amount',
    empty: 'No sales in this period.',
    hint: 'Includes closed POS orders, closed online orders with captured payments, and external platform sales. Split-payment orders are counted once. Total includes taxes, tips, delivery fees and card adjustments; it is not profit.',
    stale: 'Unable to refresh. The visible report keeps the last successfully loaded period.',
    exportHint:
      'The server generates the file using the dates, time window and register of the visible report.',
    downloaded: 'XLSX download started.',
    orderFields: {
      subtotal: 'Subtotal',
      discount_total: 'Discounts and complimentary amounts',
      loyalty_redeemed_amount: 'Points redeemed',
      net_consumption: 'Net consumption',
      tax_total: 'Taxes',
      delivery_fee: 'Delivery fees',
      tip_amount: 'Tips',
      surcharge_total: 'Card adjustment',
      total: 'Order total',
    },
    platformFields: {
      total_amount: 'Gross sales',
      commission_amount: 'Commission',
      net_amount: 'Amount after commission',
    },
  },
};
