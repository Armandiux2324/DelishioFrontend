
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { MenuItem } from '../../../services/menu-item.models';
import { SessionService } from '../../../services/session.service';
import { AdminModule } from '../admin.module';
import { MenuComponent } from './menu.component';

describe('Administrator menu items',()=>{
 let fixture:ComponentFixture<MenuComponent>;let component:MenuComponent;let api:jasmine.SpyObj<ApiService>;let session:SessionService;
 const category={id:10,name:'Lunch',super_category_id:1,description:null};
 const ingredient={id:20,restaurant_id:1,name:'Flour',unit:'kg' as const,unit_cost:'12.3456',current_stock:'0.000'};
 const item:MenuItem={id:30,category_id:10,name:'Bread',sale_price:'15.25',description:null,image_url:null,legal_age_required:false,preparation_station:'kitchen',active:true,ingredients:[{inventory_item_id:20,quantity:'0.125'}],created_at:null,updated_at:null};
 const response=(data:unknown)=>({data} as never);const page=(data:unknown[],current=1,last=1)=>response({data,meta:{current_page:current,last_page:last,total:data.length}});
 beforeEach(async()=>{
  api=jasmine.createSpyObj<ApiService>('ApiService',['getMenuItems','getMenuItem','createMenuItem','updateMenuItem','deleteMenuItem','getCatalog','getInventoryItems']);
  api.getMenuItems.and.resolveTo(page([item]));api.getMenuItem.and.resolveTo(response({data:item}));api.createMenuItem.and.resolveTo(response({data:item}));api.updateMenuItem.and.resolveTo(response({data:item}));api.deleteMenuItem.and.resolveTo(response(undefined));api.getCatalog.and.resolveTo(page([category]));api.getInventoryItems.and.resolveTo(page([ingredient]));
  TestBed.configureTestingModule({imports:[AdminModule],providers:[provideRouter([]),{provide:ApiService,useValue:api}]});session=TestBed.inject(SessionService);session.start({access_token:'admin-a',user:{id:1,name:'Admin',user_type:'employee',locale:'es',employee:{role:'admin'}}});
  fixture=TestBed.createComponent(MenuComponent);component=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
 });afterEach(()=>session.clear());
 async function create(){await component['openEditor']();component['form'].patchValue({name:' Bread ',category_id:'10',sale_price:'0'});}
 it('shows compact product rows and initializes the inline recipe editor in the menu workspace',async()=>{
   fixture.destroy();TestBed.inject(ActivatedRoute).snapshot.data={menuWorkspace:true};
   fixture=TestBed.createComponent(MenuComponent);component=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
   expect(fixture.nativeElement.querySelector('.product-row').textContent).toContain('Bread');
   expect(fixture.nativeElement.querySelector('.product-editor form')).not.toBeNull();
   expect(fixture.nativeElement.querySelector('dialog').open).toBeFalse();
   component['form'].patchValue({name:'New',category_id:'10',sale_price:'10'});await component['save']();
   expect(api.createMenuItem).toHaveBeenCalled();expect(component['selected']()).toBeNull();expect(component['form'].controls.name.value).toBe('');
 });
 it('lists server values with the category and station labels',()=>{expect(api.getMenuItems).toHaveBeenCalledOnceWith(1);expect(fixture.nativeElement.textContent).toContain('Lunch');expect(fixture.nativeElement.textContent).toContain('Cocina');expect(fixture.nativeElement.textContent).toContain('15.25');});
 it('creates all supported fields with DBML defaults and an empty recipe',async()=>{await create();await component['save']();expect(api.createMenuItem).toHaveBeenCalledOnceWith({name:'Bread',category_id:10,sale_price:'0',description:null,image_url:null,legal_age_required:false,preparation_station:'none',active:true,ingredients:[]});});
 it('supports the three station enums and a boolean legal-age requirement',async()=>{await create();for(const station of ['none','kitchen','bar'] as const){component['form'].controls.preparation_station.setValue(station);expect(component['form'].valid).toBeTrue();}component['form'].patchValue({preparation_station:'bar',legal_age_required:true,active:false});await component['save']();expect(api.createMenuItem.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({preparation_station:'bar',legal_age_required:true,active:false}));});
 it('creates recipes without requiring ingredient stock and preserves exact quantities',async()=>{await create();component['addIngredient']();component['recipe'].at(0).setValue({inventory_item_id:'20',quantity:'999999999.999'});await component['save']();expect(api.createMenuItem.calls.mostRecent().args[0].ingredients).toEqual([{inventory_item_id:20,quantity:'999999999.999'}]);});
 it('fetches fresh values and does not replace unchanged recipe rows on metadata edits',async()=>{await component['openEditor'](item);component['form'].controls.name.setValue('Updated');await component['save']();expect(api.getMenuItem).toHaveBeenCalledOnceWith(30);expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30,{name:'Updated'});});
 it('updates recipe quantities as a complete list',async()=>{await component['openEditor'](item);component['recipe'].at(0).controls.quantity.setValue('0.250');await component['save']();expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30,{ingredients:[{inventory_item_id:20,quantity:'0.250'}]});});
 it('sends an empty array when the last ingredient is removed',async()=>{await component['openEditor'](item);component['removeIngredient'](0);await component['save']();expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30,{ingredients:[]});});
 it('skips PUT when no fields changed',async()=>{await component['openEditor'](item);await component['save']();expect(api.updateMenuItem).not.toHaveBeenCalled();});
 it('clears optional fields explicitly',async()=>{api.getMenuItem.and.resolveTo(response({data:{...item,description:'Old',image_url:'https://delishio.com/image.png'}}));await component['openEditor'](item);component['form'].patchValue({description:'',image_url:''});await component['save']();expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30,{description:null,image_url:null});});
 for(const [field,value]of [['name',' '],['name','a'.repeat(256)],['category_id','999'],['sale_price','-1'],['sale_price','100000000'],['sale_price','1.001'],['image_url','javascript:alert(1)'],['image_url','https://delishio.com/'+'a'.repeat(255)],['description','é'.repeat(32768)],['preparation_station','oven'],['preparation_station','']]as const){
  it('rejects invalid '+field+' '+value.slice(0,12),async()=>{await create();component['form'].get(field)!.setValue(value);await component['save']();expect(api.createMenuItem).not.toHaveBeenCalled();expect(component['form'].get(field)!.invalid).toBeTrue();});
 }
 it('rejects duplicate recipe ingredients',async()=>{await create();component['addIngredient']();component['addIngredient']();for(const row of component['recipe'].controls)row.setValue({inventory_item_id:'20',quantity:'0.125'});await component['save']();expect(api.createMenuItem).not.toHaveBeenCalled();expect(component['recipe'].hasError('duplicate')).toBeTrue();});
 for(const quantity of ['0','-1','0.0001','1000000000'])it('rejects recipe quantity '+quantity,async()=>{await create();component['addIngredient']();component['recipe'].at(0).setValue({inventory_item_id:'20',quantity});await component['save']();expect(api.createMenuItem).not.toHaveBeenCalled();expect(component['recipe'].at(0).controls.quantity.invalid).toBeTrue();});
 it('rejects a recipe ingredient outside the loaded restaurant options',async()=>{await create();component['addIngredient']();component['recipe'].at(0).setValue({inventory_item_id:'999',quantity:'1'});await component['save']();expect(api.createMenuItem).not.toHaveBeenCalled();});
 it('loads every category and ingredient option page',async()=>{api.getCatalog.and.returnValues(Promise.resolve(page([category],1,2)),Promise.resolve(page([{...category,id:99}],2,2)));api.getInventoryItems.and.returnValues(Promise.resolve(page([ingredient],1,2)),Promise.resolve(page([{...ingredient,id:98}],2,2)));await component['openEditor']();expect(api.getCatalog).toHaveBeenCalledWith('categories',2);expect(api.getInventoryItems).toHaveBeenCalledWith(2);expect(component['categories']().map(row=>row.id)).toContain(99);expect(component['inventory']().map(row=>row.id)).toContain(98);});
 it('cannot save without a category but allows no inventory ingredients',async()=>{api.getCatalog.and.resolveTo(page([]));api.getInventoryItems.and.resolveTo(page([]));await create();await component['save']();expect(api.createMenuItem).not.toHaveBeenCalled();expect(component['recipe'].length).toBe(0);});
 it('preserves recipe form values on server validation or audit failure',async()=>{await create();component['addIngredient']();component['recipe'].at(0).setValue({inventory_item_id:'20',quantity:'1'});api.createMenuItem.and.rejectWith({isAxiosError:true,response:{status:422,data:{message:'Invalid recipe',errors:{'ingredients.0.inventory_item_id':['Ingrediente no disponible']}}}});await component['save']();fixture.detectChanges();expect(fixture.nativeElement.querySelectorAll('dialog')[0].open).toBeTrue();expect(component['recipe'].at(0).controls.quantity.value).toBe('1');expect(component['actionState'].error()?.fields['ingredients.0.inventory_item_id']).toBeDefined();});
 it('keeps the editor target when a different product deletion is cancelled',async()=>{
  await component['openEditor'](item);component['prepareDelete']({...item,id:99,name:'Other'});component['confirmation'].close();
  component['form'].controls.name.setValue('Updated');await component['save']();expect(api.updateMenuItem).toHaveBeenCalledWith(30,{name:'Updated'});
 });
 it('requires confirmation and preserves a promotion deletion conflict',async()=>{component['prepareDelete'](item);expect(api.deleteMenuItem).not.toHaveBeenCalled();api.deleteMenuItem.and.rejectWith({isAxiosError:true,response:{status:409,data:{message:'En promoción'}}});await component['remove']();expect(component['items']()).toEqual([item]);expect(fixture.nativeElement.querySelectorAll('dialog')[1].open).toBeTrue();});
 it('handles DELETE 204 and clamps an emptied final page',async()=>{component['pagination'].set({current_page:2,last_page:2,total:21});component['prepareDelete'](item);api.getMenuItems.and.returnValues(Promise.resolve(page([],2,1)),Promise.resolve(page([item])));await component['remove']();expect(api.deleteMenuItem).toHaveBeenCalledOnceWith(30);expect(api.getMenuItems.calls.allArgs().slice(-2)).toEqual([[2],[1]]);});
 it('blocks duplicate saves while pending',async()=>{await create();let finish!:(value:never)=>void;api.createMenuItem.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['save']();await component['save']();expect(api.createMenuItem).toHaveBeenCalledTimes(1);finish(response({data:item}));await pending;});
 it('ignores responses from an earlier session',async()=>{let finish!:(value:never)=>void;api.getMenuItems.and.returnValue(new Promise(resolve=>finish=resolve));const pending=component['loadPage'](2);session.start({access_token:'admin-b',user:session.user!});finish(page([]));await pending;expect(component['items']()).toEqual([item]);});
 it('clears forbidden access and returns to login',async()=>{const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true);api.getMenuItems.and.rejectWith({isAxiosError:true,response:{status:403}});await component['loadPage'](1);expect(session.token).toBeNull();expect(navigate).toHaveBeenCalledWith(['/login']);});

 it('changes the menu status from its badge using only active in PUT', async () => {
  const badge: HTMLButtonElement = fixture.nativeElement.querySelector('.d-state-toggle');
  expect(badge.textContent?.trim()).toBe('Activo');
  expect(badge.getAttribute('aria-pressed')).toBe('true');
  api.updateMenuItem.and.resolveTo(response({ data: { ...item, active: false } }));
  badge.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30, { active: false });
  expect(component['items']()[0].active).toBeFalse();
  expect(badge.textContent?.trim()).toBe('Suspendido');
  expect(badge.getAttribute('aria-pressed')).toBe('false');
  api.updateMenuItem.and.resolveTo(response({ data: item }));
  badge.click();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(api.updateMenuItem.calls.mostRecent().args).toEqual([30, { active: true }]);
  expect(badge.getAttribute('aria-pressed')).toBe('true');
 });
 it('keeps an edited recipe and name when the same product is suspended', async () => {
  await component['openEditor'](item);
  component['form'].controls.name.setValue('Unsaved name');
  component['recipe'].at(0).controls.quantity.setValue('0.250');
  api.updateMenuItem.and.resolveTo(response({ data: { ...item, active: false } }));
  await component['toggleActive'](item);
  expect(component['form'].controls.name.value).toBe('Unsaved name');
  expect(component['recipe'].at(0).controls.quantity.value).toBe('0.250');
  expect(component['form'].controls.active.value).toBeFalse();
  expect(component['selected']()?.active).toBeFalse();
  api.updateMenuItem.calls.reset();
  await component['save']();
  expect(api.updateMenuItem).toHaveBeenCalledOnceWith(30, { name: 'Unsaved name', ingredients: [{ inventory_item_id: 20, quantity: '0.250' }] });
 });
 it('blocks repeated badge clicks while saving and applies only the server status', async () => {
  let finish!: (value: never) => void;
  api.updateMenuItem.and.returnValue(new Promise(resolve => finish = resolve));
  const pending = component['toggleActive'](item);
  await component['toggleActive'](item);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('.d-state-toggle').disabled).toBeTrue();
  expect(component['items']()[0].active).toBeTrue();
  expect(api.updateMenuItem).toHaveBeenCalledTimes(1);
  finish(response({ data: { ...item, active: false } }));
  await pending;
  expect(component['items']()[0].active).toBeFalse();
 });
 it('leaves the badge unchanged and shows a failed status update outside the editor', async () => {
  api.updateMenuItem.and.rejectWith({ isAxiosError: true, response: { status: 409, data: { message: 'No se puede suspender' } } });
  await component['toggleActive'](item);
  fixture.detectChanges();
  expect(component['items']()[0].active).toBeTrue();
  expect(component['statusState'].error()?.status).toBe(409);
  expect(fixture.nativeElement.querySelector('.d-state-toggle').getAttribute('aria-pressed')).toBe('true');
  expect(fixture.nativeElement.querySelector('app-form-feedback + app-form-feedback').textContent).toContain('No se puede suspender');
 });
 it('ignores a badge response belonging to a previous session', async () => {
  let finish!: (value: never) => void;
  api.updateMenuItem.and.returnValue(new Promise(resolve => finish = resolve));
  const pending = component['toggleActive'](item);
  session.start({ access_token: 'admin-b', user: session.user! });
  finish(response({ data: { ...item, active: false } }));
  await pending;
  expect(component['items']()[0].active).toBeTrue();
  expect(component['notice']()).toBe('');
 });
});
