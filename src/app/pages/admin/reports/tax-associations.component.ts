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
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { TaxAssociationsPage } from '../../../services/tax-associations.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
@Component({
  selector: 'app-tax-associations',
  standalone: false,
  templateUrl: './tax-associations.component.html',
  styleUrl: './tax-associations.component.scss',
})
export class TaxAssociationsComponent implements OnInit, OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof taxAssociationsCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<TaxAssociationsPage | null> =
    signal<TaxAssociationsPage | null>(null);

  constructor(
    private readonly api: ApiService,
    private readonly session: SessionService,
    private readonly router: Router,
    @Inject(DOCUMENT)
    private readonly document: Document,
    private readonly zone: NgZone,
  ) {
    this.locale = this.session.user?.locale === 'en' ? 'en' : 'es';
    this.text = taxAssociationsCopy[this.locale];
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
  }

  ngOnInit(): void {
    void this.load(1);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected busy(): boolean {
    return this.state.busy() || this.exportState.busy();
  }

  protected async load(page = this.data()?.meta.current_page ?? 1): Promise<void> {
    if (this.destroyed || this.busy() || !Number.isSafeInteger(page) || page < 1) {
      return;
    }
    this.exportState.success.set('');
    this.exportState.error.set(null);
    await this.run(this.state, async (current) => {
      let { data } = await this.api.getTaxAssociationsReport(page);
      if (!current()) {
        return;
      }
      if (data.meta.current_page > data.meta.last_page) {
        const response = await this.api.getTaxAssociationsReport(data.meta.last_page);
        data = response.data;
      }
      if (current()) {
        this.data.set(data);
      }
    });
  }

  protected async download(): Promise<void> {
    if (this.destroyed || this.busy() || !this.data()) {
      return;
    }
    await this.run(this.exportState, async (current) => {
      const response = await this.api.exportTaxAssociationsReport();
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
      anchor.download = 'tax-associations.xlsx';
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
const taxAssociationsCopy = {
  es: {
    title: 'Asociación de impuestos',
    subtitle: 'Clase y porcentaje por elemento del menú',
    refresh: 'Actualizar',
    export: 'Exportar todos los elementos (XLSX)',
    item: 'Elemento del menú',
    state: 'Estado',
    active: 'Activo',
    inactive: 'Inactivo',
    category: 'Categoría',
    superCategory: 'Súper categoría',
    taxClass: 'Clase de impuesto',
    percentage: 'Porcentaje',
    empty: 'No hay asociaciones de impuestos para mostrar.',
    hint: 'Asociación vigente de elementos activos e inactivos. El porcentaje se obtiene de su categoría y súper categoría; no corresponde a un historial de ventas.',
    exportHint: 'El XLSX incluye todos los resultados del restaurante, no solo esta página.',
    stale: 'No se pudo actualizar. Se conservan los últimos resultados consultados.',
    downloaded: 'Descarga XLSX iniciada.',
    page: 'Página',
    of: 'de',
    previous: 'Anterior',
    next: 'Siguiente',
    records: 'elementos',
    payments: 'Transacciones por pago',
    orders: 'Reporte de órdenes',
  },
  en: {
    title: 'Tax associations',
    subtitle: 'Tax class and rate by menu item',
    refresh: 'Refresh',
    export: 'Export all items (XLSX)',
    item: 'Menu item',
    state: 'Status',
    active: 'Active',
    inactive: 'Inactive',
    category: 'Category',
    superCategory: 'Super category',
    taxClass: 'Tax class',
    percentage: 'Rate',
    empty: 'No tax associations to display.',
    hint: 'Current associations for active and inactive items. The rate comes from their category and super category; this is not historical sales data.',
    exportHint: 'XLSX includes all restaurant results, beyond the current page.',
    stale: 'Unable to refresh. Keeping the last successfully loaded results.',
    downloaded: 'XLSX download started.',
    page: 'Page',
    of: 'of',
    previous: 'Previous',
    next: 'Next',
    records: 'items',
    payments: 'Payment transactions',
    orders: 'Orders report',
  },
};
