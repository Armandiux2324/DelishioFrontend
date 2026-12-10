import { DOCUMENT } from '@angular/common';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WaiterModule } from '../waiter.module';
import { OrdersComponent } from './orders.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { WaiterOrder } from '../../../services/waiter-order.models';
const item = {
  id: 8,
  order_id: 7,
  menu_item_id: 3,
  quantity: 2,
  unit_price: '10.00',
  modifiers: null,
  kitchen_notes: null,
  station: 'kitchen' as const,
  status: 'pending' as const,
  cancelled: false,
  menu_item: { id: 3, name: 'Soup', legal_age_required: false },
};
const order: WaiterOrder = {
  id: 7,
  restaurant_id: 1,
  waiter_employee_id: 1,
  customer_id: null,
  source: 'pos',
  service_type: 'takeout',
  table_number: null,
  delivery_address: null,
  delivery_fee: '0.00',
  status: 'sent',
  sent_at: '2026-11-12T12:01:00Z',
  created_at: '2026-11-12T12:00:00Z',
  closed_at: null,
  subtotal: '20.00',
  tax_total: '2.00',
  discount_total: '0.00',
  loyalty_redeemed_amount: '0.00',
  surcharge_total: '0.00',
  tip_amount: '0.00',
  total: '22.00',
  items: [item],
};
const response = (data: unknown) => ({ data }) as never,
  page = (rows: unknown[], current = 1, last = 1) =>
    response({ data: rows, meta: { current_page: current, last_page: last, total: rows.length } });
