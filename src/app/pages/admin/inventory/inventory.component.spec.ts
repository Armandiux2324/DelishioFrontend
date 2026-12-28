
import { ComponentFixture, TestBed, fakeAsync, tick, discardPeriodicTasks } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ApiService } from '../../../services/api.service';
import { InventoryItem, InventoryLoss, inventoryUnits } from '../../../services/inventory.models';
import { SessionService } from '../../../services/session.service';
import { AdminModule } from '../admin.module';
import { InventoryComponent } from './inventory.component';

describe('Administrator inventory', () => {
 let fixture: ComponentFixture<InventoryComponent>; let component: InventoryComponent;
 let api: jasmine.SpyObj<ApiService>; let session: SessionService;
 const item: InventoryItem = { id: 10, restaurant_id: 1, name: 'Flour', unit: 'kg', unit_cost: '12.3456', current_stock: '15.125' };
 const loss: InventoryLoss = { id: 20, inventory_item_id: 10, quantity: '0.125', reason: 'Damaged', registered_by_employee_id: 1, created_at: '2026-11-12T12:00:00Z' };
 const response = (data: unknown) => ({ data } as never);
 const page = (data: unknown[], current = 1, last = 1) => response({ data, meta: { current_page: current, last_page: last, total: data.length } });
 beforeEach(async () => {
  api = jasmine.createSpyObj<ApiService>('ApiService', ['getInventoryItems', 'getInventoryItem', 'createInventoryItem', 'updateInventoryItem', 'deleteInventoryItem', 'getInventoryLosses', 'getInventoryLoss', 'createInventoryLoss','getInventorySummary','getInventoryMovements','adjustInventoryItem','getEmployees']);
  api.getInventorySummary.and.resolveTo(response({data:{ingredient_count:24,value:'100.50',low_stock_count:2,currency:'MXN',timezone:'America/Mexico_City'}}));
  api.getInventoryMovements.and.resolveTo(page([]));api.getEmployees.and.resolveTo(page([{user_id:1,name:'Admin',role:'admin'}]));api.adjustInventoryItem.and.resolveTo(response({data:item}));
  api.getInventoryItems.and.resolveTo(page([item])); api.getInventoryItem.and.resolveTo(response({ data: item }));
  api.createInventoryItem.and.resolveTo(response({ data: item })); api.updateInventoryItem.and.resolveTo(response({ data: item })); api.deleteInventoryItem.and.resolveTo(response(undefined));
  api.getInventoryLosses.and.resolveTo(page([loss])); api.getInventoryLoss.and.resolveTo(response({ data: loss })); api.createInventoryLoss.and.resolveTo(response({ data: loss }));
  TestBed.configureTestingModule({ imports: [AdminModule], providers: [provideRouter([]), { provide: ApiService, useValue: api }] });
  session = TestBed.inject(SessionService); session.start({ access_token: 'admin-a', user: { id: 1, name: 'Admin', user_type: 'employee', locale: 'es', employee: { role: 'admin' } } });
  fixture = TestBed.createComponent(InventoryComponent); component = fixture.componentInstance; fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
 });
 afterEach(() => session.clear());
 async function fillItem() { await component['openItem'](); component['itemForm'].patchValue({ name: ' Flour ', unit: 'kg', unit_cost: '12.3456', current_stock: '15.125' }); }
 async function fillLoss() { await component['openLoss'](); component['lossForm'].setValue({ inventory_item_id: '10', quantity: '0.125', reason: ' Damaged ' }); }
 it('lists exact stock, cost and units from Laravel', () => { expect(api.getInventoryItems).toHaveBeenCalledOnceWith(1); expect(fixture.nativeElement.textContent).toContain('15.125'); expect(component['items']()[0].unit_cost).toBe('12.3456'); });
 it('creates the editable stock and threshold fields with decimal strings', async () => { await fillItem(); await component['saveItem'](); expect(api.createInventoryItem).toHaveBeenCalledOnceWith({ name: 'Flour', unit: 'kg', unit_cost: '12.3456', current_stock: '15.125',low_stock_threshold:'1.000' }); });
 it('fetches a fresh record and omits unchanged stock when editing metadata', async () => { await component['openItem'](item); component['itemForm'].controls.name.setValue('Updated'); await component['saveItem'](); expect(api.getInventoryItem).toHaveBeenCalledOnceWith(10); expect(api.updateInventoryItem).toHaveBeenCalledOnceWith(10, { name: 'Updated' }); });
 it('sends an explicit absolute stock replacement, including zero', async () => { await component['openItem'](item); component['itemForm'].controls.current_stock.setValue('0'); await component['saveItem'](); expect(api.updateInventoryItem).toHaveBeenCalledOnceWith(10, { current_stock: '0' }); });
 it('does not send an update when nothing changed', async () => { await component['openItem'](item); await component['saveItem'](); expect(api.updateInventoryItem).not.toHaveBeenCalled(); });
 it('supports exactly the DBML units', async () => { await fillItem(); expect(component['units']).toEqual(['g','kg','oz','lb','ml','l','fl_oz','gal','pza']); for (const unit of inventoryUnits) { component['itemForm'].controls.unit.setValue(unit); expect(component['itemForm'].valid).toBeTrue(); } });
 for (const [field, value] of [['name',' '],['name','a'.repeat(256)],['unit','litros'],['unit_cost','-1'],['unit_cost','1000000'],['unit_cost','1.00001'],['current_stock','-1'],['current_stock','1000000000'],['current_stock','0.0001']] as const) {
  it('rejects invalid ingredient '+field+' '+value.slice(0,12), async () => { await fillItem(); component['itemForm'].get(field)!.setValue(value); await component['saveItem'](); expect(api.createInventoryItem).not.toHaveBeenCalled(); expect(component['itemForm'].get(field)!.invalid).toBeTrue(); });
 }
 it('preserves edits when a unit change conflicts with recorded activity', async () => { await component['openItem'](item); component['itemForm'].controls.unit.setValue('g'); api.updateInventoryItem.and.rejectWith({ isAxiosError: true, response: { status: 409, data: { message: 'Unidad bloqueada' } } }); await component['saveItem'](); fixture.detectChanges(); expect(component['itemForm'].controls.unit.value).toBe('g'); expect(fixture.nativeElement.querySelectorAll('dialog')[0].open).toBeTrue(); expect(component['actionState'].error()?.message).toBe('Unidad bloqueada'); });
 it('requires confirmation and preserves deletion conflicts', async () => { component['prepareDelete'](item); expect(api.deleteInventoryItem).not.toHaveBeenCalled(); api.deleteInventoryItem.and.rejectWith({ isAxiosError: true, response: { status: 409, data: { message: 'Ingrediente en receta' } } }); await component['remove'](); expect(component['items']()).toEqual([item]); expect(fixture.nativeElement.querySelectorAll('dialog')[3].open).toBeTrue(); });
 it('handles 204 deletion and returns to the last available page', async () => { component['pagination'].set({ current_page: 2, last_page: 2, total: 21 }); component['prepareDelete'](item); api.getInventoryItems.and.returnValues(Promise.resolve(page([],2,1)), Promise.resolve(page([item]))); await component['remove'](); expect(api.deleteInventoryItem).toHaveBeenCalledOnceWith(10); expect(api.getInventoryItems.calls.allArgs().slice(-2)).toEqual([[2],[1]]); });
 it('loads all ingredient option pages and sends only loss inputs', async () => { api.getInventoryItems.and.returnValues(Promise.resolve(page([item],1,2)),Promise.resolve(page([{...item,id:99}],2,2))); await fillLoss(); expect(component['options']().map(row=>row.id)).toEqual([10,99]); await component['saveLoss'](); expect(api.createInventoryLoss).toHaveBeenCalledOnceWith({ inventory_item_id:10, quantity:'0.125', reason:'Damaged' }); });
 for (const [field,value] of [['inventory_item_id','999'],['quantity','0'],['quantity','-1'],['quantity','1000000000'],['quantity','0.0001'],['reason',' '],['reason','é'.repeat(32768)]] as const) {
  it('rejects invalid loss '+field+' '+value.slice(0,12), async () => { await fillLoss(); component['lossForm'].get(field)!.setValue(value); await component['saveLoss'](); expect(api.createInventoryLoss).not.toHaveBeenCalled(); expect(component['lossForm'].get(field)!.invalid).toBeTrue(); });
 }
 it('keeps a stock rejection visible without retrying or closing the loss form', async () => { await fillLoss(); api.createInventoryLoss.and.rejectWith({ isAxiosError:true,response:{status:422,data:{message:'Sin existencias',errors:{quantity:['La pérdida supera la existencia disponible.']}}} }); await component['saveLoss'](); expect(api.createInventoryLoss).toHaveBeenCalledTimes(1); expect(component['lossForm'].controls.quantity.value).toBe('0.125'); expect(fixture.nativeElement.querySelectorAll('dialog')[1].open).toBeTrue(); expect(component['actionState'].error()?.fields['quantity']).toBeDefined(); });
 it('blocks duplicate loss submissions while pending', async () => { await fillLoss(); let finish!: (value: never)=>void; api.createInventoryLoss.and.returnValue(new Promise(resolve=>finish=resolve)); const pending=component['saveLoss'](); await component['saveLoss'](); expect(api.createInventoryLoss).toHaveBeenCalledTimes(1); finish(response({data:loss})); await pending; });
 it('shows read-only loss details and a historical fallback for removed ingredients', async () => { await component['showLoss'](loss); fixture.detectChanges(); expect(api.getInventoryLoss).toHaveBeenCalledOnceWith(20); expect(component['lossDetail']()).toEqual(loss); expect(component['ingredientName'](10)).toBe('Ingrediente #10'); const detail=fixture.nativeElement.querySelectorAll('dialog')[2]; expect(detail.querySelector('form')).toBeNull(); expect(detail.textContent).toContain('Damaged'); });
 it('ignores a response belonging to an earlier session', async () => { let finish!:(value:never)=>void; api.getInventoryItems.and.returnValue(new Promise(resolve=>finish=resolve)); const pending=component['loadPage'](2); session.start({access_token:'admin-b',user:session.user!}); finish(page([])); await pending; expect(component['items']()).toEqual([item]); });
 it('clears denied access and returns to login', async () => { const navigate=spyOn(TestBed.inject(Router),'navigate').and.resolveTo(true); api.getInventoryItems.and.rejectWith({isAxiosError:true,response:{status:403}}); await component['loadPage'](1); expect(session.token).toBeNull(); expect(navigate).toHaveBeenCalledWith(['/login']); });

 it('loads and paginates the loss history with ingredient names and read-only details', async () => {
  fixture.destroy(); TestBed.inject(ActivatedRoute).snapshot.data={losses:true};
  fixture=TestBed.createComponent(InventoryComponent);component=fixture.componentInstance;fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
  expect(api.getInventoryLosses).toHaveBeenCalledWith(1);expect(fixture.nativeElement.textContent).toContain('Damaged');expect(component['ingredientName'](10)).toBe('Flour');
  await component['loadPage'](2);expect(api.getInventoryLosses).toHaveBeenCalledWith(2);
 });
 it('rejects recording a loss when no ingredients are available', async () => {
  api.getInventoryItems.and.resolveTo(page([]));await component['openLoss']();fixture.detectChanges();
  component['lossForm'].setValue({inventory_item_id:'10',quantity:'1',reason:'Damage'});await component['saveLoss']();
  expect(api.createInventoryLoss).not.toHaveBeenCalled();expect(fixture.nativeElement.textContent).toContain('No hay ingredientes disponibles');
 });
 it('shows restaurant-wide totals rather than totals from the current page',()=>{fixture.detectChanges();const stats=fixture.nativeElement.querySelector('.i-stats').textContent;expect(stats).toContain('24');expect(stats).toContain('100,50');expect(stats).toContain('2');});
 it('uses each ingredient threshold including equality',()=>{expect(component['lowStock']({...item,current_stock:'2',low_stock_threshold:'2'})).toBeTrue();expect(component['lowStock']({...item,current_stock:'2.001',low_stock_threshold:'2'})).toBeFalse();});
 it('prefills the selected ingredient when recording a loss from its row',async()=>{await component['openLoss'](item);expect(component['lossForm'].controls.inventory_item_id.value).toBe('10');});
 it('sends atomic adjustment direction quantity and reason and refreshes totals',async()=>{await component['openAdjustment'](item);component['adjustmentForm'].setValue({direction:'out',quantity:'0.125',reason:' Count '});await component['saveAdjustment']();expect(api.adjustInventoryItem).toHaveBeenCalledOnceWith(10,{direction:'out',quantity:'0.125',reason:'Count'});expect(api.getInventorySummary.calls.count()).toBe(2);});
 it('keeps a rejected adjustment open without losing its values',async()=>{await component['openAdjustment'](item);component['adjustmentForm'].setValue({direction:'out',quantity:'20',reason:'Count'});api.adjustInventoryItem.and.rejectWith({isAxiosError:true,response:{status:422,data:{errors:{quantity:['Insufficient stock']}}}});await component['saveAdjustment']();expect(component['actionState'].error()?.fields['quantity']).toBeDefined();expect(component['adjustmentForm'].controls.quantity.value).toBe('20');});
 it('filters history by exact ingredient id instead of matching similar names',async()=>{await component['openHistory'](item);expect(api.getInventoryMovements).toHaveBeenCalledWith(1,{inventory_item_id:10});component['movementFilters'].patchValue({from:'2026-12-01',to:'2026-12-03',employee_id:'1'});await component['loadHistory'](1);expect(api.getInventoryMovements).toHaveBeenCalledWith(1,{inventory_item_id:10,from:'2026-12-01',to:'2026-12-03',employee_id:1});});
 it('rejects an inverted history date range',async()=>{await component['openHistory']();api.getInventoryMovements.calls.reset();component['movementFilters'].patchValue({from:'2026-12-04',to:'2026-12-01'});await component['loadHistory'](1);expect(api.getInventoryMovements).not.toHaveBeenCalled();});
 it('searches the server from page one after typing',fakeAsync(()=>{component['searchItems']('Flour');tick(300);expect(api.getInventoryItems).toHaveBeenCalledWith(1,'Flour');discardPeriodicTasks();}));
 it('refreshes stock summaries and movements automatically',fakeAsync(()=>{fixture.destroy();fixture=TestBed.createComponent(InventoryComponent);component=fixture.componentInstance;fixture.detectChanges();tick();api.getInventoryItems.calls.reset();api.getInventorySummary.calls.reset();tick(15000);expect(api.getInventoryItems).toHaveBeenCalledWith(1);expect(api.getInventorySummary).toHaveBeenCalled();fixture.destroy();}));
 it('stops polling after destruction',fakeAsync(()=>{fixture.destroy();tick(30000);expect(api.getInventoryItems.calls.count()).toBe(1);}));


 it('keeps the table, focus and controls stable during a slow refresh and applies new stock', fakeAsync(() => {
   fixture.destroy(); fixture=TestBed.createComponent(InventoryComponent); component=fixture.componentInstance;
   fixture.detectChanges(); tick(); fixture.detectChanges();
   const table=fixture.nativeElement.querySelector('table');
   const input=fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
   input.focus();
   api.getInventoryItems.calls.reset();
   let finish!: (value:never)=>void;
   api.getInventoryItems.and.returnValue(new Promise(resolve=>finish=resolve));
   tick(15000); fixture.detectChanges();
   expect(component['controlsBusy']()).toBeFalse();
   expect(fixture.nativeElement.querySelector('table')).toBe(table);
   expect(document.activeElement).toBe(input);
   expect(fixture.nativeElement.textContent).not.toContain('Cargando');
   tick(30000); expect(api.getInventoryItems).toHaveBeenCalledTimes(1);
   finish(page([{...item,current_stock:'7.000'}])); tick(); fixture.detectChanges();
   expect(component['items']()[0].current_stock).toBe('7.000');
   expect(fixture.nativeElement.querySelector('table')).toBe(table);
   const snapshot=component['items']();
   api.getInventoryItems.and.resolveTo(page([{...item,current_stock:'7.000'}]));
   tick(15000); expect(component['items']()).toBe(snapshot);
   fixture.destroy();
 }));
 it('pauses hidden tabs and open editors, then refreshes on visibility', fakeAsync(() => {
   fixture.destroy(); fixture=TestBed.createComponent(InventoryComponent); component=fixture.componentInstance;
   fixture.detectChanges(); tick(); api.getInventoryItems.calls.reset();
   const hidden=spyOnProperty(document,'hidden','get').and.returnValue(true);
   document.dispatchEvent(new Event('visibilitychange')); tick(30000);
   expect(api.getInventoryItems).not.toHaveBeenCalled();
   hidden.and.returnValue(false); component['editor'].open();
   document.dispatchEvent(new Event('visibilitychange')); tick(15000);
   expect(api.getInventoryItems).not.toHaveBeenCalled();
   component['editor'].close(); tick(15000);
   expect(api.getInventoryItems).toHaveBeenCalledTimes(1); fixture.destroy();
 }));
});
