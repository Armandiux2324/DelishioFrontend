import { WaiterOrderItem } from './waiter-order.models';

export interface ReturnableOrderItem extends WaiterOrderItem { quantity_returned: number }
export interface OrderItemReturnInput {
  quantity: number;
  amount: string;
  tax_amount: string;
  reason: string;
  returned_at: string;
}
export interface OrderItemReturn extends OrderItemReturnInput {
  id: number;
  order_item_id: number;
  recorded_by_employee_id: number;
  created_at: string;
}
