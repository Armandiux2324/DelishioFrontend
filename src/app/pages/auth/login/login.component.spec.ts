import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { GoogleIdentityService } from '../../../services/google-identity.service';
import { GoogleSignInComponent } from './google-sign-in.component';
import { provideRouter, Router } from '@angular/router';
import { AxiosResponse } from 'axios';
import { ApiService } from '../../../services/api.service';
import { Role, Session } from '../../../services/api.models';
import { SessionService } from '../../../services/session.service';
import { AuthModule } from '../auth.module';
import { LoginComponent } from './login.component';

const response = (data: unknown) => ({ data }) as AxiosResponse;

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let api: jasmine.SpyObj<ApiService>;
  let session: SessionService;
  let navigate: jasmine.Spy;
  let view: HTMLElement;
  const waiter: Session = {
    access_token: 'token',
    user: { id: 1, name: 'Mesero', user_type: 'employee', locale: 'es', employee: { role: 'waiter' } },
  };

  it('shows and hides the password without submitting credentials', () => {
    const input = view.querySelector<HTMLInputElement>('#login-password')!;
    input.value = 'Secret123!'; input.dispatchEvent(new Event('input'));
    const toggle = view.querySelector<HTMLButtonElement>('[aria-controls="login-password"]')!;
    expect(input.type).toBe('password'); toggle.click(); fixture.detectChanges();
    expect(input.type).toBe('text'); expect(input.value).toBe('Secret123!'); expect(toggle.getAttribute('aria-pressed')).toBe('true');
    toggle.click(); fixture.detectChanges(); expect(input.type).toBe('password'); expect(api.login).not.toHaveBeenCalled();
  });

  beforeEach(fakeAsync(() => {
    sessionStorage.removeItem('delishio.access_token');
    api = jasmine.createSpyObj<ApiService>('ApiService', ['login', 'verifyTwoFactor', 'logout', 'googleChallenge']);
    api.googleChallenge.and.resolveTo(response({client_id:'test-client',nonce:'test-nonce'}));
    api.login.and.resolveTo(response(waiter));
    api.logout.and.resolveTo(response({}));
    TestBed.configureTestingModule({
      imports: [AuthModule], providers: [provideRouter([]), { provide: ApiService, useValue: api }, {provide: GoogleIdentityService,useValue:{load:()=>Promise.resolve({initialize:jasmine.createSpy(),renderButton:jasmine.createSpy()})}}],
    });
    session = TestBed.inject(SessionService);
    navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture = TestBed.createComponent(LoginComponent);
    view = fixture.nativeElement;
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }));

  afterEach(() => session.clear());

  it('uses the existing OTP form for Google and blocks overlapping password sign in',fakeAsync(()=>{
    fixture.componentInstance['googleBusy'].set(true);
    void fixture.componentInstance['signIn']('waiter','password');tick();expect(api.login).not.toHaveBeenCalled();
    void fixture.componentInstance['acceptGoogle']({requires_2fa:true,ticket:'google-otp'});tick();fixture.detectChanges();
    expect(fixture.componentInstance['ticket']()).toBe('google-otp');expect(session.token).toBeNull();expect(navigate).not.toHaveBeenCalled();
  }));

  it('routes an authenticated Google customer through the existing session service',fakeAsync(()=>{
    void fixture.componentInstance['acceptGoogle']({access_token:'google-session',user:{id:2,name:'Client',user_type:'customer',locale:'es'}});tick();fixture.detectChanges();
    expect(session.role).toBe('customer');expect(session.token).toBe('google-session');expect(navigate).toHaveBeenCalledWith('/cliente');
  }));

  it('mounts Google in the new layout and connects its working and authentication events',fakeAsync(()=>{
    const google=fixture.debugElement.query(By.directive(GoogleSignInComponent)).componentInstance as GoogleSignInComponent;
    expect(api.googleChallenge).toHaveBeenCalled();
    input('login','client');input('password','Secret123!');tick();fixture.detectChanges();
    google.working.emit(true);fixture.detectChanges();
    expect(view.querySelector<HTMLButtonElement>('form button[type="submit"]')?.disabled).toBeTrue();
    expect(view.querySelector('main')?.getAttribute('aria-busy')).toBe('true');
    google.authenticated.emit({requires_2fa:true,ticket:'google-otp'});tick();fixture.detectChanges();
    expect(view.querySelector('input[name="code"]')).not.toBeNull();
    expect(view.querySelector('app-google-sign-in')).toBeNull();
    expect(session.token).toBeNull();
    fixture.componentInstance['cancelVerification']();fixture.detectChanges();tick();
    expect(view.querySelector('app-google-sign-in')).not.toBeNull();
  }));

  it('resets password visibility on submission and labels both toggle actions',fakeAsync(()=>{
    input('login','client');input('password','Secret123!');tick();fixture.detectChanges();
    const toggle=view.querySelector<HTMLButtonElement>('[aria-controls="login-password"]')!;
    toggle.click();fixture.detectChanges();expect(toggle.getAttribute('aria-label')).toBe('Ocultar contraseña');
    api.login.and.rejectWith(new Error('Invalid credentials'));submit();
    expect(view.querySelector<HTMLInputElement>('#login-password')?.type).toBe('password');
    expect(toggle.getAttribute('aria-label')).toBe('Mostrar contraseña');
  }));

  it('retains registration recovery verification and locale links',fakeAsync(()=>{
    fixture.componentInstance['language'].set('en');fixture.detectChanges();tick();
    for(const path of ['/register','/verify-email','/forgot-password'])expect(view.querySelector('a[href="'+path+'"]')).not.toBeNull();
    expect(view.querySelector('main')?.getAttribute('lang')).toBe('en');
    expect(fixture.debugElement.query(By.directive(GoogleSignInComponent)).componentInstance.locale).toBe('en');
  }));

  function input(name: string, value: string): void {
    const element = view.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function submit(): void {
    view.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    tick();
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  }

  function login(): void {
    tick();
    input('login', 'mesero');
    input('password', 'secret');
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
    submit();
  }

  it('starts the shared session and redirects the waiter', fakeAsync(() => {
    login();
    expect(api.login).toHaveBeenCalledOnceWith('mesero', 'secret', 'es');
    expect(session.user).toEqual(waiter.user);
    expect(navigate).toHaveBeenCalledOnceWith('/mesero/orders');
    expect(view.querySelector<HTMLInputElement>('input[name="password"]')?.value).toBe('');
  }));

  it('waits for OTP before storing the token or navigating', fakeAsync(() => {
    api.login.and.resolveTo(response({ requires_2fa: true, ticket: 'challenge' }));
    api.verifyTwoFactor.and.resolveTo(response(waiter));
    login();
    expect(session.token).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    input('code', '012345');
    fixture.detectChanges();
    submit();
    expect(api.verifyTwoFactor).toHaveBeenCalledOnceWith('challenge', '012345', 'es');
    expect(navigate).toHaveBeenCalledWith('/mesero/orders');
  }));

  it('shows invalid credentials without storing a session', fakeAsync(() => {
    api.login.and.rejectWith(new Error('Invalid credentials'));
    login();
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('No se pudo completar');
    expect(session.token).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  }));

  for (const [role, home] of [
    ['super_admin', '/super-admin'], ['admin', '/admin'], ['chef', '/chef'], ['customer', '/cliente'],
  ] as [Role, string][]) {
    it('redirects ' + role + ' to its area', fakeAsync(() => {
      const user = { ...waiter.user };
      if (role === 'super_admin' || role === 'customer') {
        user.user_type = role;
        delete user.employee;
      } else {
        user.employee = { role: role as 'admin' | 'chef' };
      }
      api.login.and.resolveTo(response({ ...waiter, user }));
      login();
      expect(navigate).toHaveBeenCalledWith(home);
    }));
  }
});
