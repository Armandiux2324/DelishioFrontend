import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CashRegister, CashWorkspace } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { OperationsModule } from '../operations.module';
import { CashRegistersComponent } from './cash-registers.component';

describe('Current cash register card', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<CashRegistersComponent>;
  let component: CashRegistersComponent;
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
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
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
    fixture = TestBed.createComponent(CashRegistersComponent);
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
    component['form'].controls.amount.setValue('128.40');
    api.closeCashRegister.and.rejectWith({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Órdenes pendientes' } },
    });
    await component['saveCurrent']();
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
