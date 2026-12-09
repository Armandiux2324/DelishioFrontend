import { WaiterLayoutComponent } from '../../../layouts/waiter-layout/waiter-layout.component';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { WaiterModule } from '../waiter.module';
import { OrdersComponent } from './orders.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { WaiterOrder, WaiterOrderItem } from '../../../services/waiter-order.models';
const response = (data: unknown) => ({ data }) as never;
const item: WaiterOrderItem = {
  id: 8,
  order_id: 7,
  menu_item_id: 3,
  quantity: 2,
  unit_price: '10.00',
  modifiers: null,
  kitchen_notes: null,
  station: 'kitchen',
  status: 'pending',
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
  status: 'open',
  sent_at: null,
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
const page = (data: unknown[], current = 1, last = 1) =>
  response({ data, meta: { current_page: current, last_page: last, total: data.length } });
describe('Waiter orders', () => {
  let api: jasmine.SpyObj<ApiService>,
    session: SessionService,
    fixture: ComponentFixture<OrdersComponent>,
    component: OrdersComponent;
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getWaiterOrders',
      'getWaiterOrder',
      'createWaiterOrder',
      'getWaiterMenu',
      'addWaiterOrderItem',
      'updateWaiterOrderItem',
      'removeWaiterOrderItem',
      'confirmWaiterOrder',
    ]);
    api.getWaiterOrders.and.resolveTo(page([order]));
    api.getWaiterOrder.and.resolveTo(response({ data: order }));
    api.createWaiterOrder.and.resolveTo(response({ data: order }));
    api.getWaiterMenu.and.resolveTo(
      page([{ id: 3, name: 'Soup', sale_price: '10.00', legal_age_required: true }]),
    );
    api.addWaiterOrderItem.and.resolveTo(response({ data: order }));
    api.updateWaiterOrderItem.and.resolveTo(response({ data: order }));
    api.removeWaiterOrderItem.and.resolveTo(response(null));
    api.confirmWaiterOrder.and.resolveTo(
      response({ data: { ...order, status: 'sent', sent_at: '2026-11-12T12:01:00Z' } }),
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
    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    api.getWaiterMenu.calls.reset();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  it('loads the authenticated waiter list and fresh details', async () => {
    expect(api.getWaiterOrders).toHaveBeenCalledOnceWith(1);
    await component['show'](7);
    fixture.detectChanges();
    expect(api.getWaiterOrder).toHaveBeenCalledOnceWith(7);
    expect(fixture.nativeElement.querySelector('dl').textContent).toContain('22,00');
  });
  it('requires a table for dine in and sends only allowed fields', async () => {
    component['openCreate']();
    await component['create']();
    expect(api.createWaiterOrder).not.toHaveBeenCalled();
    component['createForm'].controls.table_number.setValue(' Patio A ');
    await component['create']();
    expect(api.createWaiterOrder).toHaveBeenCalledOnceWith({
      service_type: 'dine_in',
      table_number: 'Patio A',
    });
  });
  it('omits stale delivery/table fields for takeout', async () => {
    component['openCreate']();
    component['createForm'].patchValue({
      service_type: 'takeout',
      table_number: 'A',
      delivery_fee: '8',
      delivery_address: 'Address',
    });
    component['updateService']();
    await component['create']();
    expect(api.createWaiterOrder).toHaveBeenCalledOnceWith({ service_type: 'takeout' });
  });
  it('accepts zero delivery fee and optional address', async () => {
    component['openCreate']();
    component['createForm'].patchValue({ service_type: 'delivery', delivery_fee: '0' });
    component['updateService']();
    await component['create']();
    expect(api.createWaiterOrder).toHaveBeenCalledOnceWith({
      service_type: 'delivery',
      delivery_address: null,
      delivery_fee: '0',
    });
  });
  for (const value of ['', '-1', '1.001', '1e2', '100000000'])
    it('rejects invalid delivery fee ' + value, async () => {
      component['openCreate']();
      component['createForm'].patchValue({ service_type: 'delivery', delivery_fee: value });
      component['updateService']();
      await component['create']();
      expect(api.createWaiterOrder).not.toHaveBeenCalled();
    });
  it('keeps a closed cash-register conflict visible', async () => {
    component['openCreate']();
    component['createForm'].controls.table_number.setValue('A');
    api.createWaiterOrder.and.rejectWith({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Caja cerrada' } },
    });
    await component['create']();
    expect(component['actionState'].error()?.status).toBe(409);
    expect(fixture.nativeElement.querySelectorAll('dialog')[0].open).toBeTrue();
  });
  async function openItem() {
    await component['show'](7);
    await component['openItem']();
    component['itemForm'].patchValue({
      menu_item_id: '3',
      quantity: '2',
      modifiers: ' No salt ',
      kitchen_notes: ' Warm ',
    });
  }
  it('accepts native integer input, rejects fractions and clearing, and sends a numeric quantity', async () => {
    await openItem();
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#order-quantity');
    expect(input.type).toBe('number');
    expect(input.step).toBe('1');
    expect(input.min).toBe('1');
    for (const value of ['1.5', '']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await component['saveItem']();
      expect(api.addWaiterOrderItem).not.toHaveBeenCalled();
    }
    input.value = '3';
    input.dispatchEvent(new Event('input'));
    await component['saveItem']();
    expect(api.addWaiterOrderItem.calls.mostRecent().args[1].quantity).toBe(3);
  });
  it('loads every menu page through the waiter endpoint', async () => {
    await component['show'](7);
    api.getWaiterMenu.and.returnValues(
      Promise.resolve(page([{ id: 3 }], 1, 2)),
      Promise.resolve(page([{ id: 4 }], 2, 2)),
    );
    await component['openItem']();
    expect(api.getWaiterMenu.calls.allArgs()).toEqual([[1], [2]]);
    expect(component['menu']().length).toBe(2);
  });
  it('adds only quantity and notes with the menu identity', async () => {
    await openItem();
    await component['saveItem']();
    expect(api.addWaiterOrderItem).toHaveBeenCalledOnceWith(7, {
      menu_item_id: 3,
      quantity: 2,
      modifiers: 'No salt',
      kitchen_notes: 'Warm',
    });
  });
  for (const value of ['0', '-1', '1.5', '1e2', '2147483648'])
    it('rejects invalid quantity ' + value, async () => {
      await openItem();
      component['itemForm'].controls.quantity.setValue(value);
      await component['saveItem']();
      expect(api.addWaiterOrderItem).not.toHaveBeenCalled();
    });
  it('rejects an unavailable menu selection and UTF8 notes over the backend byte limit', async () => {
    await openItem();
    component['itemForm'].controls.menu_item_id.setValue('999');
    await component['saveItem']();
    expect(api.addWaiterOrderItem).not.toHaveBeenCalled();
    component['itemForm'].patchValue({ menu_item_id: '3', kitchen_notes: 'é'.repeat(32768) });
    await component['saveItem']();
    expect(api.addWaiterOrderItem).not.toHaveBeenCalled();
  });
  it('edits a draft item without changing menu identity or prices', async () => {
    await component['show'](7);
    await component['openItem'](item);
    component['itemForm'].controls.quantity.setValue('3');
    await component['saveItem']();
    expect(api.updateWaiterOrderItem).toHaveBeenCalledOnceWith(7, 8, {
      quantity: 3,
      modifiers: null,
      kitchen_notes: null,
    });
  });
  it('refreshes after a 204 removal without submitting the deletion twice', async () => {
    await component['show'](7);
    component['prepare'](item);
    api.getWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 500 } });
    await component['confirm']();
    expect(api.removeWaiterOrderItem).toHaveBeenCalledOnceWith(7, 8);
    expect(component['order']()).toBeNull();
    expect(component['loadState'].error()?.status).toBe(500);
  });
  it('confirms once and blocks further draft mutations', async () => {
    await component['show'](7);
    component['prepare']();
    await component['confirm']();
    expect(api.confirmWaiterOrder).toHaveBeenCalledOnceWith(7);
    expect(component['draft']()).toBeFalse();
    await component['openItem']();
    await component['confirm']();
    expect(api.getWaiterMenu).not.toHaveBeenCalled();
    expect(api.confirmWaiterOrder).toHaveBeenCalledTimes(1);
  });
  it('does not offer confirming an empty draft', async () => {
    component['order'].set({ ...order, items: [] });
    component['prepare']();
    expect(fixture.nativeElement.querySelectorAll('dialog')[2].open).toBeFalse();
  });
  it('preserves the draft and exposes inventory validation on failed confirmation', async () => {
    await component['show'](7);
    component['prepare']();
    api.confirmWaiterOrder.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { inventory: ['Insufficient stock'] } } },
    });
    await component['confirm']();
    expect(component['draft']()).toBeTrue();
    expect(component['actionState'].error()?.fields['inventory']).toEqual(['Insufficient stock']);
    expect(fixture.nativeElement.querySelectorAll('dialog')[2].open).toBeTrue();
  });
  it('blocks repeated confirmation while pending', async () => {
    await component['show'](7);
    component['prepare']();
    let finish!: (value: never) => void;
    api.confirmWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['confirm']();
    await component['confirm']();
    expect(api.confirmWaiterOrder).toHaveBeenCalledTimes(1);
    finish(response({ data: order }));
    await pending;
  });
  it('ignores details returned for a previous session', async () => {
    let finish!: (value: never) => void;
    api.getWaiterOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['show'](7);
    session.start({ access_token: 'waiter-b', user: session.user! });
    finish(response({ data: order }));
    await pending;
    expect(component['order']()).toBeNull();
  });
  it('clears forbidden access and navigates to login', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    api.getWaiterOrder.and.rejectWith({ isAxiosError: true, response: { status: 403 } });
    await component['show'](7);
    expect(session.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
  it('uses the shared hamburger menu for the waiter sections', () => {
    expect(session.home).toBe('/mesero/orders');
    const layout = TestBed.createComponent(WaiterLayoutComponent);
    layout.detectChanges();
    const view: HTMLElement = layout.nativeElement;
    expect(view.querySelector('.menu-toggle')).not.toBeNull();
    expect(view.querySelector('aside a[href="/mesero/orders"]')).not.toBeNull();
    expect(view.querySelector('aside a[href="/mesero/shifts"]')).not.toBeNull();
    layout.destroy();
  });
  it('adds catalog items using only their identity and an initial quantity', async () => {
    api.getWaiterOrder.and.resolveTo(response({ data: { ...order, items: [] } }));
    await component['show'](7);
    await component['addProduct'](component['catalog']()[0]);
    expect(api.addWaiterOrderItem).toHaveBeenCalledOnceWith(7, {
      menu_item_id: 3,
      quantity: 1,
      modifiers: null,
      kitchen_notes: null,
    });
  });
  it('increments an existing plain item and preserves notes when changing quantity', async () => {
    await component['show'](7);
    await component['addProduct'](component['catalog']()[0]);
    expect(api.updateWaiterOrderItem).toHaveBeenCalledWith(7, 8, {
      quantity: 3,
      modifiers: null,
      kitchen_notes: null,
    });
    const noted = { ...item, modifiers: 'No salt', kitchen_notes: 'Allergy' };
    component['order'].set({ ...order, items: [noted] });
    await component['changeQuantity'](noted, 1);
    expect(api.updateWaiterOrderItem).toHaveBeenCalledWith(7, 8, {
      quantity: 3,
      modifiers: 'No salt',
      kitchen_notes: 'Allergy',
    });
  });
  it('asks before removing the final unit and blocks quantity changes after sending', async () => {
    const single = { ...item, quantity: 1 };
    component['order'].set({ ...order, items: [single] });
    await component['changeQuantity'](single, -1);
    expect(component['confirmation']).toBeTruthy();
    expect(api.removeWaiterOrderItem).not.toHaveBeenCalled();
    component['confirmation'].close();
    component['order'].set({ ...order, status: 'sent', sent_at: '2026-11-12T12:01:00Z' });
    await component['changeQuantity'](single, 1);
    await component['addProduct'](component['catalog']()[0]);
    expect(api.updateWaiterOrderItem).not.toHaveBeenCalled();
    expect(api.addWaiterOrderItem).not.toHaveBeenCalled();
  });
  it('filters the entire loaded catalog by search and preparation station', () => {
    component['search'].set('soup');
    expect(component['filteredMenu']().length).toBe(1);
    component['stationFilter'].set('bar');
    expect(component['filteredMenu']()).toEqual([]);
  });
});
