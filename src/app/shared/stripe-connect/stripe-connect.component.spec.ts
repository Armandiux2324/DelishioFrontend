import {ComponentFixture,TestBed} from '@angular/core/testing';
import {ActivatedRoute,convertToParamMap,provideRouter,Router} from '@angular/router';
import {SharedModule} from '../shared.module';
import {StripeConnectComponent} from './stripe-connect.component';
import {ApiService} from '../../services/api.service';
import {SessionService} from '../../services/session.service';
import {StripeConnection} from '../../services/stripe-connection.models';

const initial:StripeConnection={platform_configured:true,connected:false,account_id:null,ready:false,charges_enabled:false,payouts_enabled:false,country:null,mode:'test',dashboard_url:null};
const response=(value:StripeConnection)=>({data:{data:value}} as never);
describe('Restaurant Stripe setup',()=>{
  let fixture:ComponentFixture<StripeConnectComponent>,component:StripeConnectComponent,api:jasmine.SpyObj<ApiService>,session:SessionService,redirect:jasmine.Spy,navigate:jasmine.Spy;
  beforeEach(()=>{
    api=jasmine.createSpyObj<ApiService>('api',['getStripeConnection','startStripeOnboarding']);api.getStripeConnection.and.resolveTo(response(initial));api.startStripeOnboarding.and.resolveTo({data:{url:'https://connect.stripe.com/setup/test'}} as never);
    TestBed.configureTestingModule({imports:[SharedModule],providers:[provideRouter([]),{provide:ApiService,useValue:api}]});session=TestBed.inject(SessionService);session.start({access_token:'token',user:{id:1,name:'Admin',user_type:'employee',locale:'es',employee:{role:'admin'}}});
    navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);fixture=TestBed.createComponent(StripeConnectComponent);component=fixture.componentInstance;redirect=spyOn(component as unknown as {redirect:(url:string)=>void},'redirect');
  });
  afterEach(()=>session.clear());
  async function mount():Promise<void>{fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();}
  it('requires an explicit business country before creating the account and redirects only to Stripe',async()=>{
    await mount();await component['start']();expect(api.startStripeOnboarding).not.toHaveBeenCalled();
    const select=fixture.nativeElement.querySelector('select') as HTMLSelectElement;select.value='MX';select.dispatchEvent(new Event('change'));fixture.detectChanges();await component['start']();
    expect(api.startStripeOnboarding).toHaveBeenCalledOnceWith({country:'MX'},undefined);expect(redirect).toHaveBeenCalledWith('https://connect.stripe.com/setup/test');
  });
  it('uses the selected Super Admin restaurant and reuses an existing connected account',async()=>{
    component.restaurantId=12;api.getStripeConnection.and.resolveTo(response({...initial,connected:true,account_id:'acct_A',country:'US'}));await mount();await component['start']();
    expect(api.getStripeConnection).toHaveBeenCalledOnceWith(12);expect(api.startStripeOnboarding).toHaveBeenCalledOnceWith({},12);expect(fixture.nativeElement.querySelector('select')).toBeNull();
  });
  it('does not treat a return from Stripe as approval',async()=>{
    spyOnProperty(TestBed.inject(ActivatedRoute).snapshot,'queryParamMap','get').and.returnValue(convertToParamMap({stripe:'return'}));
    api.getStripeConnection.and.resolveTo(response({...initial,connected:true,account_id:'acct_A'}));await mount();
    expect(component['status']()?.ready).toBeFalse();expect(api.startStripeOnboarding).not.toHaveBeenCalled();expect(navigate).toHaveBeenCalled();expect(fixture.nativeElement.textContent).toContain('verificación pendiente');
  });
  it('regenerates an expired onboarding link after an authenticated refresh callback',async()=>{
    spyOnProperty(TestBed.inject(ActivatedRoute).snapshot,'queryParamMap','get').and.returnValue(convertToParamMap({stripe:'refresh'}));
    api.getStripeConnection.and.resolveTo(response({...initial,connected:true,account_id:'acct_A'}));await mount();expect(api.startStripeOnboarding).toHaveBeenCalledOnceWith({},undefined);expect(redirect).toHaveBeenCalled();
  });
  it('shows unavailable platform configuration without requesting a secret from the restaurant',async()=>{
    api.getStripeConnection.and.resolveTo(response({...initial,platform_configured:false}));await mount();expect(fixture.nativeElement.textContent).toContain('Contacta al Super Administrador');expect(fixture.nativeElement.querySelector('input')).toBeNull();await component['start']();expect(api.startStripeOnboarding).not.toHaveBeenCalled();
  });
  it('rejects arbitrary redirect URLs',async()=>{
    api.startStripeOnboarding.and.resolveTo({data:{url:'https://evil.test/stripe'}} as never);await mount();component['country'].set('US');await component['start']();expect(redirect).not.toHaveBeenCalled();expect(component['state'].error()).not.toBeNull();
  });
  it('blocks duplicate onboarding requests while retaining the selected country',async()=>{
    await mount();component['country'].set('US');let finish!:(value:never)=>void;api.startStripeOnboarding.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['start']();await component['start']();expect(api.startStripeOnboarding).toHaveBeenCalledTimes(1);finish({data:{url:'https://connect.stripe.com/setup/test'}} as never);await pending;expect(component['country']()).toBe('US');
  });
  it('returns expired sessions to login without opening onboarding',async()=>{
    api.getStripeConnection.and.rejectWith({isAxiosError:true,response:{status:401}});await mount();expect(session.token).toBeNull();expect(navigate).toHaveBeenCalledWith(['/login']);expect(redirect).not.toHaveBeenCalled();
  });
  it('shows actionable backend errors without opening Stripe and allows retry',async()=>{
    await mount();component['country'].set('MX');
    api.startStripeOnboarding.and.rejectWith({isAxiosError:true,response:{status:503,data:{message:'Completa la configuración de Connect de Delishio en Stripe antes de conectar restaurantes.'}}});
    await component['start']();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Completa la configuración de Connect');expect(redirect).not.toHaveBeenCalled();
    api.startStripeOnboarding.and.resolveTo({data:{url:'https://connect.stripe.com/setup/retry'}} as never);
    await component['start']();expect(redirect).toHaveBeenCalledWith('https://connect.stripe.com/setup/retry');
  });
  it('does not redirect after the Super Admin closes the editor',async()=>{
    await mount();component['country'].set('US');let finish!:(value:never)=>void;api.startStripeOnboarding.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['start']();
    const closed=document.createElement('dialog');closed.appendChild(fixture.nativeElement);finish({data:{url:'https://connect.stripe.com/setup/test'}} as never);await pending;expect(redirect).not.toHaveBeenCalled();
  });
});
