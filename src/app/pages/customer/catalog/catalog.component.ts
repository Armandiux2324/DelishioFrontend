import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import {
  deliveryPlatforms,
  validDeliveryUrl,
} from '../../../services/external-platform-sale.models';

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
import { NonNullableFormBuilder, Validators, AbstractControl } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  CustomerCartItem,
  CustomerMenuItem,
  CustomerPromotion,
  CustomerRestaurant,
} from '../../../services/customer.models';
import {
  CustomerOrderAttempt,
  CustomerOrderAttemptService,
} from '../../../services/customer-order-attempt.service';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { customerCopy } from '../customer-copy';
const textBytes = (control: AbstractControl) =>
  new TextEncoder().encode(control.value).length > 65535 ? { bytes: true } : null;
interface FeaturedDish {
  id: number;
  restaurantId: number;
  restaurant: string;
  name: string;
  price: string | number;
  currency: string;
  image: string | null;
}
const weekdayIndex: Record<string, number> = {
  dom: 0,
  lun: 1,
  mar: 2,
  mie: 3,
  mié: 3,
  jue: 4,
  vie: 5,
  sab: 6,
  sáb: 6,
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

@Component({
  selector: 'app-customer-catalog',
  standalone: false,
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss',
})
export class CatalogComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly attempts = inject(CustomerOrderAttemptService);
  private readonly builder = inject(NonNullableFormBuilder);
  private destroyed = false;
  protected readonly heroImages = [
    '/images/customer-hero.png',
    '/images/chiskei.png', // pizza / pasta
    '/images/pasta.png', // tacos / carnes
    '/images/sushi.png', // sushi
    '/images/tacos.png', // postres
  ];
  protected readonly heroIndex = signal(0);
  private heroTimer?: ReturnType<typeof setInterval>;
  private readonly names = new Map<number, string>();
  private readonly categories = new Map<number, string>();
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = customerCopy[this.locale];
  protected readonly state = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly restaurants = signal<CustomerRestaurant[]>([]);
  protected readonly restaurant = signal<CustomerRestaurant | null>(null);
  protected readonly menu = signal<CustomerMenuItem[]>([]);
  protected readonly promotions = signal<CustomerPromotion[]>([]);
  protected readonly tab = signal<'menu' | 'promotions' | 'delivery'>('menu');
  protected readonly cart = signal<CustomerCartItem[]>([]);
  protected readonly attempt = signal<CustomerOrderAttempt | null>(null);
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly selected = signal<CustomerMenuItem | null>(null);
  private editing: number | null = null;
  protected readonly restaurantFilters = this.builder.group({
    q: ['', Validators.maxLength(100)],
    membership: ['all'],
    benefit: ['all'],
  });
  protected readonly menuFilters = this.builder.group({
    q: ['', Validators.maxLength(100)],
    category_id: [0],
  });
  protected readonly categoryOptions = signal<{ id: number; name: string }[]>([]);
  protected readonly greeting = this.session.user?.name.split(' ')[0] ?? '';
  protected filterRestaurants(field: 'membership' | 'benefit', value: string): void {
    if (this.busy()) return;
    this.restaurantFilters.controls[field].setValue(value);
    void this.load(1);
  }
  protected cartCount(): number {
    return this.cart().reduce((sum, line) => sum + line.quantity, 0);
  }
  protected filterMenu(category: number): void {
    this.menuFilters.controls.category_id.setValue(category);
    void this.load(1);
  }
  protected readonly restaurantId = Number(this.route.snapshot.paramMap.get('restaurantId') ?? 0);
  protected readonly featured = signal<FeaturedDish[]>([]);
  private featuredLoaded = false;
  private async loadFeatured(rows: CustomerRestaurant[]): Promise<void> {
    if (this.featuredLoaded || this.restaurantId || !rows.length) return;
    this.featuredLoaded = true;
    const token = this.session.token;
    const results = await Promise.allSettled(
      rows.slice(0, 4).map(async (row) => {
        const { data } = await this.api.getCustomerMenu(row.id, 1);
        const items = [
          ...data.data.filter((entry) => entry.image_url),
          ...data.data.filter((entry) => !entry.image_url),
        ].slice(0, 2);
        return items.map(
          (item) =>
            ({
              id: item.id,
              restaurantId: row.id,
              restaurant: row.name,
              name: item.name,
              price: item.sale_price,
              currency: row.currency,
              image: item.image_url ?? null,
            }) as FeaturedDish,
        );
      }),
    );
    if (this.destroyed || this.session.token !== token) return;
    this.featured.set(
      results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])).slice(0, 8),
    );
  }
  protected readonly openNow = signal(false);
  protected readonly visibleRestaurants = computed(() =>
    this.openNow()
      ? this.restaurants().filter((row) => this.isOpenNow(row.schedule))
      : this.restaurants(),
  );
  protected readonly resultsLabel = computed(() => {
    const total = this.openNow() ? this.visibleRestaurants().length : this.pagination().total;
    const english = this.locale === 'en';
    return (
      total +
      ' ' +
      (english
        ? total === 1
          ? 'restaurant'
          : 'restaurants'
        : total === 1
          ? 'restaurante'
          : 'restaurantes')
    );
  });
  @ViewChild('directory') private directory?: ElementRef<HTMLElement>;
  protected scrollToRestaurants(): void {
    this.directory?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  protected toggleOpenNow(): void {
    this.openNow.update((value) => !value);
  }
  // Interpreta horarios como "Lun–Dom · 08:00–22:00" (hora local del dispositivo). Si no puede interpretarlo, no lo considera abierto.
  protected isOpenNow(schedule: string | null | undefined, now = new Date()): boolean {
    if (!schedule) return false;
    const match = schedule
      .toLowerCase()
      .match(
        /([a-záéíóú]{3})[a-záéíóú]*\s*(?:[–-]|a|to)\s*([a-záéíóú]{3})[a-záéíóú]*[^0-9]*(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/,
      );
    if (!match) return false;
    const from = weekdayIndex[match[1]],
      to = weekdayIndex[match[2]];
    if (from === undefined || to === undefined) return false;
    const minutes = now.getHours() * 60 + now.getMinutes();
    if (
      Number(match[3]) > 23 ||
      Number(match[5]) > 23 ||
      Number(match[4]) > 59 ||
      Number(match[6]) > 59
    )
      return false;
    const start = Number(match[3]) * 60 + Number(match[4]),
      end = Number(match[5]) * 60 + Number(match[6]);
    const day = start > end && minutes < end ? (now.getDay() + 6) % 7 : now.getDay();
    const inDays = from <= to ? day >= from && day <= to : day >= from || day <= to;
    const inHours =
      start <= end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
    return inDays && inHours;
  }
  constructor() {
    // Búsqueda reactiva por nombre (solo en la lista de restaurantes)
    this.restaurantFilters.controls.q.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => {
        if (!this.restaurantId) void this.load(1);
      });
  }

  protected readonly form = this.builder.group({
    quantity: this.builder.control<string | number | null>(1, [
      Validators.required,
      Validators.pattern(/^[1-9]\d*$/),
      Validators.min(1),
      Validators.max(2147483647),
    ]),
    modifiers: ['', textBytes],
    kitchen_notes: ['', textBytes],
  });
  @ViewChild('cartSection') private cartSection?: ElementRef<HTMLElement>;
  @ViewChild('itemDialog', { static: true }) protected itemDialog!: DialogComponent;
  ngOnInit(): void {
    const user = this.session.user?.id;
    if (user && this.restaurantId) {
      const attempt = this.attempts.read(user, this.restaurantId);
      this.attempt.set(attempt);
      if (attempt) this.cart.set(attempt.payload.items);
    }
    // shortcut: el timer no se reinicia al hacer clic en un punto, mejorar si se siente brusco.
    if (!this.restaurantId && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.heroTimer = setInterval(
        () => this.heroIndex.update((i) => (i + 1) % this.heroImages.length),
        5000,
      );
    }
    void this.load(1);
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    clearInterval(this.heroTimer);
  }
  protected viewCart(): void {
    this.cartSection?.nativeElement.scrollIntoView({ block: 'start' });
    this.cartSection?.nativeElement.focus({ preventScroll: true });
  }
  protected busy() {
    return this.state.busy() || this.actionState.busy();
  }
  protected promotionItems(ids: number[]): string {
    return ids.map((id) => this.names.get(id) ?? this.text.checkConditions).join(', ');
  }
  protected promotionCategories(ids: number[]): string {
    return ids.map((id) => this.categories.get(id) ?? this.text.checkConditions).join(', ');
  }
  protected name(id: number) {
    return this.names.get(id) ?? '#' + id;
  }
  protected async load(page: number): Promise<void> {
    if (
      this.busy() ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      this.restaurantFilters.invalid ||
      this.menuFilters.invalid
    )
      return;
    await this.run(this.state, async (current) => {
      if (!this.restaurantId) {
        const filters = Object.fromEntries(
          Object.entries(this.restaurantFilters.getRawValue()).filter(([key, value]) =>
            key === 'q' ? !!value.trim() : value !== 'all',
          ),
        );
        const { data } = Object.keys(filters).length
          ? await this.api.getCustomerRestaurants(page, filters)
          : await this.api.getCustomerRestaurants(page);
        if (current()) {
          this.restaurants.set(data.data);
          this.pagination.set(data.meta);
          void this.loadFeatured(data.data);
        }
        return;
      }
      if (!this.restaurant()) {
        const { data } = await this.api.getCustomerRestaurant(this.restaurantId);
        if (!current()) return;
        this.restaurant.set(data.data);
      }
      if (this.tab() === 'delivery') return;
      if (this.tab() === 'menu') {
        const filters = Object.fromEntries(
          Object.entries(this.menuFilters.getRawValue()).filter(([, value]) => !!value),
        );
        const { data } = Object.keys(filters).length
          ? await this.api.getCustomerMenu(this.restaurantId, page, filters)
          : await this.api.getCustomerMenu(this.restaurantId, page);
        if (current()) {
          this.menu.set(data.data);
          this.categoryOptions.set(
            data.categories ??
              Array.from(
                new Map(
                  data.data
                    .filter((item) => item.category)
                    .map((item) => [
                      item.category!.id,
                      { id: item.category!.id, name: item.category!.name },
                    ]),
                ).values(),
              ),
          );
          for (const item of data.data) {
            this.names.set(item.id, item.name);
            if (item.category) this.categories.set(item.category.id, item.category.name);
          }
          this.pagination.set(data.meta);
        }
      } else {
        const { data } = await this.api.getCustomerPromotions(this.restaurantId, page);
        if (current()) {
          this.promotions.set(data.data);
          this.pagination.set(data.meta);
          const items = new Set(data.data.flatMap((p) => p.menu_item_ids));
          const categories = new Set(data.data.flatMap((p) => p.category_ids));
          let menuPage = 1,
            last = 1;
          while (
            menuPage <= last &&
            ([...items].some((id) => !this.names.has(id)) ||
              [...categories].some((id) => !this.categories.has(id)))
          ) {
            const result = await this.api.getCustomerMenu(this.restaurantId, menuPage++);
            if (!current()) return;
            last = result.data.meta.last_page;
            for (const item of result.data.data) {
              this.names.set(item.id, item.name);
              if (item.category) this.categories.set(item.category.id, item.category.name);
            }
          }
        }
      }
    });
  }
  protected deliveryLinks() {
    const restaurant = this.restaurant();
    return deliveryPlatforms.flatMap((platform) => {
      const href = restaurant?.[platform.field];
      return href && validDeliveryUrl(href, platform.field) ? [{ name: platform.name, href }] : [];
    });
  }
  protected async selectTab(tab: 'menu' | 'promotions' | 'delivery'): Promise<void> {
    if (this.busy() || this.tab() === tab) return;
    this.tab.set(tab);
    this.menu.set([]);
    this.promotions.set([]);
    if (tab !== 'delivery') await this.load(1);
  }
  protected openItem(item: CustomerMenuItem, index: number | null = null): void {
    if (this.busy() || this.attempt() || (index === null && this.cart().length >= 100)) return;
    this.selected.set(item);
    this.editing = index;
    const line = index === null ? null : this.cart()[index];
    this.form.reset({
      quantity: String(line?.quantity ?? 1),
      modifiers: line?.modifiers ?? '',
      kitchen_notes: line?.kitchen_notes ?? '',
    });
    this.itemDialog.open();
  }
  protected edit(index: number): void {
    const line = this.cart()[index];
    if (!line) return;
    const item =
      this.menu().find((item) => item.id === line.menu_item_id) ??
      ({ id: line.menu_item_id, name: this.name(line.menu_item_id) } as CustomerMenuItem);
    this.openItem(item, index);
  }
  protected saveItem(): void {
    const selected = this.selected();
    if (this.busy() || this.attempt() || !selected) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const line = {
      menu_item_id: selected.id,
      quantity: Number(value.quantity),
      modifiers: value.modifiers.trim() || null,
      kitchen_notes: value.kitchen_notes.trim() || null,
    };
    if (this.editing === null) {
      if (this.cart().length >= 100) return;
      this.cart.update((rows) => [...rows, line]);
    } else
      this.cart.update((rows) => rows.map((row, index) => (index === this.editing ? line : row)));
    this.itemDialog.close();
  }
  protected remove(index: number): void {
    if (this.busy() || this.attempt()) return;
    this.cart.update((rows) => rows.filter((_, i) => i !== index));
  }
  protected async create(): Promise<void> {
    const user = this.session.user?.id;
    if (this.busy() || !user || !this.restaurant() || !this.cart().length) return;
    let attempt = this.attempt();
    if (!attempt) {
      attempt = this.attempts.save(user, this.restaurantId, {
        service_type: 'takeout',
        items: this.cart(),
      });
      this.attempt.set(attempt);
    }
    const request = attempt;
    await this.run(this.actionState, async (current) => {
      const { data } = await this.api.createCustomerOrder(
        this.restaurantId,
        request.payload,
        request.key,
      );
      if (!current()) return;
      this.attempts.clear(user, this.restaurantId);
      this.attempt.set(null);
      this.cart.set([]);
      await this.router.navigate(['/cliente/orders', data.data.id]);
    });
    if (this.actionState.error()?.status === 422) {
      this.attempts.clear(user, this.restaurantId);
      this.attempt.set(null);
    }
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
      await this.router.navigate(['/login']);
    }
  }
}