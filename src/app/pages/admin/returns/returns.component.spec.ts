import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { AdminModule } from '../admin.module';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { ReturnableOrderItem } from '../../../services/order-item-return.models';
import { ReturnsComponent } from './returns.component';

const item: ReturnableOrderItem = {id: 21, order_id: 7, menu_item_id: 3, quantity: 3, quantity_returned: 1, unit_price: '12.00', modifiers: 'Sin cebolla', kitchen_notes: null, station: 'kitchen', status: 'ready', cancelled: false, menu_item: {id: 3, name: 'Sopa', legal_age_required: false}};
const response = (data: unknown) => ({data} as never);
const failure = (status: number) => ({isAxiosError: true, response: {status, data: {message: 'Validation failed', errors: {amount: ['Saldo insuficiente']}}}});
describe('Administrator line item returns', () => {
  let fixture: ComponentFixture<ReturnsComponent>, component: ReturnsComponent, api: jasmine.SpyObj<ApiService>, session: SessionService;
  beforeEach(() => {
    sessionStorage.clear();
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getReturnableOrderItems', 'recordOrderItemReturn', 'getRestaurantSettings']);
    api.getReturnableOrderItems.and.resolveTo(response({data: [item]}));
    api.getRestaurantSettings.and.resolveTo(response({data: {currency: 'MXN'}}));
    api.recordOrderItemReturn.and.resolveTo(response({data: {id: 99}}));
    TestBed.configureTestingModule({imports: [AdminModule], providers: [provideRouter([]), {provide: ApiService, useValue: api}, {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap({})}}}]});
    session = TestBed.inject(SessionService);
    session.start({access_token: 'admin-a', user: {id: 1, name: 'Admin', user_type: 'employee', locale: 'es', employee: {role: 'admin'}}});
    fixture = TestBed.createComponent(ReturnsComponent); component = fixture.componentInstance; fixture.detectChanges();
  });
  afterEach(() => {fixture.destroy(); session.clear(); sessionStorage.clear();});
  async function load() {component['lookup'].controls.order.setValue('7'); await component['load'](); fixture.detectChanges();}
  async function prepare() {
    await load(); component['choose'](item);
    component['form'].setValue({quantity: 1, amount: '10.25', tax_amount: '0.80', reason: '  Devolución realizada  ', returned_at: '2020-01-02T12:34:56'}); fixture.detectChanges();
  }
  it('loads real quantities, modifiers and currency without guessing net refundable amounts', async () => {
    await load(); expect(api.getReturnableOrderItems).toHaveBeenCalledOnceWith(7);
    const text = fixture.nativeElement.querySelector('tbody').textContent;
    expect(text).toContain('Sopa'); expect(text).toContain('Sin cebolla'); expect(text).toContain('12,00'); expect(component['items']()).toEqual([item]);
  });
  for (const id of ['', '-1', '0', '1.5', 'abc', '9007199254740992']) it('rejects unsafe order ID ' + id, async () => {
    component['lookup'].controls.order.setValue(id); await component['load'](); expect(api.getReturnableOrderItems).not.toHaveBeenCalled();
  });
  it('does not offer fully returned items', async () => {
    const full = {...item, quantity_returned: 3}; api.getReturnableOrderItems.and.resolveTo(response({data: [full]})); await load();
    component['choose'](full); expect(component['selected']()).toBeNull(); expect(fixture.nativeElement.querySelector('tbody button').disabled).toBeTrue();
  });
  it('shows empty items and clears the previous order on a failed lookup', async () => {
    api.getReturnableOrderItems.and.resolveTo(response({data: []})); await load(); expect(fixture.nativeElement.textContent).toContain('No hay partidas');
    api.getReturnableOrderItems.and.rejectWith(failure(404)); await load(); expect(component['items']()).toBeNull();
  });
  for (const patch of [{quantity: 3}, {quantity: 1.5}, {quantity: 0}, {amount: '-1'}, {amount: '1.001'}, {amount: '100000000'}, {tax_amount: '-0.01'}, {tax_amount: '1e2'}, {reason: ' '}, {reason: 'a'.repeat(1001)}, {returned_at: '2099-01-01T00:00:00'}, {returned_at: '2020-02-30T12:00:00'}]) it('validates input ' + JSON.stringify(patch).slice(0, 80), async () => {
    await prepare(); component['form'].patchValue(patch); await component['save'](); expect(api.recordOrderItemReturn).not.toHaveBeenCalled();
  });
  it('sends exact money strings, trimmed reason, UTC date and a UUID; refreshes after success', async () => {
    await prepare(); await component['save'](); const [order, line, payload, key] = api.recordOrderItemReturn.calls.mostRecent().args;
    expect([order, line]).toEqual([7, 21]); expect(payload).toEqual({quantity: 1, amount: '10.25', tax_amount: '0.80', reason: 'Devolución realizada', returned_at: new Date('2020-01-02T12:34:56').toISOString().slice(0, 19).replace('T', ' ')});
    expect(key).toMatch(/^[0-9a-f-]{36}$/); expect(component['receipt']()).toBe(99); expect(component['pending']()).toBeNull(); expect(api.getReturnableOrderItems).toHaveBeenCalledTimes(2);
  });
  it('allows zero consumption and tax for a free item', async () => {await prepare(); component['form'].patchValue({amount: '0', tax_amount: '0'}); await component['save'](); expect(api.recordOrderItemReturn).toHaveBeenCalled();});
  it('preserves a successful receipt if refreshing the items fails', async () => {await prepare(); api.getReturnableOrderItems.and.rejectWith(failure(503)); await component['save'](); expect(component['receipt']()).toBe(99); expect(component['items']()).toBeNull(); expect(component['pending']()).toBeNull();});
  it('surfaces backend balance errors and permits correction with a new key', async () => {
    await prepare(); api.recordOrderItemReturn.and.rejectWith(failure(422)); await component['save'](); fixture.detectChanges(); const oldKey = api.recordOrderItemReturn.calls.mostRecent().args[3];
    expect(fixture.nativeElement.querySelector('dialog').textContent).toContain('Saldo insuficiente'); expect(component['pending']()).toBeNull();
    component['form'].controls.amount.setValue('1'); api.recordOrderItemReturn.and.resolveTo(response({data: {id: 100}})); await component['save'](); expect(api.recordOrderItemReturn.calls.mostRecent().args[3]).not.toBe(oldKey);
  });
  for (const status of [0, 500, 408]) it('keeps immutable data and key after uncertain failure ' + status, async () => {
    await prepare(); api.recordOrderItemReturn.and.rejectWith(failure(status)); await component['save'](); const first = api.recordOrderItemReturn.calls.mostRecent().args;
    component['form'].controls.amount.setValue('99'); component['cancel'](); expect(component['selected']()).toBe(item); await component['load']();
    api.recordOrderItemReturn.and.resolveTo(response({data: {id: 99}})); await component['save'](); expect(api.recordOrderItemReturn.calls.mostRecent().args).toEqual(first);
  });
  it('recovers the same attempt after reloading the component', async () => {
    await prepare(); api.recordOrderItemReturn.and.rejectWith(failure(0)); await component['save'](); const first = api.recordOrderItemReturn.calls.mostRecent().args;
    fixture.destroy(); fixture = TestBed.createComponent(ReturnsComponent); component = fixture.componentInstance; fixture.detectChanges(); expect(component['pending']()?.key).toBe(first[3]);
    api.recordOrderItemReturn.and.resolveTo(response({data: {id: 99}})); await component['save'](); expect(api.recordOrderItemReturn.calls.mostRecent().args).toEqual(first);
  });
  it('ignores corrupt stored attempts', () => {sessionStorage.setItem('delishio.return-attempt.1', '{"payload": {}}'); component['restoreAttempt'](); expect(component['pending']()).toBeNull();});
  it('blocks duplicate clicks while a request is in flight', async () => {
    await prepare(); let finish!: (value: never) => void; api.recordOrderItemReturn.and.returnValue(new Promise(resolve => finish = resolve));
    const pending = component['save'](); await component['save'](); expect(api.recordOrderItemReturn).toHaveBeenCalledTimes(1); finish(response({data: {id: 99}})); await pending;
  });
  it('clears data and ignores late success after a session change', async () => {
    await prepare(); let finish!: (value: never) => void; api.recordOrderItemReturn.and.returnValue(new Promise(resolve => finish = resolve)); const pending = component['save']();
    session.start({access_token: 'admin-b', user: {...session.user!, id: 2}}); expect(component['items']()).toBeNull(); expect(component['selected']()).toBeNull(); finish(response({data: {id: 99}})); await pending; expect(component['receipt']()).toBeNull();
  });
  it('redirects on forbidden access', async () => {const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true); api.getReturnableOrderItems.and.rejectWith(failure(403)); await load(); expect(session.token).toBeNull(); expect(navigate).toHaveBeenCalledWith(['/login']);});
  it('redirects after the Axios interceptor clears an expired session', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    api.getReturnableOrderItems.and.callFake(() => {session.clear(); return Promise.reject(failure(401));});
    await load(); expect(navigate).toHaveBeenCalledWith(['/login']); expect(component['items']()).toBeNull();
  });
  it('loads an order linked from the report', async () => {
    Object.defineProperty(TestBed.inject(ActivatedRoute).snapshot, 'queryParamMap', {value: convertToParamMap({order: '7'})});
    fixture.destroy(); fixture = TestBed.createComponent(ReturnsComponent); component = fixture.componentInstance; fixture.detectChanges(); await fixture.whenStable();
    expect(api.getReturnableOrderItems).toHaveBeenCalledOnceWith(7);
  });
  it('ignores late data after leaving the page', async () => {
    let finish!: (value: never) => void; api.getReturnableOrderItems.and.returnValue(new Promise(resolve => finish = resolve));
    component['lookup'].controls.order.setValue('7'); const pending = component['load'](); fixture.destroy(); finish(response({data: [item]})); await pending; expect(component['items']()).toBeNull();
  });
  it('does not recover an attempt belonging to another signed-in user', async () => {
    await prepare(); api.recordOrderItemReturn.and.rejectWith(failure(0)); await component['save']();
    session.start({access_token: 'admin-b', user: {...session.user!, id: 2}}); fixture.destroy();
    fixture = TestBed.createComponent(ReturnsComponent); component = fixture.componentInstance; fixture.detectChanges(); expect(component['pending']()).toBeNull();
  });
});
