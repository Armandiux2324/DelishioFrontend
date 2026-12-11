import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { AppShellComponent } from './app-shell.component';
import { SharedModule } from '../shared.module';
import { SessionService } from '../../services/session.service';
import { ApiService } from '../../services/api.service';

describe('Collapsible workspace navigation', () => {
  let fixture: ComponentFixture<AppShellComponent>, view: HTMLElement, session: SessionService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SharedModule],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: { logout: jasmine.createSpy() } },
      ],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'test',
      user: { id: 1, name: 'Super Admin', user_type: 'super_admin', locale: 'es' },
    });
    fixture = TestBed.createComponent(AppShellComponent);
    fixture.componentRef.setInput('area', 'Super Admin');
    fixture.componentRef.setInput('navigation', []);
    fixture.detectChanges();
    view = fixture.nativeElement;
    (view.querySelector('.shell') as HTMLElement).style.transition = 'none';
  });
  afterEach(() => session.clear());
  it('pushes content when opened and restores its width when closed', () => {
    const toggle = view.querySelector<HTMLButtonElement>('.menu-toggle')!,
      sidebar = view.querySelector<HTMLElement>('aside')!,
      workspace = view.querySelector<HTMLElement>('.workspace')!;
    const full = workspace.getBoundingClientRect().width;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(sidebar.hasAttribute('inert')).toBeTrue();
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(sidebar.hasAttribute('inert')).toBeFalse();
    expect(workspace.getBoundingClientRect().width).toBeLessThan(full);
    expect(view.querySelector('dialog')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(workspace.getBoundingClientRect().width).toBeCloseTo(full, 0);
  });
  it('keeps space for content in a narrow container', () => {
    view.style.width = '375px';
    view.querySelector<HTMLButtonElement>('.menu-toggle')!.click();
    fixture.detectChanges();
    expect(view.querySelector('aside')!.getBoundingClientRect().width).toBeLessThanOrEqual(169);
    expect(view.querySelector('.workspace')!.getBoundingClientRect().width).toBeGreaterThan(200);
  });
  it('closes with Escape and returns focus to the menu button', () => {
    const toggle = view.querySelector<HTMLButtonElement>('.menu-toggle')!;
    toggle.click();
    fixture.detectChanges();
    view
      .querySelector('aside')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });
  it('uses the same collapsible navigation and account layout for customers', () => {
    fixture.componentRef.setInput('mode', 'customer');
    fixture.detectChanges();
    const toggle = view.querySelector<HTMLButtonElement>('.menu-toggle')!,
      sidebar = view.querySelector<HTMLElement>('aside.sidebar')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(sidebar.hasAttribute('inert')).toBeTrue();
    expect(view.querySelector('.customer-sidebar')).toBeNull();
    expect(view.querySelector('.bottom-navigation')).not.toBeNull();
    expect(view.querySelector('.topbar .profile-link')).not.toBeNull();
    expect(view.querySelector('.sidebar .sidebar-logout')).not.toBeNull();
    expect(view.querySelector('.topbar .session-logout')).not.toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(sidebar.hasAttribute('inert')).toBeFalse();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    sidebar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    if (getComputedStyle(toggle).display !== 'none') expect(document.activeElement).toBe(toggle);
  });
  it('replaces the guide on route changes and keeps role/user keys separate', () => {
    const router = TestBed.inject(Router);
    const navigate = (url: string) => {
      (router.events as unknown as { next(event: NavigationEnd): void }).next(
        new NavigationEnd(1, url, url),
      );
      fixture.detectChanges();
    };
    session.start({
      access_token: 'admin',
      user: {
        id: 12,
        name: 'Admin',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    navigate('/admin/cash/registers');
    const guide = fixture.componentInstance['sectionGuide']()!;
    expect(guide.key).toBe('delishio.tour.admin.cash.v1.12');
    const instance = view.querySelector('app-guided-tour');
    navigate('/admin/cash/movements');
    expect(view.querySelector('app-guided-tour')).not.toBe(instance);
    expect(fixture.componentInstance['sectionGuide']()!.id).toBe('movements');
    navigate('/admin');
    expect(view.querySelector('app-guided-tour')).toBeNull();
  });
});
