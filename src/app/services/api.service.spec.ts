import {adminReportKinds} from './admin-reports.models';
import { TestBed } from '@angular/core/testing';
import axios, { AxiosAdapter, AxiosError, AxiosHeaders, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { environment } from '../../environments/environment';
import { ApiService } from './api.service';
import { SessionService } from './session.service';

describe('ApiService using Axios', () => {
  let originalAdapter: typeof axios.defaults.adapter;
  let adapter: jasmine.Spy<AxiosAdapter>;
  let api: ApiService;
  let session: SessionService;

  beforeEach(() => {
    sessionStorage.removeItem('delishio.access_token');
    originalAdapter = axios.defaults.adapter;
    adapter = jasmine.createSpy<AxiosAdapter>('adapter').and.callFake(async config => ({
      data: {}, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config,
    }));
    axios.defaults.adapter = adapter;
    TestBed.configureTestingModule({});
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'token',
      user: { id: 1, name: 'Waiter', user_type: 'employee', locale: 'es', employee: { role: 'waiter' } },
    });
    api = TestBed.inject(ApiService);
  });

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
    session.clear();
  });

  it('uploads restaurant logos with method override and preserves false, zero and null settings', async () => {
    const file=new File(['png'],'logo.png',{type:'image/png'});
    await api.updateRestaurantSettings({loyalty_enabled:false,courtesy_daily_limit:0,address:null},file);
    const config=adapter.calls.mostRecent().args[0], body=config.data as FormData;
    expect(config.method).toBe('post'); expect(body.get('_method')).toBe('PATCH'); expect(body.get('logo')).toBe(file);
    expect(body.get('loyalty_enabled')).toBe('0'); expect(body.get('courtesy_daily_limit')).toBe('0'); expect(body.get('address')).toBe('');
  });

  it('changes only the authenticated administrator PIN with confirmation and bearer credentials', async () => {
    await api.changeAdminPin('password','004821','004821');
    const config=adapter.calls.mostRecent().args[0];
    expect(config.method).toBe('put'); expect(config.url).toBe('/admin/profile/pin');
    expect(config.headers.get('Authorization')).toBe('Bearer token');
    expect(JSON.parse(config.data)).toEqual({password:'password',pin:'004821',pin_confirmation:'004821'});
  });

  it('sends Google challenges and credentials without the current bearer token', async () => {
    await api.googleChallenge();let config=adapter.calls.mostRecent().args[0];
    expect(config.url).toBe('/auth/google/challenge');expect(config.method).toBe('post');expect(config.headers.get('Authorization')).toBeUndefined();
    await api.googleLogin('signed-token','nonce','es');config=adapter.calls.mostRecent().args[0];
    expect(config.url).toBe('/auth/google');expect(JSON.parse(config.data)).toEqual({credential:'signed-token',nonce:'nonce'});expect(config.headers.get('Authorization')).toBeUndefined();
    await api.completeGoogle('pending-ticket',{password:'password',locale:'es'});config=adapter.calls.mostRecent().args[0];
    expect(config.url).toBe('/auth/google/complete');expect(JSON.parse(config.data)).toEqual({ticket:'pending-ticket',password:'password',locale:'es'});expect(config.headers.get('Accept-Language')).toBe('es');expect(config.headers.get('Authorization')).toBeUndefined();
  });

  it('uses scoped admin return endpoints and sends the idempotency key as a header', async () => {
    await api.getReturnableOrderItems(7);
    expect(adapter.calls.mostRecent().args[0].url).toBe('/admin/orders/7/items');
    const payload = {quantity: 1, amount: '10.25', tax_amount: '0.80', reason: 'Already refunded', returned_at: '2026-01-01 12:00:00'};
    await api.recordOrderItemReturn(7, 21, payload, 'return-key');
    const config = adapter.calls.mostRecent().args[0];
    expect(config.url).toBe('/admin/orders/7/items/21/returns');
    expect(config.method).toBe('post');
    expect(JSON.parse(config.data)).toEqual(payload);
    expect(config.headers.get('Idempotency-Key')).toBe('return-key');
    expect(config.headers.get('Authorization')).toBe('Bearer token');
  });

  function reject(config: InternalAxiosRequestConfig, status = 401): Promise<AxiosResponse> {
    return Promise.reject(new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
      config, status, statusText: 'Unauthorized', data: {}, headers: new AxiosHeaders(),
    }));
  }

  it('uses the environment URL and sends login and OTP without bearer credentials', async () => {
    await api.login(' mesero ', 'secret');
    let config = adapter.calls.mostRecent().args[0];
    expect(config.baseURL).toBe(environment.apiUrl);
    expect(config.url).toBe('/auth/login');
    expect(config.method).toBe('post');
    expect(JSON.parse(config.data)).toEqual({ login: 'mesero', password: 'secret' });
    expect(config.headers.get('Authorization')).toBeUndefined();
    await api.verifyTwoFactor('ticket', '012345');
    config = adapter.calls.mostRecent().args[0];
    expect(config.url).toBe('/auth/login/verify-2fa');
    expect(JSON.parse(config.data)).toEqual({ ticket: 'ticket', code: '012345' });
    expect(config.headers.get('Authorization')).toBeUndefined();
  });

  it('uses the shared token for profile, pagination, checkout preview and logout', async () => {
    await api.getUser();
    expect(adapter.calls.mostRecent().args[0].url).toBe('/user');
    await api.getWaiterOrders(2);
    expect(adapter.calls.mostRecent().args[0].params).toEqual({ page: 2 });
    await api.getCheckoutPreview(42);
    const preview = adapter.calls.mostRecent().args[0];
    expect(preview.url).toBe('/waiter/orders/42/checkout-preview');
    expect(preview.method).toBe('post');
    expect(JSON.parse(preview.data)).toEqual({ payments: [] });
    await api.logout();
    expect(adapter.calls.mostRecent().args[0].url).toBe('/auth/logout');
    for (const [config] of adapter.calls.allArgs()) {
      expect(config.headers.get('Authorization')).toBe('Bearer token');
    }
  });

  it('clears a rejected authenticated token but propagates the error', async () => {
    adapter.and.callFake(config => reject(config));
    await expectAsync(api.getUser()).toBeRejected();
    expect(session.token).toBeNull();
    expect(sessionStorage.getItem('delishio.access_token')).toBeNull();
  });

  it('preserves the session when a public login is rejected or the server fails', async () => {
    adapter.and.callFake(config => reject(config));
    await expectAsync(api.login('other', 'wrong')).toBeRejected();
    expect(session.token).toBe('token');
    adapter.and.callFake(config => reject(config, 500));
    await expectAsync(api.getUser()).toBeRejected();
    expect(session.token).toBe('token');
  });

  it('ignores a late 401 belonging to an earlier session', async () => {
    let rejectOld!: (error: unknown) => void;
    let requestConfig!: InternalAxiosRequestConfig;
    adapter.and.callFake(config => {
      requestConfig = config;
      return new Promise((_resolve, rejectRequest) => rejectOld = rejectRequest);
    });
    const request = api.getUser();
    session.start({ access_token: 'new-token', user: session.user! });
    const expectation = expectAsync(request).toBeRejected();
    rejectOld(new AxiosError('Expired', 'ERR_BAD_REQUEST', requestConfig, undefined, {
      config: requestConfig, status: 401, statusText: 'Unauthorized', data: {}, headers: new AxiosHeaders(),
    }));
    await expectation;
    expect(session.token).toBe('new-token');
  });
  it('uses public endpoints, JSON and locale headers for the account flows', async () => {
    const payload = {
      name: 'Customer', username: null, email: 'client@example.test', phone: '123',
      locale: 'en' as const, password: 'password123', password_confirmation: 'password123',
    };
    await api.register(payload);
    await api.verifyEmail(payload.email, '012345', 'en');
    await api.resendVerification(payload.email, 'en');
    await api.forgotPassword(payload.email, 'en');
    await api.resetPassword({
      email: payload.email, code: '012345', password: payload.password, password_confirmation: payload.password,
    }, 'en');
    expect(adapter.calls.allArgs().map(([config]) => config.url)).toEqual([
      '/auth/register', '/auth/verify-email', '/auth/verify-email/resend',
      '/auth/password/forgot', '/auth/password/reset',
    ]);
    for (const [config] of adapter.calls.allArgs()) {
      expect(config.method).toBe('post');
      expect(config.headers.get('Authorization')).toBeUndefined();
      expect(config.headers.get('Accept')).toBe('application/json');
      expect(config.headers.get('Accept-Language')).toBe('en');
    }
    expect(JSON.parse(adapter.calls.first().args[0].data)).toEqual(payload);
    expect(JSON.parse(adapter.calls.argsFor(1)[0].data).code).toBe('012345');
  });

  it('updates the profile with PATCH and authorizes 2FA changes with the current password', async () => {
    const payload = { name: 'Updated', username: null, locale: 'es' as const, phone: null };
    await api.updateProfile(payload);
    expect(adapter.calls.mostRecent().args[0].method).toBe('patch');
    expect(adapter.calls.mostRecent().args[0].url).toBe('/user');
    expect(JSON.parse(adapter.calls.mostRecent().args[0].data)).toEqual(payload);
    await api.setTwoFactor(true, 'current-password');
    expect(adapter.calls.mostRecent().args[0].url).toBe('/auth/2fa/enable');
    await api.setTwoFactor(false, 'current-password');
    expect(adapter.calls.mostRecent().args[0].url).toBe('/auth/2fa/disable');
    for (const [config] of adapter.calls.allArgs()) {
      expect(config.headers.get('Authorization')).toBe('Bearer token');
    }
    expect(JSON.parse(adapter.calls.mostRecent().args[0].data)).toEqual({ password: 'current-password' });
  });


  it('uploads Super Admin logos through multipart PUT override and scopes Stripe endpoints', async () => {
    const logo=new File(['png'],'logo.png',{type:'image/png'});await api.updateRestaurant(12,{name:'Test',address:'Street',phone:'123'},logo);
    let config=adapter.calls.mostRecent().args[0];expect(config.method).toBe('post');expect((config.data as FormData).get('_method')).toBe('PUT');expect((config.data as FormData).get('logo')).toBe(logo);expect((config.data as FormData).has('stripe_account_id')).toBeFalse();
    await api.getStripeConnection();expect(adapter.calls.mostRecent().args[0].url).toBe('/admin/stripe-connect');
    await api.startStripeOnboarding({country:'US'},12);config=adapter.calls.mostRecent().args[0];expect(config.url).toBe('/auth/super-admin/restaurants/12/stripe-connect/onboarding');expect(JSON.parse(config.data)).toEqual({country:'US'});expect(config.headers.get('Authorization')).toBe('Bearer token');
  });
  it('uses authenticated restaurant endpoints, pagination and PUT for editing', async () => {
    const payload = { name: 'Test', address: 'Street', phone: '123' };
    await api.getRestaurants(2);
    await api.getRestaurant(12);
    await api.createRestaurant({ name: 'Test', address: 'Street', phone: '123', admin_name: 'Admin', admin_email: 'a@example.test', admin_password: 'Password123!', admin_password_confirmation: 'Password123!' });
    await api.updateRestaurant(12, payload);
    await api.activateRestaurant(12);
    await api.suspendRestaurant(12);
    await api.deleteRestaurant(12);
    const calls = adapter.calls.allArgs().map(([config]) => config);
    expect(calls.map(config => config.method)).toEqual(['get', 'get', 'post', 'put', 'post', 'post', 'delete']);
    expect(calls.map(config => config.url)).toEqual(['', '/12', '', '/12', '/12/activate', '/12/suspend', '/12'].map(path => '/auth/super-admin/restaurants' + path));
    expect(calls[0].params).toEqual({ page: 2 });
    expect(JSON.parse(calls[3].data)).toEqual(payload);
    for (const config of calls) expect(config.headers.get('Authorization')).toBe('Bearer token');
  });

  it('reads and PATCHes the authenticated restaurant configuration without tenant identifiers', async () => {
    await api.getRestaurantSettings();
    await api.updateRestaurantSettings({ timezone: 'America/New_York', dual_pricing_enabled: true, dual_pricing_percentage: '3.50' });
    const calls = adapter.calls.allArgs().map(([config]) => config);
    expect(calls.map(config => config.url)).toEqual(['/admin/restaurant/configuration', '/admin/restaurant/configuration']);
    expect(calls.map(config => config.method)).toEqual(['get', 'patch']);
    expect(JSON.parse(calls[1].data)).toEqual({ timezone: 'America/New_York', dual_pricing_enabled: true, dual_pricing_percentage: '3.50' });
    for (const config of calls) {
      expect(config.headers.get('Authorization')).toBe('Bearer token');
      expect(config.params).toBeUndefined();
    }
  });

  it('uses the real catalog resources, PUT updates and authenticated pagination', async () => {
    const payloads = {
      'tax-classes': { name: 'Tax', percentage: '8.25' },
      'super-categories': { name: 'Food', tax_class_id: 10 },
      categories: { name: 'Lunch', super_category_id: 20, description: null },
    };
    for (const kind of ['tax-classes', 'super-categories', 'categories'] as const) {
      adapter.calls.reset();
      await api.getCatalog(kind, 2); await api.getCatalogRecord(kind, 30);
      await api.createCatalog(kind, payloads[kind]); await api.updateCatalog(kind, 30, payloads[kind]);
      await api.deleteCatalog(kind, 30);
      const calls = adapter.calls.allArgs().map(([config]) => config);
      expect(calls.map(config => config.url)).toEqual(['', '/30', '', '/30', '/30'].map(path => '/admin/' + kind + path));
      expect(calls.map(config => config.method)).toEqual(['get', 'get', 'post', 'put', 'delete']);
      expect(calls[0].params).toEqual({ page: 2 });
      expect(JSON.parse(calls[2].data)).toEqual(payloads[kind]);
      expect(JSON.parse(calls[3].data)).toEqual(payloads[kind]);
      for (const config of calls) expect(config.headers.get('Authorization')).toBe('Bearer token');
    }
  });

  it('uses real inventory summaries atomic adjustments and filtered movements',async()=>{
    await api.getInventorySummary();await api.getInventoryItems(2,'Flour');await api.getInventoryMovements(3,{inventory_item_id:10,employee_id:1,from:'2026-12-01',to:'2026-12-03'});await api.adjustInventoryItem(10,{direction:'out',quantity:'0.125',reason:'Count'});await api.getInventoryLosses(1,1);
    const calls=adapter.calls.allArgs().map(([config])=>config);
    expect(calls[0].url).toBe('/admin/inventory/summary');expect(calls[1].params).toEqual({page:2,search:'Flour'});expect(calls[2].url).toBe('/admin/inventory/movements');expect(calls[2].params.inventory_item_id).toBe(10);expect(calls[3].method).toBe('post');expect(JSON.parse(calls[3].data)).toEqual({direction:'out',quantity:'0.125',reason:'Count'});expect(calls[4].params).toEqual({page:1,employee_id:1});
    for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');
  });
  it('uses authenticated inventory endpoints, partial PUT and immutable loss requests', async () => {
    await api.getInventoryItems(2); await api.getInventoryItem(10);
    await api.createInventoryItem({ name:'Flour',unit:'kg',unit_cost:'12.3456',current_stock:'15.125' });
    await api.updateInventoryItem(10,{ current_stock:'0' }); await api.deleteInventoryItem(10);
    await api.getInventoryLosses(3); await api.getInventoryLoss(20);
    await api.createInventoryLoss({inventory_item_id:10,quantity:'0.125',reason:'Damaged'});
    const calls=adapter.calls.allArgs().map(([config])=>config);
    expect(calls.map(config=>config.method)).toEqual(['get','get','post','put','delete','get','get','post']);
    expect(calls.map(config=>config.url)).toEqual(['/admin/inventory-items','/admin/inventory-items/10','/admin/inventory-items','/admin/inventory-items/10','/admin/inventory-items/10','/admin/inventory-losses','/admin/inventory-losses/20','/admin/inventory-losses']);
    expect(calls[0].params).toEqual({page:2});expect(calls[5].params).toEqual({page:3});
    expect(JSON.parse(calls[3].data)).toEqual({current_stock:'0'});
    expect(JSON.parse(calls[7].data)).toEqual({inventory_item_id:10,quantity:'0.125',reason:'Damaged'});
    for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');
  });

 it('uses authenticated menu routes, PUT changes and exact recipe payloads',async()=>{
  await api.getMenuItems(2);await api.getMenuItem(30);await api.createMenuItem({name:'Bread',category_id:10,sale_price:'15.25',description:null,image_url:null,legal_age_required:true,preparation_station:'bar',active:true,ingredients:[{inventory_item_id:20,quantity:'0.125'}]});await api.updateMenuItem(30,{ingredients:[],active:false});await api.deleteMenuItem(30);
  const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls.map(config=>config.method)).toEqual(['get','get','post','put','delete']);expect(calls.map(config=>config.url)).toEqual(['/admin/menu-items','/admin/menu-items/30','/admin/menu-items','/admin/menu-items/30','/admin/menu-items/30']);expect(calls[0].params).toEqual({page:2});expect(JSON.parse(calls[2].data).ingredients).toEqual([{inventory_item_id:20,quantity:'0.125'}]);expect(JSON.parse(calls[3].data)).toEqual({ingredients:[],active:false});for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');
 });

 it('uses employee user IDs, authenticated pagination and partial PUT',async()=>{await api.getEmployees(2);await api.getEmployee(20);await api.createEmployee({name:'Chef',email:'chef@example.test',username:null,phone:null,locale:'es',role:'chef',station:'bar',hourly_rate:'12.50',active:true,password:'Password123!',password_confirmation:'Password123!',pin:'004821'});await api.updateEmployee(20,{role:'waiter'});await api.deleteEmployee(20);const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls.map(config=>config.method)).toEqual(['get','get','post','put','delete']);expect(calls.map(config=>config.url)).toEqual(['/admin/employees','/admin/employees/20','/admin/employees','/admin/employees/20','/admin/employees/20']);expect(calls[0].params).toEqual({page:2});expect(JSON.parse(calls[2].data).pin).toBe('004821');expect(JSON.parse(calls[3].data)).toEqual({role:'waiter'});for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');});


 it('uploads promotion images as multipart without losing nulls empty arrays or false flags',async()=>{
  const image=new File(['image'],'deal.png',{type:'image/png'});const payload={name:'Deal',condition_type:'category_discount' as const,condition_value:null,discount_type:'percentage' as const,discount_value:'10.50',days_of_week:null,time_start:null,time_end:null,valid_from:'2026-12-01',valid_to:'2026-12-31',active:false,menu_item_ids:[],category_ids:[10]};
  await api.createPromotion(payload,image);await api.updatePromotion(30,{active:false,menu_item_ids:[],category_ids:[],days_of_week:null},image);
  const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls[0].method).toBe('post');expect(calls[1].method).toBe('post');
  for(const config of calls){expect(config.data instanceof FormData).toBeTrue();expect(config.data.get('image')).toBe(image);expect(config.headers.get('Authorization')).toBe('Bearer token');}
  expect(JSON.parse(calls[0].data.get('payload'))).toEqual(payload);expect(calls[1].data.get('_method')).toBe('PUT');expect(JSON.parse(calls[1].data.get('payload'))).toEqual({active:false,menu_item_ids:[],category_ids:[],days_of_week:null});
 });
 it('uses read-only customer routes and authenticated promotion CRUD with PUT',async()=>{await api.getAdminCustomers(2);await api.getAdminCustomer(40);await api.getPromotions(3);await api.getPromotion(30);await api.createPromotion({name:'Deal',condition_type:'category_discount',condition_value:null,discount_type:'percentage',discount_value:'10.50',days_of_week:'Mon,Tue',time_start:'22:00:00',time_end:'02:00:00',valid_from:'2026-11-01',valid_to:'2026-12-31',active:true,menu_item_ids:[20],category_ids:[10]});await api.updatePromotion(30,{menu_item_ids:[],category_ids:[]});await api.deletePromotion(30);const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls.map(config=>config.method)).toEqual(['get','get','get','get','post','put','delete']);expect(calls.map(config=>config.url)).toEqual(['/admin/customers','/admin/customers/40','/admin/promotions','/admin/promotions/30','/admin/promotions','/admin/promotions/30','/admin/promotions/30']);expect(calls[0].params).toEqual({page:2});expect(calls[2].params).toEqual({page:3});expect(JSON.parse(calls[4].data).condition_value).toBeNull();expect(JSON.parse(calls[5].data)).toEqual({menu_item_ids:[],category_ids:[]});for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');});

 it('loads the authenticated shift summary without client-owned identity filters', async () => {
  await api.getWorkShiftSummary();
  const config = adapter.calls.mostRecent().args[0];
  expect(config.url).toBe('/work-shifts/summary');
  expect(config.method).toBe('get');
  expect(config.params).toBeUndefined();
  expect(config.headers.get('Authorization')).toBe('Bearer token');
 });

 it('sends shift name searches to the server with pagination and authentication', async () => {
  await api.getWorkShifts(2, 'Sofía');
  const config = adapter.calls.mostRecent().args[0];
  expect(config.url).toBe('/work-shifts');
  expect(config.params).toEqual({ page: 2, search: 'Sofía' });
  expect(config.headers.get('Authorization')).toBe('Bearer token');
 });

 it('uses read-only admin cash workspace and prebill endpoints', async () => {
  await api.getCashWorkspace(); await api.getCashPrebills(2);
  const calls = adapter.calls.allArgs().map(([config]) => config);
  expect(calls.map(config => config.url)).toEqual(['/admin/cash-workspace', '/admin/cash-prebills']);
  expect(calls[1].params).toEqual({ page: 2 });
  for (const config of calls) { expect(config.method).toBe('get'); expect(config.headers.get('Authorization')).toBe('Bearer token'); }
 });

 it('uses real shift/cash endpoints and sends only operation inputs',async()=>{await api.getWorkShifts(2);await api.clockIn();await api.clockOut(10);await api.getCashRegisters(3);await api.getCashRegister(20);await api.openCashRegister('100.00');await api.closeCashRegister(20,'90.00');await api.getCashMovements(4);await api.getCashMovement(30);await api.createCashMovement({cash_register_id:20,type:'cash_out',amount:'10.50',reason:'other'});const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls.map(config=>config.url)).toEqual(['/work-shifts','/work-shifts','/work-shifts/10/clock-out','/cash-registers','/cash-registers/20','/cash-registers','/cash-registers/20/close','/admin/cash-movements','/admin/cash-movements/30','/admin/cash-movements']);expect(calls[0].params).toEqual({page:2});expect(JSON.parse(calls[1].data)).toEqual({});expect(JSON.parse(calls[2].data)).toEqual({});expect(JSON.parse(calls[5].data)).toEqual({opening_amount:'100.00'});expect(JSON.parse(calls[6].data)).toEqual({counted_cash:'90.00'});expect(JSON.parse(calls[9].data)).toEqual({cash_register_id:20,type:'cash_out',amount:'10.50',reason:'other'});for(const config of calls)expect(config.headers.get('Authorization')).toBe('Bearer token');});
