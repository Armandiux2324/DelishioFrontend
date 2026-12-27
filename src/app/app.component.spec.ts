import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AxiosResponse } from 'axios';
import { AppRoutingModule } from './app-routing.module';
import { ApiService } from './services/api.service';
import { Session } from './services/api.models';
import { SessionService } from './services/session.service';

describe('Delishio routing', () => {
  let api: jasmine.SpyObj<ApiService>;
  let session: SessionService;
  const waiter: Session = {
    access_token: 'token',
    user: {
      id: 1,
      name: 'Mesero',
      user_type: 'employee',
      locale: 'es',
      employee: { role: 'waiter' },
    },
  };

  beforeEach(() => {
    sessionStorage.removeItem('delishio.access_token');
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getUser',
      'assistantConversations',
      'getWaiterMenu',
      'getWaiterOrders',
      'getRestaurants',
      'getRestaurantSettings',
      'getCatalog',
      'getInventoryItems',
      'getInventoryLosses',
      'getMenuItems',
      'getEmployees',
      'getAdminCustomers',
      'getPromotions',
      'getWorkShifts',
      'getWorkShiftSummary',
      'getCashRegisters',
      'getCashWorkspace',
      'getCashPrebills',
      'getCashMovements',
    ]);
    api.assistantConversations.and.resolveTo({ data: { data: [] } } as never);
    api.getInventoryItems.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getInventoryLosses.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getWaiterMenu.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getMenuItems.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getEmployees.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getAdminCustomers.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getPromotions.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getWorkShiftSummary.and.resolveTo({
      data: {
        data: {
          timezone: 'UTC',
          as_of: '2026-12-05T12:00:00Z',
          personal: { active: null, previous: null, today_seconds: 0 },
          attendance: {
            from: '2026-11-30T00:00:00Z',
            until: '2026-12-05T12:00:00Z',
            overtime_weekly_hours: '40.00',
            employees: [],
          },
        },
      },
    } as never);
    api.getCashWorkspace.and.resolveTo({
      data: {
        data: {
          currency: 'MXN',
          timezone: 'UTC',
          register: null,
          cash_sales: '0.00',
          cash_in: '0.00',
          cash_out: '0.00',
          expected_cash: '0.00',
          pending_order_count: 0,
          recent_movements: [],
        },
      },
    } as never);
    api.getCashPrebills.and.resolveTo({
      data: {
        data: [],
        currency: 'MXN',
        restaurant_name: 'A',
        meta: { current_page: 1, last_page: 1, total: 0 },
      },
    } as never);
    for (const method of [api.getWorkShifts, api.getCashRegisters, api.getCashMovements])
      method.and.resolveTo({
        data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
      } as never);
    api.getCatalog.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getUser.and.resolveTo({ data: waiter.user } as AxiosResponse);
    api.getRestaurants.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } },
    } as never);
    api.getWaiterOrders.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1 } },
    } as AxiosResponse);
    TestBed.configureTestingModule({
      imports: [AppRoutingModule],
      providers: [{ provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
  });

  afterEach(() => session.clear());

  it('opens the login module from home and protects direct waiter access', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain(
      'Bienvenido de nuevo',
    );
    await harness.navigateByUrl('/mesero');
    expect(TestBed.inject(Router).url).toBe('/login');
    await harness.navigateByUrl('/profile');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(api.getUser).not.toHaveBeenCalled();
  });

  it('restores a stored token using the backend user and loads the waiter module', async () => {
    sessionStorage.setItem('delishio.access_token', waiter.access_token);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AppRoutingModule],
      providers: [{ provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
    expect(session.user).toBeNull();
    const harness = await RouterTestingHarness.create('/mesero');
    expect(api.getUser).toHaveBeenCalledTimes(1);
    expect(harness.routeNativeElement?.querySelector('#orders-title')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-session-header')).not.toBeNull();
  });

  it('redirects a waiter away from the admin area', async () => {
    session.start(waiter);
    const harness = await RouterTestingHarness.create('/admin');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    expect(harness.routeNativeElement?.querySelector('app-waiter-orders')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-prebill')).toBeNull();
    expect(api.getWaiterMenu).toHaveBeenCalled();
  });

  it('discards revoked tokens before activating a protected layout', async () => {
    session.start(waiter);
    api.getUser.and.callFake(async () => {
      session.clear();
      throw { isAxiosError: true, response: { status: 401 } };
    });
    const harness = await RouterTestingHarness.create('/mesero');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(session.token).toBeNull();
    expect(harness.routeNativeElement?.querySelector('#orders-title')).toBeNull();
  });

  for (const [type, role, path] of [
    ['super_admin', null, '/super-admin'],
    ['employee', 'admin', '/admin'],
    ['employee', 'chef', '/chef'],
    ['customer', null, '/cliente'],
  ] as const) {
    it('loads the protected layout for ' + path, async () => {
      const user = { ...waiter.user, user_type: type, employee: role ? { role } : undefined };
      api.getUser.and.resolveTo({ data: user } as AxiosResponse);
      session.start({ ...waiter, user });
      const harness = await RouterTestingHarness.create(path);
      expect(TestBed.inject(Router).url).toBe(path);
      expect(harness.routeNativeElement?.querySelector('app-session-header')).not.toBeNull();
    });
  }

  it('protects direct settings access and activates its navigation for an Administrator', async () => {
    const harness = await RouterTestingHarness.create('/admin/settings');
    expect(TestBed.inject(Router).url).toBe('/login');
    session.start(waiter);
    await harness.navigateByUrl('/admin/settings');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    api.getRestaurantSettings.and.rejectWith(new Error('offline'));
    await harness.navigateByUrl('/admin/settings');
    expect(TestBed.inject(Router).url).toBe('/admin/settings');
    expect(harness.routeNativeElement?.querySelector('app-restaurant-settings')).not.toBeNull();
    expect(
      harness.routeNativeElement
        ?.querySelector('a[href="/admin/settings"]')
        ?.getAttribute('aria-current'),
    ).toBe('page');
    expect(
      harness.routeNativeElement?.querySelector('a[href="/admin"]')?.getAttribute('aria-current'),
    ).toBeNull();
  });

  it('protects the catalog and keeps its parent navigation active across its three sections', async () => {
    const harness = await RouterTestingHarness.create('/admin/catalog');
    expect(TestBed.inject(Router).url).toBe('/login');
    session.start(waiter);
    await harness.navigateByUrl('/admin/catalog/categories');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    await harness.navigateByUrl('/admin/catalog');
    expect(TestBed.inject(Router).url).toBe('/admin/menu/tax-classes');
    for (const [kind, title] of [
      ['tax-classes', 'Impuestos'],
      ['super-categories', 'Súper categorías'],
      ['categories', 'Categorías'],
    ]) {
      await harness.navigateByUrl('/admin/catalog/' + kind);
      expect(
        harness.routeNativeElement?.querySelector('.workflow-tabs a[aria-current="page"]')
          ?.textContent,
      ).toContain(title);
      expect(
        harness.routeNativeElement
          ?.querySelector('a[href="/admin/menu"]')
          ?.getAttribute('aria-current'),
      ).toBe('page');
      expect(
        harness.routeNativeElement
          ?.querySelector('.workflow-tabs a[aria-current="page"]')
          ?.getAttribute('href'),
      ).toBe('/admin/menu/' + kind);
    }
  });

  it('protects inventory and activates its item and loss pages for Administrators', async () => {
    const harness = await RouterTestingHarness.create('/admin/inventory/losses');
    expect(TestBed.inject(Router).url).toBe('/login');
    session.start(waiter);
    await harness.navigateByUrl('/admin/inventory');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    await harness.navigateByUrl('/admin/inventory');
    expect(TestBed.inject(Router).url).toBe('/admin/inventory/items');
    for (const section of ['items', 'losses']) {
      await harness.navigateByUrl('/admin/inventory/' + section);
      expect(harness.routeNativeElement?.querySelector('app-inventory')).not.toBeNull();
      expect(
        harness.routeNativeElement
          ?.querySelector('a[href="/admin/inventory"]')
          ?.getAttribute('aria-current'),
      ).toBe('page');
      expect(
        harness.routeNativeElement
          ?.querySelector('.i-tabs a[aria-current="page"]')
          ?.getAttribute('href'),
      ).toBe('/admin/inventory/' + section);
    }
  });

  it('protects menu access and opens the page for an Administrator', async () => {
    const harness = await RouterTestingHarness.create('/admin/menu');
    expect(TestBed.inject(Router).url).toBe('/login');
    session.start(waiter);
    await harness.navigateByUrl('/admin/menu');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    await harness.navigateByUrl('/admin/menu');
    expect(harness.routeNativeElement?.querySelector('app-menu-workspace')).not.toBeNull();
    expect(
      harness.routeNativeElement
        ?.querySelector('a[href="/admin/menu"]')
        ?.getAttribute('aria-current'),
    ).toBe('page');
  });

  it('protects the employee page and activates it for an Administrator', async () => {
    const harness = await RouterTestingHarness.create('/admin/employees');
    expect(TestBed.inject(Router).url).toBe('/login');
    session.start(waiter);
    await harness.navigateByUrl('/admin/employees');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    await harness.navigateByUrl('/admin/employees');
    expect(harness.routeNativeElement?.querySelector('app-employees')).not.toBeNull();
    expect(
      harness.routeNativeElement
        ?.querySelector('a[href="/admin/employees"]')
        ?.getAttribute('aria-current'),
    ).toBe('page');
  });

  for (const path of ['customers', 'promotions'])
    it('protects and opens the Administrator ' + path + ' page', async () => {
      const harness = await RouterTestingHarness.create('/admin/' + path);
      expect(TestBed.inject(Router).url).toBe('/login');
      session.start(waiter);
      await harness.navigateByUrl('/admin/' + path);
      expect(TestBed.inject(Router).url).toBe('/mesero/orders');
      const user = { ...waiter.user, employee: { role: 'admin' as const } };
      session.start({ ...waiter, user });
      api.getUser.and.resolveTo({ data: user } as AxiosResponse);
      await harness.navigateByUrl('/admin/' + path);
      expect(
        harness.routeNativeElement
          ?.querySelector('a[href="/admin/' + path + '"]')
          ?.getAttribute('aria-current'),
      ).toBe('page');
    });

  for (const [role, path] of [
    ['admin', '/admin/shifts'],
    ['admin', '/admin/cash/registers'],
    ['admin', '/admin/cash/movements'],
    ['admin', '/admin/cash/prebills'],
    ['waiter', '/mesero/shifts'],
    ['waiter', '/mesero/cash'],
    ['chef', '/chef/shifts'],
  ] as const)
    it('opens the authorized operation route ' + path, async () => {
      const user = { ...waiter.user, employee: { role } };
      session.start({ ...waiter, user });
      api.getUser.and.resolveTo({ data: user } as AxiosResponse);
      const harness = await RouterTestingHarness.create(path);
      expect(TestBed.inject(Router).url).toBe(path);
      expect(
        harness.routeNativeElement?.querySelector('app-work-shifts,app-cash-movements'),
      ).not.toBeNull();
    });
  it('blocks waiter access to administrator movements', async () => {
    session.start(waiter);
    await RouterTestingHarness.create('/admin/cash/movements');
    expect(TestBed.inject(Router).url).toBe('/mesero/orders');
    expect(api.getCashMovements).not.toHaveBeenCalled();
  });
  it('replaces reports and redirects old report links to the assistant', async () => {
    const user = { ...waiter.user, employee: { role: 'admin' as const } };
    session.start({ ...waiter, user });
    api.getUser.and.resolveTo({ data: user } as AxiosResponse);
    const harness = await RouterTestingHarness.create('/admin/reports/products');
    expect(TestBed.inject(Router).url).toBe('/admin/reports');
    expect(harness.routeNativeElement?.querySelector('app-report-assistant')).not.toBeNull();
    expect(harness.routeNativeElement?.querySelector('app-admin-reports')).toBeNull();
  });
});
