import {Component,inject} from '@angular/core';
import {SessionService} from '../../../services/session.service';
@Component({selector:'app-menu-workspace',standalone:false,templateUrl:'./menu-workspace.component.html',styleUrl:'./menu-workspace.component.scss'})
export class MenuWorkspaceComponent {
  protected readonly session=inject(SessionService);
  protected get english(){return this.session.user?.locale==='en';}
  protected readonly tabs=[
    {path:'super-categories',es:'Súper categorías',en:'Super categories'},
    {path:'categories',es:'Categorías',en:'Categories'},
    {path:'products',es:'Productos',en:'Products'},
    {path:'tax-classes',es:'Impuestos',en:'Taxes'},
    {path:'audit',es:'Auditoría de menú',en:'Menu audit'},
  ];
}
