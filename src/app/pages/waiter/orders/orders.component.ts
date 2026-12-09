import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  inject,
  NgZone,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { MenuItem } from '../../../services/menu-item.models';
import {
  CreateWaiterOrder,
  OrderItemInput,
  ServiceType,
  WaiterOrder,
  WaiterOrderItem,
} from '../../../services/waiter-order.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { orderCopy } from './order-copy';
const textBytes = (control: AbstractControl) =>
  new TextEncoder().encode(control.value).length > 65535 ? { bytes: true } : null;
@Component({
  selector: 'app-waiter-orders',
  standalone: false,
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.scss',
})
export class OrdersComponent implements OnInit, OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly builder = inject(NonNullableFormBuilder);
  private readonly initialToken = this.session.token;
  private destroyed = false;
  private denied = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly visibility = () => {
    if (this.document.hidden) this.stopTimer();
    else void this.poll();
  };
  protected readonly catalogState = new ApiFormState(() => this.locale);
  protected readonly catalog = signal<MenuItem[]>([]);
  protected readonly search = signal('');
  protected readonly stationFilter = signal('all');
  protected readonly showOrders = signal(false);
  protected readonly filteredMenu = computed(() => {
    const query = this.search().trim().toLocaleLowerCase(this.locale);
    return this.catalog().filter(
      (item) =>
        item.active !== false &&
        (!query ||
          (item.name + ' ' + (item.description ?? ''))
            .toLocaleLowerCase(this.locale)
            .includes(query)) &&
        (this.stationFilter() === 'all' || item.preparation_station === this.stationFilter()),
    );
  });
  protected readonly restaurantName = this.session.user?.employee?.restaurant?.name ?? 'Delishio';
  protected readonly waiterName = this.session.user?.name ?? '';
  protected readonly pollState = new ApiFormState(() => this.locale);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = orderCopy[this.locale];
  protected readonly services: ServiceType[] = ['dine_in', 'takeout', 'delivery'];
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly busy = computed(
    () => this.loadState.busy() || this.actionState.busy() || this.pollState.busy(),
  );
  protected readonly controlsBusy = computed(
    () => this.loadState.busy() || this.actionState.busy(),
  );
  protected readonly orders = signal<WaiterOrder[]>([]);
  protected readonly order = signal<WaiterOrder | null>(null);
  protected readonly viewingId = signal<number | null>(null);
  protected readonly menu = signal<MenuItem[]>([]);
  protected readonly targetItem = signal<WaiterOrderItem | null>(null);
  protected readonly ready = signal(false);
  protected readonly removing = signal(false);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly draft = computed(
    () => this.order()?.status === 'open' && this.order()?.sent_at === null,
  );
  protected readonly createForm = this.builder.group({
    service_type: this.builder.control<ServiceType>('dine_in', [
      Validators.required,
      Validators.pattern(/^(dine_in|takeout|delivery)$/),
    ]),
    table_number: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)]],
    delivery_address: ['', Validators.maxLength(255)],
    delivery_fee: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,2})?$/),
        Validators.min(0),
        Validators.max(99999999.99),
      ],
    ],
  });
  protected readonly itemForm = this.builder.group({
    menu_item_id: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
    quantity: this.builder.control<string | number | null>(1, [
      Validators.required,
      Validators.pattern(/^[1-9]\d*$/),
      Validators.min(1),
      Validators.max(2147483647),
    ]),
    modifiers: ['', textBytes],
    kitchen_notes: ['', textBytes],
  });
  @ViewChild('creator', { static: true }) protected creator!: DialogComponent;
  @ViewChild('itemEditor', { static: true }) protected itemEditor!: DialogComponent;
  @ViewChild('confirmation', { static: true }) protected confirmation!: DialogComponent;
  ngOnInit(): void {
    this.document.addEventListener('visibilitychange', this.visibility);
    this.updateService();
    void this.loadPage(1);
    void this.loadCatalog();
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopTimer();
    this.document.removeEventListener('visibilitychange', this.visibility);
  }
  private stopTimer(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
  private active(): boolean {
    return !this.destroyed && !this.denied && this.session.token === this.initialToken;
  }
  private schedule(): void {
    this.stopTimer();
    const order = this.order();
    if (
      !this.active() ||
      this.document.hidden ||
      (this.viewingId() !== null &&
        (this.pollState.error()?.status === 404 ||
          order?.status === 'closed' ||
          order?.status === 'cancelled'))
    )
      return;
    this.zone.runOutsideAngular(() => {
      this.timer = setTimeout(() => this.zone.run(() => void this.poll()), 5000);
    });
  }
  private async poll(): Promise<void> {
    this.stopTimer();
    if (!this.active()) {
      if (!this.destroyed && this.session.token !== this.initialToken) {
        this.denied = true;
        this.order.set(null);
        this.orders.set([]);
      }
      return;
    }
    if (
      this.document.hidden ||
      (this.viewingId() !== null &&
        (this.pollState.error()?.status === 404 ||
          this.order()?.status === 'closed' ||
          this.order()?.status === 'cancelled'))
    )
      return;
    if (this.busy() || this.document.querySelector('dialog[open]')) {
      this.schedule();
      return;
    }
    const id = this.viewingId(),
      page = this.pagination().current_page;
    await this.request(this.pollState, async (token) => {
      if (id !== null) {
        const { data } = await this.api.getWaiterOrder(id);
        if (this.active() && this.session.token === token && this.viewingId() === id) {
          this.order.set(data.data);
          this.loadState.error.set(null);
        }
      } else {
        let { data } = await this.api.getWaiterOrders(page);
        if (!this.active() || this.viewingId() !== null) return;
        if (data.meta.current_page > data.meta.last_page) {
          const response = await this.api.getWaiterOrders(data.meta.last_page);
          data = response.data;
        }
        if (
          this.active() &&
          this.session.token === token &&
          this.viewingId() === null &&
          this.pagination().current_page === page
        ) {
          this.orders.set(data.data);
          this.pagination.set(data.meta);
          this.loadState.error.set(null);
        }
      }
    });
  }
  protected async loadPage(page: number): Promise<void> {
    if (this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    await this.request(this.loadState, async (token) => {
      let response = await this.api.getWaiterOrders(page);
      if (response.data.meta.current_page > response.data.meta.last_page)
        response = await this.api.getWaiterOrders(response.data.meta.last_page);
      if (!this.active() || this.session.token !== token) return;
      this.orders.set(response.data.data);
      this.pagination.set(response.data.meta);
    });
  }
  protected async show(id: number): Promise<void> {
    if (this.busy()) return;
    this.showOrders.set(false);
    this.viewingId.set(id);
    this.order.set(null);
    await this.request(this.loadState, async (token) => {
      const { data } = await this.api.getWaiterOrder(id);
      if (this.active() && this.session.token === token) this.order.set(data.data);
    });
  }
  protected async back(): Promise<void> {
    if (this.busy()) return;
    this.showOrders.set(true);
    this.viewingId.set(null);
    this.order.set(null);
    this.notice.set('');
    await this.loadPage(this.pagination().current_page);
  }
  protected async refresh(): Promise<void> {
    const id = this.viewingId();
    if (id !== null) await this.show(id);
    else await this.loadPage(this.pagination().current_page);
  }
  protected openCreate(): void {
    if (this.busy()) return;
    this.createForm.reset({ service_type: 'dine_in' });
    this.updateService();
    this.actionState.error.set(null);
    this.notice.set('');
    this.creator.open();
  }
  protected updateService(): void {
    const type = this.createForm.controls.service_type.value;
    if (type === 'dine_in') this.createForm.controls.table_number.enable();
    else this.createForm.controls.table_number.disable();
    for (const key of ['delivery_address', 'delivery_fee'] as const) {
      if (type === 'delivery') this.createForm.controls[key].enable();
      else this.createForm.controls[key].disable();
    }
  }
  protected async create(): Promise<void> {
    if (this.busy()) return;
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }
    const value = this.createForm.getRawValue();
    const payload: CreateWaiterOrder = {
      service_type: value.service_type,
      ...(value.service_type === 'dine_in' ? { table_number: value.table_number.trim() } : {}),
      ...(value.service_type === 'delivery'
        ? {
            delivery_address: value.delivery_address.trim() || null,
            delivery_fee: value.delivery_fee,
          }
        : {}),
    };
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.createWaiterOrder(payload);
      if (this.session.token !== token) return;
      this.creator.close();
      this.showOrders.set(false);
      this.order.set(data.data);
      this.viewingId.set(data.data.id);
      this.notice.set(this.text.created);
    });
  }
  protected async openItem(item?: WaiterOrderItem): Promise<void> {
    if (this.busy() || !this.draft() || item?.cancelled) return;
    this.targetItem.set(item ?? null);
    this.ready.set(false);
    this.actionState.error.set(null);
    this.itemEditor.open();
    await this.request(this.actionState, async (token) => {
      const menu: MenuItem[] = [];
      let page = 1,
        last = 1;
      do {
        const { data } = await this.api.getWaiterMenu(page);
        menu.push(...data.data);
        last = data.meta.last_page;
        page++;
      } while (page <= last);
      if (this.session.token !== token) return;
      this.menu.set(menu);
      this.itemForm.reset({
        menu_item_id: item ? String(item.menu_item_id) : '',
        quantity: String(item?.quantity ?? 1),
        modifiers: item?.modifiers ?? '',
        kitchen_notes: item?.kitchen_notes ?? '',
      });
      if (item) this.itemForm.controls.menu_item_id.disable();
      else this.itemForm.controls.menu_item_id.enable();
      this.ready.set(true);
    });
  }
  protected async saveItem(): Promise<void> {
    const order = this.order();
    if (this.busy() || !this.ready() || !order || !this.draft()) return;
    const item = this.targetItem();
    if (
      !item &&
      !this.menu().some((row) => row.id === Number(this.itemForm.controls.menu_item_id.value))
    )
      this.itemForm.controls.menu_item_id.setErrors({ unavailable: true });
    if (this.itemForm.invalid) {
      this.itemForm.markAllAsTouched();
      return;
    }
    const value = this.itemForm.getRawValue();
    const fields = {
      quantity: Number(value.quantity),
      modifiers: value.modifiers.trim() || null,
      kitchen_notes: value.kitchen_notes.trim() || null,
    };
    await this.request(this.actionState, async (token) => {
      const { data } = item
        ? await this.api.updateWaiterOrderItem(order.id, item.id, fields)
        : await this.api.addWaiterOrderItem(order.id, {
            ...fields,
            menu_item_id: Number(value.menu_item_id),
          });
      if (this.session.token !== token) return;
      this.order.set(data.data);
      this.itemEditor.close();
      this.notice.set(this.text.updated);
    });
  }
  protected prepare(item?: WaiterOrderItem): void {
    if (this.busy() || !this.draft() || item?.cancelled) return;
    if (!item && !this.order()?.items.some((row) => !row.cancelled)) return;
    this.removing.set(!!item);
    this.targetItem.set(item ?? null);
    this.actionState.error.set(null);
    this.confirmation.open();
  }
  protected async confirm(): Promise<void> {
    const order = this.order();
    if (this.busy() || !order || !this.draft()) return;
    const item = this.targetItem();
    let removed = false;
    await this.request(this.actionState, async (token) => {
      if (this.removing() && item) {
        await this.api.removeWaiterOrderItem(order.id, item.id);
        if (this.session.token !== token) return;
        removed = true;
        this.order.set(null);
        this.notice.set(this.text.removed);
      } else {
        const { data } = await this.api.confirmWaiterOrder(order.id);
        if (this.session.token !== token) return;
        this.order.set(data.data);
        this.notice.set(this.text.confirmed);
      }
      this.confirmation.close();
    });
    if (removed) await this.show(order.id);
  }
  protected async loadCatalog(): Promise<void> {
    if (this.catalogState.busy() || !this.active()) return;
    await this.request(this.catalogState, async (token) => {
      const rows: MenuItem[] = [];
      let page = 1,
        last = 1;
      do {
        const { data } = await this.api.getWaiterMenu(page++);
        if (!this.active() || this.session.token !== token) return;
        rows.push(...data.data);
        last = data.meta.last_page;
      } while (page <= last);
      this.catalog.set(rows);
    });
  }
  protected async addProduct(product: MenuItem): Promise<void> {
    if (
      this.busy() ||
      !this.active() ||
      !this.catalog().some((item) => item.id === product.id && item.active !== false)
    )
      return;
    const order = this.order();
    if (!order) {
      this.openCreate();
      return;
    }
    if (!this.draft()) return;
    const existing = order.items.find(
      (item) =>
        item.menu_item_id === product.id &&
        !item.cancelled &&
        !item.modifiers &&
        !item.kitchen_notes,
    );
    if (existing) {
      await this.changeQuantity(existing, 1);
      return;
    }
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.addWaiterOrderItem(order.id, {
        menu_item_id: product.id,
        quantity: 1,
        modifiers: null,
        kitchen_notes: null,
      });
      if (this.active() && this.session.token === token && this.order()?.id === order.id) {
        this.order.set(data.data);
        this.notice.set('');
      }
    });
  }
  protected async changeQuantity(item: WaiterOrderItem, delta: number): Promise<void> {
    const order = this.order();
    if (
      this.busy() ||
      !this.active() ||
      !order ||
      !this.draft() ||
      item.cancelled ||
      !order.items.some((row) => row.id === item.id && row.quantity === item.quantity)
    )
      return;
    const quantity = item.quantity + delta;
    if (quantity < 1) {
      this.prepare(item);
      return;
    }
    if (!Number.isSafeInteger(quantity) || quantity > 2147483647) return;
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.updateWaiterOrderItem(order.id, item.id, {
        quantity,
        modifiers: item.modifiers,
        kitchen_notes: item.kitchen_notes,
      });
      if (this.active() && this.session.token === token && this.order()?.id === order.id)
        this.order.set(data.data);
    });
  }
  protected hasItems(): boolean {
    return this.order()?.items.some((row) => !row.cancelled) ?? false;
  }
  protected selectedMenu(): MenuItem | undefined {
    return this.menu().find((row) => row.id === Number(this.itemForm.controls.menu_item_id.value));
  }
  private async request(
    state: ApiFormState,
    work: (token: string | null) => Promise<void>,
  ): Promise<void> {
    if (!this.active()) return;
    this.stopTimer();
    if (state !== this.pollState) this.pollState.error.set(null);
    const token = this.session.token;
    await state.run(() => work(token));
    if (this.destroyed) return;
    if (
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.denied = true;
      this.stopTimer();
      this.order.set(null);
      this.orders.set([]);
      this.session.clear();
      await this.router.navigate(['/login']);
      return;
    }
    if (this.session.token !== token) {
      this.denied = true;
      this.order.set(null);
      this.orders.set([]);
      return;
    }
    this.schedule();
  }
}
