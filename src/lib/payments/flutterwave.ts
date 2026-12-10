import 'server-only';
import crypto from 'node:crypto';
import { serverEnv } from '@/lib/env';
import type { PaymentProvider } from './types';

// Flutterwave adapter (cards, bank, mobile money across Africa). Enable ONLY after
// Flutterwave approves the business category for your licensed jurisdiction.
const API = 'https://api.flutterwave.com/v3';

async function fw(path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${serverEnv().flutterwave.secret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const json = await res.json();
  if (!res.ok || json.status !== 'success') throw new Error(json?.message ?? `Flutterwave error ${res.status}`);
  return json.data;
}

export const flutterwaveProvider: PaymentProvider = {
  key: 'flutterwave',
  label: 'Local cards, bank & mobile money',
  isDemo: false,
  configured: () => Boolean(serverEnv().flutterwave.secret && serverEnv().flutterwave.webhookHash),
  async start(input) {
    const data = await fw('/payments', {
      tx_ref: input.paymentId,
      amount: input.amount,
      currency: input.currency,
      redirect_url: input.successUrl,
      customer: { email: input.customerEmail ?? 'customer@winnet.com' },
      customizations: { title: 'Winnet', description: input.description.slice(0, 150) },
      meta: { payment_id: input.paymentId },
    });
    return { kind: 'redirect', url: data.link, providerRef: input.paymentId };
  },
  async verifyWebhook(req, rawBody) {
    const hash = req.headers.get('verif-hash') ?? '';
    const expected = serverEnv().flutterwave.webhookHash;
    if (!hash || hash.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(expected))) return null;
    const event = JSON.parse(rawBody);
    const txId = event?.data?.id;
    if (!txId) return null;
    const tx = await fw(`/transactions/${encodeURIComponent(String(txId))}/verify`);
    return {
      eventId: `fw_${tx.id}_${tx.status}`,
      paymentId: tx.tx_ref,
      status: tx.status === 'successful' ? 'succeeded' : 'failed',
      amount: Number(tx.amount),
      currency: String(tx.currency).toUpperCase(),
      providerRef: String(tx.id),
      type: event.event ?? 'charge.completed',
      raw: event,
    };
  },
};
