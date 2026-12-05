import {
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import '@angular/common/locales/global/es';
import { Router } from '@angular/router';
import { FormControl, Validators } from '@angular/forms';
import { ApiService } from '../../../services/api.service';
import { WorkShift, WorkShiftSummary } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { operationsCopy } from '../operations-copy';

@Component({
  selector: 'app-work-shifts',
  standalone: false,
  templateUrl: './shifts.component.html',
  styleUrl: './shifts.component.scss',
})
export class ShiftsComponent implements OnInit, OnDestroy {
  private readonly destroyRef = inject(DestroyRef);
  private destroyed = false;
  private pendingSearch = false;
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = operationsCopy[this.locale];
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly busy = computed(() => this.loadState.busy() || this.actionState.busy());
  protected readonly shifts = signal<WorkShift[]>([]);
  protected readonly summary = signal<WorkShiftSummary | null>(null);
  protected readonly selected = signal<WorkShift | null>(null);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly search = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(255)],
  });
  protected readonly appliedSearch = signal('');
  @ViewChild('confirmation', { static: true }) protected confirmation!: DialogComponent;

  ngOnInit(): void {
    this.search.valueChanges
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.searchShifts());
    void this.loadPage(1);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected async loadPage(page: number): Promise<void> {
    if (this.destroyed || this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    const search = this.session.role === 'admin' ? this.appliedSearch() : '';
    await this.request(this.loadState, async (token) => {
      let [response, summary] = await Promise.all([
        search ? this.api.getWorkShifts(page, search) : this.api.getWorkShifts(page),
        this.api.getWorkShiftSummary(),
      ]);
      if (response.data.meta.current_page > response.data.meta.last_page)
        response = search
          ? await this.api.getWorkShifts(response.data.meta.last_page, search)
          : await this.api.getWorkShifts(response.data.meta.last_page);
      if (this.destroyed || this.session.token !== token || search !== this.appliedSearch()) return;
      this.shifts.set(response.data.data);
      this.pagination.set(response.data.meta);
      this.summary.set(summary.data.data);
    });
    if (this.pendingSearch && !this.destroyed && this.session.role === 'admin') {
      this.pendingSearch = false;
      await this.loadPage(1);
    }
  }

  protected async searchShifts(): Promise<void> {
    if (
      this.destroyed ||
      this.session.role !== 'admin' ||
      this.actionState.busy() ||
      this.search.invalid
    )
      return;
    const search = this.search.value.trim();
    this.appliedSearch.set(search);
    if (this.loadState.busy()) {
      this.pendingSearch = true;
      return;
    }
    await this.loadPage(1);
  }

  protected async clearSearch(): Promise<void> {
    if (this.session.role !== 'admin' || this.actionState.busy()) return;
    this.search.setValue('', { emitEvent: false });
    await this.searchShifts();
  }

  protected prepare(shift?: WorkShift): void {
    if (
      this.busy() ||
      !this.summary() ||
      (!shift && this.summary()?.personal.active !== null) ||
      (shift && (shift.employee_id !== this.session.user?.id || shift.clock_out !== null))
    )
      return;
    this.selected.set(shift ?? null);
    this.notice.set('');
    this.actionState.error.set(null);
    this.confirmation.open();
  }

  protected employeeName(shift: { employee_id: number; employee_name: string | null }): string {
    return (
      shift.employee_name ||
      (shift.employee_id === this.session.user?.id
        ? this.session.user.name
        : this.text.unknownEmployee)
    );
  }

  protected date(value: string | null): string {
    return value
      ? new Intl.DateTimeFormat(this.locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: this.summary()?.timezone,
        }).format(new Date(value))
      : '—';
  }

  protected duration(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }

  protected async confirm(): Promise<void> {
    if (this.busy()) return;
    const shift = this.selected();
    if (shift && (shift.employee_id !== this.session.user?.id || shift.clock_out !== null)) return;
    let saved = false;
    await this.request(this.actionState, async (token) => {
      if (shift) await this.api.clockOut(shift.id);
      else await this.api.clockIn();
      if (this.session.token !== token) return;
      this.confirmation.close();
      this.notice.set(this.text.saved);
      saved = true;
    });
    if (saved) await this.loadPage(this.pagination().current_page);
  }

  private async request(
    state: ApiFormState,
    work: (token: string | null) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(token));
    if (
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }
}