it('uses waiter order routes, PATCH item edits and empty confirmation without prices or inventory',async()=>{await api.getWaiterOrder(7);await api.createWaiterOrder({service_type:'takeout'});await api.getWaiterMenu(2);await api.addWaiterOrderItem(7,{menu_item_id:3,quantity:2,modifiers:null,kitchen_notes:'Warm'});await api.updateWaiterOrderItem(7,8,{quantity:1,modifiers:null,kitchen_notes:null});await api.removeWaiterOrderItem(7,8);await api.confirmWaiterOrder(7);const calls=adapter.calls.allArgs().map(([config])=>config);expect(calls.map(c=>c.method)).toEqual(['get','post','get','post','patch','delete','post']);expect(calls.map(c=>c.url)).toEqual(['/waiter/orders/7','/waiter/orders','/waiter/menu-items','/waiter/orders/7/items','/waiter/orders/7/items/8','/waiter/orders/7/items/8','/waiter/orders/7/confirm']);expect(calls[2].params).toEqual({page:2});expect(JSON.parse(calls[3].data)).toEqual({menu_item_id:3,quantity:2,modifiers:null,kitchen_notes:'Warm'});expect(JSON.parse(calls[6].data)).toEqual({});for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('posts order adjustments to waiter routes without extra authorization identities',async()=>{await api.discountWaiterOrder(7,{pin:'004821',order_item_id:8,amount:'2.50'});await api.courtesyWaiterOrder(7,'004821');await api.exemptWaiterOrder(7,{reason:'Certificate'});await api.cancelWaiterOrder(7,{reason:'Wrong'});await api.cancelWaiterOrderItem(7,8,{reason:'Wrong item',pin:'004821'});const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/waiter/orders/7/discounts','/waiter/orders/7/courtesies','/waiter/orders/7/tax-exemptions','/waiter/orders/7/cancel','/waiter/orders/7/items/8/cancel']);expect(calls.map(c=>JSON.parse(c.data))).toEqual([{pin:'004821',order_item_id:8,amount:'2.50'},{pin:'004821'},{reason:'Certificate'},{reason:'Wrong'},{reason:'Wrong item',pin:'004821'}]);for(const c of calls){expect(c.method).toBe('post');expect(c.headers.get('Authorization')).toBe('Bearer token');}});
it('sends only QR and checkout inputs',async()=>{const payload={payments:[{method:'card' as const,amount:'22.00'}],tip_amount:'0',redeem_points:'0'};await api.linkWaiterCustomer(7,'a9b306aa-750c-48d6-95a8-bf5788d95928');await api.previewWaiterCheckout(7,payload);await api.closeWaiterOrder(7,payload);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/waiter/orders/7/customer','/waiter/orders/7/checkout-preview','/waiter/orders/7/close']);expect(calls.map(c=>JSON.parse(c.data))).toEqual([{qr_code:'a9b306aa-750c-48d6-95a8-bf5788d95928'},payload,payload]);for(const c of calls){expect(c.method).toBe('post');expect(c.headers.get('Authorization')).toBe('Bearer token');}});
it('uses station-scoped chef endpoints with status only on PATCH',async()=>{await api.getChefQueue(2);await api.getChefQueue(3,'ready');await api.updateChefQueueItem(8,'in_preparation');const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/chef/queue','/chef/queue','/chef/queue/8']);expect(calls[0].params).toEqual({page:2});expect(calls[1].params).toEqual({page:3,status:'ready'});expect(calls[2].method).toBe('patch');expect(JSON.parse(calls[2].data)).toEqual({status:'in_preparation'});for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('uses owner-scoped customer routes and idempotent takeout inputs without payment credentials',async()=>{await api.getCustomerRestaurants(2);await api.getCustomerRestaurant(3);await api.getCustomerMenu(3,4);await api.getCustomerPromotions(3,2);const payload={service_type:'takeout' as const,items:[{menu_item_id:5,quantity:2,modifiers:null,kitchen_notes:'Allergy'}]};await api.createCustomerOrder(3,payload,'a9b306aa-750c-48d6-95a8-bf5788d95928');await api.getCustomerOrders(2);await api.getCustomerOrder(7);await api.getCustomerPayment(7);await api.getCustomerBalances(2);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/customer/restaurants','/customer/restaurants/3','/customer/restaurants/3/menu','/customer/restaurants/3/promotions','/customer/restaurants/3/orders','/customer/orders','/customer/orders/7','/customer/orders/7/payment','/customer/loyalty-balances']);expect(calls[4].headers.get('Idempotency-Key')).toBe('a9b306aa-750c-48d6-95a8-bf5788d95928');expect(JSON.parse(calls[4].data)).toEqual(payload);expect(JSON.parse(calls[7].data)).toEqual({});for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('uses external-sale list detail and create only without tenant or net inputs',async()=>{await api.getExternalPlatformSales(2);await api.getExternalPlatformSale(7);const payload={platform:'doordash' as const,total_amount:'100.00',commission_amount:'20.00',items:[{menu_item_id:null,description:'External meal',quantity:2,unit_price:'15.00'}]};await api.createExternalPlatformSale(payload);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.method)).toEqual(['get','get','post']);expect(calls.map(c=>c.url)).toEqual(['/external-platform-sales','/external-platform-sales/7','/external-platform-sales']);expect(calls[0].params).toEqual({page:2});expect(JSON.parse(calls[2].data)).toEqual(payload);for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('uses the authenticated dashboard with mutually exclusive server filters',async()=>{await api.getAdminDashboard({period:'week'});await api.getAdminDashboard({from:'2026-11-01',to:'2026-11-19'});const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/dashboard','/admin/dashboard']);expect(calls[0].params).toEqual({period:'week'});expect(calls[1].params).toEqual({from:'2026-11-01',to:'2026-11-19'});for(const c of calls){expect(c.method).toBe('get');expect(c.headers.get('Authorization')).toBe('Bearer token');}});
it('requests JSON and XLSX with the same authenticated date filters',async()=>{const filter={from:'2026-11-01',to:'2026-11-19'};await api.getPaymentTransactionsReport(filter);await api.exportPaymentTransactionsReport(filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/payment-transactions','/admin/reports/payment-transactions']);expect(calls[0].params).toEqual(filter);expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('decodes JSON validation returned as a blob during XLSX requests',async()=>{adapter.and.callFake(config=>Promise.reject(new AxiosError('Validation','ERR_BAD_REQUEST',config,undefined,{config,status:422,statusText:'Invalid',headers:new AxiosHeaders(),data:new Blob([JSON.stringify({message:'Invalid dates',errors:{from:['Required']}})],{type:'application/json'})})));try{await api.exportPaymentTransactionsReport({from:'',to:''});fail('Expected validation');}catch(error){expect((error as AxiosError<{errors:{from:string[]}}>).response?.data.errors.from).toEqual(['Required']);}});
it('requests sales summary JSON and XLSX with identical authenticated date filters',async()=>{const filter={from:'2026-11-01',to:'2026-11-19',from_time:'10:00:01',to_time:'11:00:59',cash_register_id:9};await api.getSalesSummaryReport(filter);await api.exportSalesSummaryReport(filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/sales-summary','/admin/reports/sales-summary']);expect(calls[0].params).toEqual(filter);expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('decodes sales summary validation blobs',async()=>{adapter.and.callFake(config=>Promise.reject(new AxiosError('Validation','ERR_BAD_REQUEST',config,undefined,{config,status:422,statusText:'Invalid',headers:new AxiosHeaders(),data:new Blob([JSON.stringify({message:'Invalid dates',errors:{from:['Required']}})],{type:'application/json'})})));try{await api.exportSalesSummaryReport({from:'',to:''});fail('Expected validation');}catch(error){expect((error as AxiosError<{errors:{from:string[]}}>).response?.data.errors.from).toEqual(['Required']);}});
it('requests courtesies JSON and XLSX with identical authenticated date filters',async()=>{const filter={from:'2026-11-01',to:'2026-11-19'};await api.getCourtesiesReport(filter);await api.exportCourtesiesReport(filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/courtesies','/admin/reports/courtesies']);expect(calls[0].params).toEqual(filter);expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('decodes courtesies validation blobs',async()=>{adapter.and.callFake(config=>Promise.reject(new AxiosError('Validation','ERR_BAD_REQUEST',config,undefined,{config,status:422,statusText:'Invalid',headers:new AxiosHeaders(),data:new Blob([JSON.stringify({message:'Invalid dates',errors:{from:['Required']}})],{type:'application/json'})})));try{await api.exportCourtesiesReport({from:'',to:''});fail('Expected validation');}catch(error){expect((error as AxiosError<{errors:{from:string[]}}>).response?.data.errors.from).toEqual(['Required']);}});
it('requests products report JSON and XLSX with identical authenticated date filters',async()=>{const filter={from:'2026-11-01',to:'2026-11-19',super_category_id:2,category_id:3,modifier:'Sin cebolla'};await api.getProductsReport(filter);await api.exportProductsReport(filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/products','/admin/reports/products']);expect(calls[0].params).toEqual(filter);expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('decodes products report validation blobs',async()=>{adapter.and.callFake(config=>Promise.reject(new AxiosError('Validation','ERR_BAD_REQUEST',config,undefined,{config,status:422,statusText:'Invalid',headers:new AxiosHeaders(),data:new Blob([JSON.stringify({message:'Invalid dates',errors:{from:['Required']}})],{type:'application/json'})})));try{await api.exportProductsReport({from:'',to:''});fail('Expected validation');}catch(error){expect((error as AxiosError<{errors:{from:string[]}}>).response?.data.errors.from).toEqual(['Required']);}});
it('paginates orders but exports all applied rows without page',async()=>{const filter={type:'online' as const,from:'2026-11-01',to:'2026-11-19'};await api.getOrdersReport(filter,2);await api.exportOrdersReport(filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/orders','/admin/reports/orders']);expect(calls[0].params).toEqual({...filter,page:2});expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('uses paginated tax associations and unpaginated authenticated XLSX without dates or tenant',async()=>{await api.getTaxAssociationsReport(2);await api.exportTaxAssociationsReport();const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/tax-associations','/admin/reports/tax-associations']);expect(calls[0].params).toEqual({page:2});expect(calls[1].params).toEqual({format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
for(const kind of adminReportKinds)it('requests '+kind+' JSON and XLSX using the same authorized filters',async()=>{const filter={...(kind==='inventory-value'?{}:{from:'2026-11-01',to:'2026-11-19'}),...(['employee-product-sales','work-shifts','payroll','sales-vs-labor'].includes(kind)?{employee_id:21,role:'waiter' as const}:{})};await api.getAdminReport(kind,filter);await api.exportAdminReport(kind,filter);const calls=adapter.calls.allArgs().map(([c])=>c);expect(calls.map(c=>c.url)).toEqual(['/admin/reports/'+kind,'/admin/reports/'+kind]);expect(calls[0].params).toEqual(filter);expect(calls[1].params).toEqual({...filter,format:'xlsx'});expect(calls[1].responseType).toBe('blob');for(const c of calls)expect(c.headers.get('Authorization')).toBe('Bearer token');});
it('decodes validation blobs for the seven reports',async()=>{adapter.and.callFake(config=>Promise.reject(new AxiosError('Validation','ERR_BAD_REQUEST',config,undefined,{config,status:422,statusText:'Invalid',headers:new AxiosHeaders(),data:new Blob([JSON.stringify({errors:{employee_id:['Invalid employee']}})],{type:'application/json'})})));try{await api.exportAdminReport('employee-product-sales',{from:'2026-11-01',to:'2026-11-19',employee_id:99});fail('Expected validation');}catch(error){expect((error as AxiosError<{errors:{employee_id:string[]}}>).response?.data.errors.employee_id).toEqual(['Invalid employee']);}});
it('sends employee search with pagination and self exclusion without a restaurant identifier',async()=>{
 await api.getEmployees(2,true,'Mariana');
 const config=adapter.calls.mostRecent().args[0];
 expect(config.url).toBe('/admin/employees');expect(config.params).toEqual({page:2,exclude_self:1,search:'Mariana'});
 expect(config.headers.get('Authorization')).toBe('Bearer token');
});
});
