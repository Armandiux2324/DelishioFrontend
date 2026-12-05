import { CashPrebillsComponent } from '../operations/cash/cash-prebills.component';
import { MenuWorkspaceComponent } from './menu-workspace/menu-workspace.component';
import { ReturnsComponent } from './returns/returns.component';
import { AdminReportsComponent, reportKinds } from './reports/admin-reports.component';
import '@angular/common/locales/global/es';
import { DashboardComponent } from './dashboard/dashboard.component';
import { ExternalSalesComponent } from '../operations/external-sales/external-sales.component';
import { OperationsModule } from '../operations/operations.module';
import { ShiftsComponent } from '../operations/shifts/shifts.component';
import { CashRegistersComponent } from '../operations/cash/cash-registers.component';
import { CashMovementsComponent } from '../operations/cash/cash-movements.component';
import { CustomersComponent } from './customers/customers.component';
import { PromotionsComponent } from './promotions/promotions.component';
import { EmployeesComponent } from './employees/employees.component';
import { MenuComponent } from './menu/menu.component';
import { InventoryComponent } from './inventory/inventory.component';
import { CatalogComponent } from './catalog/catalog.component';
import { ReactiveFormsModule } from '@angular/forms';
import { SettingsComponent } from './settings/settings.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { AdminLayoutComponent } from '../../layouts/admin-layout/admin-layout.component';
import { SharedModule } from '../../shared/shared.module';

@NgModule({
  declarations: [
    MenuWorkspaceComponent,
    ReturnsComponent,
    AdminReportsComponent,
    DashboardComponent,
    AdminLayoutComponent,
    SettingsComponent,
    CatalogComponent,
    InventoryComponent,
    MenuComponent,
    EmployeesComponent,
    CustomersComponent,
    PromotionsComponent,
  ],
  imports: [
    CommonModule,
    SharedModule,
    OperationsModule,
    ReactiveFormsModule,
    RouterModule.forChild([
      {
        path: '',
        component: AdminLayoutComponent,
        children: [
          { path: 'reports', pathMatch: 'full', redirectTo: 'reports/payment-transactions' },
          ...reportKinds.map((report) => ({
            path: 'reports/' + report,
            component: AdminReportsComponent,
            data: { report },
          })),
          { path: '', component: DashboardComponent },
          { path: 'external-sales', component: ExternalSalesComponent },
          { path: 'returns', component: ReturnsComponent },
          { path: 'settings', component: SettingsComponent },
          { path: 'shifts', component: ShiftsComponent },
          {
            path: 'cash',
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'registers' },
              { path: 'registers', component: CashRegistersComponent },
              { path: 'movements', component: CashMovementsComponent },
              { path: 'prebills', component: CashPrebillsComponent },
            ],
          },
          { path: 'customers', component: CustomersComponent },
          { path: 'promotions', component: PromotionsComponent },
          { path: 'employees', component: EmployeesComponent },
          {
            path: 'menu',
            component: MenuWorkspaceComponent,
            children: [
              { path: '', pathMatch: 'full', redirectTo: 'super-categories' },
              ...(['super-categories', 'categories', 'tax-classes'] as const).map((kind) => ({
                path: kind,
                component: CatalogComponent,
                data: { catalogKind: kind, menuWorkspace: true },
              })),
              { path: 'products', component: MenuComponent, data: { menuWorkspace: true } },
              {
                path: 'audit',
                component: AdminReportsComponent,
                data: { report: 'menu-audit', menuWorkspace: true },
              },
            ],
          },
          { path: 'inventory', pathMatch: 'full', redirectTo: 'inventory/items' },
          { path: 'inventory/items', component: InventoryComponent },
          { path: 'inventory/losses', component: InventoryComponent, data: { losses: true } },
          { path: 'catalog', pathMatch: 'full', redirectTo: 'menu/tax-classes' },
          ...(['tax-classes', 'super-categories', 'categories'] as const).map((kind) => ({
            path: 'catalog/' + kind,
            pathMatch: 'full' as const,
            redirectTo: 'menu/' + kind,
          })),
        ],
      },
    ]),
  ],
})
export class AdminModule {}
