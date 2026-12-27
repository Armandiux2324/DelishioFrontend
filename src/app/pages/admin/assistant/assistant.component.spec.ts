import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminModule } from '../admin.module';
import { AssistantComponent } from './assistant.component';
import { ApiService } from '../../../services/api.service';
import { SessionService } from '../../../services/session.service';
const response = (data: unknown) => ({ data: { data } }) as never;
const chat = { id: 1, title: 'Ventas', messages: [], busy: false, updated_at: '2026-12-01' };
describe('Reports assistant', () => {
  let fixture: ComponentFixture<AssistantComponent>,
    component: AssistantComponent,
    api: jasmine.SpyObj<ApiService>,
    session: SessionService;
  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'assistantConversations',
      'createAssistantConversation',
      'assistantConversation',
      'askAssistant',
      'cancelAssistant',
      'deleteAssistantConversation',
    ]);
    api.assistantConversations.and.resolveTo(response([]));
    api.createAssistantConversation.and.resolveTo(response(chat));
    api.assistantConversation.and.resolveTo(response(chat));
    api.cancelAssistant.and.resolveTo(response(chat));
    api.askAssistant.and.resolveTo(
      response({
        ...chat,
        messages: [
          { id: 'answer', role: 'assistant', text: 'Ventas consultadas', created_at: '2026-12-01' },
        ],
      }),
    );
    TestBed.configureTestingModule({
      imports: [AdminModule],
      providers: [provideRouter([]), { provide: ApiService, useValue: api }],
    });
    session = TestBed.inject(SessionService);
    session.start({
      access_token: 'admin',
      user: {
        id: 1,
        name: 'Admin',
        user_type: 'employee',
        locale: 'es',
        employee: { role: 'admin' },
      },
    });
    fixture = TestBed.createComponent(AssistantComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });
  afterEach(() => {
    fixture.destroy();
    session.clear();
  });
  it('creates a conversation, sends the question and displays the saved answer', async () => {
    component['draft'] = 'Ventas de hoy';
    await component['send']();
    fixture.detectChanges();
    expect(api.createAssistantConversation).toHaveBeenCalledTimes(1);
    const args = api.askAssistant.calls.mostRecent().args;
    expect(args[0]).toBe(1);
    expect(args[1]).toMatch(/^[0-9a-f-]{36}$/);
    expect(args[2]).toBe('Ventas de hoy');
    expect(fixture.nativeElement.textContent).toContain('Ventas consultadas');
  });
  it('retries failures with the same request ID', async () => {
    api.askAssistant.and.rejectWith({
      isAxiosError: true,
      response: { status: 503, data: { message: 'Ollama no disponible' } },
    });
    component['draft'] = 'Ventas';
    await component['send']();
    const id = api.askAssistant.calls.mostRecent().args[1];
    expect(component['error']()).toBe('Ollama no disponible');
    api.askAssistant.and.resolveTo(response(chat));
    await component['send'](true);
    expect(api.askAssistant.calls.mostRecent().args[1]).toBe(id);
    expect(api.createAssistantConversation).toHaveBeenCalledTimes(1);
  });
  it('ignores late responses after a session change', async () => {
    let finish!: (value: never) => void;
    api.askAssistant.and.returnValue(new Promise((resolve) => (finish = resolve)));
    component['draft'] = 'Ventas';
    const pending = component['send']();
    await Promise.resolve();
    await Promise.resolve();
    session.start({ access_token: 'other', user: session.user! });
    finish(response({ ...chat, title: 'Private response' }));
    await pending;
    expect(component['current']()?.title).not.toBe('Private response');
  });
  it('cancels a response and discards late completion', async () => {
    let finish!: (value: never) => void;
    api.askAssistant.and.returnValue(new Promise((resolve) => (finish = resolve)));
    component['draft'] = 'Ventas';
    const pending = component['send']();
    await Promise.resolve();
    await Promise.resolve();
    await component['cancel']();
    expect(api.cancelAssistant).toHaveBeenCalled();
    finish(response({ ...chat, title: 'Discard this' }));
    await pending;
    expect(component['current']()?.title).toBe('Ventas');
    expect(component['busy']()).toBeFalse();
  });
  it('escapes spreadsheet formulas in exported CSV', async () => {
    let blob!: Blob;
    spyOn(URL, 'createObjectURL').and.callFake((value) => {
      blob = value as Blob;
      return 'blob:test';
    });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click');
    component['export']({
      title: 'Test',
      columns: [{ key: 'label', label: 'Producto', unit: 'text' }],
      rows: [{ label: '=HYPERLINK("bad")' }],
      total_rows: 1,
      truncated: false,
    });
    expect(await blob.text()).toContain("'=HYPERLINK");
  });
});
