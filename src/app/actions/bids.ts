'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getSettings } from '@/lib/data';
import { geoBlockReason } from '@/lib/geo';
import { rateLimit } from '@/lib/rate-limit';
import { friendlyError, type ActionResult } from '@/lib/errors';

export async function submitBidAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('bid', 15, 60_000);
  if (!rl.ok) return { ok: false, error: 'You are bidding too fast. Please wait a moment.' };
  const competitionId = String(form.get('competition_id') ?? '');
  const slug = String(form.get('slug') ?? '');
  const amount = Number(String(form.get('amount') ?? '').replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Enter a bid amount.' };
  const geo = await geoBlockReason(await getSettings());
  if (geo) return { ok: false, error: geo };
  const supabase = await createClient();
  const { error } = await supabase.rpc('submit_bid', { p_competition: competitionId, p_amount: amount });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath(`/bid-challenge/${slug}`);
  return { ok: true, message: `Bid of ${amount.toFixed(2)} placed. Bids stay private until results are published.` };
}
