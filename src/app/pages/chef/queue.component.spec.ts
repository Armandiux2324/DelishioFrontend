import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ChefLayoutComponent } from '../../layouts/chef-layout/chef-layout.component';
import { ChefModule } from './chef.module';
import { QueueComponent } from './queue.component';
import { ApiService } from '../../services/api.service';
import { SessionService } from '../../services/session.service';
import { ChefQueueItem } from '../../services/chef-queue.models';
const row: ChefQueueItem = {
  id: 8,
  order_id: 7,
  menu_item_id: 3,
  quantity: 2,
  modifiers: 'No salt',
  kitchen_notes: 'Allergy',
  station: 'kitchen',
  status: 'pending',
  created_at: '2026-11-14T12:00:00Z',
  menu_item: { id: 3, name: 'Soup' },
  order: {
    id: 7,
    service_type: 'dine_in',
    table_number: 'Patio A',
    created_at: '2026-11-14T12:00:00Z',
    sent_at: '2026-11-14T12:01:00Z',
  },
};
const response = (data: unknown) => ({ data }) as never;
const page = (data: unknown[], current = 1, last = 1) =>
  response({ data, meta: { current_page: current, last_page: last, total: data.length } });
describe('Chef preparation queue', () => {
  let api: jasmine.SpyObj<ApiService>,
    session: SessionService,
    fixture: ComponentFixture<QueueComponent>,
    component: QueueComponent;
  let hidden = false;
  beforeEach(() => {
    hidden = false;
    spyOnProperty(document, 'hidden', 'get').and.callFake(() => hidden);
    api = jasmine.createSpyObj<ApiService>('ApiService', ['getChefQueue', 'updateChefQueueItem']);
    api.getChefQueue.and.resolveTo(page([row]));
    api.updateChefQueueItem.and.resolveTo(response({ data: { ...row, status: 'in_preparation' } }));
    TestBed.configureTestingModule({
      imports: [ChefModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'chef-a',
      user: {
        id: 1,
        name: 'Chef',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'chef', station: 'kitchen' },
      },
    });
    fixture = TestBed.createComponent(QueueComponent);
    component = fixture.componentInstance;
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  async function start() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  it('uses the shared header and hamburger navigation for chef sections', () => {
    const layout = TestBed.createComponent(ChefLayoutComponent);
    layout.detectChanges();
    const view: HTMLElement = layout.nativeElement;
    expect(view.querySelector('.menu-toggle')).not.toBeNull();
    expect(view.querySelector('.operation-links')).toBeNull();
    expect(view.querySelector('aside a[href="/chef"]')).not.toBeNull();
    expect(view.querySelector('aside a[href="/chef/shifts"]')).not.toBeNull();
    layout.destroy();
  });
  it('groups products by order and keeps per-product actions', async () => {
    api.getChefQueue.and.resolveTo(
      page([
        row,
        { ...row, id: 9, menu_item: { id: 4, name: 'Salad' }, status: 'in_preparation' },
        { ...row, id: 10, order_id: 20 },
      ]),
    );
    await start();
    expect(component['tickets']().length).toBe(2);
    expect(component['tickets']()[0].items.length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.kitchen-ticket').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('.advance').length).toBe(3);
    expect(component['count']('pending')).toBe(2);
    expect(component['ticketStatus'](component['tickets']()[0].items)).toBe('in_preparation');
    expect(fixture.nativeElement.textContent).not.toContain('Última sincronización');
  });
  it('pauses automatic requests while allowing a manual refresh', fakeAsync(() => {
    fixture.detectChanges();
    tick();
    component['toggleRefresh']();
    tick(10000);
    expect(api.getChefQueue).toHaveBeenCalledTimes(1);
    void component['load']();
    tick();
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
    tick(10000);
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
    component['toggleRefresh']();
    tick();
    tick(5000);
    expect(api.getChefQueue).toHaveBeenCalledTimes(4);
    fixture.destroy();
  }));
  it('uses full timestamps for elapsed time and clamps future dates', () => {
    component['clock'].set(Date.parse('2026-12-08T12:01:05Z'));
    expect(component['elapsed']('2026-12-08T12:00:00Z')).toBe('01:05');
    expect(component['elapsed']('2026-12-09T12:00:00Z')).toBe('00:00');
    expect(component['elapsed']('invalid')).toBe('—');
  });
  it('shows station, quantities, service, modifiers and kitchen notes', async () => {
    await start();
    expect(api.getChefQueue).toHaveBeenCalledOnceWith(1, undefined);
    expect(fixture.nativeElement.textContent).toContain('Cocina');
    expect(fixture.nativeElement.textContent).toContain('Patio A');
    expect(fixture.nativeElement.textContent).toContain('Allergy');
    expect(fixture.nativeElement.querySelector('article h3').textContent).toContain('Soup');
  });
  it('filters ready server-side without a station or restaurant override', async () => {
    await start();
    await component['select']('ready');
    expect(api.getChefQueue).toHaveBeenCalledWith(1, 'ready');
  });
  it('keeps the same ticket and enabled controls during a background refresh', async () => {
    await start();
    const ticket = fixture.nativeElement.querySelector('.kitchen-ticket');
    const button = fixture.nativeElement.querySelector('.advance');
    let finish!: (value: never) => void;
    api.getChefQueue.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['load']();
    fixture.detectChanges();
    expect(button.disabled).toBeFalse();
    finish(page([{ ...row }]));
    await pending;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.kitchen-ticket')).toBe(ticket);
    expect(fixture.nativeElement.querySelector('.advance')).toBe(button);
  });
  it('keeps ready items in the all-status view after advancing', async () => {
    api.getChefQueue.and.resolveTo(page([{ ...row, status: 'in_preparation' }]));
    await start();
    api.updateChefQueueItem.and.resolveTo(response({ data: { ...row, status: 'ready' } }));
    api.getChefQueue.and.resolveTo(page([{ ...row, status: 'ready' }]));
    await component['advance']({ ...row, status: 'in_preparation' });
    fixture.detectChanges();
    expect(component['rows']()[0].status).toBe('ready');
    expect(fixture.nativeElement.querySelectorAll('.kitchen-ticket').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.advance')).toBeNull();
  });
  it('starts preparation and refreshes from the server', async () => {
    await start();
    await component['advance'](row);
    expect(api.updateChefQueueItem).toHaveBeenCalledOnceWith(8, 'in_preparation');
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
  });
  it('moves preparation to ready and never moves ready backwards', async () => {
    api.getChefQueue.and.resolveTo(page([{ ...row, status: 'in_preparation' }]));
    await start();
    await component['advance']({ ...row, status: 'in_preparation' });
    expect(api.updateChefQueueItem).toHaveBeenCalledOnceWith(8, 'ready');
    await component['advance']({ ...row, status: 'ready' });
    expect(api.updateChefQueueItem).toHaveBeenCalledTimes(1);
  });
  it('does not mutate unknown or stale items', async () => {
    await start();
    await component['advance']({ ...row, id: 999 });
    await component['advance']({ ...row, status: 'in_preparation' });
    expect(api.updateChefQueueItem).not.toHaveBeenCalled();
  });
  it('uses a read-only TV mode', async () => {
    await start();
    component['tv'].set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.advance')).toBeNull();
    await component['advance'](row);
    expect(api.updateChefQueueItem).not.toHaveBeenCalled();
  });
  it('preserves tickets on polling failure and blocks stale actions without connection banners', async () => {
    await start();
    api.getChefQueue.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await component['load']();
    expect(component['rows']()).toEqual([row]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.sync,.connection,.stale')).toBeNull();
    await component['advance'](row);
    expect(api.updateChefQueueItem).not.toHaveBeenCalled();
  });
  it('clears old-filter tickets on a failed filter request', async () => {
    await start();
    api.getChefQueue.and.rejectWith({ isAxiosError: true, response: { status: 503 } });
    await component['select']('ready');
    expect(component['rows']()).toEqual([]);
    expect(component['loaded']()).toBeFalse();
  });
  it('refreshes cancellations/conflicts without retrying the mutation', async () => {
    await start();
    api.updateChefQueueItem.and.rejectWith({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Cancelled' } },
    });
    api.getChefQueue.and.resolveTo(page([]));
    await component['advance'](row);
    expect(api.updateChefQueueItem).toHaveBeenCalledTimes(1);
    expect(component['rows']()).toEqual([]);
    expect(component['actionState'].error()?.status).toBe(409);
  });
  it('clamps pagination after items leave the queue', async () => {
    await start();
    api.getChefQueue.and.returnValues(
      Promise.resolve(page([], 3, 2)),
      Promise.resolve(page([row], 2, 2)),
    );
    await component['load'](3);
    expect(api.getChefQueue).toHaveBeenCalledWith(2, undefined);
    expect(component['pagination']().current_page).toBe(2);
  });
  it('does not overlap polls or item transitions', async () => {
    await start();
    let finish!: (value: never) => void;
    api.getChefQueue.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['load']();
    await component['load']();
    await component['advance'](row);
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
    expect(api.updateChefQueueItem).not.toHaveBeenCalled();
    finish(page([row]));
    await pending;
  });
  it('polls every five seconds and pauses while hidden', fakeAsync(() => {
    fixture.detectChanges();
    tick();
    expect(api.getChefQueue).toHaveBeenCalledTimes(1);
    tick(4999);
    expect(api.getChefQueue).toHaveBeenCalledTimes(1);
    tick(1);
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    tick(10000);
    expect(api.getChefQueue).toHaveBeenCalledTimes(2);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    tick();
    expect(api.getChefQueue).toHaveBeenCalledTimes(3);
    fixture.destroy();
    tick(10000);
    expect(api.getChefQueue).toHaveBeenCalledTimes(3);
  }));
  it('ignores replies after destruction', async () => {
    let finish!: (value: never) => void;
    api.getChefQueue.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['load']();
    fixture.destroy();
    finish(page([row]));
    await pending;
    expect(component['rows']()).toEqual([]);
  });
  it('ignores replies for another session', async () => {
    let finish!: (value: never) => void;
    api.getChefQueue.and.returnValue(new Promise((resolve) => (finish = resolve)));
    const pending = component['load']();
    session.start({ access_token: 'other', user: session.user! });
    finish(page([row]));
    await pending;
    expect(component['rows']()).toEqual([]);
  });
  it('clears expired access and stops polling', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    api.getChefQueue.and.rejectWith({ isAxiosError: true, response: { status: 401 } });
    await component['load']();
    expect(session.token).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login']);
    await component['load']();
    expect(api.getChefQueue).toHaveBeenCalledTimes(1);
  });
  it('rotates TV ticket groups and server pages without mutations', fakeAsync(() => {
    api.getChefQueue.and.resolveTo(
      page(
        Array.from({ length: 8 }, (_, i) => ({ ...row, id: i + 1 })),
        1,
        2,
      ),
    );
    fixture.detectChanges();
    tick();
    component['toggleTv']();
    expect(component['visibleRows']().map((r) => r.id)).toEqual([1, 2, 3, 4]);
    tick(15000);
    expect(component['visibleRows']().map((r) => r.id)).toEqual([5, 6, 7, 8]);
    tick(15000);
    expect(api.getChefQueue).toHaveBeenCalledWith(2, undefined);
    expect(api.updateChefQueueItem).not.toHaveBeenCalled();
    fixture.destroy();
  }));
});
