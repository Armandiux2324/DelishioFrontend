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
import { CourtesiesData } from '../../../services/courtesies.models';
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
  selector: 'app-courtesies',
  standalone: false,
  templateUrl: './courtesies.component.html',
  styleUrl: './courtesies.component.scss',
})
export class CourtesiesComponent implements OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof courtesiesCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<CourtesiesData | null> = signal<CourtesiesData | null>(
    null,
  );
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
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
    this.text = courtesiesCopy[this.locale];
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

  protected formatDate(value: string): string {
    return new Intl.DateTimeFormat(this.locale, {
      dateStyle: 'medium',
      timeStyle: 'medium',
      timeZone: this.data()?.timezone ?? 'UTC',
    }).format(new Date(value));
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
        this.api.getCourtesiesReport(filter),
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
    const filter = { ...report.filters };
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportCourtesiesReport(filter);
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
      anchor.download = 'courtesies_' + filter.from + '_' + filter.to + '.xlsx';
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
const courtesiesCopy = {
  es: {
    title: 'Reporte de cortesías',
    subtitle: 'Órdenes con cortesías otorgadas',
    from: 'Desde',
    to: 'Hasta',
    apply: 'Consultar',
    export: 'Exportar periodo mostrado (XLSX)',
    invalid: 'Introduce fechas válidas; la fecha final debe ser igual o posterior a la inicial.',
    choose: 'Selecciona un rango de fechas para consultar el reporte.',
    timezone: 'Zona horaria',
    entries: 'Cortesías',
    orders: 'Órdenes distintas',
    amount: 'Monto autorizado',
    date: 'Fecha y hora',
    order: 'Orden',
    status: 'Estado de la orden',
    scope: 'Aplicación',
    wholeOrder: 'Orden completa',
    item: 'Partida',
    percentage: 'Porcentaje',
    requested: 'Empleado solicitante',
    authorized: 'Administrador autorizante',
    shift: 'Turno',
    totals: 'Totales',
    empty: 'No hay cortesías otorgadas en este periodo.',
    hint: 'Filtra por fecha de otorgamiento de la cortesía, no por cierre de la orden. Incluye todos los estados de orden; el monto autorizado no representa ventas cobradas. Varias cortesías de una misma orden cuentan como una sola orden.',
    stale:
      'No se pudo actualizar. El reporte visible conserva el último periodo consultado correctamente.',
    exportHint: 'El servidor genera el archivo completo con las fechas del reporte visible.',
    downloaded: 'Descarga XLSX iniciada.',
    states: {
      open: 'Abierta',
      sent: 'Enviada',
      closed: 'Cerrada',
      cancelled: 'Cancelada',
    },
  },
  en: {
    title: 'Complimentary orders report',
    subtitle: 'Orders with complimentary adjustments',
    from: 'From',
    to: 'To',
    apply: 'Run report',
    export: 'Export displayed period (XLSX)',
    invalid: 'Enter valid dates; the end date must be on or after the start date.',
    choose: 'Choose a date range to load the report.',
    timezone: 'Time zone',
    entries: 'Complimentary adjustments',
    orders: 'Distinct orders',
    amount: 'Authorized amount',
    date: 'Date and time',
    order: 'Order',
    status: 'Order status',
    scope: 'Applies to',
    wholeOrder: 'Whole order',
    item: 'Line item',
    percentage: 'Percentage',
    requested: 'Requesting employee',
    authorized: 'Authorizing administrator',
    shift: 'Work shift',
    totals: 'Totals',
    empty: 'No complimentary adjustments were granted in this period.',
    hint: 'Filters by the date the complimentary adjustment was granted, not the order closing date. Includes all order statuses; the authorized amount does not represent collected sales. Multiple adjustments on the same order count as one order.',
    stale: 'Unable to refresh. The visible report keeps the last successfully loaded period.',
    exportHint: 'The server generates the complete file using the dates of the visible report.',
    downloaded: 'XLSX download started.',
    states: {
      open: 'Open',
      sent: 'Sent',
      closed: 'Closed',
      cancelled: 'Cancelled',
    },
  },
};
