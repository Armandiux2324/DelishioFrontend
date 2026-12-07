import {deliveryPlatforms, validDeliveryUrl} from '../../../services/external-platform-sale.models';
import { Component, computed, ElementRef, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { RestaurantSettingsValues } from '../../../services/restaurant-settings.models';
import { SessionService } from '../../../services/session.service';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { settingsCopy } from './settings-copy';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { restaurantTimezones } from './timezones';

const decimal = (places: number, min: number, max: number): ValidatorFn => control => {
  const value = control.value;
  if (value === '' || value === null) return null;
  const pattern = places === 0 ? /^\d+$/ : new RegExp('^\\d+(?:\\.\\d{1,' + places + '})?$');
  return pattern.test(String(value)) && Number(value) >= min && Number(value) <= max ? null : { decimal: { min, max, places } };
};
const httpUrl: ValidatorFn = control => {
  if (!control.value) return null;
  try { return ['http:', 'https:'].includes(new URL(control.value).protocol) ? null : { url: true }; }
  catch { return { url: true }; }
};
const descriptionBytes: ValidatorFn = control => new TextEncoder().encode(control.value).length <= 65535 ? null : { bytes: true };

@Component({
  selector: 'app-restaurant-settings', standalone: false,
  templateUrl: './settings.component.html', styleUrl: './settings.component.scss',
})
export class SettingsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly activeSection = signal(['return','refresh'].includes(inject(ActivatedRoute).snapshot.queryParamMap.get('stripe') ?? '') ? 'stripe' : 'general');
  private readonly builder = inject(NonNullableFormBuilder);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = settingsCopy[this.locale];
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly saveState = new ApiFormState(() => this.locale);
  protected readonly loaded = signal(false);
  protected readonly busy = computed(() => this.loadState.busy() || this.saveState.busy());
  private baseline: RestaurantSettingsValues | null = null;
  protected readonly logoPreview = signal('');
  protected readonly logoError = signal('');
  protected readonly logoFile = signal<File | null>(null);
  @ViewChild('logoInput') private logoInput?: ElementRef<HTMLInputElement>;
  @ViewChild('loyaltyConfirmation') protected loyaltyConfirmation!: DialogComponent;
  protected readonly numericFields: Record<string, {min:number;max:number;step:string}> = {
    loyalty_factor:{min:.0001,max:9999.9999,step:'0.0001'}, loyalty_redeem_value:{min:.0001,max:9999.9999,step:'0.0001'},
    discount_limit_per_shift:{min:0,max:999999.99,step:'.01'}, courtesy_percentage:{min:0,max:100,step:'.01'},
    courtesy_daily_limit:{min:0,max:4294967295,step:'1'}, overtime_weekly_hours:{min:0,max:168,step:'.01'}, overtime_multiplier:{min:1,max:99.99,step:'.01'},
  };
  protected deliveryLink(field:string):string|null { const platform=deliveryPlatforms.find(p=>p.field===field); if(!platform)return null;const value=this.form.controls[platform.field].value;return value&&validDeliveryUrl(value,platform.field)?value:null; }
  protected timezoneOptions(): string[] { return [...new Set([...restaurantTimezones, ...(this.baseline?.timezone ? [this.baseline.timezone] : [])])].sort(); }
  protected readonly hours = this.builder.group({opens_at:['',Validators.pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/)],closes_at:['',Validators.pattern(/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/)]}, {validators: control => Boolean(control.get('opens_at')?.value) === Boolean(control.get('closes_at')?.value) ? null : {pair:true}});
  protected readonly deliveryPlatforms = deliveryPlatforms;
  protected readonly form = this.builder.group({
    ubereats_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'ubereats_url') ? null : {deliveryUrl:true}]],
    didi_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'didi_url') ? null : {deliveryUrl:true}]],
    rappi_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'rappi_url') ? null : {deliveryUrl:true}]],
    doordash_url: ['', [(control: {value: unknown}) => validDeliveryUrl(control.value, 'doordash_url') ? null : {deliveryUrl:true}]],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)]],
    description: ['', descriptionBytes], address: ['', Validators.maxLength(255)],
    phone: ['', Validators.maxLength(20)], logo_url: ['', [httpUrl, Validators.maxLength(255)]],
    schedule: ['', Validators.maxLength(255)],
    currency: this.builder.control<'USD' | 'MXN'>('MXN', [Validators.required, Validators.pattern(/^(USD|MXN)$/)]),
    loyalty_enabled: false,
    loyalty_factor: this.builder.control<string | number | null>('', [Validators.required, decimal(4, 0.0001, 9999.9999)]),
    loyalty_redeem_value: this.builder.control<string | number | null>('', [Validators.required, decimal(4, 0.0001, 9999.9999)]),
    discount_limit_per_shift: this.builder.control<string | number | null>('', decimal(2, 0, 999999.99)),
    courtesy_percentage: this.builder.control<string | number | null>('', decimal(2, 0, 100)), courtesy_daily_limit: this.builder.control<string | number | null>(null, decimal(0, 0, 4294967295)),
    dual_pricing_enabled: false,
    dual_pricing_percentage: ['', [Validators.required, decimal(2, 0, 100)]],
    timezone: ['', [Validators.required, Validators.maxLength(64), (control: AbstractControl) =>
      control.value === this.baseline?.timezone || (restaurantTimezones as readonly string[]).includes(control.value) ? null : {timezone: true}]],
    overtime_weekly_hours: this.builder.control<string | number | null>('', [Validators.required, decimal(2, 0, 168)]),
    overtime_multiplier: this.builder.control<string | number | null>('', [Validators.required, decimal(2, 1, 99.99)]),
  }, {validators: control => {
    if (!control.get('loyalty_enabled')?.value) return null;
    const factor = this.pointUnits(control.get('loyalty_factor')?.value), redemption = this.pointUnits(control.get('loyalty_redeem_value')?.value);
    return factor !== null && redemption !== null && factor >= redemption ? {loyaltyRatio:true} : null;
  }});
  protected readonly groups = [
    { title: 'general', hint: 'generalHint', fields: ['name', 'description', 'address', 'phone', 'logo_url', 'schedule'] },
    { title: 'financial', hint: 'financialHint', fields: ['currency', 'discount_limit_per_shift', 'courtesy_percentage', 'courtesy_daily_limit'] },
    { title: 'loyalty', hint: 'loyaltyHint', fields: ['loyalty_enabled', 'loyalty_factor', 'loyalty_redeem_value'] },
    { title: 'dual', hint: 'dualHint', fields: ['dual_pricing_enabled', 'dual_pricing_percentage'] },
    { title: 'delivery', hint: 'deliveryHint', fields: ['ubereats_url', 'didi_url', 'rappi_url', 'doordash_url'] },
    { title: 'payroll', hint: 'payrollHint', fields: ['timezone', 'overtime_weekly_hours', 'overtime_multiplier'] },
  ] as const;

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    if (this.busy()) return;
    await this.request(this.loadState, async token => {
      const { data } = await this.api.getRestaurantSettings();
      if (this.session.token !== token) return;
      this.populate(data.data);
      this.loaded.set(true);
    });
  }

  protected updateToggles(): void {
    for (const [flag, fields] of [
      ['loyalty_enabled', ['loyalty_factor', 'loyalty_redeem_value']],
      ['dual_pricing_enabled', ['dual_pricing_percentage']],
    ] as const) {
      for (const field of fields) {
        if (this.form.controls[flag].value) this.form.controls[field].enable();
        else this.form.controls[field].disable();
      }
    }
  }

  protected reset(): void {
    if (!this.baseline || this.busy()) return;
    this.populate(this.baseline);
    this.clearLogo();
    this.saveState.error.set(null);
    this.saveState.success.set('');
  }

  protected async save(confirmed = false): Promise<void> {
    if (!this.loaded() || this.busy()) return;
    if (this.form.invalid || this.hours.invalid || this.logoError()) { this.form.markAllAsTouched(); this.hours.markAllAsTouched(); return; }
    const raw = this.form.getRawValue();
    const payload: Record<string, unknown> = {};
    for (const key of Object.keys(raw) as (keyof typeof raw)[]) {
      if (this.form.controls[key].disabled) continue;
      const value = raw[key];
      const normalized = typeof value === 'boolean' ? value : String(value ?? '').trim() || null;
      const original = this.baseline![key];
      if (String(normalized ?? '') !== String(original ?? '')) {
        payload[key] = key === 'courtesy_daily_limit' && normalized !== null ? Number(normalized) : normalized;
      }
    }
    if (this.hours.dirty) { const h = this.hours.getRawValue(); payload['schedule'] = h.opens_at ? h.opens_at+' - '+h.closes_at : null; }
    if (!Object.keys(payload).length && !this.logoFile()) return;
    if (!confirmed && payload['loyalty_redeem_value'] !== undefined && this.baseline?.loyalty_redeem_value !== null) { this.loyaltyConfirmation.open(); return; }
    this.loyaltyConfirmation.close();
    await this.request(this.saveState, async token => {
      const { data } = await (this.logoFile() ? this.api.updateRestaurantSettings(payload, this.logoFile()!) : this.api.updateRestaurantSettings(payload));
      if (this.session.token !== token) return;
      this.populate(data.data);
      this.clearLogo();
      const user = this.session.user;
      if (token && user?.employee) {
        this.session.start({ access_token: token, user: { ...user, employee: {
          ...user.employee, restaurant: { ...user.employee.restaurant, name: data.data.name },
        } } });
      }
      this.saveState.success.set(this.text.saved);
    });
  }

  private populate(data: RestaurantSettingsValues): void {
    this.baseline = { ...data };
    const values = Object.fromEntries(Object.keys(this.form.controls).map(key => {
      const value = data[key as keyof RestaurantSettingsValues];
      return [key, key === 'courtesy_daily_limit' ? value ?? null : typeof value === 'boolean' ? value : String(value ?? '')];
    }));
    this.form.reset(values);
    const match = /([0-2]\d:[0-5]\d)\s*[-–]\s*([0-2]\d:[0-5]\d)/.exec(data.schedule ?? '');
    this.hours.reset({opens_at:match?.[1]??'',closes_at:match?.[2]??''});
    this.updateToggles();
  }

  ngOnDestroy():void { this.clearLogo(); }
  protected chooseLogo(event: Event):void {
    const file = (event.target as HTMLInputElement).files?.[0]; this.clearLogo(); if (!file) return;
    if (!['image/png','image/jpeg'].includes(file.type) || !/\.(png|jpe?g)$/i.test(file.name) || file.size > 2*1024*1024) { this.logoError.set(this.text.logoInvalid); return; }
    this.logoFile.set(file); this.logoPreview.set(URL.createObjectURL(file));
  }
  private clearLogo():void { if(this.logoPreview())URL.revokeObjectURL(this.logoPreview()); this.logoPreview.set(''); this.logoFile.set(null); this.logoError.set(''); if(this.logoInput)this.logoInput.nativeElement.value=''; }
  private pointUnits(value:unknown):bigint|null {
    const text=String(value??''); if(!/^\d+(?:\.\d{1,4})?$/.test(text))return null;
    const [whole, fraction='']=text.split('.'); return BigInt(whole)*10000n+BigInt(fraction.padEnd(4,'0'));
  }
  protected loyaltyExample():string {
    const factor=this.pointUnits(this.form.controls.loyalty_factor.value), redemption=this.pointUnits(this.form.controls.loyalty_redeem_value.value);
    if(factor===null||redemption===null||redemption===0n)return '';
    const consumption=this.form.controls.currency.value==='MXN'?500n:50n; const points=consumption*factor/10000n, cents=points*100n*10000n/redemption;
    return consumption+' '+this.form.controls.currency.value+' → '+points+' '+this.text.points+' → '+new Intl.NumberFormat(this.locale,{style:'currency',currency:this.form.controls.currency.value}).format(Number(cents)/100)+' · '+new Intl.NumberFormat(this.locale,{style:'percent',maximumFractionDigits:4}).format(Number(factor)/Number(redemption));
  }
  private async request(state: ApiFormState, work: (token: string | null) => Promise<void>): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(token));
    if ([401, 403].includes(state.error()?.status ?? 0) && (this.session.token === token || this.session.token === null)) {
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }
}
