'use server';
import { createClient } from '@/lib/supabase/server';
import { friendlyError } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';

/** Quick Pick runs on the server (public.quick_pick uses pgcrypto randomness). */
export async function quickPickAction(lotteryId: string, count: number) {
  const rl = await rateLimit('quickpick', 60, 60_000);
  if (!rl.ok) return { ok: false as const, error: 'Slow down a little — try again in a moment.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('quick_pick', { p_lottery: lotteryId, p_count: Math.min(Math.max(count, 1), 20) });
  if (error) return { ok: false as const, error: friendlyError(error) };
  return { ok: true as const, combos: data as number[][] };
}

export async function takenNumbersAction(lotteryId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_taken_numbers', { p_lottery: lotteryId });
  return (data ?? []) as number[];
}
