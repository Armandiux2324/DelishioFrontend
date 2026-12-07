import { Component, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  ExternalPlatform,
  ExternalSale,
  ExternalSaleInput,
} from '../../../services/external-platform-sale.models';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
import { externalSalesCopy } from './external-sales-copy';

const decimal = /^\d+(?:\.\d{1,2})?$/;

const money = (min: number) => [
  Validators.required,
  Validators.pattern(decimal),
  Validators.min(min),
  Validators.max(99999999.99),
];

function commissionWithinTotal(control: AbstractControl) {
  const total = String(control.get('total_amount')?.value ?? ''),
    commission = String(control.get('commission_amount')?.value ?? '');
  if (!decimal.test(total) || !decimal.test(commission)) return null;
  const cents = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  };
  return cents(commission) > cents(total) ? { commission: true } : null;
}

@Component({
  selector: 'app-external-sales',
  standalone: false,
  templateUrl: './external-sales.component.html',
  styleUrl: './external-sales.component.scss',
})
export class ExternalSalesComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly builder = inject(NonNullableFormBuilder);
  private destroyed = false;
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = externalSalesCopy[this.locale];
  protected readonly state = new ApiFormState(() => this.locale);
  protected readonly actionState = new ApiFormState(() => this.locale);
  protected readonly platforms: ExternalPlatform[] = ['doordash', 'ubereats', 'didi', 'rappi'];
  protected readonly sales = signal<ExternalSale[]>([]);
  protected readonly selected = signal<ExternalSale | null>(null);
  protected readonly viewingId = signal<number | null>(null);
  protected readonly editing = signal<ExternalSale | null>(null);
  protected readonly deleting = signal<ExternalSale | null>(null);
  protected readonly menus = signal<{ id: number; name: string }[]>([]);
  protected readonly ready = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly notice = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });
  protected readonly form = this.builder.group(
    {
      platform: this.builder.control<ExternalPlatform>('doordash', [
        Validators.required,
        Validators.pattern(/^(doordash|ubereats|didi|rappi)$/),
      ]),
      total_amount: ['', money(0.01)],
      commission_amount: ['0', money(0)],
      sale_date: [
        '',
        (control: AbstractControl) =>
          control.value && Number.isNaN(new Date(control.value).getTime()) ? { date: true } : null,
      ],
      items: this.builder.array(
        [this.item()],
        [Validators.required, Validators.minLength(1), Validators.maxLength(100)],
      ),
    },
    { validators: commissionWithinTotal },
  );
  @ViewChild('creator', { static: true }) protected creator!: DialogComponent;
  @ViewChild('details', { static: true }) protected details!: DialogComponent;
  @ViewChild('confirmation', { static: true }) protected confirmation!: DialogComponent;

  private item() {
    return this.builder.group({
      menu_item_id: [''],
      description: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(255)]],
      quantity: this.builder.control<string | number | null>(1, [
        Validators.required,
        Validators.pattern(/^[1-9]\d*$/),
        Validators.min(1),
        Validators.max(2147483647),
      ]),
      unit_price: ['', money(0)],
    });
  }

  ngOnInit(): void {
    void this.load(1);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  protected busy() {
    return this.state.busy() || this.actionState.busy();
  }

  protected async load(page: number): Promise<void> {
    if (this.busy() || !Number.isSafeInteger(page) || page < 1) return;
    await this.run(this.state, async (current) => {
      let { data } = await this.api.getExternalPlatformSales(page);
      if (data.meta.current_page > data.meta.last_page) {
        const response = await this.api.getExternalPlatformSales(data.meta.last_page);
        data = response.data;
      }
      if (current()) {
        this.sales.set(data.data);
        this.pagination.set(data.meta);
      }
    });
  }

  protected async show(id: number): Promise<void> {
    if (this.busy()) return;
    this.viewingId.set(id);
    this.selected.set(null);
    this.details.open();
    await this.run(this.state, async (current) => {
      const { data } = await this.api.getExternalPlatformSale(id);
      if (current()) this.selected.set(data.data);
    });
  }

  protected async back(): Promise<void> {
    if (this.busy()) return;
    this.viewingId.set(null);
    this.selected.set(null);
    this.notice.set('');
    await this.load(this.pagination().current_page);
  }

  protected async refresh(): Promise<void> {
    const id = this.viewingId();
    if (id !== null) await this.show(id);
    else await this.load(this.pagination().current_page);
  }

  protected async open(sale?: ExternalSale): Promise<void> {
    if (this.busy()) return;
    const token = this.session.token;
    this.ready.set(false);
    this.editing.set(sale ?? null);
    this.menus.set([]);
    this.uncertain.set(false);
    this.notice.set('');
    this.form.reset({ platform: 'doordash', commission_amount: '0', sale_date: '' });
    this.form.controls.items.clear();
    this.form.controls.items.push(this.item());
    this.actionState.error.set(null);
    this.creator.open();
    await this.run(this.actionState, async (current) => {
      const menus: { id: number; name: string }[] = [];
      let page = 1,
        last = 1;
      do {
        const response =
          this.session.role === 'admin'
            ? await this.api.getMenuItems(page)
            : await this.api.getWaiterMenu(page);
        if (!current()) return;
        menus.push(...response.data.data.map(({ id, name }) => ({ id, name })));
        last = response.data.meta.last_page;
        page++;
      } while (page <= last);
      if (current()) {
        this.menus.set(menus);
        this.ready.set(true);
      }
    });
    if (this.destroyed || this.session.token !== token) return;
    if (sale) {
      const date = new Date(sale.sale_date);
      const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
      this.form.patchValue({platform: sale.platform, total_amount: sale.total_amount, commission_amount: sale.commission_amount, sale_date: localDate});
      this.form.controls.items.clear();
      for (const item of sale.items) {
        const line = this.item();
        line.patchValue({menu_item_id: item.menu_item_id === null ? '' : String(item.menu_item_id), description: item.description, quantity: item.quantity, unit_price: item.unit_price});
        this.form.controls.items.push(line);
        if (item.menu_item_id !== null && !this.menus().some(menu => menu.id === item.menu_item_id))
          this.menus.update(menus => [...menus, {id: item.menu_item_id!, name: item.description}]);
      }
    }
    this.ready.set(true);
  }

  protected add(): void {
    if (!this.busy() && !this.uncertain() && this.form.controls.items.length < 100)
      this.form.controls.items.push(this.item());
  }

  protected remove(index: number): void {
    if (!this.busy() && !this.uncertain() && this.form.controls.items.length > 1)
      this.form.controls.items.removeAt(index);
  }

  protected chooseMenu(index: number): void {
    const line = this.form.controls.items.at(index);
    const menu = this.menus().find((menu) => String(menu.id) === line.controls.menu_item_id.value);
    if (menu && !line.controls.description.value.trim())
      line.controls.description.setValue(menu.name);
  }

  protected async save(): Promise<void> {
    if (this.busy() || !this.ready() || this.uncertain()) return;
    for (const line of this.form.controls.items.controls) {
      const value = line.controls.menu_item_id.value;
      if (value && !this.menus().some((menu) => String(menu.id) === value))
        line.controls.menu_item_id.setErrors({ unavailable: true });
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const payload: ExternalSaleInput = {
      platform: value.platform,
      total_amount: value.total_amount,
      commission_amount: value.commission_amount,
      ...(value.sale_date ? { sale_date: new Date(value.sale_date).toISOString() } : {}),
      items: value.items.map((line) => ({
        menu_item_id: line.menu_item_id ? Number(line.menu_item_id) : null,
        description: line.description.trim(),
        quantity: Number(line.quantity),
        unit_price: line.unit_price,
      })),
    };
    await this.run(this.actionState, async (current) => {
      const sale = this.editing();
      const { data } = sale ? await this.api.updateExternalPlatformSale(sale.id, payload) : await this.api.createExternalPlatformSale(payload);
      if (!current()) return;
      this.creator.close();
      this.selected.set(data.data);
      this.viewingId.set(data.data.id);
      this.details.open();
      this.notice.set(sale ? this.text.updated : this.text.saved);
    });
    const status = this.actionState.error()?.status;
    if (status === 0 || (status !== undefined && status >= 500)) this.uncertain.set(true);
  }

  protected async edit(id: number): Promise<void> {
    if (this.busy()) return;
    let sale: ExternalSale | undefined;
    await this.run(this.state, async current => {
      const {data} = await this.api.getExternalPlatformSale(id);
      if (current()) sale = data.data;
    });
    if (sale && !this.destroyed) await this.open(sale);
  }

  protected prepareDelete(sale: ExternalSale): void {
    if (this.busy()) return;
    this.deleting.set(sale);
    this.actionState.error.set(null);
    this.confirmation.open();
  }

  protected async deleteSale(): Promise<void> {
    const sale = this.deleting();
    if (this.busy() || !sale) return;
    let removed = false;
    await this.run(this.actionState, async current => {
      await this.api.deleteExternalPlatformSale(sale.id);
      if (!current()) return;
      this.confirmation.close();
      this.deleting.set(null);
      this.notice.set(this.text.deleted);
      removed = true;
    });
    if (removed) await this.load(this.pagination().current_page);
  }

  protected async review(): Promise<void> {
    if (this.busy()) return;
    this.creator.close();
    this.viewingId.set(null);
    this.selected.set(null);
    await this.load(1);
  }

  private async run(
    state: ApiFormState,
    work: (current: () => boolean) => Promise<void>,
  ): Promise<void> {
    const token = this.session.token;
    await state.run(() => work(() => !this.destroyed && this.session.token === token));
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
