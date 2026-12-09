import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CustomerModule } from '../customer.module';
import { PaymentComponent } from './payment.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { StripePaymentService } from '../../../services/stripe-payment.service';
import { customerOrder, response } from '../customer.fixtures';
describe('Customer Stripe Connect payment', () => {
  let component: PaymentComponent,
    fixture: ComponentFixture<PaymentComponent>,
    api: jasmine.SpyObj<ApiService>,
    sdk: jasmine.SpyObj<StripePaymentService>,
    session: SessionService;
  let element: any, elements: any, stripe: any, ready: () => void;
  beforeEach(() => {
    element = {
      on: jasmine.createSpy().and.callFake((event: string, callback: () => void) => {
        if (event === 'ready') ready = callback;
      }),
      mount: jasmine.createSpy().and.callFake(() => ready()),
      destroy: jasmine.createSpy(),
    };
    elements = { create: jasmine.createSpy().and.returnValue(element) };
    stripe = {
      elements: jasmine.createSpy().and.returnValue(elements),
      confirmPayment: jasmine
        .createSpy()
        .and.resolveTo({ paymentIntent: { status: 'requires_capture' } }),
    };
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getCustomerPayment']);
    api.getCustomerPayment.and.resolveTo(
      response({
        data: {
          publishable_key: 'pk_test_fixture',
          stripe_account_id: 'acct_restaurant',
          client_secret: 'pi_fixture_secret_fixture',
          stripe_status: 'requires_payment_method',
        },
      }),
    );
    sdk = jasmine.createSpyObj<StripePaymentService>('StripePaymentService', ['load']);
    sdk.load.and.resolveTo(stripe);
    TestBed.configureTestingModule({
      imports: [CustomerModule],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
        { provide: StripePaymentService, useValue: sdk },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'customer-a',
      user: { id: 1, name: 'Customer', user_type: 'customer', locale: 'en' },
    });
    fixture = TestBed.createComponent(PaymentComponent);
    component = fixture.componentInstance;
    component.order = customerOrder;
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  it('mounts only Stripe-hosted fields using the server connected account and secret', async () => {
    await component['prepare']();
    expect(sdk.load).toHaveBeenCalledOnceWith('pk_test_fixture', 'acct_restaurant');
    expect(stripe.elements).toHaveBeenCalledWith(
      jasmine.objectContaining({ clientSecret: 'pi_fixture_secret_fixture' }),
    );
    expect(element.mount).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });
  it('confirms the intent without locally marking the order paid', async () => {
    await component['prepare']();
    const submitted = spyOn(component.submitted, 'emit');
    await component['confirm']();
    expect(stripe.confirmPayment).toHaveBeenCalledWith({
      elements,
      confirmParams: { return_url: location.origin + '/cliente/orders/7' },
      redirect: 'if_required',
    });
    expect(submitted).toHaveBeenCalled();
    expect(component.order.status).toBe('open');
    expect(component['waiting']()).toBeTrue();
    expect(element.destroy).toHaveBeenCalled();
  });
  it('displays Stripe errors and keeps the same intent available', async () => {
    await component['prepare']();
    stripe.confirmPayment.and.resolveTo({ error: { message: 'Card declined' } });
    const submitted = spyOn(component.submitted, 'emit');
    await component['confirm']();
    expect(component['error']()).toBe('Card declined');
    expect(submitted).not.toHaveBeenCalled();
  });
  it('does not confirm an already authorized intent again', async () => {
    api.getCustomerPayment.and.resolveTo(response({ data: { stripe_status: 'requires_capture' } }));
    await component['prepare']();
    expect(component['waiting']()).toBeTrue();
    expect(sdk.load).not.toHaveBeenCalled();
  });
  it('blocks duplicate authorizations', async () => {
    await component['prepare']();
    let finish!: (value: unknown) => void;
    stripe.confirmPayment.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['confirm']();
    await component['confirm']();
    expect(stripe.confirmPayment).toHaveBeenCalledTimes(1);
    finish({ paymentIntent: { status: 'requires_capture' } });
    await pending;
  });
  it('never prepares online payment for a consumption linked by the waiter', async () => {
    component.order = { ...customerOrder, source: 'pos' };
    await component['prepare']();
    expect(api.getCustomerPayment).not.toHaveBeenCalled();
  });
  it('does not expose payment on cancelled or captured orders', async () => {
    component.order = { ...customerOrder, status: 'cancelled' };
    await component['prepare']();
    expect(api.getCustomerPayment).not.toHaveBeenCalled();
  });
  it('destroys Stripe fields when the backend status changes', async () => {
    await component['prepare']();
    component.order = {
      ...customerOrder,
      status: 'closed',
      advance_payment: { ...customerOrder.advance_payment!, status: 'captured' },
    };
    component.ngOnChanges();
    expect(element.destroy).toHaveBeenCalled();
    expect(component['ready']()).toBeFalse();
  });
  it('does not mount a response belonging to a previous session', async () => {
    let finish!: (value: never) => void;
    api.getCustomerPayment.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['prepare']();
    session.start({ access_token: 'other', user: session.user! });
    finish(response({ data: {} }));
    await pending;
    expect(sdk.load).not.toHaveBeenCalled();
  });
  it('does not mount after leaving the page', async () => {
    let finish!: (value: never) => void;
    api.getCustomerPayment.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['prepare']();
    fixture.destroy();
    finish(response({ data: {} }));
    await pending;
    expect(sdk.load).not.toHaveBeenCalled();
  });
  it('handles an unavailable SDK without exposing secrets in the error', async () => {
    sdk.load.and.resolveTo(null);
    await component['prepare']();
    expect(component['state'].error()?.message).not.toContain('secret');
    expect(component['ready']()).toBeFalse();
  });
  it('discards payment fields when the order identity changes', async () => {
    await component['prepare']();
    const previous = component.order;
    component.order = { ...customerOrder, id: 8 };
    component.ngOnChanges({
      order: {
        previousValue: previous,
        currentValue: component.order,
        firstChange: false,
        isFirstChange: () => false,
      },
    });
    expect(element.destroy).toHaveBeenCalled();
    expect(component['ready']()).toBeFalse();
  });
});
