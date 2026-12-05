import { ComponentFixture, TestBed } from '@angular/core/testing';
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
