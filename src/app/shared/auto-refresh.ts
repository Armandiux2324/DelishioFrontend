import { DestroyRef, inject, NgZone } from '@angular/core';
import { Subscription, timer } from 'rxjs';

/** Schedule after the previous request finishes, outside Angular's change detection. */
export function createRefreshTimer(delay: number, refresh: () => void) {
  const destroyRef = inject(DestroyRef);
  const zone = inject(NgZone);
  let pending: Subscription | undefined;
  let destroyed = false;
  const stop = () => {
    pending?.unsubscribe();
    pending = undefined;
  };
  destroyRef.onDestroy(() => {
    destroyed = true;
    stop();
  });
  return {
    stop,
    schedule: () => {
      stop();
      if (destroyed) return;
      zone.runOutsideAngular(() => {
        pending = timer(delay).subscribe(() => zone.run(refresh));
      });
    },
  };
}

/** API snapshots are JSON data; an unchanged response should not invalidate the view. */
export function sameSnapshot<T>(previous: T, next: T): boolean {
  return Object.is(previous, next) || JSON.stringify(previous) === JSON.stringify(next);
}
