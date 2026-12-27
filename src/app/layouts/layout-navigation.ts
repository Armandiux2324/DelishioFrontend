import { NavigationItem } from '../shared/navigation/navigation.component';

export const superAdminNavigation: NavigationItem[] = [
  { label: { es: 'Restaurantes', en: 'Restaurants' }, icon: 'building-2', route: '/super-admin' },
];

export const adminNavigation: NavigationItem[] = [
  { label: { es: 'Dashboard', en: 'Dashboard' }, icon: 'layout-dashboard', route: '/admin' },
  {
    label: { es: 'Menú e impuestos', en: 'Menu and taxes' },
    icon: 'utensils',
    route: '/admin/menu',
    exact: false,
  },
  {
    label: { es: 'Inventario y merma', en: 'Inventory and waste' },
    icon: 'package',
    route: '/admin/inventory',
    exact: false,
  },
  { label: { es: 'Promociones', en: 'Promotions' }, icon: 'tag', route: '/admin/promotions' },
  { label: { es: 'Devoluciones', en: 'Returns' }, icon: 'receipt-text', route: '/admin/returns' },
  {
    label: { es: 'Caja y movimientos', en: 'Cash and movements' },
    icon: 'receipt-text',
    route: '/admin/cash',
    exact: false,
  },
  {
    label: { es: 'Ventas externas', en: 'External sales' },
    icon: 'receipt-text',
    route: '/admin/external-sales',
  },
  {
    label: { es: 'Personal y nómina', en: 'Staff and payroll' },
    icon: 'chef-hat',
    route: '/admin/employees',
  },
  {
    label: { es: 'Turnos de trabajo', en: 'Work shifts' },
    icon: 'clock-3',
    route: '/admin/shifts',
  },
  { label: { es: 'Clientes', en: 'Customers' }, icon: 'users', route: '/admin/customers' },
  {
    label: { es: 'Asistente de reportes', en: 'Reports assistant' },
    icon: 'chart-no-axes-combined',
    route: '/admin/reports',
    exact: false,
  },
  { label: { es: 'Configuración', en: 'Settings' }, icon: 'settings', route: '/admin/settings' },
];

export const waiterNavigation: NavigationItem[] = [
  {
    label: { es: 'Punto de venta', en: 'Point of sale' },
    icon: 'utensils',
    route: '/mesero/orders',
  },
  { label: { es: 'Precuenta', en: 'Pre-bill' }, icon: 'receipt-text', route: '/mesero' },
  { label: { es: 'Caja', en: 'Cash register' }, icon: 'receipt-text', route: '/mesero/cash' },
  {
    label: { es: 'Ventas externas', en: 'External sales' },
    icon: 'receipt-text',
    route: '/mesero/external-sales',
  },
  {
    label: { es: 'Turnos de trabajo', en: 'Work shifts' },
    icon: 'clock-3',
    route: '/mesero/shifts',
  },
];

export const chefNavigation: NavigationItem[] = [
  {
    label: { es: 'Cola de preparación', en: 'Preparation queue' },
    icon: 'chef-hat',
    route: '/chef',
  },
  { label: { es: 'Turnos de trabajo', en: 'Work shifts' }, icon: 'clock-3', route: '/chef/shifts' },
];

export const customerNavigation: NavigationItem[] = [
  { label: { es: 'Restaurantes', en: 'Restaurants' }, icon: 'building-2', route: '/cliente' },
  {
    label: { es: 'Pedidos', en: 'Orders' },
    icon: 'receipt-text',
    route: '/cliente/orders',
    exact: false,
  },
  { label: { es: 'Puntos', en: 'Points' }, icon: 'gift', route: '/cliente/points' },
  { label: { es: 'Perfil', en: 'Profile' }, icon: 'user-round', route: '/profile' },
];
