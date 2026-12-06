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
  it('matches the visual guide and keeps labeled reloads and edit/delete pairs', () => {
    TestBed.configureTestingModule({ declarations: [ButtonsTestComponent] });
    const fixture = TestBed.createComponent(ButtonsTestComponent);
    fixture.detectChanges();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    for (const button of buttons) {
      const style = getComputedStyle(button);
      expect(style.fontWeight).toBe('600');
      expect(style.fontSize).toBe('11px');
      expect(button.getBoundingClientRect().height).toBe(
        button.classList.contains('d-action--icon') ? 30 : 35,
      );
    }
    for (const button of buttons.slice(0, 3)) {
      expect(getComputedStyle(button).borderRadius).toBe('10px');
    }
    expect(buttons[2].textContent?.trim()).toBe('Actualizar');
    expect(buttons[2].querySelector('svg')).not.toBeNull();
    expect(buttons[2].getBoundingClientRect().width).toBeGreaterThan(35);
    const pair: HTMLElement = fixture.nativeElement.querySelector('.d-record-actions');
    expect(getComputedStyle(pair).flexWrap).toBe('nowrap');
    for (const button of buttons.slice(3)) {
      expect(button.getBoundingClientRect().width).toBe(30);
      expect(button.getBoundingClientRect().height).toBe(30);
      expect(getComputedStyle(button).flexShrink).toBe('0');
      expect(button.parentElement).toBe(pair);
      expect(getComputedStyle(button).borderRadius).toBe('7px');
    }
    expect(getComputedStyle(buttons[0]).backgroundColor).toBe('rgb(243, 104, 55)');
    expect(getComputedStyle(buttons[0]).borderColor).toBe('rgb(243, 101, 49)');
    expect(getComputedStyle(buttons[0]).padding).toBe('0px 13px');
    expect(getComputedStyle(buttons[1]).color).toBe('rgb(87, 86, 91)');
    expect(getComputedStyle(buttons[2].querySelector('svg')!).width).toBe('14px');
    expect(getComputedStyle(buttons[3].querySelector('svg')!).width).toBe('14px');
    buttons[0].disabled = true;
    expect(parseFloat(getComputedStyle(buttons[0]).opacity)).toBeLessThan(0.6);
    expect(getComputedStyle(buttons[0]).cursor).toBe('not-allowed');
    fixture.destroy();
  });
  it('aligns text and icon row actions at 30 px without enlarging other controls', () => {
    TestBed.configureTestingModule({ declarations: [ButtonsTestComponent] });
    const fixture = TestBed.createComponent(ButtonsTestComponent);
    fixture.detectChanges();
    const row = document.createElement('div');
    row.className = 'i-actions';
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.innerHTML = '<button class="d-action d-action--secondary">Historial</button><span class="d-record-actions"><button class="d-action d-action--icon" aria-label="Editar"><svg></svg></button><button class="d-action d-action--icon d-action--danger" aria-label="Eliminar"><svg></svg></button></span>';
    fixture.nativeElement.appendChild(row);
    const actions = Array.from(row.querySelectorAll('button'));
    const top = actions[0].getBoundingClientRect().top;
    for (const action of actions) {
      expect(action.getBoundingClientRect().height).toBe(30);
      expect(action.getBoundingClientRect().top).toBe(top);
      expect(getComputedStyle(action).fontSize).toBe('10px');
    }
    const control = document.createElement('button');
    control.className = 'd-action d-action--icon d-control-icon';
    fixture.nativeElement.appendChild(control);
    expect(control.getBoundingClientRect().height).toBe(innerWidth <= 600 ? 29 : 31);
    expect(fixture.nativeElement.querySelector('.d-action--primary').getBoundingClientRect().height).toBe(35);
    fixture.destroy();
  });
});
