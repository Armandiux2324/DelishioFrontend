import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CashPrebill } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { OperationsModule } from '../operations.module';
import { CashPrebillsComponent } from './cash-prebills.component';

describe('Cash pre-bills', () => {
  let fixture: ComponentFixture<CashPrebillsComponent>;
  let component: CashPrebillsComponent;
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
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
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
    fixture = TestBed.createComponent(CashPrebillsComponent);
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
    component['print']();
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
    component['print']();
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
    expect(component['state'].error()?.status).toBe(503);
    expect(fixture.nativeElement.querySelector('tbody')).toBeNull();
  });
});
