import type { PaymentProvider } from './types';

/**
 * Simulated payments for demo mode. No money moves. The server confirms the
 * payment itself (via confirm_payment with the service role) and every record
 * is flagged is_demo so the UI labels it "Demo".
 */
export const demoProvider: PaymentProvider = {
  key: 'demo',
  label: 'Demo payment (simulated)',
  isDemo: true,
  configured: () => true,
  async start({ paymentId }) {
    return { kind: 'confirmed', providerRef: `demo_${paymentId}` };
  },
  async verifyWebhook() {
    return null; // demo payments never arrive via webhook
  },
};
