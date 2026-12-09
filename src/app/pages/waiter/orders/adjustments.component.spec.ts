import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WaiterModule } from '../waiter.module';
import { AdjustmentsComponent } from './adjustments.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { WaiterOrder } from '../../../services/waiter-order.models';
const response = (data: unknown) => ({ data: { data } }) as never;
const order = {
  id: 7,
  status: 'open',
  sent_at: null,
  closed_at: null,
  items: [{ id: 8, menu_item_id: 3, cancelled: false, menu_item: { name: 'Soup' } }],
  discounts: [],
  tax_exemptions: [],
} as unknown as WaiterOrder;
describe('Waiter order adjustments', () => {
  let component: AdjustmentsComponent,
    fixture: ComponentFixture<AdjustmentsComponent>,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService;
  beforeEach(() => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'discountWaiterOrder',
      'courtesyWaiterOrder',
      'exemptWaiterOrder',
      'cancelWaiterOrder',
      'cancelWaiterOrderItem',
    ]);
    for (const method of [
      api.discountWaiterOrder,
      api.courtesyWaiterOrder,
      api.exemptWaiterOrder,
      api.cancelWaiterOrder,
      api.cancelWaiterOrderItem,
    ])
      method.and.resolveTo(response({ ...order, total: '18.00' }));
    TestBed.configureTestingModule({
      imports: [WaiterModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'waiter-a',
      user: {
        id: 1,
        name: 'Waiter',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'waiter' },
      },
    });
    fixture = TestBed.createComponent(AdjustmentsComponent);
    component = fixture.componentInstance;
    component.order = order;
    fixture.detectChanges();
  });
  afterEach(() => session.clear());
  for (const action of ['discount', 'courtesy', 'cancel', 'cancelItem'] as const)
    it('toggles PIN for ' + action + ' without submitting or changing validation', () => {
      component.order = { ...order, status: 'sent', sent_at: '2026-11-13T12:00:00Z' };
      component['open'](action);
      component['form'].controls.pin.setValue('004821');
      fixture.detectChanges();
      const field = fixture.nativeElement.querySelector('#adjustment-pin') as HTMLInputElement,
        button = fixture.nativeElement.querySelector(
          'button[aria-controls="adjustment-pin"]',
        ) as HTMLButtonElement;
      const before = component['form'].getRawValue(),
        valid = component['form'].valid;
      expect(field.type).toBe('password');
      expect(button.type).toBe('button');
      button.click();
      fixture.detectChanges();
      expect(field.type).toBe('text');
      expect(field.value).toBe('004821');
      expect(button.getAttribute('aria-pressed')).toBe('true');
      expect(button.getAttribute('aria-label')).toBe('Ocultar PIN de Administrador');
      expect(component['form'].getRawValue()).toEqual(before);
      expect(component['form'].valid).toBe(valid);
      for (const method of [
        api.discountWaiterOrder,
        api.courtesyWaiterOrder,
        api.cancelWaiterOrder,
        api.cancelWaiterOrderItem,
      ])
        expect(method).not.toHaveBeenCalled();
      button.click();
      fixture.detectChanges();
      expect(field.type).toBe('password');
      expect(button.getAttribute('aria-pressed')).toBe('false');
    });
  it('preserves PIN validation while visible and hides it after a rejected authorization', async () => {
    component['open']('courtesy');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[aria-controls="adjustment-pin"]').click();
    fixture.detectChanges();
    component['form'].controls.pin.setValue('abc');
    await component['save']();
    expect(api.courtesyWaiterOrder).not.toHaveBeenCalled();
    component['form'].controls.pin.setValue('004821');
    api.courtesyWaiterOrder.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { message: 'Invalid PIN' } },
    });
    await component['save']();
    fixture.detectChanges();
    expect(api.courtesyWaiterOrder).toHaveBeenCalledOnceWith(7, '004821');
    expect(fixture.nativeElement.querySelector('#adjustment-pin').type).toBe('password');
    expect(component['pinVisible']()).toBeFalse();
    expect(component['form'].controls.pin.value).toBe('');
  });
  it('hides the PIN after dismissing or reopening and keeps PIN-free flows unchanged', () => {
    component['open']('courtesy');
    component['pinVisible'].set(true);
    component['clearPin']();
    expect(component['pinVisible']()).toBeFalse();
    component['pinVisible'].set(true);
    component['open']('discount');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#adjustment-pin').type).toBe('password');
    for (const action of ['exempt', 'cancel', 'cancelItem'] as const) {
      component['open'](action);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#adjustment-pin')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('button[aria-controls="adjustment-pin"]'),
      ).toBeNull();
    }
  });
  it('uses English visibility labels and disables the eye while saving', async () => {
    fixture.destroy();
    session.start({ access_token: 'waiter-a', user: { ...session.user!, locale: 'en' } });
    fixture = TestBed.createComponent(AdjustmentsComponent);
    component = fixture.componentInstance;
    component.order = order;
    fixture.detectChanges();
    component['open']('courtesy');
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector(
      'button[aria-controls="adjustment-pin"]',
    ) as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Show Administrator PIN');
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Hide Administrator PIN');
    let finish!: (value: never) => void;
    api.courtesyWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    component['form'].controls.pin.setValue('004821');
    const pending = component['save']();
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    finish(response(order));
    await pending;
    fixture.detectChanges();
    expect(component['pinVisible']()).toBeFalse();
  });
  it('submits a whole-order percentage with PIN and server-owned identity', async () => {
    component['open']('discount');
    component['form'].patchValue({ value: '10.25', pin: '004821' });
    const changed = spyOn(component.changed, 'emit');
    await component['save']();
    expect(api.discountWaiterOrder).toHaveBeenCalledOnceWith(7, {
      percentage: '10.25',
      pin: '004821',
    });
    expect(changed).toHaveBeenCalledWith(jasmine.objectContaining({ total: '18.00' }));
    expect(component['form'].controls.pin.value).toBe('');
  });
  it('switches to item amount without sending percentage', async () => {
    component['open']('discount');
    component['form'].patchValue({ scope: '8', method: 'amount', value: '12.50', pin: '4821' });
    await component['save']();
    expect(api.discountWaiterOrder).toHaveBeenCalledOnceWith(7, {
      order_item_id: 8,
      amount: '12.50',
      pin: '4821',
    });
  });
  for (const value of ['0', '-1', '100.01', '1.001', '1e2'])
    it('rejects invalid percentage ' + value, async () => {
      component['open']('discount');
      component['form'].patchValue({ value, pin: '4821' });
      await component['save']();
      expect(api.discountWaiterOrder).not.toHaveBeenCalled();
    });
  for (const pin of ['123', '1234567', 'abcd', '12 34'])
    it('rejects invalid PIN ' + pin, async () => {
      component['open']('courtesy');
      component['form'].controls.pin.setValue(pin);
      await component['save']();
      expect(api.courtesyWaiterOrder).not.toHaveBeenCalled();
    });
  it('applies courtesy with PIN only, ignoring old discount fields', async () => {
    component['open']('courtesy');
    component['form'].patchValue({ scope: '8', value: '90', pin: '4821', reason: 'unused' });
    await component['save']();
    expect(api.courtesyWaiterOrder).toHaveBeenCalledOnceWith(7, '4821');
  });
  it('exempts a selected item with reason and no PIN', async () => {
    component['open']('exempt');
    component['form'].patchValue({ scope: '8', reason: ' Tax certificate ', pin: '4821' });
    await component['save']();
    expect(api.exemptWaiterOrder).toHaveBeenCalledOnceWith(7, {
      order_item_id: 8,
      reason: 'Tax certificate',
    });
  });
  it('requires a reason and rejects oversized UTF8 text', async () => {
    component['open']('exempt');
    for (const reason of ['', '  ', 'é'.repeat(32768)]) {
      component['form'].controls.reason.setValue(reason);
      await component['save']();
    }
    expect(api.exemptWaiterOrder).not.toHaveBeenCalled();
  });
  it('rejects foreign or cancelled target items', async () => {
    component.order = { ...order, items: [{ ...order.items[0], cancelled: true }] };
    component['open']('discount');
    component['form'].patchValue({ scope: '8', value: '1', pin: '4821' });
    await component['save']();
    expect(api.discountWaiterOrder).not.toHaveBeenCalled();
    component['form'].controls.scope.setValue('999');
    await component['save']();
    expect(api.discountWaiterOrder).not.toHaveBeenCalled();
  });
  it('cancels an unsent order without requesting or submitting PIN', async () => {
    component['open']('cancel');
    component['form'].patchValue({ reason: 'Wrong order', pin: '4821' });
    expect(component['requiresPin']()).toBeFalse();
    await component['save']();
    expect(api.cancelWaiterOrder).toHaveBeenCalledOnceWith(7, { reason: 'Wrong order' });
  });
  it('requires PIN for sent item cancellation even if status remains open', async () => {
    component.order = { ...order, sent_at: '2026-11-13T12:00:00Z' };
    component['open']('cancelItem');
    component['form'].controls.reason.setValue('Wrong item');
    await component['save']();
    expect(api.cancelWaiterOrderItem).not.toHaveBeenCalled();
    component['form'].controls.pin.setValue('4821');
    await component['save']();
    expect(api.cancelWaiterOrderItem).toHaveBeenCalledOnceWith(7, 8, {
      reason: 'Wrong item',
      pin: '4821',
    });
  });
  it('requires PIN when order status is sent', async () => {
    component.order = { ...order, status: 'sent' };
    component['open']('cancel');
    component['form'].controls.reason.setValue('Wrong');
    await component['save']();
    expect(api.cancelWaiterOrder).not.toHaveBeenCalled();
  });
  for (const status of ['closed', 'cancelled'] as const)
    it('does not adjust ' + status + ' orders', async () => {
      component.order = { ...order, status };
      component['open']('discount');
      await component['save']();
      expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
      expect(api.discountWaiterOrder).not.toHaveBeenCalled();
    });
  it('keeps reason and server errors but erases failed PIN', async () => {
    component['open']('cancel');
    component.order = { ...order, status: 'sent' };
    component['form'].patchValue({ reason: 'Wrong', pin: '4821' });
    api.cancelWaiterOrder.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { pin: ['Invalid PIN'] } } },
    });
    await component['save']();
    expect(component['form'].controls.pin.value).toBe('');
    expect(component['form'].controls.reason.value).toBe('Wrong');
    expect(component['state'].error()?.fields['pin']).toEqual(['Invalid PIN']);
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
  });
  it('shows throttling without retrying automatically', async () => {
    component['open']('courtesy');
    component['form'].controls.pin.setValue('4821');
    api.courtesyWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 429 } });
    await component['save']();
    expect(api.courtesyWaiterOrder).toHaveBeenCalledTimes(1);
    expect(component['state'].error()?.status).toBe(429);
    expect(component['form'].controls.pin.value).toBe('');
  });
  it('blocks duplicate requests and ignores prior-session responses', async () => {
    component['open']('courtesy');
    component['form'].controls.pin.setValue('4821');
    let finish!: (value: never) => void;
    api.courtesyWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const changed = spyOn(component.changed, 'emit');
    const pending = component['save']();
    await component['save']();
    expect(api.courtesyWaiterOrder).toHaveBeenCalledTimes(1);
    session.start({ access_token: 'other', user: session.user! });
    finish(response(order));
    await pending;
    expect(changed).not.toHaveBeenCalled();
  });
  it('erases PIN after dismissing the dialog', () => {
    component['open']('courtesy');
    component['form'].controls.pin.setValue('4821');
    component['clearPin']();
    expect(component['form'].controls.pin.value).toBe('');
  });
  it('clears access on forbidden response', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['open']('courtesy');
    component['form'].controls.pin.setValue('4821');
    api.courtesyWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 403 } });
    await component['save']();
    expect(session.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
