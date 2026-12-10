import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WaiterModule } from '../waiter.module';
import { CheckoutComponent } from './checkout.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { CheckoutQuote, WaiterOrder } from '../../../services/waiter-order.models';
const response = (data: unknown) => ({ data: { data } }) as never;
const order = {
  id: 7,
  source: 'pos',
  status: 'sent',
  sent_at: '2026-11-13T12:00:00Z',
  closed_at: null,
  customer_id: null,
  items: [],
} as unknown as WaiterOrder;
const quote: CheckoutQuote = {
  currency: 'MXN',
  subtotal: '100.00',
  discount_total: '0.00',
  tax_total: '10.00',
  loyalty_redeemed_amount: '0.00',
  tip_amount: '5.00',
  surcharge_total: '2.80',
  total: '117.80',
  card_amount: '75.00',
  card_charge_total: '77.80',
  payment_base_total: '115.00',
  payment_total: '117.80',
  payment_difference: '0.00',
  points_redeemed: '0.00',
  points_earned: '100.00',
  points_balance: '100.00',
};
describe('Waiter checkout', () => {
  let component: CheckoutComponent,
    fixture: ComponentFixture<CheckoutComponent>,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService;
  beforeEach(() => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'linkWaiterCustomer',
      'previewWaiterCheckout',
      'closeWaiterOrder',
    ]);
    api.linkWaiterCustomer.and.resolveTo(response({ ...order, customer_id: 20 }));
    api.previewWaiterCheckout.and.resolveTo(response(quote));
    api.closeWaiterOrder.and.resolveTo(
      response({ ...order, status: 'closed', closed_at: '2026-11-13T12:01:00Z' }),
    );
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
    fixture = TestBed.createComponent(CheckoutComponent);
    component = fixture.componentInstance;
    component.order = order;
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  it('prints only recorded payments and retains server amounts and loyalty details', () => {
    const print = spyOn(window, 'print');
    component['printReceipt']();
    expect(print).not.toHaveBeenCalled();
    component.order = {
      ...order,
      status: 'closed',
      closed_at: '2026-11-13T12:01:00Z',
      total: '126.66',
      payments: [
        {
          id: 1,
          method: 'card',
          amount: '123.45',
          surcharge_amount: '3.21',
          created_at: '2026-11-13T12:01:00Z',
        },
      ],
      loyalty_transactions: [
        {
          id: 2,
          type: 'earn',
          points: '27',
          base_amount: '100.00',
          created_at: '2026-11-13T12:01:00Z',
        },
      ],
    };
    fixture.detectChanges();
    const receipt = fixture.nativeElement.querySelector('.d-receipt');
    expect(receipt.textContent).toContain('Comprobante de pago');
    expect(receipt.textContent).toContain('123.45');
    expect(receipt.textContent).toContain('3.21');
    expect(receipt.textContent).toContain('27');
    expect(receipt.textContent).toContain('126.66');
    component['printReceipt']();
    expect(print).toHaveBeenCalledTimes(1);
    component.disabled = true;
    component['printReceipt']();
    expect(print).toHaveBeenCalledTimes(1);
    expect(api.closeWaiterOrder).not.toHaveBeenCalled();
  });
  it('links by UUID QR only and uses the returned order', async () => {
    component['openCustomer']();
    component['customerForm'].controls.qr_code.setValue('a9b306aa-750c-48d6-95a8-bf5788d95928');
    const changed = spyOn(component.changed, 'emit');
    await component['link']();
    expect(api.linkWaiterCustomer).toHaveBeenCalledOnceWith(
      7,
      'a9b306aa-750c-48d6-95a8-bf5788d95928',
    );
    expect(changed).toHaveBeenCalledWith(jasmine.objectContaining({ customer_id: 20 }));
  });
  it('rejects invalid QR and preserves unavailable customer errors', async () => {
    component['openCustomer']();
    component['customerForm'].controls.qr_code.setValue('20');
    await component['link']();
    expect(api.linkWaiterCustomer).not.toHaveBeenCalled();
    component['customerForm'].controls.qr_code.setValue('a9b306aa-750c-48d6-95a8-bf5788d95928');
    api.linkWaiterCustomer.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { qr_code: ['Unavailable'] } } },
    });
    await component['link']();
    expect(component['state'].error()?.fields['qr_code']).toEqual(['Unavailable']);
    expect(fixture.nativeElement.querySelectorAll('dialog')[0].open).toBeTrue();
  });
  it('allows linking drafts but not collecting payment before confirmation', async () => {
    component.order = { ...order, status: 'open', sent_at: null };
    component['open']();
    await component['calculate']();
    expect(api.previewWaiterCheckout).not.toHaveBeenCalled();
    expect(component['linkable']()).toBeTrue();
  });
  it('previews distinct methods and exact strings without calculated totals', async () => {
    component['open']();
    component['form'].patchValue({
      cash: '30.00',
      transfer: '10.00',
      card: '75.00',
      tip_amount: '5.00',
      redeem_points: '2.00',
    });
    await component['calculate']();
    expect(api.previewWaiterCheckout).toHaveBeenCalledOnceWith(7, {
      payments: [
        { method: 'cash', amount: '30.00' },
        { method: 'transfer', amount: '10.00' },
        { method: 'card', amount: '75.00' },
      ],
      tip_amount: '5.00',
      redeem_points: '2.00',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.quote').textContent).toContain('117,80');
  });
  it('assigns the card remainder supplied by the server then recalculates', async () => {
    component['open']();
    component['form'].patchValue({ cash: '40.00', card: '999', tip_amount: '5' });
    await component['calculate'](true);
    expect(api.previewWaiterCheckout.calls.argsFor(0)[1].payments).toEqual([
      { method: 'cash', amount: '40.00' },
    ]);
    expect(api.previewWaiterCheckout.calls.argsFor(1)[1].payments).toEqual([
      { method: 'cash', amount: '40.00' },
      { method: 'card', amount: '75.00' },
    ]);
  });
  it('omits zero card remainder', async () => {
    api.previewWaiterCheckout.and.resolveTo(response({ ...quote, card_amount: '0.00' }));
    component['open']();
    component['form'].controls.cash.setValue('115');
    await component['calculate'](true);
    expect(component['form'].controls.card.value).toBe('');
    expect(api.previewWaiterCheckout.calls.argsFor(1)[1].payments).toEqual([
      { method: 'cash', amount: '115' },
    ]);
  });
  for (const value of ['0', '-1', '1e2', '1.001', '100000000'])
    it('rejects invalid payment ' + value, async () => {
      component['open']();
      component['form'].controls.cash.setValue(value);
      await component['calculate']();
      expect(api.previewWaiterCheckout).not.toHaveBeenCalled();
    });
  it('requires nonnegative tip and bounded redemption', async () => {
    component['open']();
    component['form'].patchValue({ tip_amount: '-1', redeem_points: '10000000000' });
    await component['calculate']();
    expect(api.previewWaiterCheckout).not.toHaveBeenCalled();
  });
  it('invalidates review after any amount changes', async () => {
    component['open']();
    await component['calculate']();
    component['form'].controls.tip_amount.setValue('1');
    expect(component['quote']()).toBeNull();
    await component['close']();
    expect(api.closeWaiterOrder).not.toHaveBeenCalled();
  });
  it('blocks closing with nonzero difference or without review', async () => {
    component['open']();
    await component['close']();
    api.previewWaiterCheckout.and.resolveTo(response({ ...quote, payment_difference: '-1.00' }));
    await component['calculate']();
    await component['close']();
    expect(api.closeWaiterOrder).not.toHaveBeenCalled();
  });
  it('closes using exact reviewed payload and returned order', async () => {
    component['open']();
    component['form'].controls.cash.setValue('115.00');
    await component['calculate']();
    const changed = spyOn(component.changed, 'emit');
    await component['close']();
    expect(api.closeWaiterOrder).toHaveBeenCalledOnceWith(7, {
      payments: [{ method: 'cash', amount: '115.00' }],
      tip_amount: '0',
      redeem_points: '0',
    });
    expect(changed).toHaveBeenCalledWith(jasmine.objectContaining({ status: 'closed' }));
    expect(component['quote']()).toBeNull();
  });
  it('invalidates a failed close and never retries automatically', async () => {
    component['open']();
    await component['calculate']();
    api.closeWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 409 } });
    await component['close']();
    await component['close']();
    expect(api.closeWaiterOrder).toHaveBeenCalledTimes(1);
    expect(component['quote']()).toBeNull();
    expect(component['state'].error()?.status).toBe(409);
  });
  it('preserves input on insufficient points', async () => {
    component['open']();
    component['form'].controls.redeem_points.setValue('100');
    api.previewWaiterCheckout.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { redeem_points: ['Insufficient points'] } } },
    });
    await component['calculate']();
    expect(component['form'].controls.redeem_points.value).toBe('100');
    expect(component['state'].error()?.fields['redeem_points']).toEqual(['Insufficient points']);
  });
  it('blocks duplicate closing requests', async () => {
    component['open']();
    await component['calculate']();
    let finish!: (value: never) => void;
    api.closeWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['close']();
    await component['close']();
    expect(api.closeWaiterOrder).toHaveBeenCalledTimes(1);
    finish(response(order));
    await pending;
  });
  it('ignores previous session quotes before a second preview', async () => {
    component['open']();
    let finish!: (value: never) => void;
    api.previewWaiterCheckout.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['calculate'](true);
    session.start({ access_token: 'other', user: session.user! });
    finish(response(quote));
    await pending;
    expect(component['quote']()).toBeNull();
    expect(api.previewWaiterCheckout).toHaveBeenCalledTimes(1);
  });
  for (const status of ['closed', 'cancelled'] as const)
    it('blocks linking and payment for ' + status, async () => {
      component.order = { ...order, status };
      await component['calculate']();
      expect(component['linkable']()).toBeFalse();
      expect(api.previewWaiterCheckout).not.toHaveBeenCalled();
    });
  it('does not expose POS checkout for online orders', () => {
    component.order = { ...order, source: 'customer_app' };
    expect(component['linkable']()).toBeFalse();
    expect(component['payable']()).toBeFalse();
  });
  it('clears forbidden access', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['open']();
    api.previewWaiterCheckout.and.rejectWith({ isAxiosError: true, response: { status: 403 } });
    await component['calculate']();
    expect(session.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
  it('links a scanned UUID exactly once using the real link endpoint contract', async () => {
    component['openCustomer']();
    component['startScanning']();
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(api.linkWaiterCustomer).toHaveBeenCalledOnceWith(
      7,
      'a9b306aa-750c-48d6-95a8-bf5788d95928',
    );
    expect(component['scanning']()).toBeFalse();
  });
  it('rejects scanned non-customer content', async () => {
    component['openCustomer']();
    component['startScanning']();
    await component['scanned']('https://example.test');
    expect(api.linkWaiterCustomer).not.toHaveBeenCalled();
  });
  it('does not link after the target order changes', async () => {
    component['openCustomer']();
    component['startScanning']();
    component.order = { ...order, id: 8 };
    component.ngOnChanges();
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(api.linkWaiterCustomer).not.toHaveBeenCalled();
  });
  it('does not link after the session changes', async () => {
    component['openCustomer']();
    component['startScanning']();
    session.start({ access_token: 'other', user: session.user! });
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(api.linkWaiterCustomer).not.toHaveBeenCalled();
  });
  it('stops scanning when the dialog closes and retains manual entry', async () => {
    component['openCustomer']();
    component['startScanning']();
    component['stopScanning']();
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(api.linkWaiterCustomer).not.toHaveBeenCalled();
    component['customerForm'].controls.qr_code.setValue('a9b306aa-750c-48d6-95a8-bf5788d95928');
    await component['link']();
    expect(api.linkWaiterCustomer).toHaveBeenCalledTimes(1);
  });
  it('retains backend validation errors after a scan and does not retry the write', async () => {
    component['openCustomer']();
    component['startScanning']();
    api.linkWaiterCustomer.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { qr_code: ['Unavailable'] } } },
    });
    await component['scanned']('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(component['scanning']()).toBeFalse();
    expect(component['state'].error()?.fields['qr_code']).toEqual(['Unavailable']);
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    expect(api.linkWaiterCustomer).toHaveBeenCalledTimes(1);
  });
  it('ignores a link result after navigating away', async () => {
    component['openCustomer']();
    component['customerForm'].controls.qr_code.setValue('a9b306aa-750c-48d6-95a8-bf5788d95928');
    let finish!: (value: never) => void;
    api.linkWaiterCustomer.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const changed = spyOn(component.changed, 'emit');
    const pending = component['link']();
    fixture.destroy();
    finish(response({ ...order, customer_id: 20 }));
    await pending;
    expect(changed).not.toHaveBeenCalled();
  });
});
