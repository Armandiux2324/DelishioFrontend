import { AdminReportKind } from '../../../services/admin-reports.models';
export interface ReportColumn {
  key: string;
  label: [string, string];
  format?:
    | 'money'
    | 'percent'
    | 'date'
    | 'id'
    | 'status'
    | 'source'
    | 'platform'
    | 'scope'
    | 'cancelDate'
    | 'role'
    | 'action'
    | 'json'
    | 'money4'
    | 'duration';
}
export interface ReportSection {
  key:
    | 'entries'
    | 'orders'
    | 'exemptions'
    | 'items'
    | 'products'
    | 'platforms'
    | 'shifts'
    | 'employees'
    | 'closures'
    | 'losses'
    | 'payroll-shifts'
    | 'audit-actions'
    | 'loss-totals';
  title: [string, string];
  columns: ReportColumn[];
}
export interface ReportDefinition {
  title: [string, string];
  hint: [string, string];
  sections: ReportSection[];
  totals: ReportColumn[];
}
const c = (key: string, es: string, en: string, format?: ReportColumn['format']): ReportColumn => ({
  key,
  label: [es, en],
  format,
});
const order = c('order_id', 'Orden', 'Order', 'id'),
  date = c('created_at', 'Fecha de aplicación', 'Applied at', 'date'),
  status = c('order.status', 'Estado de la orden', 'Order status', 'status'),
  scope = c('order_item_id', 'Aplicación', 'Applies to', 'scope'),
  requested = c('requested_by_employee_id', 'Empleado solicitante', 'Requesting employee', 'id'),
  authorized = c(
    'authorized_by_employee_id',
    'Administrador autorizante',
    'Authorizing administrator',
    'id',
  );
const product = c('menu_item_name', 'Elemento del menú', 'Menu item'),
  quantity = c('quantity_sold', 'Cantidad vendida', 'Quantity sold'),
  net = c('net_sales', 'Ventas netas', 'Net sales', 'money'),
  gross = c('gross_sales', 'Ventas brutas', 'Gross sales', 'money');
