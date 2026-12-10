import 'server-only';
import crypto from 'node:crypto';
import { serverEnv } from '@/lib/env';
import type { PaymentProvider } from './types';

// Stripe adapter using the REST API (no SDK). Enable ONLY after Stripe confirms
// in writing that your licensed lottery/competition business is supported.
const API = 'https://api.stripe.com/v1';
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'XOF', 'XAF', 'UGX', 'RWF']);
const toMinor = (amount: number, currency: string) => ZERO_DECIMAL.has(currency.toUpperCase()) ? Math.round(amount) : Math.round(amount * 100);
const fromMinor = (amount: number, currency: string) => ZERO_DECIMAL.has(currency.toUpperCase()) ? amount : amount / 100;

async function stripe(path: string, body?: URLSearchParams) {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${serverEnv().stripe.secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message ?? `Stripe error ${res.status}`);
  return json;
}

export function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

export const stripeProvider: PaymentProvider = {
  key: 'stripe',
  label: 'Card payments',
  isDemo: false,
  configured: () => Boolean(serverEnv().stripe.secret && serverEnv().stripe.webhookSecret),
  async start(input) {
    const body = new URLSearchParams({
      mode: 'payment',
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.paymentId,
      'metadata[payment_id]': input.paymentId,
      'payment_intent_data[metadata][payment_id]': input.paymentId,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': input.currency.toLowerCase(),
      'line_items[0][price_data][unit_amount]': String(toMinor(input.amount, input.currency)),
      'line_items[0][price_data][product_data][name]': input.description.slice(0, 200),
    });
    if (input.customerEmail) body.set('customer_email', input.customerEmail);
    const session = await stripe('/checkout/sessions', body);
    return { kind: 'redirect', url: session.url, providerRef: session.id };
  },
  async verifyWebhook(req, rawBody) {
    if (!verifyStripeSignature(rawBody, req.headers.get('stripe-signature'), serverEnv().stripe.webhookSecret)) return null;
    const event = JSON.parse(rawBody);
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired'].includes(event.type)) return null;
    // Re-fetch from Stripe: never trust the payload alone.
    const session = await stripe(`/checkout/sessions/${encodeURIComponent(event.data.object.id)}`);
    const paid = session.payment_status === 'paid';
    return {
      eventId: event.id,
      paymentId: session.metadata?.payment_id ?? session.client_reference_id,
      status: paid ? 'succeeded' : 'failed',
      amount: fromMinor(session.amount_total, session.currency),
      currency: String(session.currency).toUpperCase(),
      providerRef: session.id,
      type: event.type,
      raw: event,
    };
  },
  async refund(providerRef, amount, currency) {
    const session = await stripe(`/checkout/sessions/${encodeURIComponent(providerRef)}`);
    await stripe('/refunds', new URLSearchParams({ payment_intent: session.payment_intent, amount: String(toMinor(amount, currency)) }));
  },
};
