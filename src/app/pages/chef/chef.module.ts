import { QueueComponent } from './queue.component';
import { OperationsModule } from '../operations/operations.module';
import { ShiftsComponent } from '../operations/shifts/shifts.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ChefLayoutComponent } from '../../layouts/chef-layout/chef-layout.component';
import { SharedModule } from '../../shared/shared.module';

@NgModule({
  declarations: [ChefLayoutComponent, QueueComponent],
  imports: [
    CommonModule, SharedModule, OperationsModule,
    RouterModule.forChild([{
      path: '',
      component: ChefLayoutComponent,
      children: [{path:'',component:QueueComponent}, { path: 'shifts', component: ShiftsComponent }],
    }]),
  ],
})
export class ChefModule {}
