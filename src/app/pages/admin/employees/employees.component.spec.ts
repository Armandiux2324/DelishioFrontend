
import {ComponentFixture,TestBed} from '@angular/core/testing';
import {provideRouter,Router} from '@angular/router';
import {ApiService} from '../../../services/api.service';
import {Employee} from '../../../services/employee.models';
import {SessionService} from '../../../services/session.service';
import {CommonModule} from '@angular/common';
import '@angular/common/locales/global/es';
import {ReactiveFormsModule} from '@angular/forms';
import {SharedModule} from '../../../shared/shared.module';
import {EmployeesComponent} from './employees.component';
describe('Administrator employees',()=>{
 let fixture:ComponentFixture<EmployeesComponent>;let component:EmployeesComponent;let api:jasmine.SpyObj<ApiService>;let session:SessionService;
 const employee:Employee={user_id:20,restaurant_id:1,name:'Waiter',email:'waiter@example.test',username:'waiter',locale:'es',phone:'5551234567',role:'waiter',station:null,hourly_rate:'12.50',active:true,created_at:null,updated_at:null};
 const response=(data:unknown)=>({data} as never);const page=(data:Employee[],current=1,last=1)=>response({data,meta:{current_page:current,last_page:last,total:data.length}});
 beforeEach(async()=>{api=jasmine.createSpyObj<ApiService>('ApiService',['getEmployees','getEmployee','createEmployee','updateEmployee','deleteEmployee']);api.getEmployees.and.resolveTo(page([employee]));api.getEmployee.and.resolveTo(response({data:employee}));api.createEmployee.and.resolveTo(response({data:employee}));api.updateEmployee.and.resolveTo(response({data:employee}));api.deleteEmployee.and.resolveTo(response(undefined));TestBed.configureTestingModule({imports:[CommonModule,ReactiveFormsModule,SharedModule],declarations:[EmployeesComponent],providers:[provideRouter([]),{provide:ApiService,useValue:api}]});session=TestBed.inject(SessionService);session.start({access_token:'admin-a',user:{id:1,name:'Admin',user_type:'employee',locale:'es',employee:{role:'admin'}}});fixture=TestBed.createComponent(EmployeesComponent);component=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();await new Promise(resolve=>setTimeout(resolve,0));fixture.detectChanges();});afterEach(()=>{fixture.destroy();session.clear();});
 async function edit(value:Employee):Promise<void>{await component['openEditor'](value);fixture.detectChanges();}
 async function create(){await component['openEditor']();component['form'].patchValue({name:' New ',email:'NEW@example.test',hourly_rate:'0',password:'Password123!',password_confirmation:'Password123!'});}
 for(const id of ['employee-password','employee-confirmation','employee-pin'])it('reveals only '+id+' without changing validation or submitting',async()=>{
  await create(); component['form'].controls.pin.setValue('004821'); fixture.detectChanges();
  const view=fixture.nativeElement as HTMLElement, field=view.querySelector<HTMLInputElement>('#'+id)!,button=view.querySelector<HTMLButtonElement>('button[aria-controls="'+id+'"]')!;
  const before=component['form'].getRawValue(),valid=component['form'].valid;
  expect(field.type).toBe('password'); expect(button.type).toBe('button'); button.click();fixture.detectChanges();
  expect(field.type).toBe('text');expect(button.getAttribute('aria-label')).toContain('Ocultar');expect(button.getAttribute('aria-pressed')).toBe('true');
  for(const other of view.querySelectorAll<HTMLInputElement>('.d-secret-field input'))if(other.id!==id)expect(other.type).toBe('password');
  expect(component['form'].getRawValue()).toEqual(before);expect(component['form'].valid).toBe(valid);expect(api.createEmployee).not.toHaveBeenCalled();
  button.click();fixture.detectChanges();expect(field.type).toBe('password');expect(button.getAttribute('aria-pressed')).toBe('false');
  button.click();component['clearSecrets']();fixture.detectChanges();expect(field.type).toBe('password');expect(field.value).toBe('');
 });
 it('uses English labels and restores hidden fields when reopening the employee editor',async()=>{
  session.start({access_token:'admin-a',user:{...session.user!,locale:'en'}});await create();fixture.detectChanges();
  const button=fixture.nativeElement.querySelector('button[aria-controls="employee-password"]') as HTMLButtonElement;
  expect(button.getAttribute('aria-label')).toBe('Show Password');button.click();fixture.detectChanges();
  await edit(employee);fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('#employee-password').type).toBe('password');
 });
 it('uses user_id to retrieve employees and never prefills credentials',async()=>{expect(api.getEmployees).toHaveBeenCalledOnceWith(1,true);await edit(employee);expect(api.getEmployee).toHaveBeenCalledOnceWith(20);expect(component['form'].controls.password.value).toBe('');expect(component['form'].controls.pin.value).toBe('');});
 it('creates the allowed account and employment fields without a station for non chefs',async()=>{await create();component['form'].controls.pin.setValue('004821');await component['save']();expect(api.createEmployee).toHaveBeenCalledOnceWith({name:'New',email:'new@example.test',username:null,phone:null,locale:'es',role:'waiter',hourly_rate:'0',active:true,password:'Password123!',password_confirmation:'Password123!',pin:'004821'});expect(component['form'].controls.pin.value).toBe('');expect(component['form'].controls.password.value).toBe('');});
 it('shows an automatically generated PIN only once and clears it on dismissal',async()=>{await create();api.createEmployee.and.resolveTo(response({data:employee,meta:{generated_pin:'004821'}}));await component['save']();fixture.detectChanges();expect(component['generatedPin']()).toBe('004821');expect(fixture.nativeElement.querySelectorAll('dialog')[1].open).toBeTrue();const dialog=fixture.nativeElement.querySelectorAll('dialog')[1] as HTMLDialogElement;const closed=new Promise<void>(resolve=>dialog.addEventListener('close',()=>resolve(),{once:true}));component['pinSheet'].close();await closed;fixture.detectChanges();expect(component['generatedPin']()).toBeNull();expect(fixture.nativeElement.querySelector('.e-code')).toBeNull();expect(sessionStorage.getItem('004821')).toBeNull();});
 it('omits blank secrets on update and sends only changed fields',async()=>{await edit(employee);component['form'].controls.hourly_rate.setValue('15.25');await component['save']();expect(api.updateEmployee).toHaveBeenCalledOnceWith(20,{hourly_rate:'15.25'});});
 it('can clear nullable fields without overwriting credentials',async()=>{await edit(employee);component['form'].patchValue({username:'',phone:''});await component['save']();expect(api.updateEmployee).toHaveBeenCalledOnceWith(20,{username:null,phone:null});});
 it('does not PUT unchanged values',async()=>{await edit(employee);await component['save']();expect(api.updateEmployee).not.toHaveBeenCalled();});
 it('requires and sends the Chef station',async()=>{await create();component['form'].controls.role.setValue('chef');component['updateRole']();await component['save']();expect(api.createEmployee).not.toHaveBeenCalled();component['form'].controls.station.setValue('bar');await component['save']();expect(api.createEmployee.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({role:'chef',station:'bar'}));});
 it('omits station when changing a Chef to Waiter',async()=>{api.getEmployee.and.resolveTo(response({data:{...employee,role:'chef',station:'kitchen'}}));await edit(employee);component['form'].controls.role.setValue('waiter');component['updateRole']();await component['save']();expect(api.updateEmployee).toHaveBeenCalledOnceWith(20,{role:'waiter'});});
 it('requires assigning a PIN on promotion to Administrator',async()=>{await edit(employee);component['form'].controls.role.setValue('admin');component['updateRole']();await component['save']();expect(api.updateEmployee).not.toHaveBeenCalled();component['form'].controls.pin.setValue('004821');await component['save']();expect(api.updateEmployee).toHaveBeenCalledOnceWith(20,{role:'admin',pin:'004821'});});
 for(const [field,value]of [['name',' '],['name','a'.repeat(256)],['email','bad'],['username','UPPER'],['username','a'.repeat(51)],['phone','1'.repeat(21)],['role','owner'],['locale','fr'],['hourly_rate','-1'],['hourly_rate','1000000'],['hourly_rate','1.001'],['password','short'],['pin','123'],['pin','1234567'],['pin','12ab']]as const)it('rejects invalid '+field+' '+value.slice(0,10),async()=>{await create();component['form'].get(field)!.setValue(value);await component['save']();expect(api.createEmployee).not.toHaveBeenCalled();expect(component['form'].invalid).toBeTrue();});
 it('rejects mismatched confirmations',async()=>{await create();component['form'].controls.password_confirmation.setValue('different');await component['save']();expect(api.createEmployee).not.toHaveBeenCalled();expect(component['form'].hasError('mismatch')).toBeTrue();});
 it('preserves non-secret edits on duplicate email or PIN errors and clears secrets',async()=>{await create();component['form'].controls.pin.setValue('004821');api.createEmployee.and.rejectWith({isAxiosError:true,response:{status:422,data:{message:'Duplicate',errors:{pin:['PIN duplicado']}}}});await component['save']();expect(component['form'].controls.name.value).toBe(' New ');expect(component['form'].controls.pin.value).toBe('');expect(component['form'].controls.password.value).toBe('');expect(fixture.nativeElement.querySelector('.e-form')).not.toBeNull();expect(component['actionState'].error()?.fields['pin']).toBeDefined();});
 it('clears credentials when returning to the new employee form',async()=>{
  await create();component['form'].controls.pin.setValue('004821');await component['openEditor']();
  expect(component['form'].controls.password.value).toBe('');expect(component['form'].controls.pin.value).toBe('');
 });
 it('keeps a last-administrator rejection visible without changing the session',async()=>{await edit(employee);component['form'].controls.active.setValue(false);api.updateEmployee.and.rejectWith({isAxiosError:true,response:{status:409,data:{message:'Debe conservar un administrador activo'}}});await component['save']();expect(session.token).toBe('admin-a');expect(component['form'].controls.active.value).toBeFalse();expect(component['actionState'].error()?.status).toBe(409);});
 it('signs out after updating own credentials successfully',async()=>{const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);const own={...employee,user_id:1,role:'admin' as const};api.getEmployee.and.resolveTo(response({data:own}));await edit(own);component['form'].controls.pin.setValue('004821');await component['save']();expect(session.token).toBeNull();expect(navigate).toHaveBeenCalledWith(['/login']);expect(api.getEmployees).toHaveBeenCalledTimes(1);});
 it('refreshes own non-security profile fields without signing out',async()=>{const own={...employee,user_id:1,role:'admin' as const};api.getEmployee.and.resolveTo(response({data:own}));api.updateEmployee.and.resolveTo(response({data:{...own,name:'Updated',locale:'en'}}));await edit(own);component['form'].patchValue({name:'Updated',locale:'en'});await component['save']();expect(session.token).toBe('admin-a');expect(session.user?.name).toBe('Updated');expect(component['locale']).toBe('en');});
 it('requires confirmation and preserves a last-administrator deletion conflict',async()=>{component['prepareDelete'](employee);expect(api.deleteEmployee).not.toHaveBeenCalled();api.deleteEmployee.and.rejectWith({isAxiosError:true,response:{status:409,data:{message:'Last administrator'}}});await component['remove']();expect(fixture.nativeElement.querySelectorAll('dialog')[0].open).toBeTrue();expect(component['employees']()).toEqual([employee]);});
 it('handles DELETE 204 and clamps an emptied final page',async()=>{component['pagination'].set({current_page:2,last_page:2,total:21});component['prepareDelete'](employee);api.getEmployees.and.returnValues(Promise.resolve(page([],2,1)),Promise.resolve(page([employee])));await component['remove']();expect(api.deleteEmployee).toHaveBeenCalledOnceWith(20);expect(api.getEmployees.calls.allArgs().slice(-2)).toEqual([[2,true],[1,true]]);});
 it('prevents duplicate saves while a request is pending',async()=>{await create();let finish!:(value:never)=>void;api.createEmployee.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['save']();await component['save']();expect(api.createEmployee).toHaveBeenCalledTimes(1);finish(response({data:employee}));await pending;});
 it('ignores late responses belonging to another session',async()=>{let finish!:(value:never)=>void;api.getEmployees.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['loadPage'](2);session.start({access_token:'admin-b',user:session.user!});finish(page([]));await pending;expect(component['employees']()).toEqual([employee]);});
 it('clears rejected access and returns to login',async()=>{const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);api.getEmployees.and.rejectWith({isAxiosError:true,response:{status:403}});await component['loadPage'](1);expect(session.token).toBeNull();expect(navigate).toHaveBeenCalledWith(['/login']);});
 it('searches by typing without a submit button and keeps the field focused while loading',async()=>{
  const input=fixture.nativeElement.querySelector('#employee-search') as HTMLInputElement;
  let finish!:(value:never)=>void;
  api.getEmployees.calls.reset();api.getEmployees.and.returnValue(new Promise(resolve=>finish=resolve));
  input.focus();input.value='  waiter  ';input.dispatchEvent(new Event('input'));
  expect(api.getEmployees).not.toHaveBeenCalled();
  await new Promise(resolve=>setTimeout(resolve,350));fixture.detectChanges();
  expect(api.getEmployees).toHaveBeenCalledOnceWith(1,true,'waiter');
  expect(fixture.nativeElement.querySelector('#employee-search')).toBe(input);expect(document.activeElement).toBe(input);
  expect(input.closest('form')).toBeNull();
  finish(page([employee]));await fixture.whenStable();
 });
 it('retains search during pagination and clamps an empty last page',async()=>{
  component['appliedSearch'].set('waiter');
  api.getEmployees.and.returnValues(Promise.resolve(page([],2,1)),Promise.resolve(page([employee])));
  await component['loadPage'](2);
  expect(api.getEmployees.calls.allArgs().slice(-2)).toEqual([[2,true,'waiter'],[1,true,'waiter']]);
 });
 it('ignores stale results and fetches the latest search typed during a request',async()=>{
  let finish!:(value:never)=>void;
  api.getEmployees.and.returnValue(new Promise(resolve=>finish=resolve));const first=component['loadPage'](1);
  component['search'].setValue('inexistente',{emitEvent:false});await component['searchEmployees']();
  api.getEmployees.and.resolveTo(page([]));finish(page([employee]));await first;fixture.detectChanges();
  expect(api.getEmployees.calls.mostRecent().args).toEqual([1,true,'inexistente']);expect(component['employees']()).toEqual([]);
  expect(fixture.nativeElement.textContent).toContain('No se encontraron empleados');
 });
 it('restores all results after clearing search and rejects oversized input',async()=>{
  component['search'].setValue('waiter',{emitEvent:false});await component['searchEmployees']();
  component['search'].setValue('  ',{emitEvent:false});await component['searchEmployees']();
  expect(api.getEmployees.calls.mostRecent().args).toEqual([1,true]);
  api.getEmployees.calls.reset();component['search'].setValue('a'.repeat(256),{emitEvent:false});await component['searchEmployees']();
  expect(api.getEmployees).not.toHaveBeenCalled();
 });
 it('keeps the search available after a failed request and ignores responses after leaving',async()=>{
  api.getEmployees.and.rejectWith({isAxiosError:true,response:{status:503}});await component['loadPage'](1);fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('#employee-search')).not.toBeNull();
  let finish!:(value:never)=>void;api.getEmployees.and.returnValue(new Promise(resolve=>finish=resolve));const loading=component['loadPage'](1);
  fixture.destroy();finish(page([]));await loading;expect(component['employees']()).toEqual([employee]);
 });

});
