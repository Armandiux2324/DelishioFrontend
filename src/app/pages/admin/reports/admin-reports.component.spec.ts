import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Data, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { AdminModule } from '../admin.module';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  AdminReportData,
  AdminReportKind,
  adminReportKinds,
} from '../../../services/admin-reports.models';
import { ReportOrder, OrdersReportPage } from '../../../services/orders-report.models';
import { ProductsReportData } from '../../../services/products-report.models';
import { PaymentTransactionsData } from '../../../services/payment-transactions.models';
import { SalesSummaryData } from '../../../services/sales-summary.models';
import { AdminReportsComponent, ReportKind, reportKinds } from './admin-reports.component';

const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const dates = { from: '2026-11-01', to: '2026-11-19' };
const response = (data: unknown) => ({ data }) as never;
const wrapped = (data: unknown) => response({ data });
const workbook = () => response(new Blob(['PK fixture'], { type: xlsxType }));
const lookupPage = (data: unknown[] = [], page = 1, last = 1) =>
  response({ data, meta: { current_page: page, last_page: last, total: data.length } });
const order: ReportOrder = {
  id: 7,
  source: 'pos',
  status: 'closed',
  service_type: 'dine_in',
  table_number: '12',
  waiter_employee_id: 21,
  cash_register_id: 2,
  subtotal: '20.00',
  discount_total: '0.00',
  loyalty_redeemed_amount: '0.00',
  tax_total: '2.00',
  delivery_fee: null,
  surcharge_total: '0.80',
  tip_amount: '1.00',
  total: '23.80',
  created_at: '2026-10-31T12:00:00Z',
  sent_at: '2026-10-31T12:01:00Z',
  closed_at: '2026-11-01T12:02:00Z',
};
const orders = (page = 1, last = 1): OrdersReportPage => ({
  data: [{ ...order }],
  filters: { ...dates, type: 'paid', timezone: 'America/Mexico_City' },
  meta: { current_page: page, last_page: last, total: last === 1 ? 1 : 21 },
});
const paymentData: PaymentTransactionsData = {
  ...dates,
  timezone: 'UTC',
  by_type: {
    cash: {
      transaction_count: 2,
      amount: '30.00',
      surcharge_amount: '0.00',
      total_amount: '30.00',
    },
    card: {
      transaction_count: 1,
      amount: '20.00',
      surcharge_amount: '1.00',
      total_amount: '21.00',
    },
    transfer: {
      transaction_count: 0,
      amount: '0.00',
      surcharge_amount: '0.00',
      total_amount: '0.00',
    },
    online: {
      transaction_count: 1,
      amount: '40.00',
      surcharge_amount: '2.00',
      total_amount: '42.00',
    },
  },
  totals: {
    transaction_count: 4,
    amount: '90.00',
    surcharge_amount: '3.00',
    total_amount: '93.00',
  },
};
const productData: ProductsReportData = {
  filters: dates,
  timezone: 'UTC',
  cost_basis: 'current_recipe',
  returns_date_basis: 'returned_at',
  tax_basis: 'allocated_order_tax_using_current_rates',
  products: [
    {
      menu_item_id: 5,
      menu_item_name: 'Sopa',
      super_category: { id: 2, name: 'Comida' },
      category: { id: 3, name: 'Entradas' },
      estimated_unit_cost: null,
      quantity_sold: 2,
      quantity_returned: 1,
      gross_sales: '100.00',
      discount_total: '10.00',
      loyalty_redeemed_amount: '5.00',
      returns_amount: '20.00',
      returns_tax_amount: '3.20',
      net_sales: '65.00',
      tax_total: '10.40',
      total_sales: '75.40',
    },
  ],
  totals: {
    quantity_sold: 2,
    quantity_returned: 1,
    gross_sales: '100.00',
    discount_total: '10.00',
    loyalty_redeemed_amount: '5.00',
    returns_amount: '20.00',
    returns_tax_amount: '3.20',
    net_sales: '65.00',
    tax_total: '10.40',
    total_sales: '75.40',
  },
};
const salesData: SalesSummaryData = {
  ...dates,
  timezone: 'America/New_York',
  from_time: null,
  to_time: null,
  cash_register_id: null,
  orders: {
    order_count: 2,
    subtotal: '100.00',
    discount_total: '10.00',
    loyalty_redeemed_amount: '5.00',
    net_consumption: '85.00',
    tax_total: '13.60',
    delivery_fee: '2.00',
    tip_amount: '10.00',
    surcharge_total: '3.00',
    total: '113.60',
  },
  external_platform: {
    sale_count: 1,
    total_amount: '100.00',
    commission_amount: '20.00',
    net_amount: '80.00',
  },
  totals: { sale_count: 3, total_amount: '213.60', amount_after_platform_commission: '193.60' },
};
const methods = [
  'getAdminReport',
  'exportAdminReport',
  'getPaymentTransactionsReport',
  'exportPaymentTransactionsReport',
  'getOrdersReport',
  'exportOrdersReport',
  'getTaxAssociationsReport',
  'exportTaxAssociationsReport',
  'getSalesSummaryReport',
  'exportSalesSummaryReport',
  'getProductsReport',
  'exportProductsReport',
  'getCourtesiesReport',
  'exportCourtesiesReport',
  'getRestaurantSettings',
  'getEmployees',
  'getMenuItems',
  'getInventoryItems',
  'getCashRegisters',
  'getCatalog',
] as const;
function mockApi(): jasmine.SpyObj<ApiService> {
  const api = jasmine.createSpyObj<ApiService>('ApiService', [...methods]);
  api.getAdminReport.and.callFake((kind, filters) =>
    Promise.resolve(wrapped({ ...reportFixtures[kind], filters: { ...filters } })),
  );
  api.getPaymentTransactionsReport.and.callFake((filters) =>
    Promise.resolve(wrapped({ ...paymentData, ...filters })),
  );
  api.getOrdersReport.and.callFake((filters) =>
    Promise.resolve(
      response({ ...orders(), filters: { ...filters, timezone: 'America/Mexico_City' } }),
    ),
  );
  api.getTaxAssociationsReport.and.resolveTo(
    response({
      data: [
        {
          menu_item_id: 5,
          menu_item_name: 'Sopa',
          active: true,
          category: { id: 3, name: 'Entradas' },
          super_category: { id: 2, name: 'Comida' },
          tax_class: { id: 1, name: 'IVA', percentage: '16.25' },
        },
      ],
      meta: { current_page: 1, last_page: 1, total: 1 },
    }),
  );
  api.getSalesSummaryReport.and.callFake((filters) =>
    Promise.resolve(wrapped({ ...salesData, ...filters })),
  );
  api.getProductsReport.and.callFake((filters) =>
    Promise.resolve(wrapped({ ...productData, filters: { ...filters } })),
  );
  api.getCourtesiesReport.and.callFake((filters) =>
    Promise.resolve(
      wrapped({
        ...reportFixtures.discounts,
        filters,
        entries: reportFixtures.discounts.entries!.map((row) => ({ ...row, kind: 'courtesy' })),
      }),
    ),
  );
  for (const method of methods.filter((method) => method.startsWith('export')))
    (api[method] as jasmine.Spy).and.resolveTo(workbook());
  api.getRestaurantSettings.and.resolveTo(wrapped({ currency: 'MXN' }));
  api.getEmployees.and.resolveTo(lookupPage([{ user_id: 21, name: 'Ana', role: 'waiter' }]));
  api.getMenuItems.and.resolveTo(lookupPage([{ id: 5, name: 'Sopa' }]));
  api.getInventoryItems.and.resolveTo(lookupPage([{ id: 1, name: 'Sal' }]));
  api.getCashRegisters.and.resolveTo(lookupPage([{ id: 2 }]));
  api.getCatalog.and.callFake((kind) =>
    Promise.resolve(
      lookupPage(
        kind === 'super-categories'
          ? [{ id: 2, name: 'Comida' }]
          : [
              { id: 3, name: 'Entradas', super_category_id: 2 },
              { id: 4, name: 'Bebidas', super_category_id: 9 },
            ],
      ),
    ),
  );
  return api;
}
function querySpy(api: jasmine.SpyObj<ApiService>, kind: ReportKind): jasmine.Spy {
  const map: Partial<Record<ReportKind, keyof ApiService>> = {
    'payment-transactions': 'getPaymentTransactionsReport',
    orders: 'getOrdersReport',
    'tax-associations': 'getTaxAssociationsReport',
    'sales-summary': 'getSalesSummaryReport',
    products: 'getProductsReport',
    courtesies: 'getCourtesiesReport',
  };
  return api[map[kind] ?? 'getAdminReport'] as jasmine.Spy;
}
function exportSpy(api: jasmine.SpyObj<ApiService>, kind: ReportKind): jasmine.Spy {
  const map: Partial<Record<ReportKind, keyof ApiService>> = {
    'payment-transactions': 'exportPaymentTransactionsReport',
    orders: 'exportOrdersReport',
    'tax-associations': 'exportTaxAssociationsReport',
    'sales-summary': 'exportSalesSummaryReport',
    products: 'exportProductsReport',
    courtesies: 'exportCourtesiesReport',
  };
  return api[map[kind] ?? 'exportAdminReport'] as jasmine.Spy;
}

