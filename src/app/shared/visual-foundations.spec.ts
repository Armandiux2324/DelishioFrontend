import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { adminNavigation } from '../layouts/layout-navigation';
import { DialogComponent } from './dialog/dialog.component';
import { FeedbackComponent } from './feedback/feedback.component';
import { SharedModule } from './shared.module';

@Component({
  standalone: false,
  template: `
    <button id="opener" dButton variant="secondary" (click)="dialog.open()">Open</button>
    <app-dialog #dialog title="Navigation" closeLabel="Close navigation">
      <label class="d-field" for="dialog-search">
        Search
        <input id="dialog-search" class="d-input" />
      </label>
    </app-dialog>
    <app-dialog title="Second dialog" />
    <button id="primary" dButton>Save</button>
    <button id="danger" dButton variant="danger">Delete</button>
    <div class="d-secret-field">
      <input class="d-input" type="password" aria-label="Password" />
      <button id="eye" dButton variant="ghost" aria-label="Show password">Eye</button>
    </div>
    <span class="d-badge" data-status="pending">Pending</span>
    <span class="d-badge" data-status="in_preparation">Preparing</span>
    <span class="d-badge" data-status="ready">Ready</span>
    <span class="d-badge" data-status="cancelled">Cancelled</span>
    <span class="d-badge" data-status="suspended">Suspended</span>
    <app-feedback [kind]="kind" title="Test state" message="Test message" />
    <app-navigation [english]="true" label="Customer navigation" [items]="items" />
  `,
})
class VisualTestComponent {
  @ViewChild('dialog') dialog!: DialogComponent;
  kind: FeedbackComponent['kind'] = 'pending';
  items = [
    { label: { es: 'Restaurantes', en: 'Restaurants' }, icon: 'building-2', route: '/cliente' },
    { label: { es: 'Pedidos', en: 'Orders' }, icon: 'receipt-text' },
  ];
}

