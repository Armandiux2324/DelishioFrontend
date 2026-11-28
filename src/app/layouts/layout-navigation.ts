import { NavigationItem } from '../shared/navigation/navigation.component';

export const superAdminNavigation: NavigationItem[] = [
  { label: { es: 'Restaurantes', en: 'Restaurants' }, icon: 'building-2', route: '/super-admin' },
];

export const adminNavigation: NavigationItem[] = [
  {label:{es:'Devoluciones',en:'Returns'},icon:'receipt-text',route:'/admin/returns'},
  {label:{es:'Ventas externas',en:'External sales'},icon:'receipt-text',route:'/admin/external-sales'},
  { label: { es: 'Dashboard', en: 'Dashboard' }, icon: 'layout-dashboard', route: '/admin' },
  { label: { es: 'Turnos', en: 'Shifts' }, icon: 'clock-3', route: '/admin/shifts' },
  { label: { es: 'Caja', en: 'Cash register' }, icon: 'receipt-text', route: '/admin/cash', exact: false },
  { label: { es: 'Menú', en: 'Menu' }, icon: 'utensils', route: '/admin/menu' },
  { label: { es: 'Catálogo', en: 'Catalog' }, icon: 'percent', route: '/admin/catalog', exact: false },
  { label: { es: 'Inventario', en: 'Inventory' }, icon: 'package', route: '/admin/inventory', exact: false },
  { label: { es: 'Empleados', en: 'Employees' }, icon: 'chef-hat', route: '/admin/employees' },
  { label: { es: 'Clientes', en: 'Customers' }, icon: 'users', route: '/admin/customers' },
  { label: { es: 'Promociones', en: 'Promotions' }, icon: 'tag', route: '/admin/promotions' },
  { label: { es: 'Reportes', en: 'Reports' }, icon: 'chart-no-axes-combined', route:'/admin/reports',exact:false },
  { label: { es: 'Configuración', en: 'Settings' }, icon: 'settings', route: '/admin/settings' },
];

export const customerNavigation: NavigationItem[] = [
  { label: { es: 'Restaurantes', en: 'Restaurants' }, icon: 'building-2', route: '/cliente' },
  { label: { es: 'Pedidos', en: 'Orders' }, icon: 'receipt-text', route:'/cliente/orders',exact:false },
  { label: { es: 'Puntos', en: 'Points' }, icon: 'gift', route:'/cliente/points' },
];
