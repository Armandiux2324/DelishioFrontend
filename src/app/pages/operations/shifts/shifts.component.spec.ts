import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { WorkShift, WorkShiftSummary } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { OperationsModule } from '../operations.module';
import { ShiftsComponent } from './shifts.component';

describe('Work shift workspace', () => {
  let api: jasmine.SpyObj<ApiService>;
  let fixture: ComponentFixture<ShiftsComponent>;
  let component: ShiftsComponent;
  let session: SessionService;
  let overview: WorkShiftSummary;
  const active: WorkShift = {
    id: 10,
    employee_id: 1,
    employee_name: 'Mariana López',
    clock_in: '2026-11-12T14:00:00Z',
    clock_out: null,
  };
  const response = (data: unknown) => ({ data }) as never;

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'getWorkShifts',
      'getWorkShiftSummary',
      'clockIn',
      'clockOut',
    ]);
    overview = {
      timezone: 'America/Mexico_City',
      as_of: '2026-11-12T16:30:00Z',
      personal: { active, previous: null, today_seconds: 9000 },
      attendance: {
        from: '2026-11-09T06:00:00Z',
        until: '2026-11-12T16:30:00Z',
        overtime_weekly_hours: '37.50',
        employees: [
          {
            employee_id: 2,
            employee_name: 'Sofía García',
            regular_hours: '37.5000',
            overtime_hours: '1.2500',
          },
        ],
      },
    };
    api.getWorkShifts.and.resolveTo(
      response({
        data: [{ ...active, id: 11, employee_id: 2, employee_name: 'Sofía García' }],
        meta: { current_page: 1, last_page: 2, total: 21 },
      }),
    );
    api.getWorkShiftSummary.and.callFake(async () => response({ data: overview }));
    api.clockIn.and.resolveTo(response({ data: active }));
    api.clockOut.and.resolveTo(response({ data: { ...active, clock_out: overview.as_of } }));
    TestBed.configureTestingModule({
      imports: [OperationsModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'test-admin',
      user: {
        id: 1,
        name: 'Mariana López',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    fixture = TestBed.createComponent(ShiftsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => session.clear());

  it('searches as the administrator types without a submit button', fakeAsync(() => {
    api.getWorkShifts.calls.reset();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#work-shift-search');
    input.value = 'Sof';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    tick(200);
    input.value = 'Sofía ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    tick(299);
    expect(api.getWorkShifts).not.toHaveBeenCalled();
    tick(1);
    flushMicrotasks();
    expect(api.getWorkShifts).toHaveBeenCalledOnceWith(1, 'Sofía');
    expect(input.value).toBe('Sofía ');
    expect(fixture.nativeElement.querySelector('.shift-search button[type=submit]')).toBeNull();
  }));

  it('queues the latest search while a request is pending and rejects stale results', fakeAsync(() => {
    let resolve!: (value: never) => void;
    api.getWorkShifts.and.returnValue(new Promise((done) => (resolve = done)));
    void component['loadPage'](2);
    component['search'].setValue('New name');
    tick(300);
    api.getWorkShifts.and.resolveTo(
      response({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    );
    resolve(response({ data: [active], meta: { current_page: 2, last_page: 2, total: 21 } }));
    flushMicrotasks();
    expect(api.getWorkShifts.calls.mostRecent().args).toEqual([1, 'New name']);
    expect(component['shifts']()).toEqual([]);
    expect(component['pagination']().current_page).toBe(1);
  }));

  it('cancels pending searches when the screen is destroyed', fakeAsync(() => {
    api.getWorkShifts.calls.reset();
    component['search'].setValue('Pending');
    fixture.destroy();
    tick(300);
    expect(api.getWorkShifts).not.toHaveBeenCalled();
  }));

  it('searches the full history by name, resets pagination and retains the applied query', async () => {
    component['search'].setValue('  Sofía  ');
    await component['searchShifts']();
    expect(api.getWorkShifts).toHaveBeenCalledWith(1, 'Sofía');
    expect(component['search'].value).toBe('  Sofía  ');
    expect(component['summary']()?.personal.active?.id).toBe(active.id);
    component['search'].setValue('Unsubmitted draft');
    await component['loadPage'](2);
    expect(api.getWorkShifts).toHaveBeenCalledWith(2, 'Sofía');
    await component['clearSearch']();
    expect(api.getWorkShifts.calls.mostRecent().args).toEqual([1]);
    expect(component['appliedSearch']()).toBe('');
    expect(component['search'].value).toBe('');
  });

  it('shows an explicit empty state when the search has no matching shifts', async () => {
    api.getWorkShifts.and.resolveTo(
      response({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    );
    component['search'].setValue('Unknown');
    await component['searchShifts']();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.shift-history .empty-state').textContent,
    ).toContain('No hay turnos que coincidan');
    expect(fixture.nativeElement.querySelector('.personal-action')).not.toBeNull();
  });

  for (const role of ['waiter', 'chef'] as const) {
    it('keeps the admin search unavailable to ' + role, async () => {
      session.start({
        access_token: session.token!,
        user: { ...session.user!, employee: { role } },
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.shift-search')).toBeNull();
      api.getWorkShifts.calls.reset();
      component['search'].setValue('Another employee');
      await component['searchShifts']();
      expect(api.getWorkShifts).not.toHaveBeenCalled();
      component['appliedSearch'].set('Previous admin query');
      await component['loadPage'](2);
      expect(api.getWorkShifts).toHaveBeenCalledOnceWith(2);
    });
  }

  it('rejects search text longer than the backend limit', async () => {
    api.getWorkShifts.calls.reset();
    component['search'].setValue('a'.repeat(256));
    await component['searchShifts']();
    expect(component['search'].invalid).toBeTrue();
    expect(api.getWorkShifts).not.toHaveBeenCalled();
  });

  it('keeps the search visible after an API error so it can be cleared and retried', async () => {
    api.getWorkShifts.and.rejectWith({
      isAxiosError: true,
      response: { status: 503, data: { message: 'Unavailable' } },
    });
    component['search'].setValue('Sofía');
    await component['searchShifts']();
    fixture.detectChanges();
    expect(component['loadState'].error()?.status).toBe(503);
    expect(fixture.nativeElement.querySelector('.shift-search')).not.toBeNull();
    api.getWorkShifts.and.resolveTo(
      response({ data: [], meta: { current_page: 1, last_page: 1, total: 0 } }),
    );
    await component['clearSearch']();
    expect(component['loadState'].error()).toBeNull();
    expect(component['appliedSearch']()).toBe('');
  });

  it('shows real names and centered timestamps with the configured weekly attendance', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('h1')?.textContent).toContain('Turnos de trabajo');
    expect(root.querySelector('.shift-history tbody td')?.textContent).toBe('Sofía García');
    expect(root.querySelectorAll('.shift-history tbody .clock-cell').length).toBe(2);
    expect(root.querySelector('.register-summary')?.textContent).toContain('2 h 30 min');
    expect(root.querySelector('.compact-table')?.textContent).toContain('Sofía García');
    expect(root.querySelector('.compact-table')?.textContent).toContain('37,5 h');
    expect(root.querySelector('.attendance-hint')?.textContent).toContain('Solo turnos cerrados');
    expect(root.querySelector('.snapshot-hint')?.textContent).toContain('America/Mexico_City');
  });

  it('offers the personal active shift even when it is absent from the history page', async () => {
    expect(component['shifts']().some((shift) => shift.id === active.id)).toBeFalse();
    component['prepare']();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
    fixture.nativeElement.querySelector('.personal-action').click();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    overview = {
      ...overview,
      personal: {
        active: null,
        previous: { ...active, clock_out: overview.as_of },
        today_seconds: 9000,
      },
    };
    await component['confirm']();
    fixture.detectChanges();
    expect(api.clockOut).toHaveBeenCalledOnceWith(10);
    expect(api.clockIn).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.personal-action').textContent).toContain(
      'Registrar entrada',
    );
    expect(fixture.nativeElement.querySelector('.register-summary').textContent).not.toContain(
      'Sin turnos anteriores',
    );
  });

  it('offers clock-in only after the server confirms there is no active personal shift', async () => {
    overview = { ...overview, personal: { active: null, previous: null, today_seconds: 0 } };
    await component['loadPage'](1);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.personal-action').click();
    await component['confirm']();
    expect(api.clockIn).toHaveBeenCalledOnceWith();
  });

  it('keeps summary failures visible instead of guessing a personal shift or attendance', async () => {
    api.getWorkShiftSummary.and.rejectWith({
      isAxiosError: true,
      response: { status: 503, data: { message: 'Unavailable' } },
    });
    await component['loadPage'](1);
    fixture.detectChanges();
    expect(component['loadState'].error()?.status).toBe(503);
    expect(fixture.nativeElement.querySelector('.personal-action')).toBeNull();
    expect(api.clockIn).not.toHaveBeenCalled();
  });

  it('formats timestamps in the restaurant timezone rather than the browser timezone', () => {
    expect(component['date'](active.clock_in)).toBe(
      new Intl.DateTimeFormat('es', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'America/Mexico_City',
      }).format(new Date(active.clock_in)),
    );
  });
});
