import { Component, computed, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import {
  CashMovement,
  CashMovementPayload,
  CashMovementType,
  CashReason,
  CashRegister,
  CashWorkspace,
  CashPrebill,
} from '../../../services/operations.models';
import { Employee } from '../../../services/employee.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { operationDate, operationsCopy } from '../operations-copy';

type CashView = 'registers' | 'movements' | 'prebills';
const validDate = (control: AbstractControl) => {
  if (!control.value) return null;
  const d = new Date(control.value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(control.value) &&
    !Number.isNaN(d.valueOf()) &&
    d.toISOString().slice(0, 10) === control.value
    ? null
    : { date: true };
};

@Component({
  selector: 'app-cash-movements',
  standalone: false,
  templateUrl: './cash-movements.component.html',
  styleUrl: './cash-movements.component.scss',
})
export class CashMovementsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private destroyed = false;
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly builder = inject(NonNullableFormBuilder);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = operationsCopy[this.locale];
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly busy = computed(() => this.loadState.busy() || this.actionState.busy());
  protected readonly registers = signal<CashRegister[]>([]);
  protected readonly workspace = signal<CashWorkspace | null>(null);
  protected readonly closing = signal(false);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly date = operationDate;
  protected readonly view = signal<CashView>(
    this.session.role === 'admin'
      ? (this.route.snapshot.data['cashView'] ?? 'registers')
      : 'registers',
  );

  ngOnInit(): void {
    this.updateMovementType();
    void this.loadPage(1);
  }
  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected async loadPage(page: number): Promise<void> {
    if (this.destroyed || this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    if (this.view() !== 'registers' && this.session.role !== 'admin') return;
    await this.request(this.loadState, async (token) => {
      switch (this.view()) {
        case 'registers':
          await this.loadRegisterPage(page, token);
          break;
        case 'movements':
          await this.loadMovementPage(page, token);
          break;
        case 'prebills':
          await this.loadPrebillPage(page, token);
          break;
      }
    });
  }

  // Caja registradora.
  protected readonly selectedRegister = signal<CashRegister | null>(null);

  protected readonly registerForm = this.builder.group({
    amount: [
      '',
      [
        Validators.required,
        Validators.pattern(/^\d+(?:\.\d{1,2})?$/),
        Validators.min(0),
        Validators.max(99999999.99),
      ],
    ],
  });

  @ViewChild('registerDetails', { static: true }) protected registerDetails!: DialogComponent;

  @ViewChild('registerEditor', { static: true }) protected registerEditor!: DialogComponent;

  protected async saveCurrentRegister(): Promise<void> {
    if (this.busy() || !this.workspace()) return;
    const register = this.workspace()!.register;
    this.selectedRegister.set(register);
    this.closing.set(register !== null);
    await this.saveRegister();
  }

  protected async showRegister(register: CashRegister): Promise<void> {
    if (this.busy()) return;
    this.selectedRegister.set(null);
    this.registerDetails.open();
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.getCashRegister(register.id);
      if (!this.destroyed && this.session.token === token) this.selectedRegister.set(data.data);
    });
  }

  protected openRegisterEditor(closing = false): void {
    if (this.busy()) return;
    if (
      closing &&
      (!['admin', 'waiter'].includes(this.session.role ?? '') ||
        !this.selectedRegister() ||
        this.selectedRegister()!.closed_at !== null)
    )
      return;
    this.closing.set(closing);
    this.registerForm.reset();
    this.notice.set('');
    this.actionState.error.set(null);
    this.registerEditor.open();
  }

  protected async saveRegister(): Promise<void> {
    if (this.busy()) return;
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    const selected = this.selectedRegister();
    if (
      this.closing() &&
      (!['admin', 'waiter'].includes(this.session.role ?? '') ||
        !selected ||
        selected.closed_at !== null)
    )
      return;
    let saved = false;
    await this.request(this.actionState, async (token) => {
      const { data } = this.closing()
        ? await this.api.closeCashRegister(selected!.id, this.registerForm.controls.amount.value)
        : await this.api.openCashRegister(this.registerForm.controls.amount.value);
      if (this.destroyed || this.session.token !== token) return;
      this.selectedRegister.set(data.data);
      this.registerEditor.close();
      this.notice.set(this.text.saved);
      this.registerForm.reset();
      saved = true;
    });
    if (saved) await this.loadPage(this.pagination().current_page);
  }
  private async loadRegisterPage(page: number, token: string | null): Promise<void> {
    let [response, workspace] = await Promise.all([
      this.api.getCashRegisters(page),
      this.session.role === 'admin' ? this.api.getCashWorkspace() : Promise.resolve(null),
    ]);
    if (response.data.meta.current_page > response.data.meta.last_page)
      response = await this.api.getCashRegisters(response.data.meta.last_page);
    if (this.destroyed || this.session.token !== token) return;
    this.registers.set(response.data.data);
    this.pagination.set(response.data.meta);
    this.workspace.set(workspace?.data.data ?? null);
  }

  // Movimientos de caja.
  protected readonly types: CashMovementType[] = ['cash_in', 'cash_out'];

  protected readonly reasons: CashReason[] = ['payroll', 'minor_purchase', 'other'];

  protected readonly movements = signal<CashMovement[]>([]);

  protected readonly employees = signal<Employee[]>([]);

  protected readonly selectedMovement = signal<CashMovement | null>(null);

  protected readonly movementReady = signal(false);

  protected readonly movementForm = this.builder.group(
    {
      cash_register_id: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
      type: this.builder.control<CashMovementType>('cash_out', [
        Validators.required,
        Validators.pattern(/^(cash_in|cash_out)$/),
      ]),
      amount: [
        '',
        [
          Validators.required,
          Validators.pattern(/^\d+(?:\.\d{1,2})?$/),
          Validators.min(0.01),
          Validators.max(99999999.99),
        ],
      ],
      reason: this.builder.control<CashReason>('other', [
        Validators.required,
        Validators.pattern(/^(payroll|minor_purchase|other)$/),
      ]),
      related_employee_id: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/)]],
      payroll_period_start: ['', [Validators.required, validDate]],
      payroll_period_end: ['', [Validators.required, validDate]],
    },
    {
      validators: (control: AbstractControl) => {
        const v = control.getRawValue();
        return v.type === 'cash_out' &&
          v.reason === 'payroll' &&
          v.payroll_period_start &&
          v.payroll_period_end < v.payroll_period_start
          ? { period: true }
          : null;
      },
    },
  );

  @ViewChild('movementEditor', { static: true }) protected movementEditor!: DialogComponent;

  @ViewChild('movementDetails', { static: true }) protected movementDetails!: DialogComponent;

  protected async openMovementEditor(): Promise<void> {
    if (this.busy()) return;
    this.movementReady.set(false);
    this.notice.set('');
    this.movementForm.reset({ type: 'cash_out', reason: 'other' });
    this.updateMovementType();
    this.movementEditor.open();
    await this.request(this.actionState, async (token) => {
      const [registers, employees] = await Promise.all([
        this.loadRegisters(),
        this.loadEmployees(),
      ]);
      if (this.destroyed || this.session.token !== token) return;
      this.registers.set(registers.filter((row) => row.closed_at === null));
      this.employees.set(employees);
      this.movementReady.set(true);
    });
  }

  protected updateMovementType(): void {
    const out = this.movementForm.controls.type.value === 'cash_out';
    const payroll = out && this.movementForm.controls.reason.value === 'payroll';
    if (out) this.movementForm.controls.reason.enable();
    else this.movementForm.controls.reason.disable();
    for (const key of [
      'related_employee_id',
      'payroll_period_start',
      'payroll_period_end',
    ] as const) {
      if (payroll) this.movementForm.controls[key].enable();
      else this.movementForm.controls[key].disable();
    }
  }

  protected async saveMovement(): Promise<void> {
    if (this.busy() || !this.movementReady()) return;
    const value = this.movementForm.getRawValue();
    const payroll = value.type === 'cash_out' && value.reason === 'payroll';
    if (
      !this.registers().some(
        (row) => row.id === Number(value.cash_register_id) && row.closed_at === null,
      )
    )
      this.movementForm.controls.cash_register_id.setErrors({ unavailable: true });
    if (
      payroll &&
      !this.employees().some((row) => row.user_id === Number(value.related_employee_id))
    )
      this.movementForm.controls.related_employee_id.setErrors({ unavailable: true });
    if (this.movementForm.invalid) {
      this.movementForm.markAllAsTouched();
      return;
    }
    const payload: CashMovementPayload = {
      cash_register_id: Number(value.cash_register_id),
      type: value.type,
      amount: value.amount,
      ...(value.type === 'cash_out' ? { reason: value.reason } : {}),
      ...(payroll
        ? {
            related_employee_id: Number(value.related_employee_id),
            payroll_period_start: value.payroll_period_start,
            payroll_period_end: value.payroll_period_end,
          }
        : {}),
    };
    let saved = false;
    await this.request(this.actionState, async (token) => {
      await this.api.createCashMovement(payload);
      if (this.destroyed || this.session.token !== token) return;
      this.movementEditor.close();
      this.notice.set(this.text.saved);
      saved = true;
    });
    if (saved) await this.loadPage(this.pagination().current_page);
  }

  protected async showMovement(movement: CashMovement): Promise<void> {
    if (this.busy()) return;
    this.selectedMovement.set(null);
    this.movementDetails.open();
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.getCashMovement(movement.id);
      if (!this.destroyed && this.session.token === token) this.selectedMovement.set(data.data);
    });
  }

  private async loadRegisters(): Promise<CashRegister[]> {
    const rows: CashRegister[] = [];
    let page = 1,
      last = 1;
    do {
      const { data } = await this.api.getCashRegisters(page);
      rows.push(...data.data);
      last = data.meta.last_page;
      page++;
    } while (page <= last);
    return rows;
  }

  private async loadEmployees(): Promise<Employee[]> {
    const rows: Employee[] = [];
    let page = 1,
      last = 1;
    do {
      const { data } = await this.api.getEmployees(page);
      rows.push(...data.data);
      last = data.meta.last_page;
      page++;
    } while (page <= last);
    return rows;
  }
  private async loadMovementPage(page: number, token: string | null): Promise<void> {
    let response = await this.api.getCashMovements(page);
    if (response.data.meta.current_page > response.data.meta.last_page)
      response = await this.api.getCashMovements(response.data.meta.last_page);
    if (this.destroyed || this.session.token !== token) return;
    this.movements.set(response.data.data);
    this.pagination.set(response.data.meta);
  }

  // Precuentas de consulta e impresión.
  protected readonly prebills = signal<CashPrebill[]>([]);
  protected readonly selectedPrebill = signal<CashPrebill | null>(null);
  protected readonly currency = signal<'USD' | 'MXN'>('MXN');
  protected readonly restaurantName = signal('');
  private async loadPrebillPage(page: number, token: string | null): Promise<void> {
    let response = await this.api.getCashPrebills(page);
    if (response.data.meta.current_page > response.data.meta.last_page) {
      response = await this.api.getCashPrebills(response.data.meta.last_page);
    }
    if (this.destroyed || this.session.token !== token) return;
    this.prebills.set(response.data.data);
    this.currency.set(response.data.currency);
    this.restaurantName.set(response.data.restaurant_name);
    this.pagination.set(response.data.meta);
    this.selectedPrebill.set(null);
  }
  protected printPrebill(): void {
    if (
      this.view() === 'prebills' &&
      this.session.role === 'admin' &&
      this.selectedPrebill() &&
      !this.busy()
    )
      window.print();
  }

  protected money(amount: string): string {
    const currency =
      this.view() === 'prebills' ? this.currency() : (this.workspace()?.currency ?? 'MXN');
    return new Intl.NumberFormat(this.locale === 'en' ? 'en-US' : 'es-MX', {
      style: 'currency',
      currency,
    }).format(Number(amount));
  }
  private async request(
    state: ApiFormState,
    work: (token: string | null) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(token));
    if (
      !this.destroyed &&
      [401, 403].includes(state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }
}
