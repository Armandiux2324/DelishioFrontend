import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GuidedTourComponent } from './guided-tour.component';
import { SharedModule } from '../shared.module';
describe('Guided tour', () => {
  const key = 'delishio.tour.test';
  let fixture: ComponentFixture<GuidedTourComponent>, component: GuidedTourComponent;
  const create = () => {
    fixture = TestBed.createComponent(GuidedTourComponent);
    component = fixture.componentInstance;
    component.storageKey = key;
    component.steps = [
      { target: '#tour-test-target', title: 'Periodo', description: 'Elige las fechas.' },
      { target: '#missing-target', title: 'Ventas', description: 'Consulta las ventas.' },
    ];
    fixture.detectChanges();
  };
  beforeEach(() => {
    localStorage.removeItem(key);
    TestBed.configureTestingModule({ imports: [SharedModule] });
    create();
  });
  afterEach(() => {
    fixture.destroy();
    localStorage.removeItem(key);
  });
  it('persists a paused step, resumes it after recreation and restarts completed guides', () => {
    component['start']();
    component['move'](1);
    component['close']();
    expect(JSON.parse(localStorage.getItem(key)!).step).toBe(1);
    fixture.destroy();
    create();
    expect(component['index']()).toBe(1);
    expect(component['dismissed']()).toBeTrue();
    component['start']();
    expect(fixture.nativeElement.querySelector('dialog').open).toBeTrue();
    component['move'](1);
    expect(JSON.parse(localStorage.getItem(key)!).completed).toBeTrue();
    component['start']();
    expect(component['index']()).toBe(0);
    expect(component['completed']()).toBeFalse();
  });
  it('dismisses the invitation without losing access to the guide and handles Escape', () => {
    component['dismiss']();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.tour-invite')).toBeNull();
    component['start']();
    const event = new Event('cancel', { cancelable: true });
    fixture.nativeElement.querySelector('dialog').dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(component['active']()).toBeFalse();
    expect(component['completed']()).toBeFalse();
  });
  it('ignores corrupt or out of range saved progress', () => {
    fixture.destroy();
    localStorage.setItem(key, JSON.stringify({ step: 99, completed: false, dismissed: true }));
    create();
    expect(component['index']()).toBe(0);
    expect(component['dismissed']()).toBeFalse();
    fixture.destroy();
    localStorage.setItem(key, '{bad');
    create();
    expect(component['index']()).toBe(0);
  });
  it('remains usable when storage is blocked and a target is absent', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    component['start']();
    component['move'](1);
    component['close']();
    expect(component['index']()).toBe(1);
  });
  it('keeps progress isolated by user key', () => {
    component['start']();
    component['move'](1);
    component['close']();
    fixture.destroy();
    fixture = TestBed.createComponent(GuidedTourComponent);
    component = fixture.componentInstance;
    component.storageKey = key + '.other';
    component.steps = [{ target: '#none', title: 'Other', description: 'Other user' }];
    fixture.detectChanges();
    expect(component['index']()).toBe(0);
    expect(component['dismissed']()).toBeFalse();
  });
});
