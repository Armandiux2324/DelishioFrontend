import { Component, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import axios from 'axios';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
import {
  AssistantConversation,
  AssistantResult,
  AssistantTable,
} from '../../../services/assistant.models';
import { DialogComponent } from '../../../shared/dialog/dialog.component';
@Component({
  selector: 'app-report-assistant',
  standalone: false,
  templateUrl: './assistant.component.html',
  styleUrl: './assistant.component.scss',
})
export class AssistantComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly token = this.session.token;
  private destroyed = false;
  private controller?: AbortController;
  private version = 0;
  protected readonly english = this.session.user?.locale === 'en';
  protected readonly conversations = signal<AssistantConversation[]>([]);
  protected readonly current = signal<AssistantConversation | null>(null);
  protected readonly busy = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly historyOpen = signal(false);
  protected draft = '';
  private retryRequest: { id: string; text: string } | null = null;
  protected readonly failed = signal(false);
  protected readonly chartViews = signal<Record<string, string>>({});
  protected readonly chartMetrics = signal<Record<string, string>>({});
  @ViewChild('deleteDialog') protected deleteDialog!: DialogComponent;
  ngOnInit(): void {
    void this.list();
  }
  ngOnDestroy(): void {
    this.destroyed = true;
    this.version++;
    this.controller?.abort();
  }
  private active(): boolean {
    return !this.destroyed && this.token === this.session.token;
  }
  protected async list(): Promise<void> {
    this.loading.set(true);
    try {
      const { data } = await this.api.assistantConversations();
      if (this.active()) this.conversations.set(data.data);
    } catch (e) {
      this.handle(e);
    } finally {
      if (this.active()) this.loading.set(false);
    }
  }
  protected newChat(): void {
    if (this.busy()) return;
    this.version++;
    this.current.set(null);
    this.draft = '';
    this.error.set('');
    this.failed.set(false);
    this.retryRequest = null;
    this.historyOpen.set(false);
  }
  protected async open(id: number): Promise<void> {
    if (this.busy()) return;
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    try {
      const { data } = await this.api.assistantConversation(id);
      if (this.active() && version === this.version) {
        this.current.set(data.data);
        this.historyOpen.set(false);
        this.failed.set(false);
        this.retryRequest = null;
      }
    } catch (e) {
      this.handle(e);
    } finally {
      if (this.active() && version === this.version) this.loading.set(false);
    }
  }
  protected key(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void this.send();
    }
  }
  protected async send(retry = false): Promise<void> {
    const text = retry ? this.retryRequest?.text : this.draft.trim();
    if (!text || text.length > 2000 || this.busy() || this.loading() || !this.active()) return;
    const request =
      retry && this.retryRequest ? this.retryRequest : { id: crypto.randomUUID(), text };
    this.retryRequest = request;
    this.failed.set(false);
    this.busy.set(true);
    this.error.set('');
    const version = ++this.version;
    this.controller = new AbortController();
    try {
      let conversation = this.current();
      if (!conversation) {
        const { data } = await this.api.createAssistantConversation();
        if (!this.active() || version !== this.version) return;
        conversation = data.data;
        this.current.set(conversation);
      }
      if (!conversation.messages.some((m) => m.id === request.id && m.role === 'user'))
        this.current.set({
          ...conversation,
          messages: [
            ...conversation.messages,
            { id: request.id, role: 'user', text, created_at: new Date().toISOString() },
          ],
        });
      this.draft = '';
      const { data } = await this.api.askAssistant(
        conversation.id,
        request.id,
        text,
        this.controller.signal,
      );
      if (this.active() && version === this.version) {
        this.current.set(data.data);
        this.retryRequest = null;
        void this.list();
      }
    } catch (e) {
      if (!axios.isCancel(e) && this.active() && version === this.version) {
        this.handle(e);
        this.failed.set(true);
      }
    } finally {
      if (this.active() && version === this.version) this.busy.set(false);
    }
  }
  protected async cancel(): Promise<void> {
    const id = this.current()?.id,
      request =
        this.retryRequest ??
        (this.current()?.processing_request_id
          ? { id: this.current()!.processing_request_id!, text: '' }
          : null);
    if (!id || !request) return;
    this.error.set('');
    try {
      await this.api.cancelAssistant(id, request.id);
      this.version++;
      this.controller?.abort();
      this.busy.set(false);
      this.failed.set(false);
      this.retryRequest = null;
      await this.open(id);
      void this.list();
    } catch (e) {
      this.handle(e);
    }
  }
  protected async refresh(): Promise<void> {
    const id = this.current()?.id;
    if (id) await this.open(id);
    else await this.list();
  }
  protected async remove(): Promise<void> {
    const id = this.current()?.id;
    if (!id || this.busy()) return;
    this.loading.set(true);
    try {
      await this.api.deleteAssistantConversation(id);
      if (this.active()) {
        this.deleteDialog.close();
        this.newChat();
        await this.list();
      }
    } catch (e) {
      this.handle(e);
    } finally {
      if (this.active()) this.loading.set(false);
    }
  }
  protected suggest(text: string): void {
    this.draft = text;
  }
  protected format(value: unknown, unit: string, currency: string): string {
    if (value === null || value === undefined) return '—';
    if (unit === 'text') return String(value);
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value);
    return new Intl.NumberFormat(
      this.english ? 'en-US' : 'es-MX',
      unit === 'money' ? { style: 'currency', currency } : { maximumFractionDigits: 3 },
    ).format(number);
  }
  protected view(key: string, result: AssistantResult): string {
    return this.chartViews()[key] ?? result.chart;
  }
  protected metric(key: string, table: AssistantTable): string {
    return this.chartMetrics()[key] ?? table.columns.find((c) => c.unit !== 'text')?.key ?? '';
  }
  protected setView(key: string, value: string): void {
    this.chartViews.update((v) => ({ ...v, [key]: value }));
  }
  protected setMetric(key: string, value: string): void {
    this.chartMetrics.update((v) => ({ ...v, [key]: value }));
  }
  protected numeric(table: AssistantTable) {
    return table.columns.filter((c) => c.unit !== 'text');
  }
  protected points(table: AssistantTable, key: string): string {
    const values = table.rows.map((r) => Number(r[key]) || 0),
      min = Math.min(0, ...values),
      span = Math.max(0, ...values) - min || 1;
    return values
      .map(
        (v, i) =>
          20 + (i * 560) / Math.max(1, values.length - 1) + ',' + (180 - ((v - min) * 160) / span),
      )
      .join(' ');
  }
  protected bar(
    table: AssistantTable,
    key: string,
    value: unknown,
  ): { x: number; width: number; zero: number } {
    const values = table.rows.map((r) => Number(r[key]) || 0),
      min = Math.min(0, ...values),
      span = Math.max(0, ...values) - min || 1,
      zero = (-min * 100) / span,
      end = (((Number(value) || 0) - min) * 100) / span;
    return { x: Math.min(zero, end), width: Math.abs(end - zero), zero };
  }
  protected export(table: AssistantTable): void {
    const escape = (v: unknown) =>
      '"' +
      String(v ?? '')
        .replace(/^[=+@\-\t\r]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const csv = [
      table.columns.map((c) => escape(c.label)).join(','),
      ...table.rows.map((r) => table.columns.map((c) => escape(r[c.key])).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'delishio-consulta.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  private handle(error: unknown): void {
    if (!this.active()) return;
    if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
      this.session.clear();
      void this.router.navigate(['/login']);
      return;
    }
    const data = axios.isAxiosError(error) ? error.response?.data : null;
    this.error.set(
      typeof data?.message === 'string'
        ? data.message
        : this.english
          ? 'Unable to complete this request. Try again.'
          : 'No se pudo completar la consulta. Inténtalo de nuevo.',
    );
  }
}
