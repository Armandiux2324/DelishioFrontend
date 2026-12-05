import { ExternalSalesComponent } from './external-sales/external-sales.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ShiftsComponent } from './shifts/shifts.component';
import { CashMovementsComponent } from './cash-movements/cash-movements.component';
@NgModule({
  declarations: [ShiftsComponent, CashMovementsComponent, ExternalSalesComponent],
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SharedModule],
  exports: [ShiftsComponent, CashMovementsComponent, ExternalSalesComponent],
})
export class OperationsModule {}
