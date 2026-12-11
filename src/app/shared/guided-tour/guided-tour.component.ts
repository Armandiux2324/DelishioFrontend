import {
  ChangeDetectorRef,
  inject,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  OnInit,
  ViewChild,
  signal,
} from '@angular/core';
let nextTourId = 0;
export interface TourStep {
  target: string;
  title: string;
  description: string;
}
@Component({
  selector: 'app-guided-tour',
  standalone: false,
  templateUrl: './guided-tour.component.html',
  styleUrl: './guided-tour.component.scss',
})
export class GuidedTourComponent implements OnInit, OnDestroy {
  @Input({ required: true }) storageKey = '';
  @Input({ required: true }) steps: readonly TourStep[] = [];
  @Input() english = false;
  @ViewChild('trigger', { static: true }) private trigger!: ElementRef<HTMLButtonElement>;
  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;
  protected readonly index = signal(0);
  protected readonly completed = signal(false);
  protected readonly dismissed = signal(false);
  protected readonly active = signal(false);
  protected readonly cardAtTop = signal(false);
  protected readonly rect = signal<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  readonly id = 'd-tour-' + nextTourId++;
  private readonly changeDetector = inject(ChangeDetectorRef);
  private opener: HTMLElement | null = null;
  private frame = 0;
  ngOnInit(): void {
    try {
      const value = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (
        value &&
        Number.isInteger(value.step) &&
        value.step >= 0 &&
        value.step < this.steps.length &&
        typeof value.completed === 'boolean' &&
        typeof value.dismissed === 'boolean'
      ) {
        this.index.set(value.step);
        this.completed.set(value.completed);
        this.dismissed.set(value.dismissed);
      }
    } catch {
      /* The guide remains usable when browser storage is unavailable. */
    }
  }
  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    if (this.dialog.nativeElement.open) this.dialog.nativeElement.close();
  }
  protected start(): void {
    if (!this.steps.length || this.active() || document.querySelector('dialog[open]')) return;
    this.opener = document.activeElement as HTMLElement | null;
    if (this.completed()) this.index.set(0);
    this.completed.set(false);
    this.dismissed.set(true);
    this.active.set(true);
    this.save();
    this.changeDetector.detectChanges();
    this.dialog.nativeElement.showModal();
    this.locate();
  }
  protected move(delta: number): void {
    const next = this.index() + delta;
    if (next < 0) return;
    if (next >= this.steps.length) {
      this.completed.set(true);
      this.close();
      return;
    }
    this.index.set(next);
    this.save();
    this.locate();
  }
  protected close(): void {
    this.dismissed.set(true);
    this.save();
    this.dialog.nativeElement.close();
    this.afterClose();
  }
  protected afterClose(): void {
    if (this.dialog.nativeElement.open) return;
    this.active.set(false);
    cancelAnimationFrame(this.frame);
    const focusTarget =
      this.opener?.isConnected && this.opener !== document.body
        ? this.opener
        : this.trigger.nativeElement;
    focusTarget.focus({ preventScroll: true });
  }
  protected cancel(event: Event): void {
    event.preventDefault();
    this.close();
  }
  protected dismiss(): void {
    this.dismissed.set(true);
    this.save();
  }
  private save(): void {
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({
          step: this.index(),
          completed: this.completed(),
          dismissed: this.dismissed(),
        }),
      );
    } catch {
      /* Keep progress in memory when storage is unavailable. */
    }
  }
  private locate(): void {
    const target = document.querySelector<HTMLElement>(this.steps[this.index()].target);
    target?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (target) window.scrollBy({ top: -96, behavior: 'instant' });
    this.measure();
  }
  @HostListener('window:resize')
  @HostListener('window:scroll')
  protected measure(): void {
    if (!this.active()) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => {
      const bounds = document
        .querySelector(this.steps[this.index()].target)
        ?.getBoundingClientRect();
      if (!bounds || bounds.width === 0 || bounds.height === 0) {
        this.cardAtTop.set(false);
        this.rect.set(null);
        return;
      }
      this.cardAtTop.set(bounds.top > innerHeight / 2);
      const left = Math.max(4, bounds.left - 4),
        top = Math.max(4, bounds.top - 4);
      this.rect.set({
        left,
        top,
        width: Math.max(0, Math.min(innerWidth - 4, bounds.right + 4) - left),
        height: Math.max(0, Math.min(innerHeight - 4, bounds.bottom + 4) - top),
      });
    });
  }
}
