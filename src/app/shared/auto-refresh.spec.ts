import { Component } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { createRefreshTimer, sameSnapshot } from './auto-refresh';
@Component({ standalone: true, template: '' })
class RefreshHost {
  readonly work = jasmine.createSpy('refresh');
  readonly refresh = createRefreshTimer(5000, this.work);
}
describe('Lifecycle refresh timer', () => {
  it('rearms one request at a time and cancels when its owner is destroyed', fakeAsync(() => {
    const fixture = TestBed.createComponent(RefreshHost),
      host = fixture.componentInstance;
    host.refresh.schedule();
    tick(4999);
    expect(host.work).not.toHaveBeenCalled();
    host.refresh.schedule();
    tick(4999);
    expect(host.work).not.toHaveBeenCalled();
    tick(1);
    expect(host.work).toHaveBeenCalledTimes(1);
    tick(10000);
    expect(host.work).toHaveBeenCalledTimes(1);
    host.refresh.schedule();
    fixture.destroy();
    tick(10000);
    host.refresh.schedule();
    tick(10000);
    expect(host.work).toHaveBeenCalledTimes(1);
  }));
  it('preserves equal API snapshots and detects changed nested data', () => {
    const before = [{ id: 1, items: [{ status: 'pending', quantity: 1 }], total: '1.00' }];
    expect(sameSnapshot(before, structuredClone(before))).toBeTrue();
    expect(sameSnapshot(before, [{ ...before[0], total: '2.00' }])).toBeFalse();
    expect(
      sameSnapshot(before, [{ ...before[0], items: [{ status: 'ready', quantity: 1 }] }]),
    ).toBeFalse();
  });
});
