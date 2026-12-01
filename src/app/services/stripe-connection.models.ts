export interface StripeConnection {
  platform_configured: boolean;
  connected: boolean;
  account_id: string | null;
  ready: boolean;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  country: string | null;
  mode: 'test' | 'live';
  dashboard_url: string | null;
}
