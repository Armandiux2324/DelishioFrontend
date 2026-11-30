import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AxiosResponse } from 'axios';
import { AuthModule } from '../auth.module';
import { GoogleSignInComponent } from './google-sign-in.component';
import { ApiService } from '../../../services/api.service';
import { GoogleIdentityClient, GoogleIdentityService } from '../../../services/google-identity.service';
import { SimpleChange } from '@angular/core';

const response = (data: unknown) => ({data}) as AxiosResponse;
const customer = {access_token:'customer-token',user:{id:1,name:'Client',user_type:'customer',locale:'es'}};
const pending = {google_action:'register',ticket:'pending-ticket',name:'Google Name',email:'client@gmail.com'};

describe('Optional Google customer sign in', () => {
  let fixture: ComponentFixture<GoogleSignInComponent>, component: GoogleSignInComponent;
  let api: jasmine.SpyObj<ApiService>, identity: jasmine.SpyObj<GoogleIdentityService>;
  let client: jasmine.SpyObj<GoogleIdentityClient>, navigate: jasmine.Spy;
  beforeEach(() => {
    api=jasmine.createSpyObj<ApiService>('api',['googleChallenge','googleLogin','completeGoogle']);
    api.googleChallenge.and.resolveTo(response({client_id:'client-id',nonce:'nonce'}));
    api.googleLogin.and.resolveTo(response(customer));api.completeGoogle.and.resolveTo(response(customer));
    client=jasmine.createSpyObj<GoogleIdentityClient>('google',['initialize','renderButton']);
    identity=jasmine.createSpyObj<GoogleIdentityService>('identity',['load']);identity.load.and.resolveTo(client);
    TestBed.configureTestingModule({imports:[AuthModule],providers:[provideRouter([]),{provide:ApiService,useValue:api},{provide:GoogleIdentityService,useValue:identity}]});
    navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);
    fixture=TestBed.createComponent(GoogleSignInComponent);component=fixture.componentInstance;
  });
  function mount(): void {fixture.detectChanges();flushMicrotasks();fixture.detectChanges();}

  it('renders the official Google button with nonce and disables automatic selection',fakeAsync(()=>{
    mount();expect(client.initialize.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({client_id:'client-id',nonce:'nonce',auto_select:false}));
    expect(client.renderButton).toHaveBeenCalled();expect(api.googleLogin).not.toHaveBeenCalled();
    const emit=spyOn(component.authenticated,'emit');client.initialize.calls.mostRecent().args[0].callback({credential:'signed-token'});flushMicrotasks();
    expect(api.googleLogin).toHaveBeenCalledOnceWith('signed-token','nonce','es');expect(emit).toHaveBeenCalledWith(customer as never);
  }));
  it('passes the existing 2FA challenge to the normal login flow',fakeAsync(()=>{
    mount();api.googleLogin.and.resolveTo(response({requires_2fa:true,ticket:'otp-ticket'}));const emit=spyOn(component.authenticated,'emit');
    void component['signIn']('signed-token');flushMicrotasks();expect(emit).toHaveBeenCalledWith({requires_2fa:true,ticket:'otp-ticket'});
  }));
  it('updates the official button language without restarting the challenge',fakeAsync(()=>{
    mount();component.locale='en';component.ngOnChanges({locale:new SimpleChange('es','en',false)});
    expect(client.renderButton.calls.mostRecent().args[1].locale).toBe('en');expect(api.googleChallenge).toHaveBeenCalledTimes(1);
  }));
  it('requires the existing password to link without asking for registration fields',fakeAsync(()=>{
    mount();api.googleLogin.and.resolveTo(response({...pending,google_action:'link'}));void component['signIn']('signed-token');flushMicrotasks();fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#google-phone')).toBeNull();expect(fixture.nativeElement.querySelector('#google-confirmation')).toBeNull();
    void component['complete']();flushMicrotasks();expect(api.completeGoogle).not.toHaveBeenCalled();
    component['form'].controls.password.setValue('legacy');void component['complete']();flushMicrotasks();
    expect(api.completeGoogle).toHaveBeenCalledOnceWith('pending-ticket',{password:'legacy',locale:'es'});
    expect(component['form'].controls.password.value).toBe('');
  }));
  it('keeps required phone, password length and confirmation when registering with Google',fakeAsync(()=>{
    mount();api.googleLogin.and.resolveTo(response(pending));void component['signIn']('signed-token');flushMicrotasks();fixture.detectChanges();
    component['form'].patchValue({phone:'',password:'short',password_confirmation:'other'});void component['complete']();flushMicrotasks();expect(api.completeGoogle).not.toHaveBeenCalled();
    component['form'].patchValue({phone:'5551234567',password:'Password123!',password_confirmation:'Password123!'});void component['complete']();flushMicrotasks();
    expect(api.completeGoogle.calls.mostRecent().args).toEqual(['pending-ticket',jasmine.objectContaining({name:'Google Name',phone:'5551234567',password:'Password123!',password_confirmation:'Password123!',locale:'es'})]);
  }));
  it('clears secrets, hides them and allows retry after linking validation fails',fakeAsync(()=>{
    mount();api.googleLogin.and.resolveTo(response({...pending,google_action:'link'}));void component['signIn']('signed-token');flushMicrotasks();
    api.completeGoogle.and.rejectWith({isAxiosError:true,response:{status:422,data:{errors:{password:['Incorrect password']}}}});
    component['form'].controls.password.setValue('wrong');component['visible'].set({password:true});void component['complete']();flushMicrotasks();fixture.detectChanges();
    expect(component['pending']()?.google_action).toBe('link');expect(component['form'].controls.password.value).toBe('');expect(fixture.nativeElement.querySelector('#google-password').type).toBe('password');
    expect(fixture.nativeElement.textContent).toContain('Incorrect password');
  }));
  it('keeps email verification for Google accounts using third party email addresses',fakeAsync(()=>{
    mount();api.googleLogin.and.resolveTo(response(pending));void component['signIn']('signed-token');flushMicrotasks();
    component['form'].patchValue({phone:'5551234567',password:'Password123!',password_confirmation:'Password123!'});
    api.completeGoogle.and.resolveTo(response({verification_required:true,email:'client@example.test'}));void component['complete']();flushMicrotasks();
    expect(navigate).toHaveBeenCalledWith(['/verify-email'],{state:{email:'client@example.test',locale:'es'}});
  }));
  it('shows a nonblocking fallback when Google cannot load and ignores late callbacks after leaving',fakeAsync(()=>{
    identity.load.and.rejectWith(new Error('Offline'));mount();expect(component['unavailable']()).toBeTrue();expect(fixture.nativeElement.textContent).toContain('usuario y contraseña');
    fixture.destroy();void component['signIn']('late-token');flushMicrotasks();expect(api.googleLogin).not.toHaveBeenCalled();
  }));
  it('ignores duplicate Google callbacks while a request is pending',fakeAsync(()=>{
    mount();let finish!:(value:AxiosResponse)=>void;api.googleLogin.and.returnValue(new Promise(resolve=>finish=resolve));
    void component['signIn']('token');void component['signIn']('token');expect(api.googleLogin).toHaveBeenCalledTimes(1);
    component.disabled=true;finish(response(customer));flushMicrotasks();
  }));
});
