export interface StartPaymentInput {
  paymentId: string;
  amount: number;
  currency: string;
  description: string;
  customerEmail: string | null;
  successUrl: string;
  cancelUrl: string;
}

export type StartPaymentResult =
  | { kind: 'redirect'; url: string; providerRef: string }
  | { kind: 'confirmed'; providerRef: string }      // only the demo provider confirms inline
  | { kind: 'manual'; providerRef: string };        // player pays outside, then submits a receipt for staff review

export interface VerifiedEvent {
  eventId: string;
  paymentId: string;
  status: 'succeeded' | 'failed';
  amount: number;
  currency: string;
  providerRef: string;
  type: string;
  raw: unknown;
}

export interface PaymentProvider {
  key: string;
  label: string;
  isDemo: boolean;
  /** True when credentials exist. A provider must ALSO be enabled + gaming_approved in the DB. */
  configured(): boolean;
  start(input: StartPaymentInput): Promise<StartPaymentResult>;
  /** Verify signature AND re-fetch the transaction from the provider. Return null to ignore. */
  verifyWebhook(req: Request, rawBody: string): Promise<VerifiedEvent | null>;
  refund?(providerRef: string, amount: number, currency: string): Promise<void>;
  /** Re-check a payment directly with the provider (used when the player returns from checkout). */
  verifyByReference?(paymentId: string): Promise<VerifiedEvent | null>;
  /** Manual methods: the player transfers money and uploads a receipt; finance approves. */
  isManual?: boolean;
}
