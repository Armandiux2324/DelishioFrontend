import { CashPrebillsComponent } from './cash/cash-prebills.component';
import { ExternalSalesComponent } from './external-sales/external-sales.component';
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ShiftsComponent } from './shifts/shifts.component';
import { CashRegistersComponent } from './cash/cash-registers.component';
import { CashMovementsComponent } from './cash/cash-movements.component';
@NgModule({
  declarations: [
    ShiftsComponent,
    CashRegistersComponent,
    CashMovementsComponent,
    ExternalSalesComponent,
    CashPrebillsComponent,
  ],
  imports: [CommonModule, ReactiveFormsModule, RouterModule, SharedModule],
  exports: [
    ShiftsComponent,
    CashRegistersComponent,
    CashMovementsComponent,
    ExternalSalesComponent,
    CashPrebillsComponent,
  ],
})
export class OperationsModule {}
