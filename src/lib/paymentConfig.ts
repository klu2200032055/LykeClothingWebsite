/**
 * Payment provider configuration.
 * Never simulate fake successful card payments in production.
 * Set VITE_STRIPE_PUBLISHABLE_KEY and connect a server-side Stripe PaymentIntent
 * endpoint (e.g., Supabase Edge Function) to complete live test-mode card charging.
 */
const stripeKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;

export const isStripeConfigured = Boolean(
  stripeKey &&
    (stripeKey.startsWith('pk_test_') || stripeKey.startsWith('pk_live_')) &&
    !stripeKey.includes('your_stripe_publishable_key')
);

export const paymentConfig = {
  provider: 'stripe' as const,
  mode: stripeKey?.startsWith('pk_live_') ? 'live' : 'test',
  publishableKeyPresent: isStripeConfigured,
  statusLabel: isStripeConfigured
    ? 'Stripe Test Mode Connected'
    : 'Payment Gateway Pending Configuration',
  description: isStripeConfigured
    ? 'Stripe publishable key detected. Connect a Supabase Edge Function for PaymentIntent creation to process real test transactions.'
    : 'No live payment key is configured yet. Orders submitted in this preview are recorded as Pending Payment Configuration — no card is charged and no payment is simulated.',
};
