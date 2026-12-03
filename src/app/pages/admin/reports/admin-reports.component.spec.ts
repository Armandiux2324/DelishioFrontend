import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AdminModule } from '../admin.module';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { AdminReportsComponent } from './admin-reports.component';

describe('Admin reports navigation', () => {
  let harness: RouterTestingHarness;
  let session: SessionService;
  let router: Router;

  beforeEach(async () => {
    const api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getEmployees', 'getMenuItems', 'getInventoryItems', 'getCashRegisters',
      'getCatalog', 'getTaxAssociationsReport', 'getRestaurantSettings',
    ]);
    const page = { data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 } } };
    for (const method of ['getEmployees', 'getMenuItems', 'getInventoryItems', 'getCashRegisters', 'getCatalog'] as const) {
      api[method].and.resolveTo(page as never);
    }
    api.getTaxAssociationsReport.and.resolveTo({
      data: { data: [], meta: { current_page: 1, last_page: 1, total: 0 }, totals: {} },
    } as never);
    api.getRestaurantSettings.and.resolveTo({ data: { data: { currency: 'MXN' } } } as never);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin', loadChildren: () => AdminModule }]),
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin-a',
      user: { id: 1, name: 'Admin', user_type: 'employee', locale: 'es', employee: { role: 'admin' } },
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => session.clear());

  function selector(): HTMLDetailsElement {
    return harness.routeNativeElement!.querySelector('app-admin-reports > details')!;
  }

  it('owns one collapsed selector and closes it when choosing a report', async () => {
    await harness.navigateByUrl('/admin/reports/orders');
    const menu = selector();
    expect(menu.open).toBeFalse();
    expect(menu.querySelectorAll('a').length).toBe(20);
    expect(harness.routeNativeElement!.querySelectorAll('.report-selector').length).toBe(1);
    expect(menu.querySelector('summary')!.textContent).toContain('Reporte de órdenes');
    expect(menu.querySelector('a[aria-current="page"]')!.textContent).toContain('Reporte de órdenes');
    expect(harness.routeNativeElement!.querySelector('.o-title')!.textContent).toContain('Reporte de órdenes');
    expect(harness.routeNativeElement!.textContent).not.toContain('RFA-034');
    expect(harness.routeNativeElement!.querySelector('#orders-report-from')).not.toBeNull();

    menu.open = true;
    harness.routeDebugElement!.query(By.css('a[href="/admin/reports/discounts"]'))
      .triggerEventHandler('click', { button: 0 });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(selector()).toBe(menu);
    expect(menu.open).toBeFalse();
    expect(router.url).toBe('/admin/reports/discounts');
    expect(menu.querySelector('summary')!.textContent).toContain('Reporte de descuentos');
    expect(harness.routeNativeElement!.querySelector('#admin-report-from')).not.toBeNull();
    const report = harness.routeNativeElement!.querySelector('app-admin-report-detail')!;
    expect(report.querySelector('app-page-heading form')).toBeNull();
    expect(report.querySelector('app-panel form')).not.toBeNull();
    expect(report.textContent).not.toMatch(/RFA-\d{3}/);
  });

  it('keeps the selector and the current title while opening every report', async () => {
    await harness.navigateByUrl('/admin/reports/orders');
    const links = [...selector().querySelectorAll('a')].map(link => ({
      href: link.getAttribute('href')!, title: link.textContent!.trim(),
    }));
    expect(new Set(links.map(link => link.href)).size).toBe(20);

    for (const link of links.filter(link => !link.href.endsWith('/menu-audit'))) {
      await harness.navigateByUrl(link.href);
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(harness.routeNativeElement!.querySelectorAll('.report-selector').length).toBe(1);
      expect(selector().querySelector('summary')!.textContent).toContain(link.title);
      expect(selector().querySelectorAll('a.current').length).toBe(1);
      expect(harness.routeNativeElement!.textContent).not.toMatch(/RFA-\d{3}/);
    }
  });

  it('keeps the existing default report URL', async () => {
    await harness.navigateByUrl('/admin/reports');
    expect(router.url).toBe('/admin/reports/payment-transactions');
    expect(harness.routeNativeElement!.querySelector('app-payment-transactions')).not.toBeNull();
  });

  it('resolves the selected report with query parameters and a fragment', async () => {
    await harness.navigateByUrl('/admin/reports/orders?source=menu#filters');
    expect(selector().querySelector('summary')!.textContent).toContain('Reporte de órdenes');
  });

  it('keeps menu auditing in the menu workspace without a report selector', async () => {
    await harness.navigateByUrl('/admin/reports/menu-audit');
    expect(router.url).toBe('/admin/menu/audit');
    expect(harness.routeNativeElement!.querySelector('app-menu-workspace')).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector('app-admin-report-detail')).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector('.report-selector')).toBeNull();
  });

  it('uses English report names for an English session', async () => {
    session.start({ access_token: 'admin-en', user: { ...session.user!, locale: 'en' } });
    await harness.navigateByUrl('/admin/reports/orders');
    expect(selector().querySelector('summary')!.textContent).toContain('Reports · Orders report');
    expect(selector().querySelector('nav')!.getAttribute('aria-label')).toBe('Reports');
    expect(harness.routeNativeElement!.textContent).not.toContain('RFA-034');
    expect(harness.routeDebugElement!.query(By.directive(AdminReportsComponent))).not.toBeNull();
  });
});
