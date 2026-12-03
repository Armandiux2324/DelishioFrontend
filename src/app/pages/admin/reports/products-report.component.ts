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
import { ProductsReportData, ProductsReportFilter } from '../../../services/products-report.models';
import { CatalogRecords, Category, SuperCategory } from '../../../services/catalog.models';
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
  selector: 'app-products-report',
  standalone: false,
  templateUrl: './products-report.component.html',
  styleUrl: './products-report.component.scss',
})
export class ProductsReportComponent implements OnInit, OnDestroy {
  private destroyed: boolean = false;
  protected readonly locale: 'es' | 'en';
  protected readonly text: typeof productsReportCopy.es;
  protected readonly state: ApiFormState;
  protected readonly exportState: ApiFormState;
  protected readonly data: WritableSignal<ProductsReportData | null> =
    signal<ProductsReportData | null>(null);
  protected readonly currency: WritableSignal<'USD' | 'MXN'> = signal<'USD' | 'MXN'>('USD');
  protected readonly fields: readonly [
    'gross_sales',
    'discount_total',
    'loyalty_redeemed_amount',
    'returns_amount',
    'returns_tax_amount',
    'net_sales',
    'tax_total',
    'total_sales',
  ] = [
    'gross_sales',
    'discount_total',
    'loyalty_redeemed_amount',
    'returns_amount',
    'returns_tax_amount',
    'net_sales',
    'tax_total',
    'total_sales',
  ] as const;
  protected readonly catalogState: ApiFormState;
  protected readonly categories: WritableSignal<Category[]> = signal<Category[]>([]);
  protected readonly superCategories: WritableSignal<SuperCategory[]> = signal<SuperCategory[]>([]);
  protected readonly form: FormGroup<{
    from: FormControl<string>;
    to: FormControl<string>;
    super_category_id: FormControl<number | null>;
    category_id: FormControl<number | null>;
    modifier: FormControl<string>;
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
    this.text = productsReportCopy[this.locale];
    this.state = new ApiFormState(() => this.locale);
    this.exportState = new ApiFormState(() => this.locale);
    this.catalogState = new ApiFormState(() => this.locale);
    this.form = this.builder.group(
      {
        from: ['', [Validators.required, date]],
        to: ['', [Validators.required, date]],
        super_category_id: this.builder.control<number | null>(null),
        category_id: this.builder.control<number | null>(null),
        modifier: ['', [Validators.maxLength(255)]],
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
    void this.loadCatalog();
  }

  protected visibleCategories(): Category[] {
    const id = this.form.controls.super_category_id.value;
    return this.categories().filter((row) => id === null || row.super_category_id === id);
  }

  protected changeSuper(): void {
    if (!this.visibleCategories().some((row) => row.id === this.form.controls.category_id.value)) {
      this.form.controls.category_id.setValue(null);
    }
  }

  protected superName(id: number | string): string {
    return this.superCategories().find((row) => String(row.id) === String(id))?.name ?? '#' + id;
  }

  protected categoryName(id: number | string): string {
    return this.categories().find((row) => String(row.id) === String(id))?.name ?? '#' + id;
  }

  protected async loadCatalog(): Promise<void> {
    if (this.destroyed || this.busy()) {
      return;
    }
    await this.run(this.catalogState, async (current) => {
      const [supers, categories] = await Promise.all([
        this.catalogRows('super-categories', current),
        this.catalogRows('categories', current),
      ]);
      if (current()) {
        this.superCategories.set(supers);
        this.categories.set(categories);
      }
    });
  }
  private async catalogRows<K extends 'super-categories' | 'categories'>(
    kind: K,
    current: () => boolean,
  ): Promise<CatalogRecords[K][]> {
    const rows: CatalogRecords[K][] = [];
    let page = 1,
      last = 1;
    do {
      if (!current()) {
        return [];
      }
      const { data } = await this.api.getCatalog(kind, page);
      rows.push(...data.data);
      last = data.meta.last_page;
      page++;
    } while (page <= last);
    return rows;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected busy(): boolean {
    return this.state.busy() || this.exportState.busy() || this.catalogState.busy();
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
    const filter: ProductsReportFilter = {
      from: values.from,
      to: values.to,
      ...(values.super_category_id !== null ? { super_category_id: values.super_category_id } : {}),
      ...(values.category_id !== null ? { category_id: values.category_id } : {}),
      ...(values.modifier.trim() ? { modifier: values.modifier } : {}),
    };
    this.exportState.success.set('');
    this.exportState.error.set(null);
    await this.run(this.state, async (current) => {
      const [report, settings] = await Promise.all([
        this.api.getProductsReport(filter),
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
      const response = await this.api.exportProductsReport(filter);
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
      anchor.download = 'products_' + filter.from + '_' + filter.to + '.xlsx';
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
const productsReportCopy = {
  es: {
    title: 'Reporte de productos',
    subtitle: 'Ventas y devoluciones por elemento del menú',
    from: 'Desde',
    to: 'Hasta',
    superCategory: 'Súper categoría',
    category: 'Categoría',
    modifier: 'Modificador',
    modifierHint: 'Texto parcial, sin distinguir mayúsculas. Máximo 255 caracteres.',
    all: 'Todas',
    apply: 'Consultar',
    export: 'Exportar reporte mostrado (XLSX)',
    invalid: 'Revisa los filtros: fechas válidas en orden y modificador de hasta 255 caracteres.',
    choose: 'Selecciona un rango de fechas para consultar el reporte.',
    timezone: 'Zona horaria',
    product: 'Elemento del menú',
    quantity_sold: 'Cantidad vendida',
    quantity_returned: 'Cantidad devuelta',
    cost: 'Costo unitario estimado',
    totals: 'Totales',
    empty: 'No hay ventas ni devoluciones para estos filtros.',
    hint: 'Ventas por fecha de cierre y devoluciones por fecha de devolución, aunque la venta sea de otro periodo. El total de productos excluye propina, envío y ajuste por tarjeta. No incluye ventas por plataformas externas.',
    basis:
      'El costo estimado usa la receta y costos actuales, no el costo histórico; — indica que no hay receta. El impuesto pagado de la orden se distribuye usando las tasas actuales como ponderación.',
    stale:
      'No se pudo actualizar. El reporte visible conserva los últimos filtros consultados correctamente.',
    exportHint:
      'El servidor genera el archivo completo con los filtros del reporte visible, incluidos los importes de devoluciones.',
    downloaded: 'Descarga XLSX iniciada.',
    retry: 'Reintentar carga de categorías',
    fields: {
      gross_sales: 'Ventas brutas',
      discount_total: 'Descuentos y cortesías',
      loyalty_redeemed_amount: 'Canje de puntos',
      returns_amount: 'Devoluciones sin impuesto',
      returns_tax_amount: 'Impuesto devuelto',
      net_sales: 'Ventas netas',
      tax_total: 'Impuesto neto',
      total_sales: 'Total con impuesto',
    },
  },
  en: {
    title: 'Products report',
    subtitle: 'Menu item sales and returns',
    from: 'From',
    to: 'To',
    superCategory: 'Super category',
    category: 'Category',
    modifier: 'Modifier',
    modifierHint: 'Partial text, case insensitive. Up to 255 characters.',
    all: 'All',
    apply: 'Run report',
    export: 'Export displayed report (XLSX)',
    invalid: 'Check filters: valid dates in order and a modifier up to 255 characters.',
    choose: 'Choose a date range to load the report.',
    timezone: 'Time zone',
    product: 'Menu item',
    quantity_sold: 'Quantity sold',
    quantity_returned: 'Quantity returned',
    cost: 'Estimated unit cost',
    totals: 'Totals',
    empty: 'No sales or returns match these filters.',
    hint: 'Sales use the closing date; returns use the return date, even for a sale in another period. Product totals exclude tips, delivery fees and card adjustments. External platform sales are excluded.',
    basis:
      'Estimated cost uses the current recipe and ingredient costs, not historical cost; — means no recipe. Paid order tax is allocated using current rates as weights.',
    stale: 'Unable to refresh. The visible report keeps the last successfully loaded filters.',
    exportHint:
      'The server generates the complete file using the visible report filters, including return amounts.',
    downloaded: 'XLSX download started.',
    retry: 'Retry loading categories',
    fields: {
      gross_sales: 'Gross sales',
      discount_total: 'Discounts and complimentary amounts',
      loyalty_redeemed_amount: 'Points redeemed',
      returns_amount: 'Returns before tax',
      returns_tax_amount: 'Tax returned',
      net_sales: 'Net sales',
      tax_total: 'Net tax',
      total_sales: 'Total with tax',
    },
  },
};
