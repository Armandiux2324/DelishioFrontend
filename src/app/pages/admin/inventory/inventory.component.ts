import { createRefreshTimer, sameSnapshot } from '../../../shared/auto-refresh';
import {
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import {
  InventorySummary,
  InventoryMovement,
  InventoryMovementFilter,
} from '../../../services/inventory.models';
import { Employee } from '../../../services/employee.models';
import { AbstractControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import {
  InventoryItem,
  InventoryLoss,
  InventoryPayload,
  InventoryUnit,
  inventoryUnits,
} from '../../../services/inventory.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { inventoryCopy } from './inventory-copy';

@Component({
  selector: 'app-inventory',
  standalone: false,
  templateUrl: './inventory.component.html',
  styleUrl: './inventory.component.scss',
})
export class InventoryComponent implements OnInit, OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly refreshTimer = createRefreshTimer(15000, () => void this.refresh());
  protected readonly refreshing = signal(false);
  protected readonly loaded = signal(false);
  protected readonly controlsBusy = computed(() => this.busy() && !this.refreshing());
  private readonly visibility = () => {
    if (this.document.hidden) this.refreshTimer.stop();
    else void this.refresh();
  };
  private searchTimer?: ReturnType<typeof setTimeout>;
  private destroyed = false;
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly initialToken = this.session.token;
  private readonly router = inject(Router);
  private readonly builder = inject(NonNullableFormBuilder);
  protected readonly lossesView = inject(ActivatedRoute).snapshot.data['losses'] === true;
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = inventoryCopy[this.locale];
  protected readonly units = inventoryUnits;
  protected readonly itemFields = [
    'name',
    'unit',
    'unit_cost',
    'current_stock',
    'low_stock_threshold',
  ] as const;
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly busy = computed(
    () =>
      this.loadState.busy() ||
      this.actionState.busy() ||
      this.overviewState.busy() ||
      this.historyState.busy(),
  );
  protected readonly overviewState = new ApiFormState(() => this.locale);
  protected readonly historyState = new ApiFormState(() => this.locale);
  protected readonly summary = signal<InventorySummary | null>(null, { equal: sameSnapshot });
  protected readonly recent = signal<InventoryMovement[]>([], { equal: sameSnapshot });
  protected readonly movements = signal<InventoryMovement[]>([]);
  protected readonly employees = signal<Employee[]>([]);
  protected readonly search = signal('');
  protected readonly lossEmployee = signal('');
  protected readonly movementPage = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly movementItem = signal<InventoryItem | null>(null);
  protected readonly actorName = this.session.user?.name ?? '';
  protected readonly adjustmentForm = this.builder.group({
    direction: this.builder.control<'in' | 'out'>('in', Validators.required),
    quantity: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,3})?$/),
        Validators.min(0.001),
        Validators.max(999999999.999),
      ],
    ],
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)]],
  });
  protected readonly movementFilters = this.builder.group(
    { from: '', to: '', employee_id: '' },
    {
      validators: (control) => {
        const { from, to } = control.value;
        return from && to && from > to ? { range: true } : null;
      },
    },
  );
  protected readonly items = signal<InventoryItem[]>([], { equal: sameSnapshot });
  protected readonly losses = signal<InventoryLoss[]>([], { equal: sameSnapshot });
  protected readonly options = signal<InventoryItem[]>([]);
  protected readonly selected = signal<InventoryItem | null>(null);
  protected readonly lossDetail = signal<InventoryLoss | null>(null);
  protected readonly ready = signal(false);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly itemForm = this.builder.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)]],
    unit: this.builder.control<InventoryUnit>('kg', [
      Validators.required,
      Validators.pattern(/^(g|kg|oz|lb|ml|l|fl_oz|gal|pza)$/),
    ]),
    unit_cost: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,4})?$/),
        Validators.min(0),
        Validators.max(999999.9999),
      ],
    ],
    low_stock_threshold: [
      '1.000',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,3})?$/),
        Validators.min(0),
        Validators.max(999999999.999),
      ],
    ],
    current_stock: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,3})?$/),
        Validators.min(0),
        Validators.max(999999999.999),
      ],
    ],
  });
  protected readonly lossForm = this.builder.group({
    inventory_item_id: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
    quantity: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,3})?$/),
        Validators.min(0.001),
        Validators.max(999999999.999),
      ],
    ],
    reason: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        (control: AbstractControl) =>
          new TextEncoder().encode(control.value).length > 65535 ? { bytes: true } : null,
      ],
    ],
  });
  @ViewChild('editor', { static: true }) protected editor!: DialogComponent;
  @ViewChild('lossEditor', { static: true }) protected lossEditor!: DialogComponent;
  @ViewChild('details', { static: true }) protected details!: DialogComponent;
  @ViewChild('confirmation', { static: true }) protected confirmation!: DialogComponent;
  @ViewChild('addButton', { static: true }) private addButton!: ElementRef<HTMLButtonElement>;

  @ViewChild('adjustment', { static: true }) protected adjustment!: DialogComponent;
  @ViewChild('history', { static: true }) protected history!: DialogComponent;
  ngOnInit(): void {
    this.document.addEventListener('visibilitychange', this.visibility);
    void this.loadPage(1);
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    this.refreshTimer.stop();
    clearTimeout(this.searchTimer);
    this.document.removeEventListener('visibilitychange', this.visibility);
  }
  private schedule(): void {
    if (
      !this.destroyed &&
      !this.document.hidden &&
      this.session.token &&
      this.session.token === this.initialToken
    )
      this.refreshTimer.schedule();
  }
  private async refresh(): Promise<void> {
    if (this.session.token !== this.initialToken) {
      this.refreshTimer.stop();
      this.clearView();
      return;
    }
    if (this.destroyed || this.document.hidden || !this.session.token) return;
    if (this.busy() || this.host.nativeElement.querySelector('dialog[open]')) {
      this.schedule();
      return;
    }
    this.refreshing.set(true);
    try {
      await this.loadPage(this.pagination().current_page);
    } finally {
      this.refreshing.set(false);
      this.schedule();
    }
  }
  protected searchItems(value: string): void {
    this.search.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      if (this.busy()) this.searchItems(this.search());
      else void this.loadPage(1);
    }, 300);
  }
  protected async filterLosses(value: string): Promise<void> {
    this.lossEmployee.set(value);
    await this.loadPage(1);
  }
  protected money(value: string | number): string {
    return new Intl.NumberFormat(this.locale, {
      style: 'currency',
      currency: this.summary()?.currency ?? 'USD',
    }).format(Number(value));
  }
  protected lowStock(item: InventoryItem): boolean {
    return Number(item.current_stock) <= Number(item.low_stock_threshold ?? '1');
  }
  protected movementType(row: InventoryMovement): string {
    return row.type === 'loss'
      ? this.locale === 'en'
        ? 'Loss'
        : 'Merma'
      : row.type === 'consumption'
        ? this.locale === 'en'
          ? 'Recipe consumption'
          : 'Consumo por receta'
        : Number(row.quantity) > 0
          ? this.locale === 'en'
            ? 'Entry'
            : 'Entrada'
          : this.locale === 'en'
            ? 'Exit'
            : 'Salida';
  }
  private async loadOverview(): Promise<void> {
    await this.request(this.overviewState, async (token) => {
      const [summary, movements, employees] = await Promise.all([
        this.api.getInventorySummary(),
        this.api.getInventoryMovements(),
        this.loadEmployees(),
      ]);
      if (this.session.token !== token || this.destroyed) return;
      this.summary.set(summary.data.data);
      this.recent.set(movements.data.data.slice(0, 5));
      this.employees.set(employees);
    });
  }
  private async loadEmployees(): Promise<Employee[]> {
    if (this.employees().length) return this.employees();
    const rows: Employee[] = [];
    let page = 1,
      last = 1;
    do {
      const { data } = await this.api.getEmployees(page);
      rows.push(...data.data);
      last = data.meta.last_page;
      page++;
    } while (page <= last);
    return rows;
  }
  protected async openAdjustment(item: InventoryItem): Promise<void> {
    if (this.busy()) return;
    this.selected.set(item);
    this.ready.set(false);
    this.adjustmentForm.reset({ direction: 'in', quantity: '', reason: '' });
    this.adjustment.open();
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.getInventoryItem(item.id);
      if (this.session.token === token) {
        this.selected.set(data.data);
        this.ready.set(true);
      }
    });
  }
  protected async saveAdjustment(): Promise<void> {
    if (this.busy() || !this.ready() || !this.selected()) return;
    if (this.adjustmentForm.invalid) {
      this.adjustmentForm.markAllAsTouched();
      return;
    }
    let saved = false;
    await this.request(this.actionState, async (token) => {
      const value = this.adjustmentForm.getRawValue();
      await this.api.adjustInventoryItem(this.selected()!.id, {
        ...value,
        quantity: String(value.quantity),
        reason: value.reason.trim(),
      });
      if (this.session.token === token) {
        this.adjustment.close();
        this.notice.set(
          this.locale === 'en' ? 'Stock adjustment recorded.' : 'Ajuste de existencia registrado.',
        );
        saved = true;
      }
    });
    if (saved) await this.reload();
  }
  protected async openHistory(item?: InventoryItem): Promise<void> {
    if (this.busy()) return;
    this.movementItem.set(item ?? null);
    this.movementFilters.reset();
    this.movements.set([]);
    this.history.open();
    await this.loadHistory(1);
  }
  protected async loadHistory(page: number): Promise<void> {
    if (this.busy() || this.destroyed) return;
    if (this.movementFilters.invalid) {
      this.movementFilters.markAllAsTouched();
      return;
    }
    const value = this.movementFilters.getRawValue();
    const filter: InventoryMovementFilter = {};
    if (this.movementItem()) filter.inventory_item_id = this.movementItem()!.id;
    if (value.from) filter.from = value.from;
    if (value.to) filter.to = value.to;
    if (value.employee_id) filter.employee_id = Number(value.employee_id);
    await this.request(this.historyState, async (token) => {
      const { data } = await this.api.getInventoryMovements(page, filter);
      if (this.session.token === token && !this.destroyed) {
        this.movements.set(data.data);
        this.movementPage.set(data.meta);
      }
    });
  }

  protected async loadPage(page: number): Promise<void> {
    if (this.destroyed || this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    this.refreshTimer.stop();
    const requestToken = this.session.token;
    await this.request(this.loadState, async (token) => {
      if (this.lossesView) {
        let [response, options] = await Promise.all([
          this.lossEmployee()
            ? this.api.getInventoryLosses(page, Number(this.lossEmployee()))
            : this.api.getInventoryLosses(page),
          this.loadOptions(),
        ]);
        if (response.data.meta.current_page > response.data.meta.last_page)
          response = await (this.lossEmployee()
            ? this.api.getInventoryLosses(response.data.meta.last_page, Number(this.lossEmployee()))
            : this.api.getInventoryLosses(response.data.meta.last_page));
        if (this.session.token !== token || this.destroyed) return;
        this.losses.set(response.data.data);
        this.options.set(options);
        this.pagination.set(response.data.meta);
      } else {
        let response = await (this.search()
          ? this.api.getInventoryItems(page, this.search())
          : this.api.getInventoryItems(page));
        if (response.data.meta.current_page > response.data.meta.last_page)
          response = await (this.search()
            ? this.api.getInventoryItems(response.data.meta.last_page, this.search())
            : this.api.getInventoryItems(response.data.meta.last_page));
        if (this.session.token !== token || this.destroyed) return;
        this.items.set(response.data.data);
        this.pagination.set(response.data.meta);
      }
    });
    if (!this.loadState.error() && !this.destroyed && this.session.token === requestToken) {
      this.loaded.set(true);
      await this.loadOverview();
    }
    this.schedule();
  }

  protected async openItem(item?: InventoryItem): Promise<void> {
    if (this.busy()) return;
    this.notice.set('');
    this.ready.set(false);
    this.selected.set(item ?? null);
    this.editor.open();
    await this.request(this.actionState, async (token) => {
      const fresh = item ? (await this.api.getInventoryItem(item.id)).data.data : null;
      if (this.session.token !== token || this.destroyed) return;
      this.selected.set(fresh);
      this.itemForm.reset({
        name: fresh?.name ?? '',
        unit: fresh?.unit ?? 'kg',
        unit_cost: fresh?.unit_cost ?? '',
        current_stock: fresh?.current_stock ?? '',
        low_stock_threshold: fresh?.low_stock_threshold ?? '1.000',
      });
      this.ready.set(true);
    });
  }

  protected async saveItem(): Promise<void> {
    if (this.busy() || !this.ready()) return;
    if (this.itemForm.invalid) {
      this.itemForm.markAllAsTouched();
      return;
    }
    const value = this.itemForm.getRawValue();
    value.name = value.name.trim();
    const selected = this.selected();
    let saved = false;
    await this.request(this.actionState, async (token) => {
      if (selected) {
        const payload = Object.fromEntries(
          Object.entries(value).filter(
            ([key, entry]) =>
              entry !==
              (key === 'low_stock_threshold'
                ? (selected.low_stock_threshold ?? '1.000')
                : selected[key as keyof InventoryPayload]),
          ),
        );
        if (Object.keys(payload).length) await this.api.updateInventoryItem(selected.id, payload);
      } else await this.api.createInventoryItem(value);
      if (this.session.token !== token || this.destroyed) return;
      this.editor.close();
      this.notice.set(selected ? this.text.updated : this.text.created);
      saved = true;
    });
    if (saved) await this.reload();
  }

  protected async openLoss(item?: InventoryItem): Promise<void> {
    if (this.busy()) return;
    this.notice.set('');
    this.ready.set(false);
    this.lossForm.reset();
    this.lossEditor.open();
    await this.request(this.actionState, async (token) => {
      const options = await this.loadOptions();
      if (this.session.token !== token || this.destroyed) return;
      this.options.set(options);
      if (item) this.lossForm.controls.inventory_item_id.setValue(String(item.id));
      this.ready.set(true);
    });
  }

  protected async saveLoss(): Promise<void> {
    if (this.busy() || !this.ready()) return;
    if (
      !this.options().some(
        (item) => item.id === Number(this.lossForm.controls.inventory_item_id.value),
      )
    )
      this.lossForm.controls.inventory_item_id.setErrors({ unavailable: true });
    if (this.lossForm.invalid) {
      this.lossForm.markAllAsTouched();
      return;
    }
    const value = this.lossForm.getRawValue();
    let saved = false;
    await this.request(this.actionState, async (token) => {
      await this.api.createInventoryLoss({
        inventory_item_id: Number(value.inventory_item_id),
        quantity: value.quantity,
        reason: value.reason.trim(),
      });
      if (this.session.token !== token || this.destroyed) return;
      this.lossEditor.close();
      this.notice.set(this.text.lossCreated);
      saved = true;
    });
    if (saved) await this.reload();
  }

  protected async showLoss(loss: InventoryLoss): Promise<void> {
    if (this.busy()) return;
    this.lossDetail.set(null);
    this.details.open();
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.getInventoryLoss(loss.id);
      if (this.session.token === token) this.lossDetail.set(data.data);
    });
  }

  protected prepareDelete(item: InventoryItem): void {
    if (this.busy()) return;
    this.notice.set('');
    this.selected.set(item);
    this.actionState.error.set(null);
    this.confirmation.open();
  }

  protected async remove(): Promise<void> {
    const item = this.selected();
    if (this.busy() || !item) return;
    let removed = false;
    await this.request(this.actionState, async (token) => {
      await this.api.deleteInventoryItem(item.id);
      if (this.session.token !== token || this.destroyed) return;
      this.confirmation.close();
      this.notice.set(this.text.deleted);
      removed = true;
    });
    if (removed) await this.reload();
  }

  protected ingredientName(id: number): string {
    return this.options().find((item) => item.id === id)?.name ?? this.text.ingredient + ' #' + id;
  }
  protected date(value: string): string {
    return new Intl.DateTimeFormat(this.locale, {
      timeZone: this.summary()?.timezone ?? 'UTC',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }
  private async reload(): Promise<void> {
    await this.loadPage(this.pagination().current_page);
    this.addButton.nativeElement.focus();
  }
  private async loadOptions(): Promise<InventoryItem[]> {
    const items: InventoryItem[] = [];
    let page = 1;
    let last = 1;
    do {
      const { data } = await this.api.getInventoryItems(page);
      items.push(...data.data);
      last = data.meta.last_page;
      page++;
    } while (page <= last);
    return items;
  }
  private clearView(): void {
    this.items.set([]);
    this.losses.set([]);
    this.options.set([]);
    this.summary.set(null);
    this.recent.set([]);
    this.loaded.set(false);
  }
  private async request(
    state: ApiFormState,
    work: (token: string | null) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(token));
    if (
      !this.destroyed &&
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.clearView();
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }
}
