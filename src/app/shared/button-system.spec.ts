import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

@Component({
  selector: 'app-root',
  standalone: false,
  template:
    '<button class="d-action d-action--primary">Guardar</button><button class="d-action d-action--secondary">Cancelar</button><button class="d-action d-action--secondary d-action--icon" aria-label="Editar" title="Editar"><svg viewBox="0 0 24 24"></svg></button><button class="d-action d-action--danger d-action--icon" aria-label="Eliminar" title="Eliminar"><svg viewBox="0 0 24 24"></svg></button>',
})
class ButtonsTestComponent {}

describe('Global action buttons', () => {
  it('shares typography and touch sizes while keeping icon actions square', () => {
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
    expect(getComputedStyle(buttons[0]).borderRadius).toBe('9999px');
    expect(getComputedStyle(buttons[1]).borderRadius).toBe('9999px');
    for (const button of buttons.slice(2)) {
      expect(button.getBoundingClientRect().width).toBe(48);
      expect(button.getBoundingClientRect().height).toBe(48);
      expect(getComputedStyle(button).flexShrink).toBe('0');
    }
    buttons[0].disabled = true;
    expect(parseFloat(getComputedStyle(buttons[0]).opacity)).toBeLessThan(0.6);
    expect(getComputedStyle(buttons[0]).cursor).toBe('not-allowed');
    fixture.destroy();
  });
});
