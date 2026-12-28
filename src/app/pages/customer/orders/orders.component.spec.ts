import { TestBed, ComponentFixture, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { CustomerModule } from '../customer.module';
import { CustomerOrdersComponent } from './orders.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { customerOrder, page, response } from '../customer.fixtures';
describe('Customer order status and history', () => {
  let component: CustomerOrdersComponent,
    fixture: ComponentFixture<CustomerOrdersComponent>,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService;
  let hidden = false;
  beforeEach(() => {
    hidden = false;
    spyOnProperty(document, 'hidden', 'get').and.callFake(() => hidden);
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getCustomerOrder', 'getCustomerOrders']);
    api.getCustomerOrder.and.resolveTo(response({ data: customerOrder }));
    api.getCustomerOrders.and.resolveTo(page([customerOrder]));
    TestBed.configureTestingModule({
      imports: [CustomerModule],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ orderId: '7' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'customer-a',
      user: { id: 1, name: 'Customer', user_type: 'customer', locale: 'es' },
    });
    fixture = TestBed.createComponent(CustomerOrdersComponent);
    component = fixture.componentInstance;
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  it('sends named restaurant, date, status and service filters and rejects reversed dates', async () => {
    Object.defineProperty(component, 'id', { value: 0 });
    component['filters'].patchValue({
      restaurant_id: '2',
      from: '2026-12-01',
      to: '2026-12-07',
      status: 'closed',
      service_type: 'dine_in',
    });
    await component['load'](1);
    expect(api.getCustomerOrders).toHaveBeenCalledWith(1, {
      restaurant_id: '2',
      from: '2026-12-01',
      to: '2026-12-07',
      status: 'closed',
      service_type: 'dine_in',
    });
    api.getCustomerOrders.calls.reset();
    component['filters'].controls.to.setValue('2026-11-01');
    await component['load'](1);
    expect(api.getCustomerOrders).not.toHaveBeenCalled();
  });
  it('shows backend cancellation reason and refund state', async () => {
    api.getCustomerOrder.and.resolveTo(
      response({
        data: {
          ...customerOrder,
          status: 'cancelled',
          cancel_reason: 'No stock',
          advance_payment: { ...customerOrder.advance_payment, status: 'refund_pending' },
        },
      }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No stock');
    expect(fixture.nativeElement.textContent).toContain('Reembolso pendiente');
  });
  it('polls while awaiting confirmation and pauses hidden tabs', fakeAsync(() => {
    fixture.detectChanges();
    tick();
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(1);
    tick(5000);
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(2);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    tick(10000);
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(2);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    tick();
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(3);
    fixture.destroy();
    tick(10000);
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(3);
  }));
  it('does not invent successful payment from return query parameters', async () => {
    const route = TestBed.inject(ActivatedRoute);
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      value: convertToParamMap({
        payment_intent_client_secret: 'pi_secret',
        redirect_status: 'succeeded',
      }),
    });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: route,
      queryParams: {},
      replaceUrl: true,
    });
    expect(component['order']()?.status).toBe('open');
  });
  it('keeps the previous order and sync time after a transient error', async () => {
    await component['load']();
    const previous = component['updated']();
    api.getCustomerOrder.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await component['load']();
    expect(component['order']()?.id).toBe(7);
    expect(component['updated']()).toEqual(previous);
  });
  it('stops polling completed pickup orders', fakeAsync(() => {
    api.getCustomerOrder.and.resolveTo(
      response({
        data: {
          ...customerOrder,
          status: 'closed',
          preparation_status: 'ready',
          advance_payment: { ...customerOrder.advance_payment, status: 'captured' },
        },
      }),
    );
    fixture.detectChanges();
    tick();
    tick(10000);
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(1);
    fixture.destroy();
  }));
  it('does not reveal another customer order when access is rejected', async () => {
    api.getCustomerOrder.and.rejectWith({ isAxiosError: true, response: { status: 404 } });
    await component['load']();
    expect(component['order']()).toBeNull();
    expect(component['state'].error()?.status).toBe(404);
  });

  it('refreshes quietly without replacing unchanged details or overlapping requests', fakeAsync(() => {
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    const previous = component['order'](),
      updated = component['updated']();
    let finish!: (value: never) => void;
    api.getCustomerOrder.calls.reset();
    api.getCustomerOrder.and.returnValue(new Promise((resolve) => (finish = resolve)));
    tick(5000);
    fixture.detectChanges();
    expect(component['state'].busy()).toBeTrue();
    expect(component['controlsBusy']()).toBeFalse();
    expect(
      fixture.nativeElement.querySelector('button[data-button-action="refresh"]').disabled,
    ).toBeFalse();
    expect(fixture.nativeElement.textContent).not.toContain('Cargando');
    tick(10000);
    expect(api.getCustomerOrder).toHaveBeenCalledTimes(1);
    finish(response({ data: structuredClone(customerOrder) }));
    tick();
    expect(component['order']()).toBe(previous);
    expect(component['updated']()).toBe(updated);
    fixture.destroy();
  }));
});
