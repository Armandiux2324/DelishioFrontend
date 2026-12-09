import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CustomerModule } from '../customer.module';
import { PointsComponent } from './points.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { response } from '../customer.fixtures';
describe('Customer loyalty balances', () => {
  it('uses restaurant-specific balances and the real customer QR', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getCustomerBalances', 'getUser']);
    api.getCustomerBalances.and.resolveTo(
      response({
        data: [
          {
            restaurant_id: 2,
            restaurant_name: 'Bistro',
            points_balance: '100.00',
            currency: 'USD',
            redeem_value: '0.25',
            redeemable_amount: '25.00',
            restaurant_available: true,
          },
          { restaurant_id: 3, restaurant_name: 'Cafe', points_balance: '5.00' },
        ],
        current_page: 2,
        last_page: 3,
        total: 40,
      }),
    );
    api.getUser.and.resolveTo(
      response({ id: 1, customer: { qr_code: 'a9b306aa-750c-48d6-95a8-bf5788d95928' } }),
    );
    TestBed.configureTestingModule({
      imports: [CustomerModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    const session = TestBed.inject(SessionService);
    session.start({
      access_token: 'customer-a',
      user: { id: 1, name: 'Customer', user_type: 'customer', locale: 'en' },
    });
    const fixture = TestBed.createComponent(PointsComponent);
    await fixture.componentInstance['load'](2);
    expect(fixture.componentInstance['balances']().map((b) => b.points_balance)).toEqual([
      '100.00',
      '5.00',
    ]);
    expect(fixture.componentInstance['pagination']().current_page).toBe(2);
    expect(fixture.componentInstance['qr']()).toContain('a9b306aa');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.equivalent').textContent).toContain('25.00');
    const copy = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    await fixture.componentInstance['copyCode']();
    expect(copy).toHaveBeenCalledWith('a9b306aa-750c-48d6-95a8-bf5788d95928');
    expect(fixture.componentInstance['copyNotice']()).toBe('Code copied.');
    copy.and.rejectWith(new Error('Clipboard unavailable'));
    await fixture.componentInstance['copyCode']();
    expect(fixture.componentInstance['copyNotice']()).toContain('Unable to copy.');
    fixture.destroy();
    session.clear();
  });
});

describe('Customer QR session privacy', () => {
  it('clears the QR and balances when the session is replaced', async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', ['getCustomerBalances', 'getUser']);
    api.getCustomerBalances.and.resolveTo(
      response({ data: [], current_page: 1, last_page: 1, total: 0 }),
    );
    api.getUser.and.resolveTo(
      response({ id: 1, customer: { qr_code: 'a9b306aa-750c-48d6-95a8-bf5788d95928' } }),
    );
    TestBed.configureTestingModule({
      imports: [CustomerModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    const session = TestBed.inject(SessionService);
    session.start({
      access_token: 'customer-a',
      user: { id: 1, name: 'Customer', user_type: 'customer', locale: 'en' },
    });
    const fixture = TestBed.createComponent(PointsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance['qr']()).not.toBe('');
    session.start({
      access_token: 'customer-b',
      user: { id: 2, name: 'Other', user_type: 'customer', locale: 'en' },
    });
    expect(fixture.componentInstance['qr']()).toBe('');
    expect(fixture.componentInstance['balances']()).toEqual([]);
    fixture.destroy();
    session.clear();
  });
});
