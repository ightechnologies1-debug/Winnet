import 'server-only';
import type { PaymentProvider } from './types';

/** Telebirr / CBE / bank transfers: the player pays outside Winnet, then uploads a receipt for review. */
export function manualProvider(key: string, label: string): PaymentProvider {
  return {
    key,
    label,
    isDemo: false,
    isManual: true,
    configured: () => true, // account details live in Admin → Payment providers
    async start(input) {
      return { kind: 'manual', providerRef: input.paymentId };
    },
    async verifyWebhook() {
      return null; // manual payments are approved by staff, never by webhook
    },
  };
}
