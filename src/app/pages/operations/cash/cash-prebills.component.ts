import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { CashPrebill } from '../../../services/operations.models';
import { SessionService } from '../../../services/session.service';
import { ApiFormState } from '../../../shared/forms/api-form-state';
import { operationsCopy } from '../operations-copy';

@Component({
  selector: 'app-cash-prebills',
  standalone: false,
  templateUrl: './cash-prebills.component.html',
  styleUrl: './cash.scss',
})
export class CashPrebillsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  protected readonly locale = this.session.user?.locale === 'en' ? 'en' : 'es';
  protected readonly text = operationsCopy[this.locale];
  protected readonly state = new ApiFormState(() => this.locale);
  protected readonly orders = signal<CashPrebill[]>([]);
  protected readonly selected = signal<CashPrebill | null>(null);
  protected readonly currency = signal<'USD' | 'MXN'>('MXN');
  protected readonly restaurantName = signal('');
  protected readonly pagination = signal({ current_page: 1, last_page: 1, total: 0 });

  ngOnInit(): void {
    void this.loadPage(1);
  }

  protected async loadPage(page: number): Promise<void> {
    if (this.state.busy() || !Number.isSafeInteger(page) || page < 1) return;
    const token = this.session.token;
    await this.state.run(async () => {
      let response = await this.api.getCashPrebills(page);
      if (response.data.meta.current_page > response.data.meta.last_page) {
        response = await this.api.getCashPrebills(response.data.meta.last_page);
      }
      if (this.session.token !== token) return;
      this.orders.set(response.data.data);
      this.currency.set(response.data.currency);
      this.restaurantName.set(response.data.restaurant_name);
      this.pagination.set(response.data.meta);
      this.selected.set(null);
    });
    if (
      [401, 403].includes(this.state.error()?.status ?? 0) &&
      (this.session.token === token || this.session.token === null)
    ) {
      this.session.clear();
      await this.router.navigate(['/login']);
    }
  }

  protected print(): void {
    if (this.selected() && !this.state.busy()) window.print();
  }

  protected money(amount: string): string {
    return new Intl.NumberFormat(this.locale === 'en' ? 'en-US' : 'es-MX', {
      style: 'currency',
      currency: this.currency(),
    }).format(Number(amount));
  }
}
