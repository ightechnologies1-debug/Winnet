import 'server-only';
import crypto from 'node:crypto';
import { env, serverEnv } from '@/lib/env';
import type { PaymentProvider, VerifiedEvent } from './types';

// Chapa (Ethiopia): Telebirr, CBE Birr, M-Pesa, Amole and cards in ETB.
// Enable ONLY after Chapa approves the business category for your licence.
const API = 'https://api.chapa.co/v1';

async function chapa(path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${serverEnv().chapa.secret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status !== 'success') throw new Error(typeof json?.message === 'string' ? json.message : `Chapa error ${res.status}`);
  return json.data;
}

function safeEqualHex(a: string, b: string) {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function verify(txRef: string): Promise<VerifiedEvent | null> {
  const tx = await chapa(`/transaction/verify/${encodeURIComponent(txRef)}`);
  if (!tx || tx.tx_ref !== txRef) return null;
  const status = String(tx.status).toLowerCase();
  if (status !== 'success' && status !== 'failed') return null; // still pending
  return {
    eventId: `chapa_${txRef}_${status}`,
    paymentId: txRef,
    status: status === 'success' ? 'succeeded' : 'failed',
    amount: Number(tx.amount),
    currency: String(tx.currency ?? 'ETB').toUpperCase(),
    providerRef: String(tx.reference ?? txRef),
    type: `chapa.${status}`,
    raw: tx,
  };
}

export const chapaProvider: PaymentProvider = {
  key: 'chapa',
  label: 'Chapa',
  isDemo: false,
  configured: () => Boolean(serverEnv().chapa.secret && serverEnv().chapa.webhookSecret),
  async start(input) {
    const data = await chapa('/transaction/initialize', {
      amount: input.amount.toFixed(2),
      currency: input.currency,
      email: input.customerEmail ?? undefined,
      tx_ref: input.paymentId,
      callback_url: `${env.siteUrl}/api/payments/webhook/chapa`,
      return_url: input.successUrl,
      customization: { title: 'Winnet', description: input.description.replace(/[^\w\s.-]/g, '').slice(0, 50) },
      meta: { payment_id: input.paymentId, hide_receipt: 'false' },
    });
    return { kind: 'redirect', url: data.checkout_url, providerRef: input.paymentId };
  },
  async verifyWebhook(req, rawBody) {
    const secret = serverEnv().chapa.webhookSecret;
    const bodySig = req.headers.get('x-chapa-signature') ?? '';
    const keySig = req.headers.get('chapa-signature') ?? '';
    const expectedBody = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const expectedKey = crypto.createHmac('sha256', secret).update(secret).digest('hex');
    if (!(bodySig && safeEqualHex(bodySig, expectedBody)) && !(keySig && safeEqualHex(keySig, expectedKey))) return null;
    let txRef = '';
    try { txRef = String(JSON.parse(rawBody)?.tx_ref ?? ''); } catch { return null; }
    if (!txRef) return null;
    // Never trust the webhook body: re-fetch the transaction from Chapa.
    return verify(txRef);
  },
  verifyByReference: (paymentId) => verify(paymentId),
};
