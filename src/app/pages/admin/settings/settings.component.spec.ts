import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { RestaurantSettings } from '../../../services/restaurant-settings.models';
import { SessionService } from '../../../services/session.service';
import { AdminModule } from '../admin.module';
import { SettingsComponent } from './settings.component';

describe('Administrator restaurant settings', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let component: SettingsComponent;
  let api: jasmine.SpyObj<ApiService>;
  let session: SessionService;
  const settings: RestaurantSettings = {
    id: 10, name: 'Restaurant A', description: null, address: null, phone: null,
    logo_url: null, schedule: null, currency: 'USD', loyalty_enabled: false,
    loyalty_factor: null, loyalty_redeem_value: null, discount_limit_per_shift: null,
    courtesy_percentage: null, courtesy_daily_limit: null, dual_pricing_enabled: false,
    dual_pricing_percentage: null, timezone: 'America/New_York',
    overtime_weekly_hours: '40.00', overtime_multiplier: '1.50',
  };
  const response = (value = settings) => ({ data: { data: value } } as never);

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getStripeConnection', 'getRestaurantSettings', 'updateRestaurantSettings']);
    api.getRestaurantSettings.and.resolveTo(response());
    api.updateRestaurantSettings.and.resolveTo(response());
    TestBed.configureTestingModule({ imports: [AdminModule], providers: [
      provideRouter([]), { provide: ApiService, useValue: api },
    ] });
    api.getStripeConnection.and.resolveTo({data:{data:{platform_configured:false,connected:false,ready:false}}} as never);
    session = TestBed.inject(SessionService);
    session.start({ access_token: 'admin-a', user: {
      id: 1, name: 'Admin', user_type: 'employee', locale: 'es', employee: { role: 'admin' },
    } });
    fixture = TestBed.createComponent(SettingsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => session.clear());

  it('updates only changed platform links and rejects unsafe destinations',async()=>{
    component['form'].controls.rappi_url.setValue('https://www.rappi.com.mx/restaurantes/123-bistro');
    await component['save']();expect(api.updateRestaurantSettings).toHaveBeenCalledWith({rappi_url:'https://www.rappi.com.mx/restaurantes/123-bistro'});
    component['form'].controls.rappi_url.setValue('http://www.rappi.com.mx/restaurantes/123');api.updateRestaurantSettings.calls.reset();await component['save']();expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });
  it('loads Stripe only in its own tab and preserves unsaved settings',async()=>{
    const view=fixture.nativeElement as HTMLElement;
    expect(view.querySelector('app-stripe-connect')).toBeNull();expect(api.getStripeConnection).not.toHaveBeenCalled();
    component['form'].controls.name.setValue('Unsaved restaurant');
    view.querySelector<HTMLInputElement>('#tab-stripe')!.click();fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    expect(view.querySelector('app-stripe-connect')).not.toBeNull();expect(view.querySelector('app-stripe-connect')?.closest('form')).toBeNull();
    expect(view.querySelector<HTMLFormElement>('form.s-card')!.hidden).toBeTrue();expect(api.getStripeConnection).toHaveBeenCalledTimes(1);
    for(const group of component['groups']){
      view.querySelector<HTMLInputElement>('#tab-'+group.title)!.click();fixture.detectChanges();
      expect(view.querySelector('app-stripe-connect')).toBeNull();
    }
    expect(component['form'].controls.name.value).toBe('Unsaved restaurant');expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });

  for(const callback of ['return','refresh'])it('opens Stripe after onboarding '+callback,async()=>{
    const route=TestBed.inject(ActivatedRoute);spyOn(route.snapshot.queryParamMap,'get').and.callFake((key:string)=>key==='stripe'?callback:null);
    const returned=TestBed.createComponent(SettingsComponent);returned.detectChanges();await returned.whenStable();returned.detectChanges();
    expect(returned.nativeElement.querySelector('#tab-stripe').checked).toBeTrue();expect(returned.nativeElement.querySelector('app-stripe-connect')).not.toBeNull();returned.destroy();
  });

  it('loads all editable fields from the authenticated restaurant', () => {
    expect(api.getRestaurantSettings).toHaveBeenCalledOnceWith();
    expect(component['form'].controls.timezone.value).toBe('America/New_York');
    expect(component['form'].controls.loyalty_factor.disabled).toBeTrue();
    expect(fixture.nativeElement.querySelector('[name=restaurant_id]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[name=stripe_account_id]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('form.s-card input,form.s-card textarea,form.s-card select').length).toBe(23);
  });

  it('sends only changed editable fields and preserves exact decimal strings', async () => {
    component['form'].patchValue({ name: ' Updated ', discount_limit_per_shift: '999999.99', courtesy_daily_limit: '0' });
    await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({ name: 'Updated', discount_limit_per_shift: '999999.99', courtesy_daily_limit: 0 });
    expect(component['form'].pristine).toBeTrue();
    expect(component['saveState'].success()).toBe('Configuración guardada.');
    expect(session.user?.employee?.restaurant?.name).toBe(settings.name);
  });

  it('does not PATCH unchanged values', async () => {
    await component['save']();
    expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });

  it('uses only the timezone select without a separate search box', () => {
    expect(fixture.nativeElement.querySelector('#timezone-search')).toBeNull();
    const select:HTMLSelectElement=fixture.nativeElement.querySelector('#setting-timezone');
    expect(select.options.length).toBeGreaterThan(400);expect(select.value).toBe('America/New_York');
    select.value='America/Mexico_City';select.dispatchEvent(new Event('change'));expect(component['form'].controls.timezone.value).toBe('America/Mexico_City');
  });

  it('rejects unknown time zones and retains a server-provided alias', () => {
    component['form'].controls.timezone.setValue('Invalid/Zone');
    expect(component['form'].controls.timezone.invalid).toBeTrue();
    component['populate']({...settings, timezone: 'US/Eastern'}); fixture.detectChanges();
    expect(component['form'].controls.timezone.valid).toBeTrue();
    expect(component['timezoneOptions']()).toContain('US/Eastern');
  });

  it('sends a selected zone but never sends its search filter', async () => {
    component['form'].controls.timezone.setValue('America/Mexico_City');
    await component['save'](); expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({timezone: 'America/Mexico_City'});
  });

  it('uses an integer courtesy limit and preserves zero and clearing as different values', async () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#setting-courtesy_daily_limit');
    expect(input.type).toBe('number'); expect(input.step).toBe('1');
    input.value = '0'; input.dispatchEvent(new Event('input')); await component['save']();
    expect(api.updateRestaurantSettings.calls.mostRecent().args[0]).toEqual({courtesy_daily_limit: 0});
    component['populate']({...settings, courtesy_daily_limit: 5}); fixture.detectChanges();
    input.value = ''; input.dispatchEvent(new Event('input')); await component['save']();
    expect(api.updateRestaurantSettings.calls.mostRecent().args[0]).toEqual({courtesy_daily_limit: null});
  });

  for (const value of [1.5, -1, 4294967296]) it('rejects numeric courtesy limit ' + value, async () => {
    component['form'].controls.courtesy_daily_limit.setValue(value); await component['save']();
    expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });

  it('clears nullable text and limits explicitly while preserving zero', async () => {
    api.getRestaurantSettings.and.resolveTo(response({ ...settings, address: 'Street', courtesy_percentage: '5.00' }));
    await component['load']();
    component['form'].patchValue({ address: '', courtesy_percentage: '', discount_limit_per_shift: '0' });
    await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({ address: null, courtesy_percentage: null, discount_limit_per_shift: '0' });
  });

  it('requires both positive factors when enabling loyalty', async () => {
    component['form'].controls.loyalty_enabled.setValue(true);
    component['updateToggles']();
    await component['save']();
    expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
    component['form'].patchValue({ loyalty_factor: '1.2500', loyalty_redeem_value: '100.0000' });
    await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({ loyalty_enabled: true, loyalty_factor: '1.2500', loyalty_redeem_value: '100.0000' });
  });

  it('requires a valid adjustment when enabling dual pricing', async () => {
    component['form'].controls.dual_pricing_enabled.setValue(true);
    component['updateToggles']();
    await component['save']();
    expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
    component['form'].controls.dual_pricing_percentage.setValue('0');
    await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({ dual_pricing_enabled: true, dual_pricing_percentage: '0' });
  });

  it('can disable a legacy out-of-range adjustment without resending it', async () => {
    api.getRestaurantSettings.and.resolveTo(response({ ...settings, dual_pricing_enabled: true, dual_pricing_percentage: '101.00' }));
    await component['load']();
    component['form'].controls.dual_pricing_enabled.setValue(false);
    component['updateToggles']();
    await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({ dual_pricing_enabled: false });
  });

  for (const [field, value] of [
    ['name', '   '], ['phone', '1'.repeat(21)], ['logo_url', 'javascript:alert(1)'],
    ['description', 'é'.repeat(32768)], ['currency', 'EUR'],
    ['loyalty_factor', '0'], ['loyalty_redeem_value', '1.00001'],
    ['discount_limit_per_shift', '1000000'], ['discount_limit_per_shift', '1.001'],
    ['courtesy_percentage', '100.01'], ['courtesy_daily_limit', '1.5'],
    ['courtesy_daily_limit', '4294967296'], ['dual_pricing_percentage', '-1'],
    ['dual_pricing_percentage', '100.01'], ['timezone', ''],
    ['overtime_weekly_hours', '168.01'], ['overtime_multiplier', '0.99'],
  ] as const) {
    it(`rejects invalid ${field}: ${value.slice(0, 15)}`, async () => {
      component['form'].patchValue({ loyalty_enabled: true, loyalty_factor: '1', loyalty_redeem_value: '100', dual_pricing_enabled: true, dual_pricing_percentage: '3.50' });
      component['updateToggles']();
      component['form'].get(field)!.setValue(value);
      await component['save']();
      expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
      expect(component['form'].get(field)!.invalid).toBeTrue();
    });
  }

  it('keeps edits and shows the currency conflict returned by Laravel', async () => {
    component['form'].controls.currency.setValue('MXN');
    api.updateRestaurantSettings.and.rejectWith({ isAxiosError: true, response: { status: 409, data: { message: 'La moneda no se puede cambiar después de abrir una caja.' } } });
    await component['save']();
    fixture.detectChanges();
    expect(component['form'].controls.currency.value).toBe('MXN');
    expect(component['saveState'].success()).toBe('');
    expect(fixture.nativeElement.textContent).toContain('La moneda no se puede cambiar');
  });

  it('shows server timezone validation even for a listed zone', async () => {
    component['form'].controls.timezone.setValue('America/Mexico_City');
    api.updateRestaurantSettings.and.rejectWith({ isAxiosError: true, response: { status: 422, data: { message: 'Zona inválida', errors: { timezone: ['Zona inválida'] } } } });
    await component['save']();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#error-timezone').textContent).toContain('Zona inválida');
    expect(component['form'].controls.timezone.value).toBe('America/Mexico_City');
  });

  it('restores saved values when discarding edits', () => {
    component['form'].patchValue({ name: 'Unsaved', loyalty_enabled: true });
    component['updateToggles']();
    component['reset']();
    expect(component['form'].controls.name.value).toBe(settings.name);
    expect(component['form'].controls.loyalty_factor.disabled).toBeTrue();
  });

  it('prevents duplicate saves and disables the form while pending', async () => {
    let finish!: (value: never) => void;
    api.updateRestaurantSettings.and.returnValue(new Promise(resolve => finish = resolve));
    component['form'].controls.name.setValue('Updated');
    const pending = component['save']();
    await component['save']();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('fieldset').disabled).toBeTrue();
    expect(api.updateRestaurantSettings).toHaveBeenCalledTimes(1);
    finish(response());
    await pending;
  });

  it('allows retrying an unsuccessful initial load', async () => {
    api.getRestaurantSettings.and.rejectWith(new Error('offline'));
    await component['load']();
    expect(component['loadState'].error()).not.toBeNull();
    api.getRestaurantSettings.and.resolveTo(response());
    await component['load']();
    expect(component['loadState'].error()).toBeNull();
  });

  it('ignores responses from an earlier session', async () => {
    let finish!: (value: never) => void;
    api.getRestaurantSettings.and.returnValue(new Promise(resolve => finish = resolve));
    const pending = component['load']();
    session.start({ access_token: 'admin-b', user: session.user! });
    finish(response({ ...settings, name: 'Restaurant B' }));
    await pending;
    expect(component['form'].controls.name.value).toBe('Restaurant A');
  });

  it('submits opening and closing hours in the backend schedule format', async () => {
    component['hours'].setValue({opens_at:'09:00',closes_at:'23:00'}); component['hours'].markAsDirty(); await component['save']();
    expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({schedule:'09:00 - 23:00'});
  });
  it('rejects an incomplete hours pair', async () => {
    component['hours'].controls.opens_at.setValue('09:00'); await component['save'](); expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });
  it('rejects programs returning 100 percent or more', async () => {
    component['form'].patchValue({loyalty_enabled:true,loyalty_factor:100,loyalty_redeem_value:100}); component['updateToggles']();
    await component['save'](); expect(component['form'].hasError('loyaltyRatio')).toBeTrue(); expect(api.updateRestaurantSettings).not.toHaveBeenCalled();
  });
  it('explains independent fractional earning and redemption in MXN', () => {
    component['form'].patchValue({currency:'MXN',loyalty_enabled:true,loyalty_factor:.1,loyalty_redeem_value:10}); component['updateToggles']();
    expect(component['loyaltyExample']()).toContain('500 MXN'); expect(component['loyaltyExample']()).toContain('50 puntos');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-labelledby=settings-loyalty] .s-note').textContent).toContain('50 puntos');
    expect(fixture.nativeElement.textContent).toContain(component['text'].factorHelp);
    expect(fixture.nativeElement.textContent).toContain(component['text'].redemptionHelp);
  });
  it('requires confirmation before changing the value of existing points', async () => {
    component['populate']({...settings,loyalty_enabled:true,loyalty_factor:'1',loyalty_redeem_value:'100'}); fixture.detectChanges();
    component['form'].controls.loyalty_redeem_value.setValue(200); await component['save']();
    expect(api.updateRestaurantSettings).not.toHaveBeenCalled(); expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    await component['save'](true); expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({loyalty_redeem_value:'200'});
  });
  it('accepts a PNG file and rejects unsupported formats before uploading', async () => {
    const file=new File(['png'],'logo.png',{type:'image/png'});
    component['chooseLogo']({target:{files:[file]}} as unknown as Event); expect(component['logoFile']()).toBe(file);
    await component['save'](); expect(api.updateRestaurantSettings).toHaveBeenCalledOnceWith({},file);
    expect(component['logoFile']()).toBeNull(); expect(component['logoPreview']()).toBe('');
    component['chooseLogo']({target:{files:[new File(['svg'],'bad.svg',{type:'image/svg+xml'})]}} as unknown as Event);
    expect(component['logoFile']()).toBeNull(); expect(component['logoError']()).not.toBe('');
  });
  it('clears rejected access and navigates to login', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    api.getRestaurantSettings.and.rejectWith({ isAxiosError: true, response: { status: 403 } });
    await component['load']();
    expect(session.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
