export interface OperationsPage<T> {data:T[];meta:{current_page:number;last_page:number;total:number}}
export interface WorkShift {
  id: number;
  employee_id: number;
  employee_name: string | null;
  clock_in: string;
  clock_out: string | null;
}

export interface WorkShiftSummary {
  timezone: string;
  as_of: string;
  personal: {
    active: WorkShift | null;
    previous: WorkShift | null;
    today_seconds: number;
  };
  attendance: {
    from: string;
    until: string;
    overtime_weekly_hours: string;
    employees: {
      employee_id: number;
      employee_name: string | null;
      regular_hours: string;
      overtime_hours: string;
    }[];
  };
}
export interface CashRegister {id:number;restaurant_id:number;opened_by_employee_id:number;opened_by_employee_name?:string|null;opening_amount:string;opened_at:string;closed_by_employee_id:number|null;closed_by_employee_name?:string|null;counted_cash:string|null;expected_cash:string|null;difference:string|null;closed_at:string|null}
export type CashMovementType='cash_in'|'cash_out';
export interface CashWorkspace {
  currency: 'USD' | 'MXN';
  timezone: string;
  register: CashRegister | null;
  cash_sales: string;
  cash_in: string;
  cash_out: string;
  expected_cash: string;
  pending_order_count: number;
  recent_movements: CashMovement[];
}

export interface CashPrebill {
  id: number;
  service_type: 'dine_in' | 'takeout' | 'delivery';
  table_number: string | null;
  delivery_fee: string | null;
  subtotal: string;
  tax_total: string;
  discount_total: string;
  loyalty_redeemed_amount: string;
  total: string;
  items: { id: number; description: string | null; quantity: number; unit_price: string }[];
}

export interface CashPrebillsPage extends OperationsPage<CashPrebill> {
  currency: 'USD' | 'MXN';
  restaurant_name: string;
}
export type CashReason='payroll'|'minor_purchase'|'other';
export interface CashMovementPayload {cash_register_id:number;type:CashMovementType;amount:string;reason?:CashReason;related_employee_id?:number;payroll_period_start?:string;payroll_period_end?:string}
export interface CashMovement {id:number;cash_register_id:number;type:CashMovementType;amount:string;reason:CashReason|null;related_employee_id:number|null;payroll_period_start:string|null;payroll_period_end:string|null;registered_by_employee_id:number;registered_by_employee_name?:string|null;created_at:string}
