import { Component, computed, inject, OnInit, signal, ViewChild } from '@angular/core';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CashRegister, CashWorkspace } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { operationDate, operationsCopy } from '../operations-copy';
@Component({
  selector: 'app-cash-registers',
  standalone: false,
  templateUrl: './cash-registers.component.html',
  styleUrl: './cash.scss',
})
export class CashRegistersComponent implements OnInit {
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
  protected readonly selected = signal<CashRegister | null>(null);
  protected readonly closing = signal(false);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly date = operationDate;
  protected readonly form = this.builder.group({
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
  @ViewChild('details', { static: true }) protected details!: DialogComponent;
  @ViewChild('editor', { static: true }) protected editor!: DialogComponent;
  ngOnInit(): void {
    void this.loadPage(1);
  }
  protected async loadPage(page: number): Promise<void> {
    if (this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    await this.request(this.loadState, async (token) => {
      let [response, workspace] = await Promise.all([
        this.api.getCashRegisters(page),
        this.session.role === 'admin' ? this.api.getCashWorkspace() : Promise.resolve(null),
      ]);
      if (response.data.meta.current_page > response.data.meta.last_page)
        response = await this.api.getCashRegisters(response.data.meta.last_page);
      if (this.session.token !== token) return;
      this.registers.set(response.data.data);
      this.pagination.set(response.data.meta);
      this.workspace.set(workspace?.data.data ?? null);
    });
  }
  protected async saveCurrent(): Promise<void> {
    if (this.busy() || !this.workspace()) return;
    const register = this.workspace()!.register;
    this.selected.set(register);
    this.closing.set(register !== null);
    await this.save();
  }
  protected money(amount: string): string {
    return new Intl.NumberFormat(this.locale === 'en' ? 'en-US' : 'es-MX', {
      style: 'currency',
      currency: this.workspace()?.currency ?? 'MXN',
    }).format(Number(amount));
  }
  protected async show(register: CashRegister): Promise<void> {
    if (this.busy()) return;
    this.selected.set(null);
    this.details.open();
    await this.request(this.actionState, async (token) => {
      const { data } = await this.api.getCashRegister(register.id);
      if (this.session.token === token) this.selected.set(data.data);
    });
  }
  protected open(closing = false): void {
    if (this.busy()) return;
    if (
      closing &&
      (!['admin', 'waiter'].includes(this.session.role ?? '') ||
        !this.selected() ||
        this.selected()!.closed_at !== null)
    )
      return;
    this.closing.set(closing);
    this.form.reset();
    this.notice.set('');
    this.actionState.error.set(null);
    this.editor.open();
  }
  protected async save(): Promise<void> {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const selected = this.selected();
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
        ? await this.api.closeCashRegister(selected!.id, this.form.controls.amount.value)
        : await this.api.openCashRegister(this.form.controls.amount.value);
      if (this.session.token !== token) return;
      this.selected.set(data.data);
      this.editor.close();
      this.notice.set(this.text.saved);
      this.form.reset();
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
