import { TourStep } from './guided-tour.component';
interface SectionDefinition {
  root: string;
  steps: readonly (readonly [string, string, string, string, string])[];
}
const sections: Record<string, SectionDefinition> = {
  assistant: {
    root: 'app-report-assistant',
    steps: [
      [
        '.assistant-heading',
        'Consultar tu restaurante',
        'Ask about your restaurant',
        'Pregunta por datos del restaurante o cómo usar Delishio. Indica periodo, filtros y agrupaciones; si falta información, el asistente pedirá aclaraciones.',
        'Ask about restaurant data or how to use Delishio. Include dates, filters and groups; the assistant asks for clarification when needed.',
      ],
      [
        '.assistant-composer',
        'Conversar y comparar',
        'Converse and compare',
        'Escribe una pregunta y envíala. Puedes continuar con compáralo con el mes anterior o muéstralo como tabla. Puedes cancelar una respuesta mientras se prepara.',
        'Write and send a question. Follow up with compare with last month or show a table. You can cancel a response while it is being prepared.',
      ],
      [
        '.assistant-chat',
        'Revisar los resultados',
        'Review results',
        'Consulta fechas, moneda, bases de cálculo y límites. Cambia la visualización o exporta la tabla a CSV. Las conversaciones se guardan por usuario y restaurante.',
        'Review dates, currency, calculation bases and limits. Change the visualization or export the table to CSV. Conversations are saved per user and restaurant.',
      ],
    ],
  },
  restaurants: {
    root: 'app-restaurants',
    steps: [
      [
        '.rs-header',
        'Administrar restaurantes',
        'Manage restaurants',
        'Da de alta restaurantes y consulta su estado desde este directorio.',
        'Create restaurants and review their status in this directory.',
      ],
      [
        '.rs-controls',
        'Buscar y filtrar',
        'Search and filter',
        'Usa la búsqueda y los filtros para localizar un restaurante antes de editarlo.',
        'Use search and filters to find a restaurant before editing it.',
      ],
      [
        '.rs-card',
        'Datos y plataformas',
        'Details and platforms',
        'Abre crear o editar para revisar los datos del restaurante, su administrador y los enlaces opcionales de plataformas externas. Confirma los cambios al guardar.',
        'Open create or edit to review restaurant details, its administrator and optional external platform links. Save to confirm changes.',
      ],
    ],
  },
  catalog: {
    root: 'app-catalog',
    steps: [
      [
        '.catalog-create',
        'Organizar el catálogo',
        'Organize the catalog',
        'Las supercategorías agrupan categorías; las categorías organizan los productos. Las clases fiscales se asignan según los impuestos del menú.',
        'Supercategories group categories; categories organize products. Tax classes are assigned according to menu taxes.',
      ],
      [
        '.inline-create-row',
        'Agregar un registro',
        'Add a record',
        'Completa los campos de esta sección y confirma la creación. Revisa las relaciones seleccionadas antes de guardar.',
        'Complete this section and confirm creation. Check selected relationships before saving.',
      ],
      [
        '.table-scroll',
        'Revisar y editar',
        'Review and edit',
        'Consulta los registros y usa las acciones disponibles para editar o eliminar. No elimines relaciones que todavía necesite tu menú.',
        'Review records and use available edit or delete actions. Keep relationships your menu still needs.',
      ],
    ],
  },
  menu: {
    root: 'app-menu-items',
    steps: [
      [
        '.product-editor',
        'Crear un producto',
        'Create a product',
        'Captura nombre, precio y categoría; completa ingredientes, estación de preparación y restricciones que correspondan.',
        'Enter a name, price and category; complete ingredients, preparation station and applicable restrictions.',
      ],
      [
        '.workflow-table-top',
        'Consultar el menú',
        'Browse the menu',
        'Localiza los productos con los controles del listado. Revisa disponibilidad y datos antes de modificarlos.',
        'Find products using the list controls. Review availability and details before changing them.',
      ],
      [
        '.product-list',
        'Editar e impuestos',
        'Edit and taxes',
        'Abre las acciones del producto para actualizar sus datos. Las categorías y clases fiscales se gestionan en las pestañas de Menú e impuestos.',
        'Open product actions to update details. Manage categories and tax classes in the Menu and taxes tabs.',
      ],
    ],
  },
  inventory: {
    root: 'app-inventory',
    steps: [
      [
        '.i-header',
        'Controlar existencias',
        'Track stock',
        'Consulta los artículos de inventario y los indicadores de existencias de tu restaurante.',
        'Review inventory items and restaurant stock indicators.',
      ],
      [
        '.i-table-wrap',
        'Movimientos y ajustes',
        'Movements and adjustments',
        'Usa las acciones de cada artículo para consultar o registrar los movimientos permitidos. Revisa cantidad y unidad antes de confirmar.',
        'Use item actions to review or record permitted movements. Check quantity and unit before confirming.',
      ],
      [
        '.i-tabs',
        'Separar la merma',
        'Separate waste',
        'En Merma se registran pérdidas de inventario; no son entradas de mercancía. Consulta esa pestaña para revisar sus motivos y cantidades.',
        'Record inventory losses in Waste; these are not stock receipts. Use that tab to review reasons and quantities.',
      ],
    ],
  },
  losses: {
    root: 'app-inventory',
    steps: [
      [
        '.i-tabs',
        'Registrar merma',
        'Record waste',
        'Esta vista reúne las pérdidas de inventario del restaurante. Puedes volver a Inventario desde estas pestañas.',
        'This view contains restaurant inventory losses. Return to Inventory using these tabs.',
      ],
      [
        '.i-header__actions',
        'Capturar una pérdida',
        'Enter a loss',
        'Selecciona el artículo, la cantidad y el motivo en el formulario de registro. Verifica los datos porque afectan las existencias.',
        'Select the item, quantity and reason in the registration form. Check details because they affect stock.',
      ],
      [
        '.i-table-wrap',
        'Revisar el historial',
        'Review history',
        'Consulta los registros y sus acciones disponibles para revisar las pérdidas capturadas.',
        'Review records and available actions to inspect recorded losses.',
      ],
    ],
  },
  promotions: {
    root: 'app-promotions',
    steps: [
      [
        '.p-header',
        'Gestionar promociones',
        'Manage promotions',
        'Crea promociones para los productos del restaurante y revisa las que ya están registradas.',
        'Create restaurant product promotions and review existing ones.',
      ],
      [
        '.p-header__actions',
        'Definir condiciones',
        'Set conditions',
        'En Agregar promoción elige los productos y completa el beneficio, fechas y horas de vigencia. Usa los botones de calendario y reloj.',
        'In Add promotion choose products and complete the benefit, validity dates and times. Use calendar and clock buttons.',
      ],
      [
        '.p-page',
        'Mantener la vigencia',
        'Maintain validity',
        'Revisa fechas y estado antes de guardar o editar. Las promociones aplicables dependen de sus condiciones; el tutorial no activa descuentos.',
        'Review dates and status before saving or editing. Applicable promotions depend on their conditions; this tour does not apply discounts.',
      ],
    ],
  },
  returns: {
    root: 'app-returns',
    steps: [
      [
        '.page-header',
        'Consultar devoluciones',
        'Review returns',
        'Consulta el historial y comienza el registro de una devolución cuando corresponda.',
        'Review history and begin recording a return when appropriate.',
      ],
      [
        '.registration',
        'Buscar la orden original',
        'Find the original order',
        'Al registrar, introduce el número de la orden del comprobante, no el número de devolución. Selecciona las partidas y cantidades admitidas.',
        'When registering, enter the original receipt order number, not a return number. Select eligible items and quantities.',
      ],
      [
        '.history',
        'Confirmar y comprobar',
        'Confirm and check',
        'Revisa el motivo y los importes antes de confirmar; después consulta el detalle en el historial. Esta guía no registra devoluciones.',
        'Review the reason and amounts before confirming, then check history details. This guide does not record returns.',
      ],
    ],
  },
  cash: {
    root: 'app-cash-movements',
    steps: [
      [
        '.cash-heading',
        'Administrar la caja',
        'Manage the cash register',
        'Revisa si la caja está abierta y consulta el historial de aperturas y cierres.',
        'Check whether the register is open and review opening and closing history.',
      ],
      [
        '.cash-table',
        'Abrir o cerrar',
        'Open or close',
        'Registra el fondo inicial al abrir. Al cerrar, indica el efectivo contado y revisa los pendientes y la diferencia; no confíes solo en el saldo esperado.',
        'Record the opening float. When closing, enter counted cash and review pending orders and the difference; do not rely only on expected cash.',
      ],
      [
        '.cash-heading',
        'Separar los movimientos',
        'Separate cash movements',
        'El cobro se registra desde la cuenta de la orden. Las entradas y salidas manuales no sustituyen el registro de una venta.',
        'Record payment from the order bill. Manual cash in and out movements do not replace a sale record.',
      ],
    ],
  },
  movements: {
    root: 'app-cash-movements',
    steps: [
      [
        '.workflow-tabs',
        'Movimientos de efectivo',
        'Cash movements',
        'Esta pestaña registra entradas y salidas de caja; revisa la caja a la que pertenece cada movimiento.',
        'This tab records cash in and out; check the register for each movement.',
      ],
      [
        '.cash-heading',
        'Capturar el movimiento',
        'Enter a movement',
        'En Registrar selecciona caja, tipo e importe. Para salidas indica el motivo; si es nómina, completa empleado y periodo.',
        'In Register select the register, type and amount. For outflows choose a reason; for payroll complete employee and period.',
      ],
      [
        '.cash-table',
        'Revisar antes de confirmar',
        'Review before confirming',
        'Abre el detalle para comprobar fecha, responsable, motivo e importe. Revisa estos datos antes de guardar otro movimiento.',
        'Open details to check date, responsible employee, reason and amount. Check these details before recording another movement.',
      ],
    ],
  },
  'cash-prebills': {
    root: 'app-cash-movements',
    steps: [
      [
        '.workflow-tabs',
        'Precuentas abiertas',
        'Open pre-bills',
        'Aquí aparecen las órdenes confirmadas pendientes de cierre. La precuenta es informativa y no acredita un pago.',
        'Confirmed orders awaiting closure appear here. A pre-bill is informational and does not prove payment.',
      ],
      [
        '.cash-table',
        'Elegir una orden',
        'Choose an order',
        'Consulta productos y totales y abre el detalle de la orden que deseas revisar.',
        'Review products and totals and open the order you want to inspect.',
      ],
      [
        '.cash-table',
        'Imprimir la precuenta',
        'Print the pre-bill',
        'Al abrir el detalle aparecen Volver e Imprimir precuenta. Verifica la orden y usa la impresión del navegador; imprimir no cobra la cuenta.',
        'Opening details shows Back and Print pre-bill. Check the order and use browser printing; printing does not collect payment.',
      ],
    ],
  },
  'external-sales': {
    root: 'app-external-sales',
    steps: [
      [
        'app-page-heading',
        'Ventas de plataformas externas',
        'External platform sales',
        'Registra aquí las ventas realizadas en plataformas externas para incorporarlas a los controles del restaurante.',
        'Record external platform sales here to include them in restaurant records.',
      ],
      [
        'app-page-heading',
        'Capturar la venta',
        'Enter a sale',
        'En Registrar venta selecciona la plataforma, fecha y hora, y completa los importes y datos solicitados. Comprueba la comisión y el neto.',
        'In Register sale choose platform, date and time, and complete requested amounts and details. Check commission and net amount.',
      ],
      [
        'app-panel',
        'Consultar y corregir',
        'Review and correct',
        'Abre Ver venta para revisar el detalle y usa editar o eliminar solo cuando corresponda. Abrir un enlace de delivery no registra automáticamente una venta aquí.',
        'Open View sale to review details and edit or delete only when appropriate. Opening a delivery link does not automatically record a sale here.',
      ],
    ],
  },
  employees: {
    root: 'app-employees',
    steps: [
      [
        '.e-header',
        'Personal del restaurante',
        'Restaurant staff',
        'Administra las cuentas del personal y revisa los empleados registrados.',
        'Manage staff accounts and review registered employees.',
      ],
      [
        '.e-form-card',
        'Crear o editar un empleado',
        'Create or edit an employee',
        'Completa sus datos, rol y credenciales. Revisa los campos específicos del puesto y evita compartir contraseñas o PIN.',
        'Complete details, role and credentials. Review role-specific fields and avoid sharing passwords or PINs.',
      ],
      [
        '.e-page',
        'Revisar permisos y nómina',
        'Review permissions and payroll',
        'Los permisos dependen del rol. Los turnos se consultan en Turnos de trabajo y los pagos de nómina se registran como movimientos de caja cuando corresponda.',
        'Permissions depend on role. Review shifts in Work shifts and record payroll payments as cash movements when appropriate.',
      ],
    ],
  },
  shifts: {
    root: 'app-work-shifts',
    steps: [
      [
        '.shift-heading',
        'Turnos de trabajo',
        'Work shifts',
        'Consulta tu turno actual y el historial disponible para tu rol.',
        'Review your current shift and the history available to your role.',
      ],
      [
        '#personal-shift-title',
        'Entrada y salida',
        'Clock in and out',
        'Registra el inicio y fin de tu turno con los controles disponibles. Comprueba el estado antes de volver a registrar una acción.',
        'Use available controls to start and end your shift. Check its status before recording another action.',
      ],
      [
        '.shift-history',
        'Consultar asistencia',
        'Review attendance',
        'Revisa fechas y duración en el historial. El administrador también puede consultar la asistencia y filtrar empleados.',
        'Review dates and duration in history. The administrator can also inspect attendance and filter employees.',
      ],
    ],
  },
  customers: {
    root: 'app-admin-customers',
    steps: [
      [
        '.c-header',
        'Clientes del restaurante',
        'Restaurant customers',
        'Consulta los clientes vinculados y los datos disponibles de su participación en el restaurante.',
        'Review linked customers and available details of their restaurant participation.',
      ],
      [
        '.c-card',
        'Consultar el detalle',
        'View details',
        'Selecciona un cliente en el listado para revisar su perfil y la información de puntos disponible.',
        'Select a customer in the list to review their profile and available points information.',
      ],
      [
        '.c-card',
        'Puntos por restaurante',
        'Restaurant-specific points',
        'El saldo y la equivalencia dependen de la configuración del restaurante. La vinculación de una cuenta a una orden se realiza con el QR del cliente en el punto de venta.',
        'Balance and redemption value depend on restaurant settings. Link a customer to an order using their QR in the point of sale.',
      ],
    ],
  },
  settings: {
    root: 'app-restaurant-settings',
    steps: [
      [
        '.s-tabs',
        'Configurar el restaurante',
        'Configure the restaurant',
        'Elige una sección para revisar datos generales, horario, reglas y servicios disponibles.',
        'Choose a section to review general details, opening hours, rules and available services.',
      ],
      [
        '.s-root',
        'Datos y delivery',
        'Details and delivery',
        'En las secciones correspondientes puedes actualizar el logo, horario y enlaces opcionales de plataformas externas. Solo los enlaces configurados se ofrecen al cliente.',
        'In the corresponding sections update the logo, hours and optional external platform links. Only configured links are offered to customers.',
      ],
      [
        '.s-footer',
        'Revisar y guardar',
        'Review and save',
        'Guarda los cambios y confirma el resultado. Las reglas de puntos, impuestos y cobro afectan la operación; Stripe requiere completar su conexión desde su sección.',
        'Save changes and check the result. Points, tax and payment rules affect operations; complete Stripe connection in its section.',
      ],
    ],
  },
  pos: {
    root: 'app-waiter-orders',
    steps: [
      [
        '.pos-heading',
        'Crear o abrir una orden',
        'Create or open an order',
        'Inicia una orden o consulta las existentes. Selecciona la modalidad y la mesa cuando corresponda.',
        'Start an order or review existing ones. Select the service type and table when applicable.',
      ],
      [
        '.pos-menu',
        'Agregar productos',
        'Add products',
        'Busca productos en el menú y ajusta cantidades e indicaciones en el ticket. Verifica el consumo antes de confirmar y enviar a preparación.',
        'Find menu products and adjust quantities and instructions in the ticket. Review the order before confirming and sending it to preparation.',
      ],
      [
        '.ticket-panel',
        'Vincular, cobrar e imprimir',
        'Link, collect payment and print',
        'Desde la cuenta puedes vincular el QR del cliente, revisar ajustes autorizados y cobrar una orden confirmada. Revisa la propuesta antes de cerrar; el comprobante se imprime cuando hay pagos registrados.',
        'From the bill link the customer QR, review authorized adjustments and collect payment for a confirmed order. Review the proposal before closing; print the receipt after payments are recorded.',
      ],
    ],
  },
  prebill: {
    root: 'app-prebill',
    steps: [
      [
        '.section-header',
        'Consultar órdenes confirmadas',
        'Review confirmed orders',
        'Selecciona una orden confirmada para generar su precuenta con los datos del servidor.',
        'Select a confirmed order to generate its pre-bill using server data.',
      ],
      [
        '.orders',
        'Revisar el consumo',
        'Review the order',
        'Al generar la precuenta verás productos, cantidades, precios y totales. Si no hay órdenes, confirma primero una desde el punto de venta.',
        'The generated pre-bill shows products, quantities, prices and totals. If there are no orders, first confirm one in the point of sale.',
      ],
      [
        '.layout',
        'Imprimir sin cobrar',
        'Print without collecting payment',
        'Usa Imprimir precuenta en el detalle. Este documento no acredita el pago; vuelve a la cuenta de la orden para registrar el cobro.',
        'Use Print pre-bill in details. This document does not prove payment; return to the order bill to record payment.',
      ],
    ],
  },
  queue: {
    root: 'app-chef-queue',
    steps: [
      [
        '.kitchen-header',
        'Tu cola de preparación',
        'Your preparation queue',
        'Revisa la estación asignada y los controles de actualización. El modo TV es de consulta.',
        'Check the assigned station and refresh controls. TV mode is read-only.',
      ],
      [
        '.kitchen-summary',
        'Filtrar estados',
        'Filter statuses',
        'Sin un filtro específico se muestran todos los estados. Pulsa un estado para filtrarlo y vuelve a pulsarlo para regresar a la vista general.',
        'Without a specific filter all statuses are shown. Select a status to filter it and select it again to return to the overview.',
      ],
      [
        '.kitchen-view',
        'Preparar y marcar listo',
        'Prepare and mark ready',
        'Lee productos e indicaciones en los tickets. Comenzar pasa la partida a preparación y la siguiente acción la marca lista. El tutorial no cambia estados.',
        'Read ticket products and instructions. Start moves an item into preparation and the next action marks it ready. This tour does not change statuses.',
      ],
    ],
  },
  discovery: {
    root: 'app-customer-catalog',
    steps: [
      [
        '.discovery-hero',
        'Descubrir restaurantes',
        'Discover restaurants',
        'Explora los restaurantes registrados y abre uno para consultar su menú y servicios.',
        'Explore registered restaurants and open one to review its menu and services.',
      ],
      [
        '.discovery-filters',
        'Buscar y filtrar',
        'Search and filter',
        'Busca por nombre y alterna entre todos los restaurantes y tus afiliados. Usa los demás filtros disponibles para afinar el listado.',
        'Search by name and switch between all restaurants and your memberships. Use other available filters to refine the list.',
      ],
      [
        '.restaurant-cards',
        'Elegir tu restaurante',
        'Choose a restaurant',
        'Abre una tarjeta para consultar productos, promociones y las opciones de pedido disponibles en ese restaurante.',
        'Open a card to see products, promotions and the ordering options available at that restaurant.',
      ],
    ],
  },
  restaurant: {
    root: 'app-customer-catalog',
    steps: [
      [
        '.restaurant-detail-cover',
        'Conocer el restaurante',
        'Discover the restaurant',
        'Revisa la información del restaurante y las opciones de afiliación disponibles.',
        'Review restaurant information and available membership options.',
      ],
      [
        '.shop',
        'Armar un pedido',
        'Build an order',
        'Busca productos, filtra por categoría y agrega artículos al carrito. Revisa cantidades e indicaciones antes de continuar con tu pedido para recoger.',
        'Search products, filter categories and add items to your cart. Review quantities and instructions before continuing with a pickup order.',
      ],
      [
        '.shop',
        'Pedidos a domicilio',
        'Delivery orders',
        'Si el restaurante configuró plataformas externas, puedes elegir una para pedir a domicilio. El pedido y su pago se realizan en esa plataforma, fuera de Delishio.',
        'If the restaurant configured external platforms, choose one for delivery. Ordering and payment take place on that platform, outside Delishio.',
      ],
    ],
  },
  'customer-orders': {
    root: 'app-customer-orders',
    steps: [
      [
        'app-page-heading',
        'Tus pedidos',
        'Your orders',
        'Consulta los pedidos de tu cuenta. Cada tarjeta muestra el restaurante y el estado del pedido.',
        'Review orders belonging to your account. Each card shows the restaurant and order status.',
      ],
      [
        '.order-filters',
        'Filtrar el historial',
        'Filter history',
        'Filtra por restaurante, fechas, estado y modalidad para encontrar un pedido. Aplica los filtros para actualizar el resultado.',
        'Filter by restaurant, dates, status and service type to find an order. Apply filters to update the result.',
      ],
      [
        '.order-cards',
        'Abrir un pedido',
        'Open an order',
        'Entra al detalle para revisar productos, seguimiento e información de pago. Los pedidos realizados en plataformas externas se consultan en esas plataformas.',
        'Open details to review products, tracking and payment information. Review external platform orders on those platforms.',
      ],
    ],
  },
  'customer-order': {
    root: 'app-customer-orders',
    steps: [
      [
        '.order-cover',
        'Detalle del pedido',
        'Order details',
        'Confirma el restaurante, la modalidad y el estado de esta orden.',
        'Check the restaurant, service type and status for this order.',
      ],
      [
        '.order-tracking',
        'Seguir la preparación',
        'Track preparation',
        'Consulta el avance y las indicaciones de la orden. Las acciones disponibles dependen de su estado.',
        'Review progress and order instructions. Available actions depend on order status.',
      ],
      [
        '.order-payment-summary',
        'Productos y pago',
        'Products and payment',
        'Revisa el desglose y utiliza las opciones de pago disponibles si corresponde. Comprueba el resultado antes de intentar pagar otra vez.',
        'Review the breakdown and use available payment options when applicable. Check the result before attempting payment again.',
      ],
    ],
  },
  points: {
    root: 'app-customer-points',
    steps: [
      [
        '.qr-wallet',
        'Tu QR de cliente',
        'Your customer QR',
        'Muestra este QR al mesero para vincular tu cuenta a una orden. No es un comprobante de pago.',
        'Show this QR to the waiter to link your account to an order. It is not a payment receipt.',
      ],
      [
        '.points-programs',
        'Saldo por restaurante',
        'Balance per restaurant',
        'Consulta los puntos y su equivalencia monetaria por restaurante. Los saldos no se comparten entre restaurantes.',
        'Review points and their monetary value per restaurant. Balances are not shared between restaurants.',
      ],
      [
        '.points-how',
        'Acumular y canjear',
        'Earn and redeem',
        'La acumulación y el canje dependen de las reglas de cada restaurante. Revisa la información del programa antes de usar tus puntos.',
        'Earning and redemption depend on each restaurant rules. Review program information before using points.',
      ],
    ],
  },
  profile: {
    root: 'app-profile',
    steps: [
      [
        '#profile-name',
        'Tu información personal',
        'Your personal information',
        'Revisa y actualiza los campos editables de tu perfil. El correo se muestra como información de la cuenta.',
        'Review and update editable profile fields. Email is shown as account information.',
      ],
      [
        '#profile-locale',
        'Idioma y cambios',
        'Language and changes',
        'Elige tu idioma y guarda los cambios del perfil. Comprueba el mensaje de resultado antes de salir.',
        'Choose your language and save profile changes. Check the result message before leaving.',
      ],
      [
        '#security-title',
        'Seguridad de la cuenta',
        'Account security',
        'Revisa las opciones de seguridad disponibles para tu rol. Las modificaciones sensibles pueden pedir tu contraseña; no compartas códigos de verificación ni PIN.',
        'Review security options available to your role. Sensitive changes may require your password; do not share verification codes or PINs.',
      ],
    ],
  },
};
export function sectionTour(
  url: string,
  role: string | null,
  english: boolean,
): { id: string; steps: TourStep[] } | null {
  const path = url.split(/[?#]/)[0].replace(/\/$/, '') || '/';
  let id: string | undefined;
  if (path === '/profile' && role) id = 'profile';
  else if (role === 'super_admin' && path === '/super-admin') id = 'restaurants';
  else if (role === 'admin' && path.startsWith('/admin/')) {
    if (path === '/admin/reports') id = 'assistant';
    else if (/^\/admin\/menu\/(super-categories|categories|tax-classes)$/.test(path))
      id = 'catalog';
    else if (path === '/admin/menu/products') id = 'menu';
    else if (path === '/admin/menu/audit' || path.startsWith('/admin/reports/'))
      return reportTour(path, english);
    else
      id = (
        {
          '/admin/inventory/items': 'inventory',
          '/admin/inventory/losses': 'losses',
          '/admin/promotions': 'promotions',
          '/admin/returns': 'returns',
          '/admin/cash/registers': 'cash',
          '/admin/cash/movements': 'movements',
          '/admin/cash/prebills': 'cash-prebills',
          '/admin/external-sales': 'external-sales',
          '/admin/employees': 'employees',
          '/admin/shifts': 'shifts',
          '/admin/customers': 'customers',
          '/admin/settings': 'settings',
        } as Record<string, string>
      )[path];
  } else if (role === 'waiter')
    id = (
      {
        '/mesero': 'prebill',
        '/mesero/orders': 'pos',
        '/mesero/cash': 'cash',
        '/mesero/external-sales': 'external-sales',
        '/mesero/shifts': 'shifts',
      } as Record<string, string>
    )[path];
  else if (role === 'chef')
    id = ({ '/chef': 'queue', '/chef/shifts': 'shifts' } as Record<string, string>)[path];
  else if (role === 'customer') {
    if (/^\/cliente\/restaurants\/[^/]+$/.test(path)) id = 'restaurant';
    else if (/^\/cliente\/orders\/[^/]+$/.test(path)) id = 'customer-order';
    else
      id = (
        {
          '/cliente': 'discovery',
          '/cliente/orders': 'customer-orders',
          '/cliente/points': 'points',
        } as Record<string, string>
      )[path];
  }
  if (!id) return null;
  const definition = sections[id];
  return {
    id: id === 'catalog' ? 'catalog-' + path.split('/').pop() : id,
    steps: definition.steps.map(([selector, esTitle, enTitle, es, en]) => ({
      target: definition.root + ' ' + selector,
      title: english ? enTitle : esTitle,
      description: english ? en : es,
    })),
  };
}

const reportHelp: Record<string, readonly [string, string]> = {
  'payment-transactions': [
    'Filtra por tipo de pago y fechas para revisar transacciones, importes y ajustes.',
    'Filter by payment type and dates to review transactions, amounts and adjustments.',
  ],
  orders: [
    'Elige el tipo de órdenes y el rango de fechas para consultar el historial correspondiente.',
    'Choose order type and dates to review matching order history.',
  ],
  'tax-associations': [
    'Consulta las asociaciones fiscales y revisa cómo se relacionan los impuestos con el menú.',
    'Review tax associations and how taxes relate to the menu.',
  ],
  'sales-summary': [
    'Selecciona fechas y horas inicial y final para delimitar el resumen de ventas.',
    'Select starting and ending dates and times to define the sales summary.',
  ],
  products: [
    'Usa los filtros de producto y clasificación disponibles para analizar los productos vendidos.',
    'Use available product and category filters to analyze sold products.',
  ],
  courtesies: [
    'Filtra por fechas y empleado que aplicó la cortesía para revisar sus registros.',
    'Filter by dates and the employee who applied the courtesy to review records.',
  ],
  discounts: [
    'Consulta los descuentos registrados y usa los filtros disponibles para revisar su aplicación.',
    'Review recorded discounts and use available filters to inspect their application.',
  ],
  'profit-margins': [
    'Revisa los márgenes junto con la base de costos indicada en el reporte.',
    'Review margins together with the cost basis stated in the report.',
  ],
  'taxes-and-exemptions': [
    'Consulta los impuestos y las exenciones aplicadas con sus filtros disponibles.',
    'Review taxes and applied exemptions using available filters.',
  ],
  tips: [
    'Consulta propinas registradas en el periodo y filtra por empleado cuando corresponda.',
    'Review recorded tips for the period and filter by employee when applicable.',
  ],
  cancellations: [
    'Consulta las cancelaciones y revisa la nota sobre la fecha utilizada para incluir cada registro.',
    'Review cancellations and the note explaining which date includes a record.',
  ],
  'external-platform-sales': [
    'Compara ventas de plataformas externas, comisiones e importes netos disponibles.',
    'Compare external platform sales, commissions and available net amounts.',
  ],
  'employee-product-sales': [
    'Consulta productos vendidos por empleado y aplica los filtros disponibles.',
    'Review products sold by employee and apply available filters.',
  ],
  'work-shifts': [
    'Consulta los turnos y la duración registrada de los empleados en el periodo.',
    'Review employee shifts and recorded duration for the period.',
  ],
  payroll: [
    'Consulta la información de nómina y sus reglas de cálculo; generar el reporte no registra un pago.',
    'Review payroll information and calculation rules; generating the report does not record payment.',
  ],
  'sales-vs-labor': [
    'Compara los indicadores de ventas y trabajo registrados para el periodo.',
    'Compare recorded sales and labor indicators for the period.',
  ],
  'cash-closures': [
    'Revisa cierres, efectivo esperado, contado y diferencias según los filtros y notas del reporte.',
    'Review closures, expected and counted cash, and differences using report filters and notes.',
  ],
  'menu-audit': [
    'Filtra por empleado y elemento del menú para revisar cambios. Los selectores muestran nombres; revisa la nota sobre el alcance histórico.',
    'Filter by employee and menu item to inspect changes. Selectors display names; review the note about historical scope.',
  ],
  'inventory-value': [
    'Consulta las existencias y su valoración según las reglas indicadas en el reporte.',
    'Review stock and its valuation according to the rules stated in the report.',
  ],
  'inventory-losses': [
    'Revisa cantidades y motivos de merma con los filtros disponibles.',
    'Review waste quantities and reasons using available filters.',
  ],
};
function reportTour(path: string, english: boolean): { id: string; steps: TourStep[] } | null {
  const kind = path === '/admin/menu/audit' ? 'menu-audit' : path.split('/').pop()!;
  const help = reportHelp[kind];
  if (!help) return null;
  return {
    id: 'report-' + kind,
    steps: [
      {
        target: 'app-admin-reports .report-workspace',
        title: english ? 'This report' : 'Este reporte',
        description: help[english ? 1 : 0],
      },
      {
        target: 'app-admin-reports .report-filters',
        title: english ? 'Apply filters' : 'Aplicar filtros',
        description: english
          ? 'Complete the required dates and any relevant optional filters, then generate the report. Check validation messages; this action only reads data.'
          : 'Completa las fechas requeridas y los filtros opcionales que necesites; después genera el reporte. Revisa las validaciones: esta acción solo consulta datos.',
      },
      {
        target: 'app-admin-reports .report-workspace',
        title: english ? 'Review and export' : 'Revisar y exportar',
        description: english
          ? 'Review totals, tables and explanatory notes. After generating results, export XLSX using the available button. Empty results do not mean the query failed.'
          : 'Revisa totales, tablas y notas explicativas. Después de generar los resultados, puedes exportar XLSX con el botón disponible. Un resultado vacío no significa que la consulta haya fallado.',
      },
    ],
  };
}
