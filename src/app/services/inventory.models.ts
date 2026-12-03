export const inventoryUnits = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'fl_oz', 'gal', 'pza'] as const;
export type InventoryUnit = typeof inventoryUnits[number];
export interface InventoryPayload { name: string; unit: InventoryUnit; unit_cost: string; current_stock: string; low_stock_threshold?: string }
export interface InventoryItem extends InventoryPayload { id: number; restaurant_id: number; low_stock?: boolean }
export interface InventoryLossPayload { inventory_item_id: number; quantity: string; reason: string }
export interface InventoryLoss extends InventoryLossPayload { id: number; registered_by_employee_id: number; created_at: string; ingredient_name?: string; registered_by_name?: string | null }
export interface InventoryPage<T> { data: T[]; meta: { current_page: number; last_page: number; total: number } }

export interface InventorySummary {ingredient_count:number;value:string;low_stock_count:number;currency:'USD'|'MXN';timezone:string}
export interface InventoryAdjustmentInput {direction:'in'|'out';quantity:string;reason:string}
export interface InventoryMovement {id:number;inventory_item_id:number;ingredient_name:string;unit:InventoryUnit;unit_cost:string;quantity:string;type:'adjustment'|'loss'|'consumption';reason:string|null;employee_name:string|null;employee_id:number|null;created_at:string;stock_before:string|null;stock_after:string|null;order_id:number|null;value:string}
export interface InventoryMovementFilter {inventory_item_id?:number;employee_id?:number;from?:string;to?:string}
