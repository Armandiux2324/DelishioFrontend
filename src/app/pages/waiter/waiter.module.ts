import {ExternalSalesComponent} from '../operations/external-sales/external-sales.component';
import '@angular/common/locales/global/es';
import { CheckoutComponent } from './orders/checkout.component';
import { AdjustmentsComponent } from './orders/adjustments.component';
import { ReactiveFormsModule } from '@angular/forms';
import { OrdersComponent } from './orders/orders.component';
import { OperationsModule } from '../operations/operations.module';
import { ShiftsComponent } from '../operations/shifts/shifts.component';
import { CashMovementsComponent } from '../operations/cash-movements/cash-movements.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { WaiterLayoutComponent } from '../../layouts/waiter-layout/waiter-layout.component';
import { SharedModule } from '../../shared/shared.module';
import { PrebillComponent } from './prebill.component';

@NgModule({
  declarations: [WaiterLayoutComponent, PrebillComponent, OrdersComponent, AdjustmentsComponent, CheckoutComponent],
  imports: [
    CommonModule, SharedModule, OperationsModule, FormsModule, ReactiveFormsModule,
    RouterModule.forChild([{
      path: '',
      component: WaiterLayoutComponent,
      children: [{path:'external-sales',component:ExternalSalesComponent}, { path: '', component: PrebillComponent }, { path: 'orders', component: OrdersComponent }, { path: 'shifts', component: ShiftsComponent }, { path: 'cash', component: CashMovementsComponent }],
    }]),
  ],
})
export class WaiterModule {}
