import {deliveryPlatforms, validDeliveryUrl} from '../../../services/external-platform-sale.models';
import { Component, ElementRef, inject, OnInit, OnDestroy, signal, computed, ViewChild } from '@angular/core';
import { NonNullableFormBuilder, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { Restaurant } from '../../../services/restaurant.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { restaurantCopy } from './restaurant-copy';

type RestaurantAction = 'activate' | 'suspend' | 'delete';
type StatusFilter = 'all' | 'active' | 'suspended';

const matchingAdminPasswords: ValidatorFn = form => {
  const confirmation = form.get('admin_password_confirmation')?.value;
  return confirmation && confirmation !== form.get('admin_password')?.value
    ? { passwordMismatch: true } : null;
};

@Component({
  selector: 'app-restaurants',
  standalone: false,
  templateUrl: './restaurants.component.html',
  styleUrl: './restaurants.component.scss',
})
export class RestaurantsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly builder = inject(NonNullableFormBuilder);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = restaurantCopy[this.locale];
  // ---- NUEVO: textos de la interfaz (no dependen de restaurant-copy.ts) ----
  protected readonly ui = this.locale === 'en' ? {
    kicker: 'Restaurant administration', heading: 'Your platform at a glance',
    headingSub: 'Manage access and data for registered restaurants.',
    kpiTotal: 'Registered restaurants', kpiTotalHint: 'In the directory',
    kpiActive: 'Active restaurants', kpiActiveHint: 'Account status',
    kpiSuspended: 'Suspended restaurants', kpiSuspendedHint: 'Need review',
    kpiStripe: 'Stripe connected', kpiStripeHint: 'Account identified',
    directory: 'Restaurant directory', directorySub: 'Name, contact, schedule, currency and payment connection.',
    search: 'Search by name, address or phone', all: 'All', active: 'Active', suspended: 'Suspended',
    colRestaurant: 'Restaurant and contact', colSchedule: 'Schedule', colCurrency: 'Currency',
    colStatus: 'Status', colStripe: 'Stripe', colCreated: 'Registered', colActions: 'Actions',
    showing: 'Showing', of: 'of', restaurants: 'restaurants', dataTitle: 'Restaurant data',
    previous: 'Previous', next: 'Next', empty: 'No restaurants match your search.',
  } : {
    kicker: 'Administración de restaurantes', heading: 'Tu plataforma, de un vistazo',
    headingSub: 'Gestiona accesos y datos de los restaurantes registrados.',
    kpiTotal: 'Restaurantes registrados', kpiTotalHint: 'En el directorio',
    kpiActive: 'Restaurantes activos', kpiActiveHint: 'Estado de la cuenta',
    kpiSuspended: 'Restaurantes suspendidos', kpiSuspendedHint: 'Requieren revisión',
    kpiStripe: 'Con Stripe conectado', kpiStripeHint: 'Cuenta identificada',
    directory: 'Directorio de restaurantes', directorySub: 'Nombre, contacto, horario, moneda y conexión de pagos.',
    search: 'Buscar por nombre, dirección o teléfono', all: 'Todos', active: 'Activo', suspended: 'Suspendido',
    colRestaurant: 'Restaurante y contacto', colSchedule: 'Horario', colCurrency: 'Moneda',
    colStatus: 'Estado', colStripe: 'Stripe', colCreated: 'Registro', colActions: 'Acciones',
    showing: 'Mostrando', of: 'de', restaurants: 'restaurantes', dataTitle: 'Datos del restaurante',
    previous: 'Anterior', next: 'Siguiente', empty: 'Ningún restaurante coincide con la búsqueda.',
  };
  // ---- FIN NUEVO ----
  protected readonly listState = new ApiFormState(() => this.locale);
  protected readonly detailState = new ApiFormState(() => this.locale);
  protected readonly formState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly busy = computed(() => this.listState.busy() || this.detailState.busy() || this.formState.busy() || this.actionState.busy());
  protected readonly restaurants = signal<Restaurant[]>([]);
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly selected = signal<Restaurant | null>(null);
  protected readonly editing = signal(false);
  protected readonly editorOpen = signal(false);
  protected readonly action = signal<RestaurantAction>('suspend');
  protected readonly notice = signal('');
  protected readonly secretVisible = signal<Record<string, boolean>>({});

  // ---- NUEVO: búsqueda, filtro y KPIs (sobre la página cargada) ----
  protected readonly query = signal('');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const status = this.statusFilter();
    return this.restaurants().filter(r =>
      (status === 'all' || r.status === status) &&
      (!q || [r.name, r.address, r.phone].some(v => (v ?? '').toLowerCase().includes(q))));
  });
  protected readonly activeCount = computed(() => this.restaurants().filter(r => r.status === 'active').length);
  protected readonly suspendedCount = computed(() => this.restaurants().filter(r => r.status === 'suspended').length);
  protected readonly stripeCount = computed(() => this.restaurants().filter(r => !!r.stripe_account_id).length);

  private pageSize = 0;
  protected readonly range = computed(() => {
    const n = this.restaurants().length;
    const start = n ? (this.pagination().current_page - 1) * this.pageSize + 1 : 0;
    return { start, end: n ? start + n - 1 : 0 };
  });

  protected maskStripe(id: string): string {
    return id.length > 4 ? 'acct_••••' + id.slice(-4) : id;
  }

  protected rowAction(restaurant: Restaurant, action: RestaurantAction): void {
    if (this.busy()) return;
    this.selected.set(restaurant);
    this.prepareAction(action);
  }
  // ---- FIN NUEVO ----

  protected toggleSecret(field: string): void {
    this.secretVisible.update(visible => ({ ...visible, [field]: !visible[field] }));
  }
  protected readonly deliveryPlatforms = deliveryPlatforms;
  protected readonly form = this.builder.group({
    ubereats_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'ubereats_url') ? null : {deliveryUrl:true}]],
    didi_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'didi_url') ? null : {deliveryUrl:true}]],
    rappi_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'rappi_url') ? null : {deliveryUrl:true}]],
    doordash_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'doordash_url') ? null : {deliveryUrl:true}]],
    name: ['', [Validators.required, Validators.maxLength(255)]],
    address: ['', [Validators.required, Validators.maxLength(255)]],
    phone: ['', [Validators.required, Validators.maxLength(20)]],
    admin_name: ['', [Validators.required, Validators.maxLength(255)]],
    admin_email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    admin_password: ['', [Validators.required, Validators.minLength(8)]],
    admin_password_confirmation: ['', Validators.required],
  }, { validators: matchingAdminPasswords });
  protected readonly logoFile = signal<File|null>(null);
  protected readonly logoPreview = signal('');
  protected readonly logoError = signal('');
  @ViewChild('logoInput') private logoInput?:ElementRef<HTMLInputElement>;
  ngOnDestroy():void {this.clearLogo();}
  protected chooseLogo(event:Event):void {
    const file=(event.target as HTMLInputElement).files?.[0];this.clearLogo();if(!file)return;
    if(!['image/png','image/jpeg'].includes(file.type)||!/\.(png|jpe?g)$/i.test(file.name)||file.size>2*1024*1024){this.logoError.set(this.text.logoInvalid);return;}
    this.logoFile.set(file);this.logoPreview.set(URL.createObjectURL(file));
  }
  protected clearLogo():void {if(this.logoPreview())URL.revokeObjectURL(this.logoPreview());this.logoFile.set(null);this.logoPreview.set('');this.logoError.set('');if(this.logoInput)this.logoInput.nativeElement.value='';}
  @ViewChild('details', { static: true }) protected details!: DialogComponent;
  @ViewChild('editor', { static: true }) protected editor!: DialogComponent;
  @ViewChild('confirmation', { static: true }) protected confirmation!: DialogComponent;
  @ViewChild('newRestaurant', { static: true }) private newRestaurant!: ElementRef<HTMLButtonElement>;

  ngOnInit(): void {
    void this.initialize();
  }

  private async initialize():Promise<void> {
    await this.loadPage(1);
    const id=Number(this.route.snapshot.queryParamMap.get('stripe_restaurant'));
    if(!Number.isSafeInteger(id)||id<1)return;
    let target:Restaurant|undefined;
    await this.run(this.listState,async token=>{const {data}=await this.api.getRestaurant(id);if(this.session.token===token)target=data.data;});
    if(target)this.openEditor(target);
  }
  protected async loadPage(page: number): Promise<void> {
    if (!Number.isSafeInteger(page) || page < 1 || this.busy()) return;
    await this.run(this.listState, async token => {
      let response = await this.api.getRestaurants(page);
      if (response.data.meta.current_page > response.data.meta.last_page) {
        response = await this.api.getRestaurants(response.data.meta.last_page);
      }
      if (this.session.token !== token) return;
      this.restaurants.set(response.data.data);
      this.pagination.set(response.data.meta);
      if (response.data.meta.current_page === 1 || response.data.meta.current_page < response.data.meta.last_page) {
        this.pageSize = response.data.data.length;
      }
    });
  }

  protected async showDetails(restaurant: Restaurant): Promise<void> {
    if (this.busy()) return;
    this.selected.set(null);
    this.details.open();
    await this.run(this.detailState, async token => {
      const { data } = await this.api.getRestaurant(restaurant.id);
      if (this.session.token === token) this.selected.set(data.data);
    });
  }

  protected openEditor(restaurant?: Restaurant): void {
    if (this.busy()) return;
    this.clearLogo();
    this.secretVisible.set({});
    this.editing.set(restaurant !== undefined);
    this.notice.set('');
    this.selected.set(restaurant ?? null);
    this.formState.error.set(null);
    this.formState.success.set('');
    this.form.reset({
      name: restaurant?.name ?? '', address: restaurant?.address ?? '', phone: restaurant?.phone ?? '',
      ubereats_url: restaurant?.ubereats_url ?? '',
      didi_url: restaurant?.didi_url ?? '',
      rappi_url: restaurant?.rappi_url ?? '',
      doordash_url: restaurant?.doordash_url ?? '',
      admin_name: '', admin_email: '', admin_password: '', admin_password_confirmation: '',
    });
    for (const name of ['admin_name', 'admin_email', 'admin_password', 'admin_password_confirmation'] as const) {
      if (restaurant) this.form.controls[name].disable();
      else this.form.controls[name].enable();
    }
    this.editorOpen.set(true);
    this.editor.open();
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    if (this.logoError()) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue();
    const restaurant = this.selected();
    let saved = false;
    await this.run(this.formState, async token => {
      try {
        const general = { name: value.name.trim(), address: value.address.trim(), phone: value.phone.trim(), ...Object.fromEntries(deliveryPlatforms.flatMap(({field})=>{const link=value[field].trim()||null;return link!==(restaurant?.[field]??null)?[[field,link]]:[];})) };
        const response = this.editing() && restaurant
          ? await this.api.updateRestaurant(restaurant.id, {
              ...general,
            }, this.logoFile() ?? undefined)
          : await this.api.createRestaurant({
              ...general, admin_name: value.admin_name.trim(), admin_email: value.admin_email.trim().toLowerCase(),
              admin_password: value.admin_password, admin_password_confirmation: value.admin_password_confirmation,
            });
        if (this.session.token !== token) return;
        this.selected.set(response.data.data);
        this.clearLogo();
        this.notice.set(this.editing() ? this.text.updated : this.text.created);
        this.editor.close();
        saved = true;
      } finally {
        this.clearPasswords();
      }
    });
    if (saved) await this.loadPage(this.pagination().current_page);
  }

  protected prepareAction(action: RestaurantAction): void {
    if (this.busy() || !this.selected()) return;
    this.action.set(action);
    this.notice.set('');
    this.actionState.error.set(null);
    this.confirmation.open();
  }

  protected async confirmAction(): Promise<void> {
    const restaurant = this.selected();
    if (!restaurant || this.busy()) return;
    const action = this.action();
    let completed = false;
    await this.run(this.actionState, async token => {
      if (action === 'delete') {
        await this.api.deleteRestaurant(restaurant.id);
        if (this.session.token !== token) return;
        this.selected.set(null);
        this.details.close();
        this.notice.set(this.text.deleted);
      } else {
        const { data } = action === 'activate'
          ? await this.api.activateRestaurant(restaurant.id)
          : await this.api.suspendRestaurant(restaurant.id);
        if (this.session.token !== token) return;
        this.selected.set(data.data);
        this.notice.set(action === 'activate' ? this.text.activated : this.text.suspendedNotice);
      }
      this.confirmation.close();
      completed = true;
    });
    if (completed) {
      await this.loadPage(this.pagination().current_page);
      if (action === 'delete' && this.session.token) this.newRestaurant.nativeElement.focus();
    }
  }

  protected actionTitle(): string {
    return { activate: this.text.activateQuestion, suspend: this.text.suspendQuestion, delete: this.text.deleteQuestion }[this.action()];
  }

  protected actionHint(): string {
    return { activate: this.text.activateHint, suspend: this.text.suspendHint, delete: this.text.deleteHint }[this.action()];
  }

  protected clearPasswords(): void {
    this.secretVisible.set({});
    this.form.controls.admin_password.reset();
    this.form.controls.admin_password_confirmation.reset();
  }

  protected createdAt(value: string | null): string {
    return value === null ? this.text.missing : new Intl.DateTimeFormat(this.locale, {
      dateStyle: 'medium', timeStyle: 'short',
    }).format(new Date(value));
  }

  private async run(state: ApiFormState, work: (token: string | null) => Promise<void>): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(token));
    if ([401, 403].includes(state.error()?.status ?? 0) && (this.session.token === token || this.session.token === null)) {
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }
}