describe('Unified reports center', () => {
  let fixture: ComponentFixture<AdminReportsComponent>,
    component: AdminReportsComponent,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService,
    route: BehaviorSubject<Data>;
  beforeEach(async () => {
    route = new BehaviorSubject<Data>({ report: 'payment-transactions' });
    api = mockApi();
    TestBed.configureTestingModule({
      imports: [AdminModule],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { data: route } },
        { provide: ApiService, useValue: api },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin-a',
      user: {
        id: 1,
        name: 'Admin',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    fixture = TestBed.createComponent(AdminReportsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
    route.complete();
  });
  async function choose(kind: ReportKind, extra: Data = {}): Promise<void> {
    route.next({ report: kind, ...extra });
    fixture.detectChanges();
    await fixture.whenStable();
    // Initial snapshot reports now load after their filter options.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
  async function load(): Promise<void> {
    component['form'].patchValue(dates);
    await component['load']();
    fixture.detectChanges();
  }
  async function run(kind: ReportKind): Promise<void> {
    await choose(kind);
    if (!['tax-associations', 'inventory-value'].includes(kind)) await load();
  }

  for (const kind of [
    'discounts',
    'tips',
    'cancellations',
    'employee-product-sales',
    'work-shifts',
    'payroll',
    'sales-vs-labor',
  ] as const)
    it(
      'automatically applies and clears optional employee and role filters for ' + kind,
      fakeAsync(() => {
        route.next({ report: kind });
        tick();
        component['form'].patchValue(dates);
        tick(250);
        expect(api.getAdminReport.calls.mostRecent().args).toEqual([kind, dates]);
        component['form'].patchValue({ employee_id: 21, role: 'waiter' });
        tick(250);
        expect(api.getAdminReport.calls.mostRecent().args).toEqual([
          kind,
          { ...dates, employee_id: 21, role: 'waiter' },
        ]);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('#report-employee').required).toBeFalse();
        expect(fixture.nativeElement.querySelector('#report-role').required).toBeFalse();
        expect(
          fixture.nativeElement.querySelector('.report-filters button[type="submit"]'),
        ).toBeNull();
        component['form'].patchValue({ employee_id: null, role: '' });
        tick(250);
        expect(api.getAdminReport.calls.mostRecent().args).toEqual([kind, dates]);
      }),
    );

  for (const kind of ['profit-margins', 'cancellations', 'employee-product-sales'] as const)
    it(
      'automatically queries and exports optional named menu filters for ' + kind,
      fakeAsync(() => {
        route.next({ report: kind });
        tick();
        component['form'].patchValue({ ...dates, menu_item_id: 5 });
        tick(250);
        fixture.detectChanges();
        const select = fixture.nativeElement.querySelector('#report-lookup') as HTMLSelectElement;
        expect(select.tagName).toBe('SELECT');
        expect(select.textContent).toContain('Sopa');
        expect(select.required).toBeFalse();
        expect(api.getAdminReport.calls.mostRecent().args).toEqual([
          kind,
          { ...dates, menu_item_id: 5 },
        ]);
        spyOn(URL, 'createObjectURL').and.returnValue('blob:filtered');
        spyOn(URL, 'revokeObjectURL');
        spyOn(HTMLAnchorElement.prototype, 'click');
        void component['download']();
        tick();
        expect(api.exportAdminReport).toHaveBeenCalledOnceWith(kind, { ...dates, menu_item_id: 5 });
        tick(1000);
      }),
    );

  for (const kind of ['taxes-and-exemptions', 'cash-closures', 'inventory-losses'] as const)
    it(
      'offers the guide optional employee filter for ' + kind,
      fakeAsync(() => {
        route.next({ report: kind });
        tick();
        component['form'].patchValue({ ...dates, employee_id: 21 });
        tick(250);
        fixture.detectChanges();
        expect(api.getAdminReport.calls.mostRecent().args).toEqual([
          kind,
          { ...dates, employee_id: 21 },
        ]);
        expect(fixture.nativeElement.querySelector('#report-employee').textContent).toContain(
          'Ana',
        );
        expect(fixture.nativeElement.querySelector('#report-role')).toBeNull();
      }),
    );

  it('automatically refreshes current inventory when an optional ingredient changes', fakeAsync(() => {
    route.next({ report: 'inventory-value' });
    tick();
    expect(api.getAdminReport.calls.mostRecent().args).toEqual(['inventory-value', {}]);
    component['form'].controls.inventory_item_id.setValue(1);
    tick(250);
    fixture.detectChanges();
    expect(api.getAdminReport.calls.mostRecent().args).toEqual([
      'inventory-value',
      { inventory_item_id: 1 },
    ]);
    expect(fixture.nativeElement.querySelector('.report-filters button[type="submit"]')).toBeNull();
  }));

  it('loads automatically only after both dates form a valid range', fakeAsync(() => {
    const spy = api.getPaymentTransactionsReport;
    component['form'].controls.from.setValue(dates.from);
    tick(250);
    expect(spy).not.toHaveBeenCalled();
    component['form'].controls.to.setValue('2026-10-31');
    tick(250);
    expect(spy).not.toHaveBeenCalled();
    component['form'].controls.to.setValue(dates.to);
    tick(250);
    fixture.detectChanges();
    expect(spy).toHaveBeenCalledOnceWith(dates);
    expect(fixture.nativeElement.querySelector('.report-filters button[type="submit"]')).toBeNull();
    expect(component['result']).not.toBeNull();
  }));

  it('groups quick date changes and reloads when another valid filter changes', fakeAsync(() => {
    route.next({ report: 'orders' });
    tick();
    component['form'].patchValue(dates);
    component['form'].controls.to.setValue('2026-11-18');
    tick(249);
    expect(api.getOrdersReport).not.toHaveBeenCalled();
    tick(1);
    expect(api.getOrdersReport).toHaveBeenCalledOnceWith(
      { ...dates, to: '2026-11-18', type: 'paid' },
      1,
    );
    component['form'].controls.type.setValue('online');
    tick(250);
    expect(api.getOrdersReport.calls.mostRecent().args).toEqual([
      { ...dates, to: '2026-11-18', type: 'online' },
      1,
    ]);
  }));

  it('stops automatic requests after the component is destroyed', fakeAsync(() => {
    component['form'].patchValue(dates);
    fixture.destroy();
    tick(250);
    expect(api.getPaymentTransactionsReport).not.toHaveBeenCalled();
  }));

  it('uses one native selector with 20 reports and no example data', () => {
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Centro de reportes');
    expect(fixture.nativeElement.querySelector('#report-kind').options.length).toBe(20);
    expect(
      fixture.nativeElement.querySelectorAll(
        'app-report-navigation, router-outlet, app-panel, app-page-heading',
      ).length,
    ).toBe(0);
    expect(fixture.nativeElement.textContent).not.toContain('DATOS DE DEMOSTRACIÓN');
    expect(component['result']).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.stat-value')[0].textContent).toBe('—');
  });
  for (const kind of reportKinds) {
    it('renders ' + kind + ' using its endpoint and exact server values', async () => {
      await run(kind);
      expect(querySpy(api, kind)).toHaveBeenCalled();
      expect(component['result']?.kind).toBe(kind);
      expect(component['result']?.tables.length).toBe(component['definition'].sections.length);
      expect(fixture.nativeElement.querySelectorAll('table').length).toBe(
        component['definition'].sections.length,
      );
      expect(fixture.nativeElement.querySelectorAll('.report-totals dd').length).toBe(
        component['definition'].totals.length,
      );
      expect(fixture.nativeElement.textContent).not.toMatch(
        /RFA-\d{3}|undefined|\[object Object\]/,
      );
      if (adminReportKinds.includes(kind as AdminReportKind))
        expect(component['result']?.totals).toEqual(reportFixtures[kind as AdminReportKind].totals);
    });
    it('exports ' + kind + ' with applied filters despite edits and search', async () => {
      await run(kind);
      const filters = { ...component['result']!.filters };
      component['form'].patchValue({ from: '2026-12-01', to: '2026-12-31', modifier: 'unapplied' });
      component['search']('nothing matches');
      spyOn(URL, 'createObjectURL').and.returnValue('blob:report');
      spyOn(URL, 'revokeObjectURL');
      let filename = '';
      spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
        filename = this.download;
      });
      await component['download']();
      const spy = exportSpy(api, kind);
      if (adminReportKinds.includes(kind as AdminReportKind))
        expect(spy).toHaveBeenCalledOnceWith(kind, filters);
      else if (kind === 'tax-associations') expect(spy).toHaveBeenCalledOnceWith();
      else expect(spy).toHaveBeenCalledOnceWith(filters);
      expect(filename).toBe(
        kind +
          (filters.type ? '_' + filters.type : '') +
          (filters.from ? '_' + filters.from + '_' + filters.to : '') +
          '.xlsx',
      );
      expect(document.querySelector('a[download]')).toBeNull();
    });
    it('preserves the last ' + kind + ' result and server field errors', async () => {
      await run(kind);
      const previous = component['result'];
      querySpy(api, kind).and.rejectWith({
        isAxiosError: true,
        response: {
          status: 422,
          data: { message: 'Invalid filters', errors: { from: ['Fecha inválida'] } },
        },
      });
      await component['load']();
      fixture.detectChanges();
      expect(component['result']).toBe(previous);
      expect(component['state'].error()?.fields['from']).toEqual(['Fecha inválida']);
      expect(fixture.nativeElement.textContent).toContain('Fecha inválida');
      expect(fixture.nativeElement.textContent).toContain('Se conserva el último reporte');
    });
  }
  for (const kind of reportKinds.filter(
    (kind) => !['tax-associations', 'inventory-value'].includes(kind),
  ))
    it('waits for valid dates for ' + kind, async () => {
      await choose(kind);
      await component['load']();
      expect(querySpy(api, kind)).not.toHaveBeenCalled();
      expect(component['form'].touched).toBeTrue();
    });
  for (const [from, to] of [
    ['', ''],
    ['2026-02-30', '2026-03-01'],
    ['2026-11-20', '2026-11-01'],
    ['invalid', '2026-11-01'],
  ])
    it('rejects invalid dates ' + from + '/' + to, async () => {
      component['form'].patchValue({ from, to });
      await component['load']();
      expect(api.getPaymentTransactionsReport).not.toHaveBeenCalled();
    });
  it('accepts one-day ranges', async () => {
    component['form'].patchValue({ from: dates.from, to: dates.from });
    await component['load']();
    expect(api.getPaymentTransactionsReport).toHaveBeenCalledOnceWith({
      from: dates.from,
      to: dates.from,
    });
  });
  it('queries and exports the selected payment type after the end date', async()=>{
    component['form'].patchValue({...dates, payment_type: 'card'});await component['load']();fixture.detectChanges();
    expect(api.getPaymentTransactionsReport).toHaveBeenCalledWith({...dates,payment_type:'card'});
    const labels=Array.from(fixture.nativeElement.querySelectorAll('.report-filters > label, .report-filters > ng-container > label')) as HTMLLabelElement[];
    const payment=fixture.nativeElement.querySelector('#report-payment-type');
    expect(payment.tagName).toBe('SELECT');expect(payment.textContent).toContain('Tarjeta');
    expect(fixture.nativeElement.querySelector('#report-to').compareDocumentPosition(payment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    spyOn(URL,'createObjectURL').and.returnValue('blob:payment');spyOn(URL,'revokeObjectURL');spyOn(HTMLAnchorElement.prototype,'click');
    await component['download']();expect(api.exportPaymentTransactionsReport).toHaveBeenCalledWith({...dates,payment_type:'card'});
  });
  it('filters courtesies by the applying employee and exports the same filter',async()=>{
    await choose('courtesies');component['form'].patchValue({...dates,employee_id:21});await component['load']();fixture.detectChanges();
    expect(api.getCourtesiesReport).toHaveBeenCalledWith({...dates,employee_id:21});
    const employee=fixture.nativeElement.querySelector('#report-employee');expect(employee.tagName).toBe('SELECT');expect(employee.textContent).toContain('Ana');
    expect(fixture.nativeElement.querySelector('#report-to').compareDocumentPosition(employee) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    spyOn(URL,'createObjectURL').and.returnValue('blob:courtesy');spyOn(URL,'revokeObjectURL');spyOn(HTMLAnchorElement.prototype,'click');
    await component['download']();expect(api.exportCourtesiesReport).toHaveBeenCalledWith({...dates,employee_id:21});
  });
  it('uses named employee and menu selects for audit filters',async()=>{
    await choose('menu-audit');fixture.detectChanges();
    const employee=fixture.nativeElement.querySelector('#report-employee'),menu=fixture.nativeElement.querySelector('#report-lookup');
    expect(employee.tagName).toBe('SELECT');expect(employee.textContent).toContain('Ana');
    expect(menu.tagName).toBe('SELECT');expect(menu.textContent).toContain('Sopa');
  });
  it('rejects an unknown order type', async () => {
    await choose('orders');
    component['form'].patchValue({ ...dates, type: 'unknown' as never });
    await component['load']();
    expect(api.getOrdersReport).not.toHaveBeenCalled();
  });
  it('clears hidden values on selection and sends only supported filters', async () => {
    await choose('payroll');
    component['form'].patchValue({ ...dates, employee_id: 21, role: 'chef' });
    await choose('external-platform-sales');
    component['form'].patchValue({ employee_id: 21, role: 'chef' });
    await load();
    expect(api.getAdminReport).toHaveBeenCalledOnceWith('external-platform-sales', dates);
    expect(fixture.nativeElement.querySelector('#report-employee')).toBeNull();
  });
  for (const kind of [
    'employee-product-sales',
    'work-shifts',
    'payroll',
    'sales-vs-labor',
  ] as const)
    it('filters employee and role for ' + kind, async () => {
      await choose(kind);
      component['form'].patchValue({ employee_id: 21, role: 'waiter' });
      await load();
      expect(api.getAdminReport).toHaveBeenCalledOnceWith(kind, {
        ...dates,
        employee_id: 21,
        role: 'waiter',
      });
      expect(component['appliedFilters']()).toContain('Ana');
    });
  for (const kind of [
    'cash-closures',
    'inventory-value',
    'inventory-losses',
    'menu-audit',
  ] as const)
    it('supports historical IDs for ' + kind, async () => {
      await choose(kind);
      const key = component['lookupKey']()!;
      component['form'].controls[key].setValue(999);
      if (kind === 'menu-audit') component['form'].controls.employee_id.setValue(998);
      await load();
      expect(api.getAdminReport).toHaveBeenCalledWith(kind, {
        ...(kind === 'inventory-value' ? {} : dates),
        [key]: 999,
        ...(kind === 'menu-audit' ? { employee_id: 998 } : {}),
      });
    });
  it('rejects negative or fractional IDs', async () => {
    await choose('payroll');
    for (const id of [-1, 0, 1.5]) {
      component['form'].patchValue({ ...dates, employee_id: id });
      await component['load']();
    }
    expect(api.getAdminReport).not.toHaveBeenCalled();
  });
  it('loads every employee page and retries failed lookups', async () => {
    api.getEmployees.and.callFake((page = 1) =>
      Promise.resolve(
        lookupPage([{ user_id: page, name: 'Employee ' + page, role: 'waiter' }], page, 2),
      ),
    );
    await choose('payroll');
    expect(component['employees'].length).toBe(2);
    expect(api.getEmployees).toHaveBeenCalledWith(2);
    api.getEmployees.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await choose('work-shifts');
    expect(component['lookupState'].error()).not.toBeNull();
    api.getEmployees.and.resolveTo(lookupPage());
    await component['loadLookups']();
    expect(component['lookupState'].error()).toBeNull();
  });
  it('allows historical audit IDs even when suggestions fail', async () => {
    api.getEmployees.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await choose('menu-audit');
    component['form'].patchValue({ employee_id: 999, menu_item_id: 998 });
    await load();
    expect(api.getAdminReport).toHaveBeenCalledWith('menu-audit', {
      ...dates,
      employee_id: 999,
      menu_item_id: 998,
    });
  });
  it('keeps current inventory and tax associations free of date filters', async () => {
    await choose('inventory-value');
    expect(api.getAdminReport).toHaveBeenCalledOnceWith('inventory-value', {});
    await choose('tax-associations');
    expect(api.getTaxAssociationsReport).toHaveBeenCalledOnceWith(1);
    expect(fixture.nativeElement.querySelector('#report-from')).toBeNull();
  });
  it('separates online and card payments and keeps mixed-payment totals', async () => {
    await run('payment-transactions');
    const rows = component['result']!.tables[0].rows;
    expect(rows.length).toBe(4);
    expect(rows[1]['amount']).toBe('20.00');
    expect(rows[3]['amount']).toBe('40.00');
    expect(component['result']!.totals['total_amount']).toBe('93.00');
    expect(component['result']!.totals['surcharge_amount']).toBe('3.00');
  });
  for (const type of ['paid', 'open', 'online'] as const)
    it('uses the backend order type ' + type, async () => {
      await choose('orders');
      component['form'].patchValue({ ...dates, type });
      await component['load']();
      expect(api.getOrdersReport).toHaveBeenCalledOnceWith({ ...dates, type }, 1);
      expect(component['result']!.note).toBeTruthy();
    });
  it('pages orders with applied filters despite form edits', async () => {
    api.getOrdersReport.and.resolveTo(response(orders(1, 2)));
    await run('orders');
    component['form'].patchValue({ type: 'online', from: '2026-12-01', to: '2026-12-31' });
    await component['page'](component['result']!.tables[0], 2);
    expect(api.getOrdersReport.calls.mostRecent().args).toEqual([{ ...dates, type: 'paid' }, 2]);
  });
  it('clamps a server page after concurrent changes', async () => {
    api.getOrdersReport.and.returnValues(
      Promise.resolve(response(orders(3, 2))),
      Promise.resolve(response(orders(2, 2))),
    );
    await run('orders');
    expect(api.getOrdersReport.calls.mostRecent().args).toEqual([{ ...dates, type: 'paid' }, 2]);
    expect(component['result']!.tables[0].page).toBe(2);
  });
  it('rejects out-of-bounds pages', async () => {
    await run('orders');
    const table = component['result']!.tables[0];
    for (const page of [-1, 0, 2, 1.5, NaN]) await component['page'](table, page);
    expect(api.getOrdersReport).toHaveBeenCalledTimes(1);
  });
  it('keeps the existing waiter filter local to the loaded order page', async () => {
    api.getOrdersReport.and.resolveTo(
      response({ ...orders(), data: [{ ...order }, { ...order, id: 8, waiter_employee_id: 22 }] }),
    );
    await run('orders');
    const table = component['result']!.tables[0];
    expect(component['orderEmployees']()).toEqual(['21', '22']);
    component['filterOrderEmployee']('21');
    expect(component['visibleRows'](table).map((row) => row['id'])).toEqual([7]);
    expect(component['tableCount'](table)).toBe(1);
    expect(component['result']!.totals['page_total']).toBe(47.6);
    expect(component['result']!.filters).toEqual({ ...dates, type: 'paid' });
    expect(api.getOrdersReport).toHaveBeenCalledTimes(1);
    component['filterOrderEmployee']('all');
    expect(component['visibleRows'](table).length).toBe(2);
  });
  it('opens read-only order details and links eligible orders to returns', async () => {
    await run('orders');
    component['showOrder'](component['result']!.tables[0].rows[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    expect(fixture.nativeElement.querySelector('dialog form')).toBeNull();
    expect(fixture.nativeElement.querySelector('dialog dl').textContent).toContain('23,80');
    expect(fixture.nativeElement.querySelector('dialog a').getAttribute('href')).toContain(
      '/admin/returns?order=7',
    );
    component['closeOrder']();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
  });
  for (const status of ['authorized', 'captured', 'refunded'] as const)
    it('permits online returns only after capture: ' + status, async () => {
      api.getOrdersReport.and.resolveTo(
        response({
          ...orders(),
          data: [{ ...order, source: 'customer_app', advance_payment_status: status }],
        }),
      );
      await run('orders');
      component['showOrder'](component['result']!.tables[0].rows[0]);
      fixture.detectChanges();
      expect(!!fixture.nativeElement.querySelector('dialog a')).toBe(status === 'captured');
    });
  it('ignores fabricated detail rows and closes details on selection', async () => {
    await run('orders');
    component['showOrder']({ id: 999 });
    expect(component['selectedOrder']).toBeNull();
    component['showOrder'](component['result']!.tables[0].rows[0]);
    await choose('discounts');
    expect(component['selectedOrder']).toBeNull();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
  });
  it('displays tax percentages, null classes and inactive items', async () => {
    api.getTaxAssociationsReport.and.resolveTo(
      response({
        data: [
          {
            menu_item_id: 5,
            menu_item_name: 'Sopa',
            active: true,
            category: null,
            super_category: null,
            tax_class: { id: 1, name: 'IVA', percentage: '16.25' },
          },
          {
            menu_item_id: 6,
            menu_item_name: 'Agua',
            active: false,
            category: null,
            super_category: null,
            tax_class: null,
          },
        ],
        meta: { current_page: 1, last_page: 1, total: 2 },
      }),
    );
    await choose('tax-associations');
    const body = fixture.nativeElement.querySelector('tbody').textContent;
    expect(body).toContain('16.25%');
    expect(body).toContain('Inactivo');
    expect(body).toContain('—');
  });
  it('paginates tax associations through the real endpoint', async () => {
    api.getTaxAssociationsReport.and.resolveTo(
      response({ data: [], meta: { current_page: 1, last_page: 2, total: 21 } }),
    );
    await choose('tax-associations');
    await component['page'](component['result']!.tables[0], 2);
    expect(api.getTaxAssociationsReport).toHaveBeenCalledWith(2);
  });
  it('sends and exports sales time windows and register unchanged', fakeAsync(() => {
    route.next({ report: 'sales-summary' });
    tick();
    component['form'].patchValue({
      ...dates,
      from_time: '09:30',
      to_time: '18:45',
      cash_register_id: 2,
    });
    void component['load']();
    tick();
    fixture.detectChanges();
    expect(api.getSalesSummaryReport).toHaveBeenCalledOnceWith({
      ...dates,
      from_time: '09:30:00',
      to_time: '18:45:00',
      cash_register_id: 2,
    });
    component['form'].patchValue({ from_time: '01:00', to_time: '02:00', cash_register_id: 9 });
    spyOn(URL, 'createObjectURL').and.returnValue('blob:sales');
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    void component['download']();
    tick();
    expect(api.exportSalesSummaryReport).toHaveBeenCalledOnceWith({
      ...dates,
      from_time: '09:30:00',
      to_time: '18:45:00',
      cash_register_id: 2,
    });
    tick(1000);
  }));
  for (const [from_time, to_time] of [
    ['09:00', ''],
    ['', '10:00'],
    ['18:00', '09:00'],
    ['25:00', '26:00'],
  ])
    it('rejects invalid sales times ' + from_time + '/' + to_time, async () => {
      await choose('sales-summary');
      component['form'].patchValue({ ...dates, from_time, to_time });
      await component['load']();
      expect(api.getSalesSummaryReport).not.toHaveBeenCalled();
    });
  it('shows all sales totals without recomputing them', async () => {
    await run('sales-summary');
    expect(component['result']!.totals).toEqual(salesData.totals);
    expect(component['result']!.tables[0].rows[0]).toEqual(salesData.orders);
    expect(component['result']!.tables[1].rows[0]).toEqual(salesData.external_platform);
  });
  it('keeps product returns, returned tax and null recipe cost', async () => {
    await run('products');
    expect(component['result']!.totals).toEqual({ ...productData.totals });
    const body = fixture.nativeElement.querySelector('tbody').textContent;
    expect(body).toContain('20,00');
    expect(body).toContain('3,20');
    expect(body).toContain('—');
  });
  it('uses product filters and clears unrelated categories', async () => {
    await choose('products');
    component['form'].patchValue({ super_category_id: 2, category_id: 4 });
    component['changeSuperCategory']();
    expect(component['form'].controls.category_id.value).toBeNull();
    expect(component['visibleCategories']().map((row) => row.id)).toEqual([3]);
    component['form'].patchValue({ category_id: 3, modifier: 'Sin sal' });
    await load();
    expect(api.getProductsReport).toHaveBeenCalledOnceWith({
      ...dates,
      super_category_id: 2,
      category_id: 3,
      modifier: 'Sin sal',
    });
  });
  it('rejects modifiers longer than 255 characters', async () => {
    await choose('products');
    component['form'].patchValue({ ...dates, modifier: 'x'.repeat(256) });
    await component['load']();
    expect(api.getProductsReport).not.toHaveBeenCalled();
  });
  it('loads all catalog pages and retries failure', async () => {
    api.getCatalog.and.callFake((kind, page = 1) =>
      Promise.resolve(
        lookupPage(
          kind === 'super-categories'
            ? [{ id: page, name: 'Super ' + page }]
            : [{ id: page, name: 'Category ' + page, super_category_id: 1 }],
          page,
          2,
        ),
      ),
    );
    await choose('products');
    expect(component['superCategories'].length).toBe(2);
    expect(component['categories'].length).toBe(2);
    api.getCatalog.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await choose('products');
    expect(component['lookupState'].error()).not.toBeNull();
    api.getCatalog.and.resolveTo(lookupPage());
    await component['loadLookups']();
    expect(component['lookupState'].error()).toBeNull();
  });
  it('keeps null and negative margins', async () => {
    await run('profit-margins');
    const body = fixture.nativeElement.querySelector('tbody').textContent;
    expect(body).toContain('-50.00%');
    expect(body).toContain('—');
  });
  it('preserves tax and exemption sections', async () => {
    await run('taxes-and-exemptions');
    expect(fixture.nativeElement.querySelectorAll('table').length).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Certificate');
    expect(fixture.nativeElement.textContent).toContain('Orden completa');
  });
  it('keeps cancellation reasons and legacy date annotations', async () => {
    await run('cancellations');
    const body = fixture.nativeElement.textContent;
    expect(body).toContain('Creación (antigua)');
    expect(body).toContain('Cancelación');
    expect(body).toContain('Wrong item');
  });
  it('translates the ubereats enum correctly', async () => {
    await run('external-platform-sales');
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('Uber Eats');
  });
  it('preserves payroll detail and overtime settings', async () => {
    api.getAdminReport.and.resolveTo(
      wrapped({
        ...reportFixtures.payroll,
        overtime_weekly_hours: '40.00',
        overtime_multiplier: '1.50',
      }),
    );
    await run('payroll');
    expect(fixture.nativeElement.querySelectorAll('table').length).toBe(2);
    expect(component['result']!.note).toContain('40.00 h');
    expect(component['result']!.note).toContain('1.50×');
    expect(component['result']!.tables[1].rows[0]['employee_name']).toBeTruthy();
  });
  it('keeps inventory precision and loss units separate', async () => {
    await run('inventory-value');
    const table = component['result']!.tables[0],
      cost = table.columns.find((column) => column.key === 'unit_cost')!;
    expect(component['cell'](table.rows[0], cost)).toMatch(/\d,\d{4}/);
    await run('inventory-losses');
    expect(component['result']!.tables[1].rows).toEqual(
      reportFixtures['inventory-losses'].totals['by_item'] as Record<string, unknown>[],
    );
  });
  it('escapes audit JSON and preserves the six required columns', async () => {
    api.getAdminReport.and.resolveTo(
      wrapped({
        ...reportFixtures['menu-audit'],
        entries: [
          {
            id: 1,
            employee_name: 'Ana',
            created_at: '2026-11-10T10:00:00Z',
            action: 'edit',
            menu_item_name: 'Sopa',
            old_value: { name: '<img src=x onerror=alert(1)>' },
            new_value: null,
          },
        ],
      }),
    );
    await run('menu-audit');
    expect(component['result']!.tables[0].columns.map((column) => column.key)).toEqual([
      'created_at',
      'employee_name',
      'action',
      'menu_item_name',
      'old_value',
      'new_value',
    ]);
    expect(fixture.nativeElement.querySelector('tbody img')).toBeNull();
    expect(fixture.nativeElement.querySelector('pre').textContent).toContain('<img src=x');
  });
  it('searches all loaded rows and paginates without truncation', async () => {
    api.getAdminReport.and.resolveTo(
      wrapped({
        ...reportFixtures.discounts,
        entries: Array.from({ length: 24 }, (_, i) => ({
          ...reportFixtures.discounts.entries![0],
          order_id: i + 100,
        })),
      }),
    );
    await run('discounts');
    const table = component['result']!.tables[0];
    expect(table.rows.length).toBe(24);
    expect(component['visibleRows'](table).length).toBe(8);
    await component['page'](table, 3);
    expect(component['visibleRows'](table)[0]['order_id']).toBe(116);
    component['search']('#123');
    fixture.detectChanges();
    expect(table.page).toBe(1);
    expect(component['visibleRows'](table).length).toBe(1);
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('#123');
  });
  it('shows empty search results and restores rows when cleared', async () => {
    await run('products');
    component['search']('missing');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay resultados para esta búsqueda');
    component['search']('');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(1);
  });
  for (const kind of adminReportKinds)
    it('renders empty ' + kind + ' without example rows', async () => {
      api.getAdminReport.and.resolveTo(
        wrapped({
          ...reportFixtures[kind],
          entries: [],
          orders: [],
          exemptions: [],
          items: [],
          products: [],
          platforms: [],
          shifts: [],
          employees: [],
          closures: [],
          losses: [],
          totals: { by_action: {}, by_item: [] },
        }),
      );
      await run(kind);
      expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(0);
      expect(component['result']!.tables.every((table) => table.rows.length === 0)).toBeTrue();
    });
  it('keeps an empty server page free of sample orders', async () => {
    api.getOrdersReport.and.resolveTo(
      response({ ...orders(), data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    );
    await run('orders');
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('No hay registros');
  });
  it('frees workbook URLs after download', fakeAsync(() => {
    component['form'].patchValue(dates);
    void component['load']();
    tick();
    spyOn(URL, 'createObjectURL').and.returnValue('blob:fixture');
    const revoke = spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    void component['download']();
    tick();
    tick(1000);
    expect(revoke).toHaveBeenCalledWith('blob:fixture');
  }));
  for (const blob of [
    new Blob(['{}'], { type: 'application/json' }),
    new Blob([], { type: xlsxType }),
    'not a blob',
  ])
    it('rejects invalid workbook ' + String(blob), async () => {
      await load();
      api.exportPaymentTransactionsReport.and.resolveTo(response(blob));
      const create = spyOn(URL, 'createObjectURL');
      await component['download']();
      expect(create).not.toHaveBeenCalled();
      expect(component['exportState'].error()).not.toBeNull();
    });
  it('does not export before generating a report', async () => {
    await component['download']();
    expect(api.exportPaymentTransactionsReport).not.toHaveBeenCalled();
  });
  it('blocks overlapping queries and downloads', async () => {
    await load();
    let finish!: (value: never) => void;
    api.exportPaymentTransactionsReport.and.returnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    const pending = component['download']();
    await component['load']();
    await component['download']();
    expect(api.getPaymentTransactionsReport).toHaveBeenCalledTimes(1);
    expect(api.exportPaymentTransactionsReport).toHaveBeenCalledTimes(1);
    finish(workbook());
    await pending;
  });
  it('ignores a query after changing report', async () => {
    let finish!: (value: never) => void;
    api.getPaymentTransactionsReport.and.returnValue(new Promise((resolve) => (finish = resolve)));
    component['form'].patchValue(dates);
    const pending = component['load']();
    await choose('tips');
    finish(wrapped(paymentData));
    await pending;
    expect(component['result']).toBeNull();
    expect(component['kind']).toBe('tips');
  });
  it('ignores a download after changing report', async () => {
    await load();
    let finish!: (value: never) => void;
    api.exportPaymentTransactionsReport.and.returnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    const create = spyOn(URL, 'createObjectURL');
    const pending = component['download']();
    await choose('tips');
    finish(workbook());
    await pending;
    expect(create).not.toHaveBeenCalled();
  });
  it('ignores a previous-session response', async () => {
    let finish!: (value: never) => void;
    api.getPaymentTransactionsReport.and.returnValue(new Promise((resolve) => (finish = resolve)));
    component['form'].patchValue(dates);
    const pending = component['load']();
    session.start({ access_token: 'other', user: session.user! });
    finish(wrapped(paymentData));
    await pending;
    expect(component['result']).toBeNull();
  });
  it('ignores late filter lookups', async () => {
    let finish!: (value: never) => void;
    api.getEmployees.and.returnValue(new Promise((resolve) => (finish = resolve)));
    route.next({ report: 'payroll' });
    await choose('external-platform-sales');
    finish(lookupPage([{ user_id: 99, name: 'Old employee' }]));
    await fixture.whenStable();
    expect(component['employees']).toEqual([]);
    expect(component['kind']).toBe('external-platform-sales');
  });
  it('ignores a download after destruction', async () => {
    await load();
    let finish!: (value: never) => void;
    api.exportPaymentTransactionsReport.and.returnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    const create = spyOn(URL, 'createObjectURL');
    const pending = component['download']();
    fixture.destroy();
    finish(workbook());
    await pending;
    expect(create).not.toHaveBeenCalled();
  });
  for (const status of [401, 403])
    it('clears expired access after ' + status, async () => {
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      api.getPaymentTransactionsReport.and.rejectWith({ isAxiosError: true, response: { status } });
      await load();
      expect(session.token).toBeNull();
      expect(component['result']).toBeNull();
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });
  it('keeps a new session on late forbidden responses', async () => {
    let fail!: (error: unknown) => void;
    api.getPaymentTransactionsReport.and.returnValue(new Promise((_, reject) => (fail = reject)));
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    component['form'].patchValue(dates);
    const pending = component['load']();
    session.start({ access_token: 'new-session', user: session.user! });
    fail({ isAxiosError: true, response: { status: 403 } });
    await pending;
    expect(session.token).toBe('new-session');
    expect(navigate).not.toHaveBeenCalled();
  });
  it('embeds menu auditing without a second report selector', async () => {
    await choose('menu-audit', { menuWorkspace: true });
    await load();
    expect(fixture.nativeElement.querySelector('#report-kind')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('table').length).toBe(1);
    expect(fixture.nativeElement.querySelector('#audit-heading').textContent).toContain(
      'Registro de cambios',
    );
  });
});

describe('Reports center real routes', () => {
  let session: SessionService, harness: RouterTestingHarness;
  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin', loadChildren: () => AdminModule }]),
        { provide: ApiService, useValue: mockApi() },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin-route',
      user: {
        id: 1,
        name: 'Admin',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => session.clear());
  it('loads all 20 URLs through the single reports component', async () => {
    for (const kind of reportKinds) {
      await harness.navigateByUrl('/admin/reports/' + kind);
      await harness.fixture.whenStable();
      harness.detectChanges();
      expect(harness.routeNativeElement!.querySelectorAll('app-admin-reports').length).toBe(1);
      expect(harness.routeNativeElement!.querySelectorAll('#report-kind').length).toBe(1);
      expect(
        (harness.routeNativeElement!.querySelector('#report-kind') as HTMLSelectElement).value,
      ).toBe(kind);
    }
  });
  it('navigates on select changes and restores the URL selection', async () => {
    await harness.navigateByUrl('/admin/reports/payment-transactions');
    const select = harness.routeNativeElement!.querySelector('#report-kind') as HTMLSelectElement;
    select.value = 'payroll';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe('/admin/reports/payroll');
    await harness.navigateByUrl('/admin/reports/orders?from=menu#filters');
    expect(
      (harness.routeNativeElement!.querySelector('#report-kind') as HTMLSelectElement).value,
    ).toBe('orders');
  });
  it('keeps the default URL and audit inside the menu workspace', async () => {
    await harness.navigateByUrl('/admin/reports');
    expect(TestBed.inject(Router).url).toBe('/admin/reports/payment-transactions');
    await harness.navigateByUrl('/admin/menu/audit');
    expect(
      harness.routeNativeElement!.querySelector('app-menu-workspace app-admin-reports'),
    ).not.toBeNull();
    expect(harness.routeNativeElement!.querySelector('#report-kind')).toBeNull();
  });
  it('uses English labels for English sessions', async () => {
    session.start({ access_token: 'english', user: { ...session.user!, locale: 'en' } });
    await harness.navigateByUrl('/admin/reports/orders');
    expect(harness.routeNativeElement!.querySelector('h1')!.textContent).toContain(
      'Reports center',
    );
    expect(
      (
        harness.routeNativeElement!.querySelector('#report-kind') as HTMLSelectElement
      ).selectedOptions[0].textContent!.trim(),
    ).toBe('Orders report');
  });
});

const base = { filters: { from: '2026-11-01', to: '2026-11-19' }, timezone: 'UTC' };
const reportFixtures: Record<AdminReportKind, AdminReportData> = {
  discounts: {
    ...base,
    entries: [
      {
        id: 1,
        order_id: 3,
        order_item_id: null,
        kind: 'discount',
        percentage: null,
        amount: '7.50',
        requested_by_employee_id: 21,
        authorized_by_employee_id: 22,
        work_shift_id: 4,
        created_at: '2026-11-10T10:00:00Z',
        order: { id: 3, status: 'cancelled' },
      },
    ],
    totals: { entry_count: 1, order_count: 1, authorized_amount: '7.50' },
  },
  'profit-margins': {
    ...base,
    cost_basis: 'current_recipe',
    products: [
      {
        menu_item_id: 5,
        menu_item_name: 'Soup',
        quantity_sold: 2,
        net_sales: '20.00',
        estimated_cost: '30.00',
        estimated_profit: '-10.00',
        margin_percentage: '-50.00',
      },
      {
        menu_item_id: 6,
        menu_item_name: 'Water',
        quantity_sold: 1,
        net_sales: '0.00',
        estimated_cost: null,
        estimated_profit: null,
        margin_percentage: null,
      },
    ],
    totals: {
      net_sales: '20.00',
      costed_net_sales: '20.00',
      uncosted_net_sales: '0.00',
      estimated_cost: '30.00',
      estimated_profit: '-10.00',
      margin_percentage: '-50.00',
    },
  },
  'taxes-and-exemptions': {
    ...base,
    orders: [{ id: 3, closed_at: '2026-11-10T10:00:00Z', tax_total: '1.25' }],
    exemptions: [
      {
        id: 8,
        order_id: 3,
        order_item_id: null,
        reason: 'Certificate',
        requested_by_employee_id: 21,
        created_at: '2026-11-10T10:00:00Z',
        order: { id: 3, status: 'open' },
      },
    ],
    totals: { tax_total: '1.25', exemption_count: 1 },
  },
  tips: {
    ...base,
    orders: [
      { id: 3, closed_at: '2026-11-10T10:00:00Z', waiter_employee_id: null, tip_amount: '6.20' },
    ],
    totals: { order_count: 1, tip_amount: '6.20' },
  },
  cancellations: {
    ...base,
    missing_timestamp_date_basis: 'created_at',
    orders: [
      {
        id: 3,
        source: 'customer_app',
        waiter_employee_id: null,
        cancel_reason: 'Customer left',
        cancel_authorized_by_employee_id: null,
        cancelled_at: null,
        created_at: '2026-11-10T10:00:00Z',
      },
    ],
    items: [
      {
        id: 8,
        order_id: 4,
        menu_item_id: 5,
        quantity: 3,
        unit_price: '15.00',
        cancel_reason: 'Wrong item',
        cancelled_by_employee_id: 21,
        cancel_authorized_by_employee_id: 22,
        cancelled_at: '2026-11-10T10:00:00Z',
        created_at: '2026-11-09T10:00:00Z',
      },
    ],
    totals: { order_count: 1, item_count: 1, item_quantity: 3, gross_item_amount: '45.00' },
  },
  'external-platform-sales': {
    ...base,
    platforms: [
      {
        platform: 'ubereats',
        sale_count: 2,
        total_amount: '100.00',
        commission_amount: '25.00',
        net_amount: '75.00',
      },
    ],
    totals: {
      sale_count: 2,
      total_amount: '100.00',
      commission_amount: '25.00',
      net_amount: '75.00',
    },
  },
  'employee-product-sales': {
    ...base,
    products: [
      {
        employee_id: 21,
        employee_name: 'Ana',
        menu_item_id: 5,
        menu_item_name: 'Soup',
        quantity_sold: 3,
        gross_sales: '40.00',
        net_sales: '28.00',
      },
    ],
    totals: { quantity_sold: 3, gross_sales: '40.00', net_sales: '28.00' },
  },
  'work-shifts': {
    ...base,
    shifts: [
      {
        id: 4,
        employee_id: 21,
        employee_name: 'Ana',
        role: 'waiter',
        hourly_rate: '20.00',
        clock_in: '2026-11-10T08:00:00Z',
        clock_out: null,
        worked_seconds: null,
      },
    ],
    totals: { shift_count: 1, open_shift_count: 1, worked_seconds: 0 },
  },
  payroll: {
    ...base,
    timezone: 'America/Mexico_City',
    overtime_weekly_hours: '40.00',
    overtime_multiplier: '1.50',
    employees: [
      {
        employee_id: 21,
        employee_name: 'Ana',
        role: 'waiter',
        hourly_rate: '20.00',
        worked_hours: '42.0000',
        regular_hours: '40.0000',
        overtime_hours: '2.0000',
        estimated_pay: '860.00',
        shifts: [
          {
            id: 4,
            employee_id: 21,
            employee_name: 'Ana',
            clock_in: '2026-11-10T08:00:00Z',
            clock_out: '2026-11-12T02:00:00Z',
            worked_seconds: 151200,
          },
        ],
      },
    ],
    totals: {
      shift_count: 1,
      open_shift_count: 0,
      worked_hours: '42.0000',
      regular_hours: '40.0000',
      overtime_hours: '2.0000',
      estimated_pay: '860.00',
    },
  },
  'sales-vs-labor': {
    ...base,
    timezone: 'America/Mexico_City',
    totals: {
      net_consumption: '0.00',
      external_platform_net_sales: '0.00',
      net_sales: '0.00',
      estimated_labor_cost: '860.00',
      labor_cost_percentage: null,
    },
  },
  'cash-closures': {
    ...base,
    closures: [
      {
        id: 9,
        opened_at: '2026-11-10T08:00:00Z',
        closed_at: '2026-11-10T20:00:00Z',
        opened_by_employee_id: 21,
        closed_by_employee_id: 21,
        opening_amount: '100.00',
        cash_sales: '200.00',
        cash_in: '10.00',
        cash_out: '20.00',
        tip_amount: '15.00',
        expected_cash: '290.00',
        counted_cash: '285.00',
        difference: '-5.00',
      },
    ],
    totals: {
      closure_count: 1,
      opening_amount: '100.00',
      cash_sales: '200.00',
      cash_in: '10.00',
      cash_out: '20.00',
      tip_amount: '15.00',
      expected_cash: '290.00',
      counted_cash: '285.00',
      difference: '-5.00',
    },
  },
  'menu-audit': {
    ...base,
    entries: [
      {
        id: 9,
        menu_item_id: 5,
        menu_item_name: 'Soup',
        employee_id: 22,
        employee_name: 'Admin',
        username: 'admin',
        action: 'price_change',
        old_value: { sale_price: '0.00', active: false, ingredients: [] },
        new_value: {
          sale_price: '20.00',
          active: true,
          ingredients: [{ inventory_item_id: 1, quantity: '0.125' }],
        },
        created_at: '2026-11-10T08:00:00Z',
      },
    ],
    totals: { entry_count: 1, by_action: { price_change: 1 } },
  },
  'inventory-value': {
    filters: {},
    items: [
      {
        id: 1,
        name: 'Salt',
        unit: 'kg',
        current_stock: '2.500',
        unit_cost: '1.2345',
        value: '3.09',
      },
    ],
    totals: { item_count: 1, value: '3.09' },
  },
  'inventory-losses': {
    ...base,
    losses: [
      {
        id: 9,
        inventory_item_id: 1,
        name: 'Salt',
        unit: 'kg',
        quantity: '0.125',
        reason: 'Spilled',
        registered_by_employee_id: 22,
        created_at: '2026-11-10T08:00:00Z',
      },
    ],
    totals: {
      loss_count: 1,
      by_item: [
        { inventory_item_id: 1, name: 'Salt', unit: 'kg', loss_count: 1, quantity: '0.125' },
      ],
    },
  },
};
