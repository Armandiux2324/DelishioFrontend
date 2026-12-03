import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {AdminModule} from '../admin.module';
import {MenuWorkspaceComponent} from './menu-workspace.component';
describe('Menu and taxes workspace',()=>{
 it('keeps the five guide tabs in order and points them to their real routes',async()=>{
  TestBed.configureTestingModule({imports:[AdminModule],providers:[provideRouter([])]});
  const fixture=TestBed.createComponent(MenuWorkspaceComponent);fixture.detectChanges();await fixture.whenStable();
  const links=[...fixture.nativeElement.querySelectorAll('.workflow-tabs a')] as HTMLAnchorElement[];
  expect(links.map(link=>link.textContent?.trim())).toEqual(['Súper categorías','Categorías','Productos','Impuestos','Auditoría de menú']);
  expect(links.map(link=>link.getAttribute('href'))).toEqual(['super-categories','categories','products','tax-classes','audit'].map(path=>'/admin/menu/'+path));
 });
});
