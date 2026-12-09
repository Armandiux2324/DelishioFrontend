import {
  CustomerMenuItem,
  CustomerOrder,
  CustomerRestaurant,
} from '../../services/customer.models';
export const restaurant: CustomerRestaurant = {
  id: 2,
  name: 'Bistro',
  description: 'Fresh food',
  address: 'Main street',
  phone: '5551234567',
  logo_url: null,
  schedule: '09:00–22:00',
  currency: 'USD',
  loyalty_enabled: true,
  loyalty_factor: '1.00',
  loyalty_redeem_value: '1.00',
  dual_pricing_enabled: true,
  dual_pricing_percentage: '3.00',
};
export const menuItem: CustomerMenuItem = {
  id: 5,
  category_id: 3,
  name: 'Salmon',
  sale_price: '10.00',
  description: 'Grilled',
  image_url: null,
  legal_age_required: false,
  category: { id: 3, name: 'Mains', super_category_id: 1 },
  tax_percentage: '10.00',
};
export const customerOrder: CustomerOrder = {
  id: 7,
  restaurant_id: 2,
  source: 'customer_app',
  service_type: 'takeout',
  status: 'open',
  subtotal: '10.00',
  tax_total: '1.00',
  discount_total: '0.00',
  surcharge_total: '0.33',
  loyalty_redeemed_amount: '0.00',
  total: '11.33',
  currency: 'USD',
  created_at: '2026-11-14T12:00:00Z',
  sent_at: null,
  closed_at: null,
  preparation_status: 'pending',
  items: [
    {
      id: 9,
      menu_item_id: 5,
      name: 'Salmon',
      quantity: 1,
      unit_price: '10.00',
      modifiers: null,
      kitchen_notes: null,
      status: 'pending',
      cancelled: false,
    },
  ],
  advance_payment: {
    status: 'pending',
    authorized_at: null,
    captured_at: null,
    currency: 'USD',
    refund_attempts: 0,
    refunded_at: null,
  },
};
export const response = (data: unknown) => ({ data }) as never;
export const page = (data: unknown[]) =>
  response({ data, meta: { current_page: 1, last_page: 1, total: data.length } });
