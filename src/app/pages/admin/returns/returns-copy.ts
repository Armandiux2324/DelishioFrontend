export const returnsCopy = {
  es: {
    title: 'Devoluciones por partida', subtitle: 'Registra devoluciones ya realizadas de ventas POS y pedidos en línea cobrados y cerrados.',
    hint: 'Este registro no envía dinero, no solicita reembolsos a Stripe ni repone inventario. El backend valida el consumo y el impuesto disponibles después de descuentos y canjes.',
    order: 'Orden', load: 'Consultar partidas', item: 'Elemento del menú', sold: 'Vendidas', returned: 'Devueltas', available: 'Disponibles', price: 'Precio unitario de venta', choose: 'Seleccionar',
    empty: 'No hay partidas disponibles para devolución.', quantity: 'Cantidad a devolver', amount: 'Consumo devuelto (sin impuesto)', tax_amount: 'Impuesto devuelto', reason: 'Motivo', returned_at: 'Fecha de devolución (hora de este dispositivo)',
    save: 'Registrar devolución realizada', retry: 'Reintentar el mismo registro', cancel: 'Cancelar',
    invalid: 'Revisa los campos: cantidad entera disponible, importes no negativos con hasta dos decimales, motivo de hasta 1000 caracteres y fecha válida no futura.',
    invalidOrder: 'Introduce un ID de orden entero positivo.', saved: 'Devolución registrada',
    uncertain: 'No se pudo confirmar el resultado. Reintenta el mismo registro: se conservarán sus datos y clave para evitar duplicados.',
    reports: 'Consultar reporte de órdenes', products: 'Consultar reporte de productos', loading: 'Consultando partidas…',
  },
  en: {
    title: 'Line item returns', subtitle: 'Record refunds already completed for paid, closed POS and online sales.',
    hint: 'This record does not send money, request Stripe refunds or restock inventory. The backend validates available consumption and tax after discounts and point redemptions.',
    order: 'Order', load: 'Load line items', item: 'Menu item', sold: 'Sold', returned: 'Returned', available: 'Available', price: 'Sale unit price', choose: 'Select',
    empty: 'No line items are available for return.', quantity: 'Return quantity', amount: 'Consumption refunded (excluding tax)', tax_amount: 'Tax refunded', reason: 'Reason', returned_at: 'Return date (this device’s local time)',
    save: 'Record completed refund', retry: 'Retry the same record', cancel: 'Cancel',
    invalid: 'Check the fields: available whole quantity, nonnegative amounts with up to two decimals, a reason of up to 1000 characters and a valid date that is not in the future.',
    invalidOrder: 'Enter a positive whole order ID.', saved: 'Return recorded',
    uncertain: 'The result could not be confirmed. Retry the same record: its data and key will be preserved to prevent duplicates.',
    reports: 'View orders report', products: 'View products report', loading: 'Loading line items…',
  },
};
