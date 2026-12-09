import { TestBed, ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { CustomerModule } from '../customer.module';
import { CatalogComponent } from './catalog.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { CustomerOrderAttemptService } from '../../../services/customer-order-attempt.service';
import { restaurant, menuItem, customerOrder, page, response } from '../customer.fixtures';
describe('Customer catalog and order creation', () => {
  let component: CatalogComponent,
    fixture: ComponentFixture<CatalogComponent>,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService,
    attempts: CustomerOrderAttemptService;
  it('uses native integer quantity without accepting empty or fractional cart lines', () => {
    component['openItem'](menuItem);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#customer-quantity');
    expect(input.type).toBe('number');
    expect(input.step).toBe('1');
    for (const value of ['1.5', '']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      component['saveItem']();
      expect(component['cart']()).toEqual([]);
    }
    input.value = '4';
    input.dispatchEvent(new Event('input'));
    component['saveItem']();
    expect(component['cart']()[0].quantity).toBe(4);
  });
  beforeEach(async () => {
    sessionStorage.clear();
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getCustomerRestaurant',
      'getCustomerRestaurants',
      'getCustomerMenu',
      'getCustomerPromotions',
      'createCustomerOrder',
    ]);
    api.getCustomerRestaurant.and.resolveTo(response({ data: restaurant }));
    api.getCustomerRestaurants.and.resolveTo(page([restaurant]));
    api.getCustomerMenu.and.resolveTo(page([menuItem]));
    api.getCustomerPromotions.and.resolveTo(page([]));
    api.createCustomerOrder.and.resolveTo(response({ data: customerOrder }));
    TestBed.configureTestingModule({
      imports: [CustomerModule],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ restaurantId: '2' }) } },
        },
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'customer-a',
      user: { id: 1, name: 'Customer', user_type: 'customer', locale: 'es' },
    });
    attempts = TestBed.inject(CustomerOrderAttemptService);
    fixture = TestBed.createComponent(CatalogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
    sessionStorage.clear();
  });
  it('filters restaurants on the server rather than only the current page', async () => {
    Object.defineProperty(component, 'restaurantId', { value: 0 });
    component['restaurantFilters'].patchValue({
      q: 'Bistro',
      membership: 'affiliated',
      benefit: 'loyalty',
    });
    await component['load'](1);
    expect(api.getCustomerRestaurants).toHaveBeenCalledWith(1, {
      q: 'Bistro',
      membership: 'affiliated',
      benefit: 'loyalty',
    });
  });
  it('keeps real featured dishes and ignores old-session menu replies', async () => {
    Object.defineProperty(component, 'restaurantId', { value: 0 });
    await component['loadFeatured']([restaurant]);
    expect(component['featured']()[0].name).toBe(menuItem.name);
    expect(component['featured']()[0].restaurantId).toBe(restaurant.id);
    component['featured'].set([]);
    component['featuredLoaded'] = false;
    let finish!: (value: never) => void;
    api.getCustomerMenu.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['loadFeatured']([restaurant]);
    session.start({ access_token: 'other', user: session.user! });
    finish(page([menuItem]));
    await pending;
    expect(component['featured']()).toEqual([]);
  });
  it('interprets published day ranges, overnight shifts and invalid schedules', () => {
    expect(
      component['isOpenNow']('Lunes a domingo · 09:00–22:00', new Date(2026, 11, 7, 12)),
    ).toBeTrue();
    expect(component['isOpenNow']('Vie–Sáb · 22:00–02:00', new Date(2026, 11, 6, 1))).toBeTrue();
    expect(component['isOpenNow']('Vie–Sáb · 22:00–02:00', new Date(2026, 11, 6, 23))).toBeFalse();
    expect(component['isOpenNow']('Lun-Dom · 29:00-30:00')).toBeFalse();
    expect(component['isOpenNow']('Consultar horario')).toBeFalse();
  });
  it('filters menu categories and search without losing the cart', async () => {
    component['openItem'](menuItem);
    component['saveItem']();
    component['menuFilters'].patchValue({ q: 'Salmon', category_id: 3 });
    await component['load'](1);
    expect(api.getCustomerMenu).toHaveBeenCalledWith(2, 1, { q: 'Salmon', category_id: 3 });
    expect(component['cart']().length).toBe(1);
  });
  it('shows only configured safe delivery links and keeps pickup cart without creating an order', async () => {
    component['restaurant'].set({
      ...restaurant,
      ubereats_url: 'https://www.ubereats.com/store/bistro/1',
      rappi_url: null,
      didi_url: 'https://evil.test/store/1',
    });
    component['openItem'](menuItem);
    component['saveItem']();
    api.getCustomerPromotions.calls.reset();
    await component['selectTab']('delivery');
    fixture.detectChanges();
    const links = fixture.nativeElement.querySelectorAll('a[target="_blank"]');
    expect(links.length).toBe(1);
    expect(links[0].href).toContain('ubereats.com/store/bistro/1');
    expect(links[0].rel).toContain('noopener');
    expect(component['cart']().length).toBe(1);
    expect(api.createCustomerOrder).not.toHaveBeenCalled();
    expect(api.getCustomerPromotions).not.toHaveBeenCalled();
    component['restaurant'].set({ ...restaurant });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('no tiene plataformas de entrega');
  });
  it('uses customer restaurant/menu endpoints and displays real unit prices', () => {
    expect(api.getCustomerRestaurant).toHaveBeenCalledOnceWith(2);
    expect(api.getCustomerMenu).toHaveBeenCalledOnceWith(2, 1);
    expect(fixture.nativeElement.textContent).toContain('Salmon');
  });
  it('adds and edits quantity and notes without prices in the payload', async () => {
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['openItem'](menuItem);
    component['form'].patchValue({
      quantity: '2',
      modifiers: ' No salt ',
      kitchen_notes: ' Allergy ',
    });
    component['saveItem']();
    component['edit'](0);
    component['form'].controls.quantity.setValue('3');
    component['saveItem']();
    await component['create']();
    expect(api.createCustomerOrder.calls.mostRecent().args[1]).toEqual({
      service_type: 'takeout',
      items: [{ menu_item_id: 5, quantity: 3, modifiers: 'No salt', kitchen_notes: 'Allergy' }],
    });
    expect(attempts.read(1, 2)).toBeNull();
  });
  for (const value of ['0', '-1', '1.2', '1e2', '2147483648'])
    it('rejects invalid quantity ' + value, () => {
      component['openItem'](menuItem);
      component['form'].controls.quantity.setValue(value);
      component['saveItem']();
      expect(component['cart']().length).toBe(0);
    });
  it('rejects notes over the backend UTF8 byte limit', () => {
    component['openItem'](menuItem);
    component['form'].controls.kitchen_notes.setValue('é'.repeat(32768));
    component['saveItem']();
    expect(component['cart']()).toEqual([]);
  });
  it('limits carts to 100 items', () => {
    component['cart'].set(
      Array.from({ length: 100 }, () => ({
        menu_item_id: 5,
        quantity: 1,
        modifiers: null,
        kitchen_notes: null,
      })),
    );
    component['openItem'](menuItem);
    expect(component['selected']()).toBeNull();
  });
  it('reuses idempotency key and freezes the payload after an ambiguous failure', async () => {
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['openItem'](menuItem);
    component['saveItem']();
    api.createCustomerOrder.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await component['create']();
    const first = api.createCustomerOrder.calls.mostRecent().args;
    component['remove'](0);
    expect(component['cart']().length).toBe(1);
    await component['create']();
    expect(api.createCustomerOrder.calls.mostRecent().args).toEqual(first);
    expect(attempts.read(1, 2)?.key).toBe(first[2]);
  });
  it('unfreezes after backend validation without discarding cart fields', async () => {
    component['openItem'](menuItem);
    component['saveItem']();
    api.createCustomerOrder.and.rejectWith({
      isAxiosError: true,
      response: { status: 422, data: { errors: { items: ['Unavailable'] } } },
    });
    await component['create']();
    expect(component['attempt']()).toBeNull();
    expect(component['cart']().length).toBe(1);
    expect(component['actionState'].error()?.fields['items']).toEqual(['Unavailable']);
  });
  it('does not duplicate creates while the first request is pending', async () => {
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['openItem'](menuItem);
    component['saveItem']();
    let finish!: (value: never) => void;
    api.createCustomerOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['create']();
    await component['create']();
    expect(api.createCustomerOrder).toHaveBeenCalledTimes(1);
    finish(response({ data: customerOrder }));
    await pending;
  });
  it('loads available promotions without applying a promotion ID to orders', async () => {
    await component['selectTab']('promotions');
    expect(api.getCustomerPromotions).toHaveBeenCalledOnceWith(2, 1);
  });
  it('ignores previous-session order replies', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['openItem'](menuItem);
    component['saveItem']();
    let finish!: (value: never) => void;
    api.createCustomerOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['create']();
    session.start({ access_token: 'other', user: session.user! });
    finish(response({ data: customerOrder }));
    await pending;
    expect(navigate).not.toHaveBeenCalled();
  });
  it('resolves promotion targets to customer-facing names', async () => {
    api.getCustomerPromotions.and.resolveTo(
      page([{ id: 10, menu_item_ids: [20], category_ids: [30] }]),
    );
    api.getCustomerMenu.and.resolveTo(
      page([
        {
          ...menuItem,
          id: 20,
          name: 'Special dish',
          category: { id: 30, name: 'Special category', super_category_id: 1 },
        },
      ]),
    );
    await component['selectTab']('promotions');
    expect(component['promotionItems']([20])).toBe('Special dish');
    expect(component['promotionCategories']([30])).toBe('Special category');
  });
});
