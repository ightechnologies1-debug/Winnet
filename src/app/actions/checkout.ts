'use server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getSettings } from '@/lib/data';
import { geoBlockReason } from '@/lib/geo';
import { rateLimit } from '@/lib/rate-limit';
import { friendlyError } from '@/lib/errors';
import { startPayment, type CheckoutRow } from '@/lib/payments/checkout';

const itemSchema = z.object({
  lotteryId: z.string().uuid(),
  numbers: z.array(z.number().int()).max(20).nullable(),
  quickPick: z.boolean(),
});

export type CheckoutState =
  | { ok: true; paymentId: string; status: string; redirect: string | null; isDemo: boolean }
  | { ok: false; error: string };

export async function checkoutAction(input: { items: unknown; provider: string; idempotencyKey: string }): Promise<CheckoutState> {
  const rl = await rateLimit('checkout', 10, 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many attempts. Please wait a moment.' };
  const items = z.array(itemSchema).min(1).max(100).safeParse(input.items);
  if (!items.success) return { ok: false, error: 'Your cart could not be read. Please refresh and try again.' };
  if (!/^[a-zA-Z0-9-]{16,64}$/.test(input.idempotencyKey)) return { ok: false, error: 'Invalid request.' };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in to check out.' };
  const geo = await geoBlockReason(await getSettings());
  if (geo) return { ok: false, error: geo };

  const { data, error } = await supabase.rpc('create_checkout', {
    p_items: items.data.map((i) => ({ lottery_id: i.lotteryId, numbers: i.numbers, quick_pick: i.quickPick })),
    p_provider: input.provider,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  const row = data as CheckoutRow;
  if (row.status === 'failed') return { ok: false, error: row.failure_reason ?? 'Payment failed.' };

  try {
    const res = await startPayment(row, `Winnet tickets (${items.data.length})`, user.email ?? null);
    if (res.status === 'failed') return { ok: false, error: 'We could not issue your tickets. Nothing was charged.' };
    return { ok: true, paymentId: row.payment_id, status: res.status, redirect: res.redirect, isDemo: row.is_demo };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Payment could not be started.' };
  }
}

export async function entryCheckoutAction(input: { competitionId: string; quantity: number; provider: string; idempotencyKey: string }): Promise<CheckoutState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const geo = await geoBlockReason(await getSettings());
  if (geo) return { ok: false, error: geo };
  const { data, error } = await supabase.rpc('create_entry_checkout', {
    p_competition: input.competitionId, p_quantity: input.quantity, p_provider: input.provider, p_idempotency_key: input.idempotencyKey,
  });
  if (error) return { ok: false, error: friendlyError(error) };
  const row = data as CheckoutRow;
  try {
    const res = await startPayment(row, 'Winnet Bid Challenge entry', user.email ?? null);
    return { ok: true, paymentId: row.payment_id, status: res.status, redirect: res.redirect, isDemo: row.is_demo };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Payment could not be started.' };
  }
}

const RECEIPT_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/** Player submits the transfer reference (and receipt) for a manual Telebirr / bank payment. */
export async function submitManualPaymentAction(_: { ok: boolean; error?: string; message?: string } | null, form: FormData) {
  const rl = await rateLimit('manual-payment', 6, 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many attempts. Please wait a moment.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const paymentId = String(form.get('payment_id') ?? '');
  const reference = String(form.get('reference') ?? '').trim();
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) return { ok: false, error: 'Invalid payment.' };
  if (reference.replace(/\s/g, '').length < 6) return { ok: false, error: 'Enter the transaction reference from your SMS or receipt.' };

  let path: string | null = null;
  const file = form.get('receipt');
  if (file instanceof File && file.size > 0) {
    const ext = RECEIPT_TYPES[file.type];
    if (!ext) return { ok: false, error: 'Upload a JPG, PNG, WEBP or PDF receipt.' };
    if (file.size > 5 * 1024 * 1024) return { ok: false, error: 'The receipt must be smaller than 5 MB.' };
    path = `${user.id}/${paymentId}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('receipts').upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) return { ok: false, error: 'The receipt could not be uploaded. Please try again.' };
  }
  const { error } = await supabase.rpc('submit_manual_payment', { p_payment: paymentId, p_reference: reference, p_receipt_path: path });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: 'Thank you. We are checking your payment and will issue your tickets as soon as it is confirmed.' };
}
