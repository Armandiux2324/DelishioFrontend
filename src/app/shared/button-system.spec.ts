import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

@Component({
  selector: 'app-root',
  standalone: false,
  template: `
    <button class="d-action d-action--primary">Guardar</button>
    <button class="d-action d-action--secondary">Cancelar</button>
    <button
      class="d-action d-action--secondary"
      data-button-action="refresh"
      aria-label="Actualizar"
      title="Actualizar"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"></svg>
      Actualizar
    </button>
    <span class="d-record-actions">
      <button
        class="d-action d-action--secondary d-action--icon"
        aria-label="Editar"
        title="Editar"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"></svg>
      </button>
      <button
        class="d-action d-action--danger d-action--icon"
        aria-label="Eliminar"
        title="Eliminar"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"></svg>
      </button>
    </span>
  `,
})
class ButtonsTestComponent {}

describe('Global action buttons', () => {
  it('uses rounded rectangles, labeled reloads and an inseparable edit/delete pair', () => {
    TestBed.configureTestingModule({ declarations: [ButtonsTestComponent] });
    const fixture = TestBed.createComponent(ButtonsTestComponent);
    fixture.detectChanges();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    for (const button of buttons) {
      const style = getComputedStyle(button);
      expect(style.fontWeight).toBe('600');
      expect(style.fontSize).toBe('13px');
      expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    }
    for (const button of buttons.slice(0, 3)) {
      expect(getComputedStyle(button).borderRadius).toBe('16px');
    }
    expect(buttons[2].textContent?.trim()).toBe('Actualizar');
    expect(buttons[2].querySelector('svg')).not.toBeNull();
    expect(buttons[2].getBoundingClientRect().width).toBeGreaterThan(48);
    const pair: HTMLElement = fixture.nativeElement.querySelector('.d-record-actions');
    expect(getComputedStyle(pair).flexWrap).toBe('nowrap');
    for (const button of buttons.slice(3)) {
      expect(button.getBoundingClientRect().width).toBe(48);
      expect(button.getBoundingClientRect().height).toBe(48);
      expect(getComputedStyle(button).flexShrink).toBe('0');
      expect(button.parentElement).toBe(pair);
    }
    buttons[0].disabled = true;
    expect(parseFloat(getComputedStyle(buttons[0]).opacity)).toBeLessThan(0.6);
    expect(getComputedStyle(buttons[0]).cursor).toBe('not-allowed');
    fixture.destroy();
  });
});
