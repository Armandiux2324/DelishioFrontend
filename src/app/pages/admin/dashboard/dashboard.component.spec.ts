
import {TestBed,ComponentFixture} from '@angular/core/testing';import {provideRouter,Router} from '@angular/router';import {AdminModule} from '../admin.module';import {DashboardComponent} from './dashboard.component';import {ApiService} from '../../../services/api.service';import {SessionService} from '../../../services/session.service';import {DashboardData} from '../../../services/dashboard.models';
const response=(data:unknown)=>({data:{data}} as never);const payment={transaction_count:1,amount:'10.00',surcharge_amount:'0.40',total_amount:'10.40'};const data:DashboardData={period:'today',from:'2026-11-19',to:'2026-11-19',timezone:'UTC',sales_count:2,sales_total:'30.40',order_count:3,open_order_count:1,average_ticket:'15.20',by_payment_method:{cash:payment,card:payment,transfer:payment,online:payment},by_category:[{category_id:1,name:'Meals',subtotal:'20.00'}],top_employees:[{employee_id:1,name:'Waiter A',order_count:2,total_amount:'30.40'}],sales_by_hour:Array.from({length:24},(_,hour)=>({hour,sale_count:hour===12?2:0,total_amount:hour===12?'30.40':'0.00'}))};
describe('Administrator dashboard',()=>{let component:DashboardComponent,fixture:ComponentFixture<DashboardComponent>,api:jasmine.SpyObj<ApiService>,session:SessionService;
beforeEach(async()=>{api=jasmine.createSpyObj<ApiService>('ApiService',['getAdminDashboard','getRestaurantSettings']);api.getAdminDashboard.and.resolveTo(response(data));api.getRestaurantSettings.and.resolveTo(response({currency:'MXN'}));TestBed.configureTestingModule({imports:[AdminModule],providers:[provideRouter([]),{provide:ApiService,useValue:api}]});session=TestBed.inject(SessionService);session.start({access_token:'admin-a',user:{id:1,name:'Admin',user_type:'employee',locale:'es',employee:{role:'admin'}}});fixture=TestBed.createComponent(DashboardComponent);component=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();});afterEach(()=>{fixture.destroy();session.clear();});

it('shows native calendar controls inside both custom date inputs',()=>{
  component['form'].controls.period.setValue('custom');
  component['updateFields']();
  fixture.detectChanges();
  for(const id of ['dashboard-from','dashboard-to']){
    const input=fixture.nativeElement.querySelector('#'+id) as HTMLInputElement;
    expect(input.type).toBe('date');
    expect(getComputedStyle(input).colorScheme).toBe('light');
    expect(input.disabled).toBeFalse();
  }
});
it('greets the signed-in administrator by name without changing the heading style',()=>{expect(fixture.nativeElement.querySelector('h1.d-title').textContent).toBe('Hola de nuevo, '+session.user!.name);});
for(const width of [100,120,240,360,420,800,900])it('keeps hour labels apart at chart width '+width,()=>{
  const chart=fixture.nativeElement.querySelector('.d-hours') as HTMLElement;
  chart.style.boxSizing='content-box';chart.style.width=width+'px';
  const labels=Array.from(fixture.nativeElement.querySelectorAll('.d-axis span')) as HTMLElement[];
  const visible=labels.filter(label=>getComputedStyle(label).display!=='none');
  expect(visible.length).toBeLessThan(24);expect(visible[0]).toBe(labels[0]);if(width>=120)expect(visible[visible.length-1]).toBe(labels[23]);
  for(let i=1;i<visible.length;i++)expect(visible[i].getBoundingClientRect().left).toBeGreaterThanOrEqual(visible[i-1].getBoundingClientRect().right);
  expect(fixture.nativeElement.querySelectorAll('.d-zone').length).toBe(24);
});
it('loads today from the server and displays every real breakdown',()=>{expect(api.getAdminDashboard).toHaveBeenCalledOnceWith({period:'today'});expect(component['currency']()).toBe('MXN');expect(fixture.nativeElement.textContent).toContain('Meals');expect(fixture.nativeElement.textContent).toContain('Waiter A');expect(fixture.nativeElement.textContent).toContain('UTC');expect(fixture.nativeElement.querySelectorAll('.d-zone').length).toBe(24);});
for(const period of ['yesterday','week'] as const)it('sends '+period+' without custom dates',async()=>{component['form'].patchValue({period,from:'2026-01-01',to:'2026-01-02'});component['updateFields']();await component['load']();expect(api.getAdminDashboard.calls.mostRecent().args[0]).toEqual({period});});
it('sends an inclusive custom range without period or tenant fields',async()=>{component['form'].patchValue({period:'custom',from:'2026-11-01',to:'2026-11-19'});component['updateFields']();await component['load']();expect(api.getAdminDashboard.calls.mostRecent().args[0]).toEqual({from:'2026-11-01',to:'2026-11-19'});});
for(const [from,to] of [['',''],['2026-02-30','2026-03-01'],['2026-11-20','2026-11-19'],['invalid','2026-11-19']])it('rejects invalid dates '+from+'/'+to,async()=>{component['form'].patchValue({period:'custom',from,to});component['updateFields']();await component['load']();expect(api.getAdminDashboard).toHaveBeenCalledTimes(1);});
it('allows a single-day custom range',async()=>{component['form'].patchValue({period:'custom',from:'2026-11-19',to:'2026-11-19'});component['updateFields']();await component['load']();expect(api.getAdminDashboard).toHaveBeenCalledTimes(2);});
it('keeps the previous snapshot and its period after errors',async()=>{api.getAdminDashboard.and.rejectWith({isAxiosError:true,response:{status:503}});component['form'].controls.period.setValue('week');await component['load']();expect(component['data']()).toEqual(data);expect(component['state'].error()?.status).toBe(503);});
it('does not substitute zero data when a request fails',async()=>{component['data'].set(null);api.getAdminDashboard.and.rejectWith({isAxiosError:true,response:{status:503}});await component['load']();expect(component['data']()).toBeNull();});
it('supports a zero-sales response without NaN bars',async()=>{api.getAdminDashboard.and.resolveTo(response({...data,sales_count:0,sales_total:'0.00',average_ticket:'0.00',by_category:[],top_employees:[],sales_by_hour:data.sales_by_hour.map(row=>({...row,total_amount:'0.00',sale_count:0}))}));await component['load']();expect(component['width']('0.00')).toBe(0);fixture.detectChanges();expect(fixture.nativeElement.textContent).not.toContain('NaN');});
it('normalizes bars for display without changing money fields',()=>{expect(component['width']('30.40')).toBe(100);expect(component['width']('15.20')).toBe(50);expect(component['data']()?.sales_total).toBe('30.40');});
it('prevents overlapping filter requests',async()=>{let finish!:(value:never)=>void;api.getAdminDashboard.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['load']();await component['load']();expect(api.getAdminDashboard).toHaveBeenCalledTimes(2);finish(response(data));await pending;});
it('ignores a result after the session changes',async()=>{let finish!:(value:never)=>void;api.getAdminDashboard.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['load']();session.start({access_token:'other',user:session.user!});finish(response({...data,sales_total:'999.00'}));await pending;expect(component['data']()?.sales_total).toBe('30.40');});
it('clears rejected access',async()=>{const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);api.getAdminDashboard.and.rejectWith({isAxiosError:true,response:{status:403}});await component['load']();expect(session.token).toBeNull();expect(component['data']()).toBeNull();expect(navigate).toHaveBeenCalledWith(['/login']);});
});
