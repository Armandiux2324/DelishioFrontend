import { Component, ElementRef, EventEmitter, inject, Input, NgZone, OnChanges, OnDestroy, OnInit, Output, signal, SimpleChanges, ViewChild } from '@angular/core';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { GoogleIdentityClient, GoogleIdentityService } from '../../../services/google-identity.service';
import { GooglePending, LoginResult } from '../../../services/api.models';
import { ApiFormState, matchingPasswords } from '../../../shared/forms/api-form-state';
import { accountCopy } from '../account-copy';

@Component({selector: 'app-google-sign-in', standalone: false, templateUrl: './google-sign-in.component.html',
  styles: [':host {display:block;margin-top:1.5rem} fieldset {border:0;padding:0;min-width:0;display:grid;gap:1rem} form {margin-block:1rem} p {overflow-wrap:anywhere}']})
export class GoogleSignInComponent implements OnInit, OnChanges, OnDestroy {
  @Input() locale: 'es' | 'en' = 'es';
  @Input() disabled = false;
  @Output() authenticated = new EventEmitter<LoginResult>();
  @Output() working = new EventEmitter<boolean>();
  @ViewChild('button', {static: true}) private button!: ElementRef<HTMLElement>;
  private readonly api = inject(ApiService);
  private readonly identity = inject(GoogleIdentityService);
  private readonly zone = inject(NgZone);
  private readonly router = inject(Router);
  private readonly builder = inject(NonNullableFormBuilder);
  private destroyed = false;
  private nonce = '';
  private client?: GoogleIdentityClient;
  protected readonly loading = signal(false);
  protected readonly unavailable = signal(false);
  protected readonly pending = signal<GooglePending | null>(null);
  protected readonly visible = signal<Record<string, boolean>>({});
  protected readonly state = new ApiFormState(() => this.locale);
  protected get text() { return accountCopy[this.locale]; }
  protected readonly form = this.builder.group({
    name: ['', [Validators.required, Validators.maxLength(255)]],
    username: ['', [Validators.maxLength(50), Validators.pattern(/^[a-z0-9_-]*$/)]],
    phone: ['', [Validators.required, Validators.maxLength(20)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    password_confirmation: ['', Validators.required],
  }, {validators: matchingPasswords});

  ngOnInit(): void { void this.load(); }
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['locale'] && !changes['locale'].firstChange && this.client && !this.pending()) this.render();
  }
  ngOnDestroy(): void { this.destroyed = true; this.pending.set(null); this.form.reset(); }

  protected toggle(field: string): void { this.visible.update(value => ({...value, [field]: !value[field]})); }
  protected async load(): Promise<void> {
    if (this.loading() || this.disabled || this.state.busy()) return;
    this.loading.set(true); this.unavailable.set(false); this.pending.set(null); this.state.error.set(null);
    this.form.reset(); this.visible.set({});
    this.client = undefined;
    this.button.nativeElement.replaceChildren();
    try {
      const {data} = await this.api.googleChallenge();
      if (!data.client_id || !data.nonce) throw new Error('Invalid challenge');
      const client = await this.identity.load();
      if (this.destroyed) return;
      this.client = client;
      this.nonce = data.nonce;
      client.initialize({client_id: data.client_id, nonce: data.nonce, auto_select: false,
        callback: response => this.zone.run(() => { void this.signIn(response.credential); })});
      this.render();
    } catch { if (!this.destroyed) this.unavailable.set(true); }
    finally { this.loading.set(false); }
  }

  private render(): void {
    this.button.nativeElement.replaceChildren();
    this.client?.renderButton(this.button.nativeElement, {type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', locale: this.locale});
  }

  protected async signIn(credential: string): Promise<void> {
    if (this.disabled || this.state.busy() || this.destroyed) return;
    this.working.emit(true);
    await this.state.run(async () => {
      const {data} = await this.api.googleLogin(credential, this.nonce, this.locale);
      if (this.destroyed) return;
      if ('google_action' in data) {
        this.pending.set(data);
        this.form.reset({name: data.name});
        const register = data.google_action === 'register';
        for (const field of ['name','username','phone','password_confirmation'] as const) {
          if (register) this.form.controls[field].enable(); else this.form.controls[field].disable();
        }
        this.form.controls.password.setValidators(register ? [Validators.required, Validators.minLength(8)] : [Validators.required]);
        this.form.controls.password.updateValueAndValidity();
      } else this.authenticated.emit(data);
    });
    this.working.emit(false);
    if (!this.pending() && this.state.error()) this.unavailable.set(true);
  }

  protected async complete(): Promise<void> {
    const pending = this.pending();
    if (!pending || this.disabled || this.state.busy() || this.destroyed) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.working.emit(true);
    await this.state.run(async () => {
      try {
        const {data} = await this.api.completeGoogle(pending.ticket, {...this.form.value, locale: this.locale});
        if (this.destroyed) return;
        this.pending.set(null);
        if ('verification_required' in data) await this.router.navigate(['/verify-email'], {state: {email: data.email, locale: this.locale}});
        else this.authenticated.emit(data);
      } finally {
        this.form.controls.password.reset(); this.form.controls.password_confirmation.reset(); this.visible.set({});
      }
    });
    this.working.emit(false);
  }
}
