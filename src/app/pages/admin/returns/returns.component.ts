import { Component, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import { OrderItemReturnInput, ReturnableOrderItem } from '../../../services/order-item-return.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { returnsCopy } from './returns-copy';
import { DialogComponent } from '../../../shared/dialog/dialog.component';

const localDate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
interface ReturnAttempt {key: string; order: number; item: number; payload: OrderItemReturnInput}
function returnDate(control: AbstractControl) {
  const value = String(control.value), date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)
    && !Number.isNaN(date.valueOf()) && localDate(date).slice(0, value.length) === value && date.valueOf() <= Date.now() ? null : {date: true};
}

@Component({selector: 'app-returns', standalone: false, templateUrl: './returns.component.html', styleUrl: './returns.component.scss'})
export class ReturnsComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly builder = inject(NonNullableFormBuilder);
  private destroyed = false;
  private subscription?: Subscription;
  private readonly storageKey = 'delishio.return-attempt.' + this.session.user?.id;
  private readonly ownerToken = this.session.token;
  @ViewChild('editor', {static: true}) protected editor!: DialogComponent;
  protected readonly fields = ['amount', 'tax_amount', 'returned_at'] as const;
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = returnsCopy[this.locale];
  protected readonly loadState = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly items = signal<ReturnableOrderItem[] | null>(null);
  protected readonly orderId = signal<number | null>(null);
  protected readonly selected = signal<ReturnableOrderItem | null>(null);
  protected readonly currency = signal<'USD' | 'MXN'>('USD');
  protected readonly receipt = signal<number | null>(null);
  protected readonly pending = signal<ReturnAttempt | null>(null);
  protected readonly lookup = this.builder.group({order: ['', [Validators.required, Validators.pattern(/^[1-9]\d*$/), Validators.max(Number.MAX_SAFE_INTEGER)]]});
  protected readonly form = this.builder.group({
    quantity: [1, [Validators.required, Validators.min(1), Validators.max(2147483647), Validators.pattern(/^\d+$/)]],
    amount: ['', [Validators.required, Validators.pattern(/^\d+(?:\.\d{1,2})?$/), Validators.max(99999999.99)]],
    tax_amount: ['0', [Validators.required, Validators.pattern(/^\d+(?:\.\d{1,2})?$/), Validators.max(99999999.99)]],
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)]],
    returned_at: ['', [Validators.required, returnDate]],
  });

  ngOnInit(): void {
    const token = this.session.token;
    this.subscription = this.session.session$.subscribe(() => {
      if (this.session.token !== token) this.clear();
    });
    this.restoreAttempt();
    if (this.pending()) return;
    const order = this.route.snapshot.queryParamMap.get('order');
    if (order) { this.lookup.controls.order.setValue(order); void this.load(); }
  }
  ngOnDestroy(): void { this.destroyed = true; this.subscription?.unsubscribe(); }
  protected busy(): boolean { return this.loadState.busy() || this.actionState.busy(); }
  protected async load(): Promise<void> {
    if (this.destroyed || this.session.token !== this.ownerToken || this.busy() || this.pending()) return;
    if (this.lookup.invalid) { this.lookup.markAllAsTouched(); return; }
    this.receipt.set(null);
    await this.loadItems(Number(this.lookup.controls.order.value));
  }
  private async loadItems(order: number): Promise<void> {
    this.items.set(null); this.selected.set(null); this.orderId.set(null);
    await this.run(this.loadState, async current => {
      const [response, settings] = await Promise.all([this.api.getReturnableOrderItems(order), this.api.getRestaurantSettings()]);
      if (!current()) return;
      this.items.set(response.data.data); this.orderId.set(order); this.currency.set(settings.data.data.currency);
    });
  }
  protected choose(item: ReturnableOrderItem): void {
    if (this.session.token !== this.ownerToken || this.busy() || this.pending() || !this.items()?.includes(item) || item.quantity_returned >= item.quantity) return;
    this.selected.set(item); this.receipt.set(null); this.actionState.error.set(null);
    this.form.reset({quantity: 1, amount: '', tax_amount: '0', reason: '', returned_at: localDate(new Date())});
    this.editor.open();
  }
  protected cancel(): void { if (!this.busy() && !this.pending()) { this.selected.set(null); this.editor.close(); } }
  protected async save(): Promise<void> {
    const item = this.selected(), order = this.orderId();
    if (this.destroyed || this.session.token !== this.ownerToken || this.busy()) return;
    if (!this.pending()) {
      if (!item || !order) return;
      this.form.controls.returned_at.updateValueAndValidity();
      if (this.form.controls.quantity.value > item.quantity - item.quantity_returned) this.form.controls.quantity.setErrors({available: true});
      if (this.form.invalid) { this.form.markAllAsTouched(); return; }
      const value = this.form.getRawValue();
      const payload: OrderItemReturnInput = {...value, quantity: Number(value.quantity), reason: value.reason.trim(), returned_at: new Date(value.returned_at).toISOString().slice(0, 19).replace('T', ' ')};
      this.setAttempt({key: crypto.randomUUID(), order, item: item.id, payload});
    }
    const attempt = this.pending()!;
    let saved = false;
    await this.run(this.actionState, async current => {
      const response = await this.api.recordOrderItemReturn(attempt.order, attempt.item, attempt.payload, attempt.key);
      if (!current()) return;
      this.receipt.set(response.data.data.id); this.setAttempt(null); this.selected.set(null); this.editor.close(); saved = true;
    });
    const status = this.actionState.error()?.status;
    if (status && status >= 400 && status < 500 && status !== 408) this.setAttempt(null);
    if (saved) await this.loadItems(attempt.order);
  }
  private clear(): void {
    this.items.set(null); this.orderId.set(null); this.selected.set(null); this.pending.set(null); this.receipt.set(null);
    this.form.reset(); this.lookup.reset(); this.actionState.error.set(null); this.loadState.error.set(null);
    this.editor.close();
  }
  private setAttempt(attempt: ReturnAttempt | null): void {
    this.pending.set(attempt);
    try { if (attempt) sessionStorage.setItem(this.storageKey, JSON.stringify(attempt)); else sessionStorage.removeItem(this.storageKey); } catch { /* In-memory retries still preserve the key when storage is unavailable. */ }
  }
  private restoreAttempt(): void {
    try {
      const value: ReturnAttempt = JSON.parse(sessionStorage.getItem(this.storageKey) ?? 'null');
      if (!value) return;
      const p = value.payload;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.key)
        || ![value.order, value.item].every(id => Number.isSafeInteger(id) && id > 0)
        || !p || !Number.isInteger(p.quantity) || p.quantity < 1 || p.quantity > 2147483647
        || ![p.amount, p.tax_amount].every(amount => typeof amount === 'string' && /^\d+(?:\.\d{1,2})?$/.test(amount) && Number(amount) <= 99999999.99)
        || typeof p.reason !== 'string' || !p.reason.trim() || p.reason.length > 1000
        || typeof p.returned_at !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(p.returned_at)) {
        sessionStorage.removeItem(this.storageKey); return;
      }
      this.pending.set({key: value.key, order: value.order, item: value.item, payload: {quantity: p.quantity, amount: p.amount, tax_amount: p.tax_amount, reason: p.reason, returned_at: p.returned_at}});
    } catch { /* Invalid or unavailable browser storage cannot provide recovery. */ }
  }
  private async run(state: ApiFormState, work: (current: () => boolean) => Promise<void>): Promise<void> {
    const token = this.session.token;
    const current = () => !this.destroyed && this.session.token === token;
    await state.run(() => work(current));
    if (!current()) {
      const expired = !this.destroyed && this.session.token === null && state.error()?.status === 401;
      state.error.set(null);
      if (expired) await this.router.navigate(['/login']);
      return;
    }
    if ([401, 403].includes(state.error()?.status ?? 0)) { this.session.clear(); await this.router.navigate(['/login']); }
  }
}