describe('Visual foundations', () => {
  let fixture: ComponentFixture<VisualTestComponent>;
  let view: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [VisualTestComponent],
      imports: [SharedModule],
      providers: [provideRouter([{ path: 'cliente', children: [] }])],
    });
    fixture = TestBed.createComponent(VisualTestComponent);
    view = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('preserves native button semantics and renders unavailable sections without links', () => {
    const opener = view.querySelector<HTMLButtonElement>('#opener')!;
    expect(opener.classList.contains('d-button')).toBeTrue();
    expect(opener.dataset['variant']).toBe('secondary');
    const nav = view.querySelector('nav')!;
    expect(nav.getAttribute('aria-label')).toBe('Customer navigation');
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('/cliente');
    const pending = nav.querySelector<HTMLButtonElement>('button')!;
    expect(pending.disabled).toBeTrue();
    expect(pending.textContent).toContain('Orders');
    expect(pending.textContent).toContain('Coming soon');
    expect(pending.getAttribute('href')).toBeNull();
  });

  it('keeps the current section highlighted when its query parameters change', async () => {
    await TestBed.inject(Router).navigateByUrl('/cliente?from=profile');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(view.querySelector('nav a')?.getAttribute('aria-current')).toBe('page');
  });

  it('assigns unique labels and restores focus after closing the native dialog', async () => {
    const dialogs = view.querySelectorAll<HTMLDialogElement>('dialog');
    expect(dialogs[0].id).not.toBe(dialogs[1].id);
    const opener = view.querySelector<HTMLButtonElement>('#opener')!;
    opener.focus();
    opener.click();
    fixture.detectChanges();
    const dialog = dialogs[0];
    expect(dialog.open).toBeTrue();
    expect(dialog.contains(document.activeElement)).toBeTrue();
    expect(view.querySelector('#' + dialog.getAttribute('aria-labelledby'))?.textContent).toBe(
      'Navigation',
    );
    const closed = new Promise<void>((resolve) =>
      dialog.addEventListener('close', () => resolve(), { once: true }),
    );
    dialog.querySelector<HTMLButtonElement>('button')!.click();
    await closed;
    expect(dialog.open).toBeFalse();
    expect(document.activeElement).toBe(opener);
  });

  it('keeps a dialog open for content clicks and dismisses it from the backdrop', async () => {
    fixture.componentInstance.dialog.open();
    const dialog = view.querySelector<HTMLDialogElement>('dialog')!;
    dialog.querySelector('input')!.click();
    expect(dialog.open).toBeTrue();
    const closed = new Promise<void>((resolve) =>
      dialog.addEventListener('close', () => resolve(), { once: true }),
    );
    dialog.click();
    await closed;
    expect(dialog.open).toBeFalse();
  });

  it('announces loading and errors with the corresponding accessible roles', () => {
    fixture.componentInstance.kind = 'loading';
    fixture.detectChanges();
    expect(view.querySelector('app-feedback [role="status"]')?.getAttribute('aria-busy')).toBe(
      'true',
    );
    fixture.componentInstance.kind = 'error';
    fixture.detectChanges();
    expect(view.querySelector('app-feedback [role="alert"]')?.textContent).toContain(
      'Test message',
    );
    const icons = view.querySelectorAll('app-feedback svg');
    expect(icons.length).toBe(1);
    expect(icons[0].getAttribute('aria-hidden')).toBe('true');
  });

  it('prevents dismissing a dialog while its operation is pending', () => {
    const component = fixture.componentInstance.dialog;
    component.busy = true;
    component.open();
    fixture.detectChanges();
    const dialog = view.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.querySelector<HTMLButtonElement>('button')!.disabled).toBeTrue();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBeTrue();
    dialog.click();
    expect(dialog.open).toBeTrue();
    component.close();
    expect(dialog.open).toBeFalse();
  });
  it('uses the current palette and compact orange primary buttons', () => {
    const root = getComputedStyle(document.documentElement);
    // The current stylesheet applies its dark palette to the light media query.
    const darkPalette = matchMedia('(prefers-color-scheme: light)').matches;
    expect(root.getPropertyValue('--d-brand').trim()).toBe(darkPalette ? '#ff946a' : '#f46a35');
    expect(root.getPropertyValue('--d-surface').trim()).toBe(darkPalette ? '#111318' : '#f8f9fa');
    const primary = getComputedStyle(view.querySelector('#primary')!);
    expect(primary.borderRadius).toBe('10px');
    expect(primary.backgroundColor).toBe('rgb(243, 104, 55)');
    expect(primary.color).toBe('rgb(255, 255, 255)');
    expect(primary.fontSize).toBe('11px');
    expect(primary.height).toBe('35px');
  });
  it('keeps preparation blue while the primary actions are orange', () => {
    const preparing = getComputedStyle(view.querySelector('[data-status=in_preparation]')!);
    const primary = getComputedStyle(view.querySelector('#primary')!);
    expect(preparing.color).toBe(
      matchMedia('(prefers-color-scheme: light)').matches
        ? 'rgb(117, 182, 255)'
        : 'rgb(0, 122, 255)',
    );
    expect(preparing.color).not.toBe(primary.backgroundColor);
    const colors = ['pending', 'in_preparation', 'ready', 'cancelled', 'suspended'].map(
      (state) => getComputedStyle(view.querySelector('[data-status=' + state + ']')!).color,
    );
    expect(new Set(colors).size).toBe(5);
  });
  it('fits the password visibility button inside the shared input', () => {
    const input = view.querySelector('.d-secret-field input')!,
      eye = view.querySelector('#eye')!;
    expect(eye.getBoundingClientRect().height).toBeLessThanOrEqual(
      input.getBoundingClientRect().height,
    );
    expect(parseFloat(getComputedStyle(input).paddingInlineEnd)).toBeGreaterThanOrEqual(
      eye.getBoundingClientRect().width,
    );
  });
  it('labels the administrator inventory resource as Inventario y merma', () => {
    const inventory = adminNavigation.find((item) => item.route === '/admin/inventory')!;
    expect(inventory.label.es).toBe('Inventario y merma');
    expect(inventory.label.en).toBe('Inventory and waste');
  });
});
