import { sectionTour } from './section-tours';
import { adminReportKinds } from '../../services/admin-reports.models';
const reports = [
  'payment-transactions',
  'orders',
  'tax-associations',
  'sales-summary',
  'products',
  'courtesies',
  ...adminReportKinds,
];
const routes: Record<string, string[]> = {
  super_admin: ['/super-admin', '/profile'],
  admin: [
    '/admin/menu/super-categories',
    '/admin/menu/categories',
    '/admin/menu/tax-classes',
    '/admin/menu/products',
    '/admin/menu/audit',
    '/admin/inventory/items',
    '/admin/inventory/losses',
    '/admin/promotions',
    '/admin/returns',
    '/admin/cash/registers',
    '/admin/cash/movements',
    '/admin/cash/prebills',
    '/admin/external-sales',
    '/admin/employees',
    '/admin/shifts',
    '/admin/customers',
    '/admin/settings',
    ...reports.map((r) => '/admin/reports/' + r),
    '/profile',
  ],
  waiter: [
    '/mesero',
    '/mesero/orders',
    '/mesero/cash',
    '/mesero/external-sales',
    '/mesero/shifts',
    '/profile',
  ],
  chef: ['/chef', '/chef/shifts', '/profile'],
  customer: [
    '/cliente',
    '/cliente/restaurants/12',
    '/cliente/orders',
    '/cliente/orders/42',
    '/cliente/points',
    '/profile',
  ],
};
describe('Section tour coverage', () => {
  for (const [role, paths] of Object.entries(routes))
    for (const path of paths)
      it('covers ' + role + ' ' + path + ' in both languages', () => {
        const es = sectionTour(path, role, false)!,
          en = sectionTour(path, role, true)!;
        expect(es).not.toBeNull();
        expect(es.steps.length).toBe(3);
        expect(en.id).toBe(es.id);
        es.steps.forEach((step, i) => {
          expect(step.title.length).toBeGreaterThan(3);
          expect(step.description.length).toBeGreaterThan(25);
          expect(en.steps[i].description).not.toBe(step.description);
          expect(() => document.querySelector(step.target)).not.toThrow();
        });
      });
  it('does not duplicate the dashboard tour or attach guides to auth and unknown routes', () => {
    expect(sectionTour('/admin', 'admin', false)).toBeNull();
    expect(sectionTour('/login', null, false)).toBeNull();
    expect(sectionTour('/admin/reports/unknown', 'admin', false)).toBeNull();
    expect(sectionTour('/admin/settings', 'customer', false)).toBeNull();
  });
  it('keeps tab and report progress independent but shares a detail guide across record IDs', () => {
    expect(sectionTour('/admin/cash/registers', 'admin', false)!.id).not.toBe(
      sectionTour('/admin/cash/movements', 'admin', false)!.id,
    );
    expect(sectionTour('/admin/menu/categories', 'admin', false)!.id).not.toBe(
      sectionTour('/admin/menu/tax-classes', 'admin', false)!.id,
    );
    expect(sectionTour('/admin/reports/orders', 'admin', false)!.id).not.toBe(
      sectionTour('/admin/reports/products', 'admin', false)!.id,
    );
    expect(sectionTour('/cliente/orders/1?x=1', 'customer', false)!.id).toBe(
      sectionTour('/cliente/orders/2#details', 'customer', false)!.id,
    );
  });
});
