import { DOCUMENT } from '@angular/common';
import { Component, NgZone, OnDestroy, signal, Inject, WritableSignal } from '@angular/core';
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
  PaymentReportType,
  PaymentTransactionsData,
} from '../../../services/payment-transactions.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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
  selector: 'app-payment-transactions',
  standalone: false,
  templateUrl: './payment-transactions.component.html',
  styleUrl: './payment-transactions.component.scss',
})
export class PaymentTransactionsComponent implements OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof paymentTransactionsCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<PaymentTransactionsData | null> =
    signal<PaymentTransactionsData | null>(null);
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
  protected readonly types: PaymentReportType[] = ['cash', 'card', 'transfer', 'online'];
  protected readonly form: FormGroup<{
    from: FormControl<string>;
    to: FormControl<string>;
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
    this.text = paymentTransactionsCopy[this.locale];
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.form = this.builder.group(
      {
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
    const filter = this.form.getRawValue();
    this.exportState.success.set('');
    this.exportState.error.set(null);
    await this.run(this.state, async (current) => {
      const [report, settings] = await Promise.all([
        this.api.getPaymentTransactionsReport(filter),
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
    const filter = {
      from: report.from,
      to: report.to,
    };
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportPaymentTransactionsReport(filter);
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
      anchor.download = 'payment-transactions_' + filter.from + '_' + filter.to + '.xlsx';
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
const paymentTransactionsCopy = {
  es: {
    title: 'Transacciones por tipo de pago',
    subtitle: 'Pagos de órdenes cerradas',
    from: 'Desde',
    to: 'Hasta',
    apply: 'Consultar',
    export: 'Exportar periodo mostrado (XLSX)',
    invalid: 'Introduce fechas válidas; la fecha final debe ser igual o posterior a la inicial.',
    choose: 'Selecciona un rango de fechas para consultar el reporte.',
    timezone: 'Zona horaria',
    types: {
      cash: 'Efectivo',
      card: 'Tarjeta',
      transfer: 'Transferencia',
      online: 'Pedidos en línea',
    },
    method: 'Tipo de pago',
    transactions: 'Transacciones',
    amount: 'Monto base',
    surcharge: 'Ajuste por tarjeta',
    total: 'Total cobrado',
    totals: 'Totales',
    empty: 'No hay transacciones en este periodo.',
    hint: 'Los pedidos en línea se agrupan aparte de tarjeta y no se cuentan dos veces. El ajuste por tarjeta se muestra separado del monto base. No incluye ventas por plataformas externas.',
    stale:
      'No se pudo actualizar. El reporte visible conserva el último periodo consultado correctamente.',
    exportHint: 'El archivo se genera en el servidor con las fechas del reporte visible.',
    downloaded: 'Descarga XLSX iniciada.',
  },
  en: {
    title: 'Transactions by payment type',
    subtitle: 'Payments from closed orders',
    from: 'From',
    to: 'To',
    apply: 'Run report',
    export: 'Export displayed period (XLSX)',
    invalid: 'Enter valid dates; the end date must be on or after the start date.',
    choose: 'Choose a date range to load the report.',
    timezone: 'Time zone',
    types: {
      cash: 'Cash',
      card: 'Card',
      transfer: 'Transfer',
      online: 'Online orders',
    },
    method: 'Payment type',
    transactions: 'Transactions',
    amount: 'Base amount',
    surcharge: 'Card adjustment',
    total: 'Total charged',
    totals: 'Totals',
    empty: 'No transactions in this period.',
    hint: 'Online orders are grouped separately from card payments and are not counted twice. Card adjustments are shown separately from base amounts. External platform sales are excluded.',
    stale: 'Unable to refresh. The visible report keeps the last successfully loaded period.',
    exportHint: 'The server generates the file using the dates of the visible report.',
    downloaded: 'XLSX download started.',
  },
};