describe('Waiter preparation polling RFM004', () => {
  let fixture: ComponentFixture<OrdersComponent>,
    component: OrdersComponent,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService,
    document: Document;
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getWaiterOrders',
      'getWaiterOrder',
      'getWaiterMenu',
      'getWaiterMenu',
      'confirmWaiterOrder',
    ]);
    api.getWaiterMenu.and.resolveTo(page([]));
    api.getWaiterOrders.and.resolveTo(page([order]));
    api.getWaiterOrder.and.resolveTo(response({ data: order }));
    api.getWaiterMenu.and.resolveTo(page([]));
    api.confirmWaiterOrder.and.resolveTo(response({ data: order }));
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
    document = TestBed.inject(DOCUMENT);
    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    component['stopTimer']();
    api.getWaiterOrders.calls.reset();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  function polling(test: () => void) {
    return fakeAsync(() => {
      try {
        test();
      } finally {
        fixture.destroy();
      }
    });
  }
  function detail() {
    void component['show'](7);
    tick();
    fixture.detectChanges();
    api.getWaiterOrder.calls.reset();
  }
  it(
    'refreshes the current list page every five seconds',
    polling(() => {
      component['pagination'].set({ current_page: 2, last_page: 2, total: 2 });
      api.getWaiterOrders.and.resolveTo(page([order], 2, 2));
      component['schedule']();
      tick(4999);
      expect(api.getWaiterOrders).not.toHaveBeenCalled();
      tick(1);
      expect(api.getWaiterOrders).toHaveBeenCalledOnceWith(2);
      tick(5000);
      expect(api.getWaiterOrders).toHaveBeenCalledTimes(2);
    }),
  );
  it(
    'updates pending to in_preparation and ready without replacing the detail or checkout component',
    polling(() => {
      detail();
      const originalCheckout = fixture.nativeElement.querySelector('app-order-checkout');
      api.getWaiterOrder.and.resolveTo(
        response({ data: { ...order, items: [{ ...item, status: 'in_preparation' }] } }),
      );
      tick(5000);
      fixture.detectChanges();
      expect(component['order']()?.items[0].status).toBe('in_preparation');
      expect(fixture.nativeElement.textContent).toContain('En preparación');
      expect(fixture.nativeElement.querySelector('app-order-checkout')).toBe(originalCheckout);
      api.getWaiterOrder.and.resolveTo(
        response({ data: { ...order, items: [{ ...item, status: 'ready' }] } }),
      );
      tick(5000);
      fixture.detectChanges();
      expect(component['order']()?.items[0].status).toBe('ready');
      expect(fixture.nativeElement.textContent).toContain('Lista');
      expect(fixture.nativeElement.querySelector('app-order-checkout')).toBe(originalCheckout);
    }),
  );
  it(
    'preserves draft inputs while an item dialog is open and resumes after closing',
    polling(() => {
      detail();
      component['itemEditor'].open();
      component['itemForm'].patchValue({
        quantity: '3',
        modifiers: 'No salt',
        kitchen_notes: 'Warm',
      });
      tick(15000);
      expect(api.getWaiterOrder).not.toHaveBeenCalled();
      expect(component['itemForm'].controls.kitchen_notes.value).toBe('Warm');
      component['itemEditor'].close();
      tick(5000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
      expect(component['itemForm'].controls.quantity.value).toBe('3');
    }),
  );
  it(
    'pauses for nested checkout and authorization dialogs',
    polling(() => {
      detail();
      const dialog = document.createElement('dialog');
      fixture.nativeElement.appendChild(dialog);
      dialog.showModal();
      tick(10000);
      expect(api.getWaiterOrder).not.toHaveBeenCalled();
      dialog.close();
      dialog.remove();
      tick(5000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
    }),
  );
  it(
    'does not overlap a slow background request',
    polling(() => {
      detail();
      const ticket = fixture.nativeElement.querySelector('.ticket-panel') as HTMLElement;
      const top = ticket.getBoundingClientRect().top;
      let finish!: (value: never) => void;
      api.getWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
      tick(5000);
      tick(15000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
      expect(component['pollState'].busy()).toBeTrue();
      fixture.detectChanges();
      expect(component['controlsBusy']()).toBeFalse();
      expect(fixture.nativeElement.textContent).not.toContain('Cargando…');
      expect(ticket.getBoundingClientRect().top).toBe(top);
      expect(fixture.nativeElement.querySelector('.ticket-panel')).toBe(ticket);
      expect(
        fixture.nativeElement.querySelector('button[data-button-action="refresh"]').disabled,
      ).toBeFalse();
      finish(response({ data: order }));
      tick();
      expect(component['pollState'].busy()).toBeFalse();
    }),
  );
  it(
    'pauses when hidden and refreshes immediately when visible',
    polling(() => {
      detail();
      const hidden = spyOnProperty(document, 'hidden', 'get').and.returnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      tick(10000);
      expect(api.getWaiterOrder).not.toHaveBeenCalled();
      hidden.and.returnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      tick();
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
      tick(5000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(2);
    }),
  );
  it(
    'keeps the last detail on transient errors and retries',
    polling(() => {
      detail();
      api.getWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
      tick(5000);
      fixture.detectChanges();
      expect(component['order']()).toEqual(order);
      expect(fixture.nativeElement.querySelector('app-order-checkout')).not.toBeNull();
      expect(component['pollState'].error()?.status).toBe(503);
      api.getWaiterOrder.and.resolveTo(response({ data: order }));
      tick(5000);
      expect(component['pollState'].error()).toBeNull();
    }),
  );
  it(
    'recovers the view after the initial load fails',
    polling(() => {
      component['loadState'].error.set({ status: 503, message: 'Unavailable', fields: {} });
      component['schedule']();
      tick(5000);
      fixture.detectChanges();
      expect(component['loadState'].error()).toBeNull();
      expect(component['orders']()).toEqual([order]);
    }),
  );
  it(
    'stops after a missing order and permits manual retry',
    polling(() => {
      detail();
      api.getWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 404 } });
      tick(5000);
      tick(10000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
      api.getWaiterOrder.and.resolveTo(response({ data: order }));
      void component['refresh']();
      tick();
      tick(5000);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(3);
    }),
  );
  for (const status of ['closed', 'cancelled'] as const)
    it(
      'stops polling a ' + status + ' order',
      polling(() => {
        detail();
        api.getWaiterOrder.and.resolveTo(response({ data: { ...order, status } }));
        tick(5000);
        tick(15000);
        expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
        void component['back']();
        tick();
        tick(5000);
        expect(api.getWaiterOrders).toHaveBeenCalledTimes(2);
      }),
    );
  it(
    'clears forbidden access, redirects and stops polling',
    polling(() => {
      detail();
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      api.getWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 403 } });
      tick(5000);
      tick(10000);
      expect(session.token).toBeNull();
      expect(component['order']()).toBeNull();
      expect(navigate).toHaveBeenCalledWith(['/login']);
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
    }),
  );
  it(
    'ignores a result from the previous session without clearing the new session',
    polling(() => {
      detail();
      let finish!: (value: never) => void;
      api.getWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
      tick(5000);
      session.start({ access_token: 'waiter-b', user: session.user! });
      finish(response({ data: { ...order, items: [{ ...item, status: 'ready' }] } }));
      tick();
      tick(10000);
      expect(component['order']()).toBeNull();
      expect(session.token).toBe('waiter-b');
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
    }),
  );
  it(
    'stops when the session changes between requests',
    polling(() => {
      detail();
      session.start({ access_token: 'waiter-b', user: session.user! });
      tick(5000);
      tick(10000);
      expect(api.getWaiterOrder).not.toHaveBeenCalled();
      expect(component['order']()).toBeNull();
    }),
  );
  it(
    'ignores a detail result after navigation and removes the visibility listener',
    polling(() => {
      detail();
      let finish!: (value: never) => void;
      api.getWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
      tick(5000);
      fixture.destroy();
      finish(response({ data: { ...order, items: [{ ...item, status: 'ready' }] } }));
      tick();
      document.dispatchEvent(new Event('visibilitychange'));
      tick(10000);
      expect(component['order']()?.items[0].status).toBe('pending');
      expect(api.getWaiterOrder).toHaveBeenCalledTimes(1);
    }),
  );
  it(
    'falls back to the last list page if the current page disappears',
    polling(() => {
      component['pagination'].set({ current_page: 2, last_page: 2, total: 2 });
      api.getWaiterOrders.and.returnValues(
        Promise.resolve(page([], 2, 1)),
        Promise.resolve(page([order], 1, 1)),
      );
      component['schedule']();
      tick(5000);
      expect(api.getWaiterOrders.calls.allArgs()).toEqual([[2], [1]]);
      expect(component['pagination']().current_page).toBe(1);
    }),
  );
});