export const adminReportDefinitions: Record<AdminReportKind, ReportDefinition> = {
  discounts: {
    title: ['Reporte de descuentos', 'Discounts report'],
    hint: [
      'Descuentos autorizados por fecha de aplicación, incluidos los de órdenes canceladas. No incluye cortesías ni canjes de puntos; el monto autorizado no representa ventas cobradas.',
      'Authorized discounts by application date, including cancelled orders. Excludes complimentary adjustments and point redemptions; authorized amounts do not represent collected sales.',
    ],
    sections: [
      {
        key: 'entries',
        title: ['Descuentos aplicados', 'Applied discounts'],
        columns: [
          date,
          order,
          status,
          scope,
          c('percentage', 'Porcentaje', 'Percentage', 'percent'),
          c('amount', 'Monto autorizado', 'Authorized amount', 'money'),
          requested,
          authorized,
          c('work_shift_id', 'Turno', 'Work shift', 'id'),
        ],
      },
    ],
    totals: [
      c('entry_count', 'Descuentos', 'Discounts'),
      c('order_count', 'Órdenes distintas', 'Distinct orders'),
      c('authorized_amount', 'Monto autorizado', 'Authorized amount', 'money'),
    ],
  },
  'profit-margins': {
    title: ['Margen de ganancia por producto', 'Product profit margins'],
    hint: [
      'Ventas cerradas del periodo. Estimación con la receta y costos actuales; — significa costo o margen desconocido, no cero. El margen total usa solo productos con costo conocido. No descuenta devoluciones.',
      'Closed sales in the period. Estimates use current recipes and costs; — means unknown cost or margin, not zero. Total margin uses only products with known cost. Returns are not deducted.',
    ],
    sections: [
      {
        key: 'products',
        title: ['Margen por elemento del menú', 'Margin by menu item'],
        columns: [
          c('menu_item_id', 'ID del elemento', 'Menu item ID', 'id'),
          product,
          quantity,
          net,
          c('estimated_cost', 'Costo estimado', 'Estimated cost', 'money'),
          c('estimated_profit', 'Ganancia estimada', 'Estimated profit', 'money'),
          c('margin_percentage', 'Margen', 'Margin', 'percent'),
        ],
      },
    ],
    totals: [
      net,
      c('costed_net_sales', 'Ventas con costo conocido', 'Sales with known cost', 'money'),
      c('uncosted_net_sales', 'Ventas sin costo conocido', 'Sales with unknown cost', 'money'),
      c('estimated_cost', 'Costo estimado', 'Estimated cost', 'money'),
      c('estimated_profit', 'Ganancia estimada', 'Estimated profit', 'money'),
      c('margin_percentage', 'Margen estimado', 'Estimated margin', 'percent'),
    ],
  },
  'taxes-and-exemptions': {
    title: ['Impuestos y exenciones fiscales', 'Taxes and tax exemptions'],
    hint: [
      'Los impuestos corresponden a órdenes cerradas por fecha de cierre. Las exenciones se consultan por fecha de aplicación, incluso si la orden sigue abierta o fue cancelada; son registros, no montos de impuesto exento.',
      'Taxes come from closed orders by closing date. Exemptions use their application date, even if the order remains open or was cancelled; they are records, not exempt tax amounts.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Impuestos de órdenes cerradas', 'Tax on closed orders'],
        columns: [
          c('id', 'Orden', 'Order', 'id'),
          c('closed_at', 'Cierre', 'Closed at', 'date'),
          c('tax_total', 'Impuesto pagado', 'Paid tax', 'money'),
        ],
      },
      {
        key: 'exemptions',
        title: ['Exenciones aplicadas', 'Applied exemptions'],
        columns: [date, order, status, scope, c('reason', 'Motivo', 'Reason'), requested],
      },
    ],
    totals: [
      c('tax_total', 'Impuesto pagado', 'Paid tax', 'money'),
      c('exemption_count', 'Exenciones', 'Exemptions'),
    ],
  },
  tips: {
    title: ['Reporte de propinas', 'Tips report'],
    hint: [
      'Propinas de órdenes cerradas en el periodo, por fecha de cierre. Solo incluye órdenes con propina mayor que cero.',
      'Tips on orders closed in the period, by closing date. Includes only orders with a positive tip.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Propinas por orden', 'Tips by order'],
        columns: [
          c('id', 'Orden', 'Order', 'id'),
          c('closed_at', 'Cierre', 'Closed at', 'date'),
          c('waiter_employee_id', 'Empleado', 'Employee', 'id'),
          c('tip_amount', 'Propina', 'Tip', 'money'),
        ],
      },
    ],
    totals: [
      c('order_count', 'Órdenes con propina', 'Orders with tips'),
      c('tip_amount', 'Propinas', 'Tips', 'money'),
    ],
  },
  cancellations: {
    title: ['Reporte de cancelaciones', 'Cancellations report'],
    hint: [
      'Órdenes y partidas canceladas por fecha de cancelación. En registros antiguos sin esa fecha, el backend usa la fecha de creación (indicada en cada fila). El monto bruto de partidas no es un reembolso ni incluye el total de órdenes canceladas.',
      'Orders and line items by cancellation date. For older records without that timestamp, the backend uses creation date (identified on each row). Gross line item amount is not a refund and does not include cancelled order totals.',
    ],
    sections: [
      {
        key: 'orders',
        title: ['Órdenes canceladas', 'Cancelled orders'],
        columns: [
          c('id', 'Orden', 'Order', 'id'),
          c('cancelled_at', 'Fecha y origen', 'Date and basis', 'cancelDate'),
          c('source', 'Origen', 'Source', 'source'),
          c('waiter_employee_id', 'Empleado', 'Employee', 'id'),
          c('cancel_reason', 'Motivo', 'Reason'),
          c(
            'cancel_authorized_by_employee_id',
            'Administrador autorizante',
            'Authorizing administrator',
            'id',
          ),
        ],
      },
      {
        key: 'items',
        title: ['Partidas canceladas', 'Cancelled line items'],
        columns: [
          c('id', 'Partida', 'Line item', 'id'),
          order,
          c('menu_item_id', 'Elemento del menú', 'Menu item', 'id'),
          c('quantity', 'Cantidad', 'Quantity'),
          c('unit_price', 'Precio unitario', 'Unit price', 'money'),
          c('cancelled_at', 'Fecha y origen', 'Date and basis', 'cancelDate'),
          c('cancel_reason', 'Motivo', 'Reason'),
          c('cancelled_by_employee_id', 'Empleado', 'Employee', 'id'),
          c(
            'cancel_authorized_by_employee_id',
            'Administrador autorizante',
            'Authorizing administrator',
            'id',
          ),
        ],
      },
    ],
    totals: [
      c('order_count', 'Órdenes canceladas', 'Cancelled orders'),
      c('item_count', 'Partidas canceladas', 'Cancelled line items'),
      c('item_quantity', 'Unidades canceladas', 'Cancelled units'),
      c('gross_item_amount', 'Monto bruto de partidas', 'Gross line item amount', 'money'),
    ],
  },
  'external-platform-sales': {
    title: ['Ventas por plataforma externa', 'External platform sales'],
    hint: [
      'Ventas agrupadas por plataforma y fecha de venta registrada. El importe neto descuenta la comisión de la plataforma; no es utilidad después de costos. No incluye los pedidos de la app del Cliente.',
      'Sales grouped by platform and recorded sale date. Net amount deducts platform commission; it is not profit after costs. Excludes orders from the customer app.',
    ],
    sections: [
      {
        key: 'platforms',
        title: ['Ventas por plataforma', 'Sales by platform'],
        columns: [
          c('platform', 'Plataforma', 'Platform', 'platform'),
          c('sale_count', 'Ventas', 'Sales'),
          c('total_amount', 'Venta bruta', 'Gross sales', 'money'),
          c('commission_amount', 'Comisión', 'Commission', 'money'),
          c('net_amount', 'Importe neto', 'Net amount', 'money'),
        ],
      },
    ],
    totals: [
      c('sale_count', 'Ventas', 'Sales'),
      c('total_amount', 'Venta bruta', 'Gross sales', 'money'),
      c('commission_amount', 'Comisión', 'Commission', 'money'),
      c('net_amount', 'Importe neto', 'Net amount', 'money'),
    ],
  },
  'employee-product-sales': {
    title: ['Ventas de elementos por empleado', 'Menu item sales by employee'],
    hint: [
      'Órdenes cerradas con empleado asociado, por fecha de cierre y rol actual del empleado. Excluye partidas canceladas y pedidos sin empleado. La venta neta descuenta descuentos, cortesías y canje; no incluye impuesto, propina, envío ni ajuste por tarjeta. No descuenta devoluciones.',
      'Closed orders with an assigned employee, by closing date and current employee role. Excludes cancelled items and orders without an employee. Net sales deduct discounts, complimentary adjustments and redemptions; excludes tax, tips, delivery fees and card adjustments. Returns are not deducted.',
    ],
    sections: [
      {
        key: 'products',
        title: ['Ventas por empleado y elemento', 'Sales by employee and menu item'],
        columns: [
          c('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          c('employee_name', 'Empleado', 'Employee'),
          c('menu_item_id', 'Elemento ID', 'Menu item ID', 'id'),
          product,
          quantity,
          gross,
          net,
        ],
      },
    ],
    totals: [quantity, gross, net],
  },
  'work-shifts': {
    title: ['Resumen de turnos de empleados', 'Employee work shifts'],
    hint: [
      'Turnos que se superponen con el periodo. El tiempo trabajado se recorta al rango consultado. Los turnos abiertos se muestran sin duración; no se estiman horas en curso.',
      'Shifts overlapping the period. Worked time is clipped to the selected range. Open shifts have no duration; ongoing hours are not estimated.',
    ],
    sections: [
      {
        key: 'shifts',
        title: ['Marcas de turno', 'Clock records'],
        columns: [
          c('id', 'Turno', 'Shift', 'id'),
          c('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          c('employee_name', 'Empleado', 'Employee'),
          c('role', 'Rol actual', 'Current role', 'role'),
          c('hourly_rate', 'Tarifa por hora actual', 'Current hourly rate', 'money'),
          c('clock_in', 'Entrada', 'Clock-in', 'date'),
          c('clock_out', 'Salida', 'Clock-out', 'date'),
          c('worked_seconds', 'Tiempo en el periodo', 'Time in period', 'duration'),
        ],
      },
    ],
    totals: [
      c('shift_count', 'Turnos', 'Shifts'),
      c('open_shift_count', 'Turnos abiertos', 'Open shifts'),
      c('worked_seconds', 'Tiempo trabajado', 'Worked time', 'duration'),
    ],
  },
  payroll: {
    title: ['Reporte de nómina', 'Payroll report'],
    hint: [
      'Estimado con la tarifa actual y la política de horas extra del restaurante. Semanas de lunes a domingo en la zona horaria mostrada; considera horas previas de la misma semana para el umbral. Excluye turnos abiertos del pago. No representa una nómina pagada.',
      'Estimate using the current hourly rate and restaurant overtime policy. Weeks run Monday to Sunday in the displayed time zone; earlier hours in the same week count toward the threshold. Open shifts are excluded from pay. This is not paid payroll.',
    ],
    sections: [
      {
        key: 'employees',
        title: ['Estimado por empleado', 'Estimate by employee'],
        columns: [
          c('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          c('employee_name', 'Empleado', 'Employee'),
          c('role', 'Rol actual', 'Current role', 'role'),
          c('hourly_rate', 'Tarifa por hora', 'Hourly rate', 'money'),
          c('worked_hours', 'Horas trabajadas', 'Worked hours'),
          c('regular_hours', 'Horas ordinarias', 'Regular hours'),
          c('overtime_hours', 'Horas extra', 'Overtime hours'),
          c('estimated_pay', 'Pago estimado', 'Estimated pay', 'money'),
        ],
      },
      {
        key: 'payroll-shifts',
        title: ['Marcas de entrada y salida', 'Clock-in and clock-out records'],
        columns: [
          c('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          c('employee_name', 'Empleado', 'Employee'),
          c('id', 'Turno', 'Shift', 'id'),
          c('clock_in', 'Entrada', 'Clock-in', 'date'),
          c('clock_out', 'Salida', 'Clock-out', 'date'),
          c('worked_seconds', 'Tiempo en el periodo', 'Time in period', 'duration'),
        ],
      },
    ],
    totals: [
      c('shift_count', 'Turnos', 'Shifts'),
      c('open_shift_count', 'Turnos abiertos', 'Open shifts'),
      c('worked_hours', 'Horas trabajadas', 'Worked hours'),
      c('regular_hours', 'Horas ordinarias', 'Regular hours'),
      c('overtime_hours', 'Horas extra', 'Overtime hours'),
      c('estimated_pay', 'Pago estimado', 'Estimated pay', 'money'),
    ],
  },
  'sales-vs-labor': {
    title: ['Ventas vs costo laboral', 'Sales vs labor cost'],
    hint: [
      'Consumo neto de órdenes cerradas más ventas externas netas de comisión. Costo laboral estimado con tarifa actual y horas extra. Usa la zona horaria del restaurante. Con filtros de empleado/rol, las órdenes se atribuyen al mesero y las ventas externas a quien las registró. — indica porcentaje indefinido si las ventas son cero.',
      'Net consumption on closed orders plus external sales after commission. Estimated labor uses current rates and overtime. Uses the restaurant time zone. Employee/role filters attribute orders to the waiter and external sales to their registrant. — means an undefined percentage when sales are zero.',
    ],
    sections: [],
    totals: [
      c('net_consumption', 'Consumo neto', 'Net consumption', 'money'),
      c('external_platform_net_sales', 'Ventas externas netas', 'Net external sales', 'money'),
      net,
      c('estimated_labor_cost', 'Costo laboral estimado', 'Estimated labor cost', 'money'),
      c('labor_cost_percentage', 'Costo laboral / ventas', 'Labor cost / sales', 'percent'),
    ],
  },
  'cash-closures': {
    title: ['Resumen de cierre de caja', 'Cash closure summary'],
    hint: [
      'Cajas cerradas por fecha de cierre. Ventas en efectivo son los pagos registrados en efectivo e incluyen las propinas pagadas en efectivo. Propinas muestra las de órdenes cerradas por todos los métodos y no se suma otra vez al efectivo esperado. Diferencia positiva indica sobrante y negativa, faltante.',
      'Registers by closing date. Cash sales are recorded cash payments, including cash-paid tips. Tips includes closed-order tips across all methods and is not added again to expected cash. A positive difference is an overage; a negative difference is a shortage.',
    ],
    sections: [
      {
        key: 'closures',
        title: ['Cierres de caja', 'Cash closures'],
        columns: [
          c('id', 'Caja / turno', 'Register / shift', 'id'),
          c('opened_at', 'Apertura', 'Opened at', 'date'),
          c('closed_at', 'Cierre', 'Closed at', 'date'),
          c('opened_by_employee_id', 'Abrió', 'Opened by', 'id'),
          c('closed_by_employee_id', 'Cerró', 'Closed by', 'id'),
          ...[
            'opening_amount',
            'cash_sales',
            'cash_in',
            'cash_out',
            'tip_amount',
            'expected_cash',
            'counted_cash',
            'difference',
          ].map((key, i) =>
            c(
              key,
              [
                'Monto inicial',
                'Ventas en efectivo',
                'Entradas',
                'Salidas',
                'Propinas',
                'Efectivo esperado',
                'Efectivo contado',
                'Diferencia',
              ][i],
              [
                'Opening amount',
                'Cash sales',
                'Cash in',
                'Cash out',
                'Tips',
                'Expected cash',
                'Counted cash',
                'Difference',
              ][i],
              'money',
            ),
          ),
        ],
      },
    ],
    totals: [
      c('closure_count', 'Cierres', 'Closures'),
      ...[
        'opening_amount',
        'cash_sales',
        'cash_in',
        'cash_out',
        'tip_amount',
        'expected_cash',
        'counted_cash',
        'difference',
      ].map((key, i) =>
        c(
          key,
          [
            'Monto inicial',
            'Ventas en efectivo',
            'Entradas',
            'Salidas',
            'Propinas',
            'Efectivo esperado',
            'Efectivo contado',
            'Diferencia',
          ][i],
          [
            'Opening amount',
            'Cash sales',
            'Cash in',
            'Cash out',
            'Tips',
            'Expected cash',
            'Counted cash',
            'Difference',
          ][i],
          'money',
        ),
      ),
    ],
  },
  'menu-audit': {
    title: ['Auditoría de elementos del menú', 'Menu item audit'],
    hint: [
      'Historial por fecha del cambio. Conserva los valores anteriores y nuevos tal como se registraron, incluso para elementos eliminados. Identifica al empleado que hizo el cambio; no muestra PIN. Los identificadores permiten filtrar registros históricos aunque ya no estén en las sugerencias.',
      'History by change date. Preserves old and new values as recorded, including deleted menu items. Identifies the employee who changed the item; no PIN is displayed. IDs allow historical records to be filtered even when they are no longer in suggestions.',
    ],
    sections: [
      {
        key: 'entries',
        title: ['Cambios registrados', 'Recorded changes'],
        columns: [
          c('id', 'Registro', 'Entry', 'id'),
          c('created_at', 'Fecha y hora', 'Date and time', 'date'),
          c('employee_id', 'Empleado ID', 'Employee ID', 'id'),
          c('employee_name', 'Empleado', 'Employee'),
          c('username', 'Usuario', 'Username'),
          c('menu_item_id', 'Elemento ID', 'Menu item ID', 'id'),
          product,
          c('action', 'Acción', 'Action', 'action'),
          c('old_value', 'Valores anteriores', 'Old values', 'json'),
          c('new_value', 'Valores nuevos', 'New values', 'json'),
        ],
      },
      {
        key: 'audit-actions',
        title: ['Conteo por acción', 'Count by action'],
        columns: [c('action', 'Acción', 'Action', 'action'), c('count', 'Registros', 'Entries')],
      },
    ],
    totals: [c('entry_count', 'Cambios registrados', 'Recorded changes')],
  },
  'inventory-value': {
    title: ['Valor de inventario', 'Inventory valuation'],
    hint: [
      'Valor actual de existencias por costo unitario registrado; no es una valoración histórica y no admite filtros por fecha. Se conserva la precisión del costo unitario y cada valor monetario viene del backend.',
      'Current stock value at recorded unit cost; this is not a historical valuation and does not accept date filters. Unit cost precision is preserved and all monetary values come from the backend.',
    ],
    sections: [
      {
        key: 'items',
        title: ['Existencias y valoración actual', 'Current stock and valuation'],
        columns: [
          c('id', 'Clave', 'ID', 'id'),
          c('name', 'Elemento del inventario', 'Inventory item'),
          c('unit', 'Unidad', 'Unit'),
          c('current_stock', 'Existencia actual', 'Current stock'),
          c('unit_cost', 'Costo unitario', 'Unit cost', 'money4'),
          c('value', 'Valor', 'Value', 'money'),
        ],
      },
    ],
    totals: [
      c('item_count', 'Elementos', 'Items'),
      c('value', 'Valor del inventario', 'Inventory value', 'money'),
    ],
  },
  'inventory-losses': {
    title: ['Reporte de pérdidas', 'Inventory losses'],
    hint: [
      'Pérdidas por fecha de registro. Las cantidades se agrupan por elemento y unidad; no se suman unidades distintas ni se inventa un costo de pérdida que la API no devuelve.',
      'Losses by recording date. Quantities are grouped by item and unit; different units are not summed and no loss cost is invented when the API does not provide one.',
    ],
    sections: [
      {
        key: 'losses',
        title: ['Pérdidas registradas', 'Recorded losses'],
        columns: [
          c('id', 'Registro', 'Entry', 'id'),
          c('created_at', 'Fecha y hora', 'Date and time', 'date'),
          c('inventory_item_id', 'Elemento ID', 'Item ID', 'id'),
          c('name', 'Elemento del inventario', 'Inventory item'),
          c('unit', 'Unidad', 'Unit'),
          c('quantity', 'Cantidad', 'Quantity'),
          c('reason', 'Motivo', 'Reason'),
          c('registered_by_employee_id', 'Registró', 'Recorded by', 'id'),
        ],
      },
      {
        key: 'loss-totals',
        title: ['Totales por elemento y unidad', 'Totals by item and unit'],
        columns: [
          c('inventory_item_id', 'Elemento ID', 'Item ID', 'id'),
          c('name', 'Elemento del inventario', 'Inventory item'),
          c('unit', 'Unidad', 'Unit'),
          c('loss_count', 'Registros', 'Entries'),
          c('quantity', 'Cantidad perdida', 'Quantity lost'),
        ],
      },
    ],
    totals: [c('loss_count', 'Pérdidas registradas', 'Recorded losses')],
  },
};
