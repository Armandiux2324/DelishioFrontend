import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { sectionTour } from '../guided-tour/section-tours';
import { Component, computed, ElementRef, inject, Input, signal, ViewChild } from '@angular/core';
import { SessionService } from '../../services/session.service';
import { NavigationItem } from '../navigation/navigation.component';

@Component({
  selector: 'app-shell',
  standalone: false,
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
  host: {
    '[attr.data-mode]': 'mode',
    '[attr.lang]': "session.user?.locale === 'en' ? 'en' : 'es'",
  },
})
export class AppShellComponent {
  @Input() mode: 'admin' | 'customer' = 'admin';
  @Input({ required: true }) area = '';
  @Input({ required: true }) navigation: NavigationItem[] = [];
  protected readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly currentUser = toSignal(this.session.session$);
  private readonly currentUrl = signal(this.router.url);
  protected readonly sectionGuide = computed(() => {
    const user = this.currentUser()?.user;
    if (!user) return null;
    const english = user.locale === 'en';
    const role = user.user_type === 'employee' ? (user.employee?.role ?? null) : user.user_type;
    const guide = sectionTour(this.currentUrl(), role, english);
    return guide
      ? { ...guide, english, key: 'delishio.tour.' + role + '.' + guide.id + '.v1.' + user.id }
      : null;
  });
  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationEnd) this.currentUrl.set(event.urlAfterRedirects);
    });
  }
  protected readonly menuOpen = signal(false);
  @ViewChild('menuToggle') private menuToggle?: ElementRef<HTMLButtonElement>;
  protected closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.menuToggle?.nativeElement.focus();
  }
}
