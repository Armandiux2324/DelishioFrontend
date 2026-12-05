import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CashPrebill, CashRegister, CashWorkspace } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { OperationsModule } from '../operations.module';
import { CashMovementsComponent } from './cash-movements.component';

describe('Unified cash role access', () => {
  it('keeps the waiter on register operations without requesting admin data', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getCashRegisters',
      'getCashWorkspace',
      'getCashMovements',
      'getCashPrebills',
    ]);
    api.getCashRegisters.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    TestBed.configureTestingModule({
      imports: [OperationsModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { cashView: 'prebills' } } } },
        { provide: ApiService, useValue: api },
      ],
    });
    const session = TestBed.inject(SessionService);
    session.start({
      access_token: 'waiter',
      user: {
        id: 2,
        name: 'Waiter',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'waiter' },
      },
    });
    const fixture = TestBed.createComponent(CashMovementsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance['view']()).toBe('registers');
    expect(api.getCashRegisters).toHaveBeenCalledOnceWith(1);
    expect(api.getCashWorkspace).not.toHaveBeenCalled();
    expect(api.getCashMovements).not.toHaveBeenCalled();
    expect(api.getCashPrebills).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.workflow-tabs')).toBeNull();
    session.clear();
  });
});

describe('Current cash register card', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<CashMovementsComponent>;
  let component: CashMovementsComponent;
  let session: SessionService;
  let overview: CashWorkspace;
  const register: CashRegister = {
    id: 20,
    restaurant_id: 1,
    opened_by_employee_id: 1,
    opened_by_employee_name: 'Mariana López',
    opening_amount: '100.10',
    opened_at: '2026-12-05T14:00:00Z',
    closed_by_employee_id: null,
    counted_cash: null,
    expected_cash: null,
    difference: null,
    closed_at: null,
  };
  const response = (data: unknown) => ({ data }) as never;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getCashRegisters',
      'getCashWorkspace',
      'openCashRegister',
      'closeCashRegister',
    ]);
    overview = {
      currency: 'USD',
      timezone: 'UTC',
      register,
      cash_sales: '20.25',
      cash_in: '10.10',
      cash_out: '2.05',
      expected_cash: '128.40',
      pending_order_count: 0,
      recent_movements: [],
    };
    api.getCashRegisters.and.resolveTo(
      response({ data: [register], meta: { current_page: 1, last_page: 1, total: 1 } }),
    );
    api.getCashWorkspace.and.callFake(async () => response({ data: overview }));
    api.openCashRegister.and.resolveTo(response({ data: register }));
    api.closeCashRegister.and.resolveTo(
      response({
        data: { ...register, closed_at: '2026-12-05T20:00:00Z', expected_cash: '128.40' },
      }),
    );
    TestBed.configureTestingModule({
      imports: [OperationsModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { cashView: 'registers' } } } },
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin',
      user: {
        id: 1,
        name: 'Mariana López',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    fixture = TestBed.createComponent(CashMovementsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => session.clear());

  it('shows the server balance and opener name with the guide cards', () => {
    const card = fixture.nativeElement.querySelector('.register-card');
    expect(card.textContent).toContain('Mariana López');
    expect(card.textContent).toContain('128.40');
    expect(fixture.nativeElement.querySelectorAll('.operations-grid .register-card').length).toBe(
      2,
    );
  });

  it('sends only counted cash and keeps authoritative close conflicts visible', async () => {
    component['registerForm'].controls.amount.setValue('128.40');
    api.closeCashRegister.and.rejectWith({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Órdenes pendientes' } },
    });
    await component['saveCurrentRegister']();
    expect(api.closeCashRegister).toHaveBeenCalledOnceWith(20, '128.40');
    expect(component['actionState'].error()?.status).toBe(409);
    expect(component['workspace']()?.register?.closed_at).toBeNull();
  });

  it('blocks the close button for pending orders and opens only when the server reports no open register', async () => {
    overview = { ...overview, pending_order_count: 1 };
    await component['loadPage'](1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.inline-cash-form button').disabled).toBeTrue();
    overview = { ...overview, register: null, pending_order_count: 0 };
    await component['loadPage'](1);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#current-cash-amount');
    input.value = '0.10';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.nativeElement
      .querySelector('.inline-cash-form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    expect(api.openCashRegister).toHaveBeenCalledOnceWith('0.10');
    expect(api.closeCashRegister).not.toHaveBeenCalled();
  });
});

describe('Cash pre-bills', () => {
  let fixture: ComponentFixture<CashMovementsComponent>;
  let component: CashMovementsComponent;
  let session: SessionService;
  let api: jasmine.SpyObj<ApiService>;
  const bill: CashPrebill = {
    id: 41,
    service_type: 'delivery',
    table_number: null,
    delivery_fee: '5.00',
    subtotal: '20.00',
    tax_total: '1.80',
    discount_total: '2.00',
    loyalty_redeemed_amount: '0.00',
    total: '24.80',
    items: [{ id: 5, description: 'Tacos', quantity: 2, unit_price: '10.00' }],
  };
  const response = (data: unknown) => ({ data }) as never;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getCashPrebills']);
    api.getCashPrebills.and.resolveTo(
      response({
        data: [bill],
        currency: 'USD',
        restaurant_name: 'Casa Nopal',
        meta: { current_page: 1, last_page: 2, total: 21 },
      }),
    );
    TestBed.configureTestingModule({
      imports: [OperationsModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { cashView: 'prebills' } } } },
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin',
      user: {
        id: 1,
        name: 'Admin',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    fixture = TestBed.createComponent(CashMovementsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => session.clear());

  it('uses server totals and the three cash workspace tabs', () => {
    expect(
      [...fixture.nativeElement.querySelectorAll('.workflow-tabs a')].map((a: HTMLAnchorElement) =>
        a.textContent!.trim(),
      ),
    ).toEqual(['Caja registradora', 'Movimientos de caja', 'Precuentas']);
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Tacos');
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('24.80');
    expect(api.getCashPrebills).toHaveBeenCalledOnceWith(1);
  });

  it('prints only after selecting a pre-bill and never sends a payment operation', () => {
    const print = spyOn(window, 'print');
    component['printPrebill']();
    expect(print).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('tbody button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.receipt').textContent).toContain('Casa Nopal');
    expect(fixture.nativeElement.querySelector('.receipt').textContent).toContain(
      'Tarifa de envío',
    );
    expect(fixture.nativeElement.querySelector('.prebill-note').textContent).toContain(
      'No acredita un pago',
    );
    component['printPrebill']();
    expect(print).toHaveBeenCalledOnceWith();
    expect(api.getCashPrebills).toHaveBeenCalledTimes(1);
  });

  it('preserves pagination and leaves failures visible without fabricating totals', async () => {
    await component['loadPage'](2);
    expect(api.getCashPrebills).toHaveBeenCalledWith(2);
    api.getCashPrebills.and.rejectWith({
      isAxiosError: true,
      response: { status: 503, data: { message: 'Unavailable' } },
    });
    await component['loadPage'](1);
    fixture.detectChanges();
    expect(component['loadState'].error()?.status).toBe(503);
    expect(fixture.nativeElement.querySelector('tbody')).toBeNull();
  });
});
