import { WaiterOrderItem } from './waiter-order.models';

export interface ReturnableOrderItem extends WaiterOrderItem {
  quantity_returned: number;
}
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

export interface RecordedOrderItemReturn extends OrderItemReturn {
  order_id: number;
  source: 'pos' | 'customer_app';
  menu_item_id: number;
  menu_item_name: string | null;
  modifiers: string | null;
  recorded_by_name: string | null;
}

export interface OrderItemReturnPage {
  data: RecordedOrderItemReturn[];
  meta: { current_page: number; last_page: number; total: number };
  currency: 'USD' | 'MXN';
  timezone: string;
}
