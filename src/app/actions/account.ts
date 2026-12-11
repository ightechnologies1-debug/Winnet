'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { friendlyError, type ActionResult } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';

async function authed() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Please sign in.');
  return { supabase, user };
}

const optMoney = z.preprocess((v) => (v === '' || v == null ? null : Number(v)), z.number().min(0).max(1_000_000).nullable());

export async function updateProfileAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const schema = z.object({
    full_name: z.string().trim().min(2).max(100),
    display_name: z.string().trim().max(40).optional(),
    phone: z.string().trim().max(30).optional(),
    country: z.string().trim().length(2).optional().or(z.literal('')),
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  });
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) return { ok: false, error: 'Check your details and try again.' };
  const prefs = { email: form.get('pref_email') === 'on', sms: form.get('pref_sms') === 'on', browser: form.get('pref_browser') === 'on' };
  const update: Record<string, unknown> = {
    full_name: p.data.full_name, display_name: p.data.display_name || null, phone: p.data.phone || null,
    notification_prefs: prefs, marketing_opt_in: form.get('marketing_opt_in') === 'on',
  };
  if (p.data.country) update.country = p.data.country.toUpperCase();
  if (p.data.date_of_birth) update.date_of_birth = p.data.date_of_birth; // locked by DB once set
  const { error } = await supabase.from('profiles').update(update).eq('id', user.id);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard', 'layout');
  return { ok: true, message: 'Profile saved.' };
}

export async function setLimitsAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const p = z.object({ daily: optMoney, weekly: optMoney, monthly: optMoney }).safeParse(Object.fromEntries(form));
  if (!p.success) return { ok: false, error: 'Limits must be positive amounts.' };
  const requested = { spend_limit_daily: p.data.daily, spend_limit_weekly: p.data.weekly, spend_limit_monthly: p.data.monthly };
  await supabase.from('profiles').update(requested).eq('id', user.id);
  // The DB trigger silently refuses increases; detect that and open a review request instead.
  const { data: after } = await supabase.from('profiles').select('spend_limit_daily, spend_limit_weekly, spend_limit_monthly').eq('id', user.id).single();
  const refused = (Object.keys(requested) as (keyof typeof requested)[])
    .some((k) => (requested[k] == null ? null : Number(requested[k])) !== (after?.[k] == null ? null : Number(after[k])));
  if (refused) {
    await supabase.rpc('request_limit_increase', { p_daily: p.data.daily, p_weekly: p.data.weekly, p_monthly: p.data.monthly });
    revalidatePath('/dashboard/settings');
    return { ok: true, message: 'Lower limits apply immediately. Increases are reviewed after a 24-hour cooling-off period, so we opened a request for you.' };
  }
  revalidatePath('/dashboard/settings');
  return { ok: true, message: 'Limits updated.' };
}

export async function selfExcludeAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const days = Number(form.get('days'));
  if (![1, 7, 30, 90, 180, 365, 1825].includes(days)) return { ok: false, error: 'Choose a period.' };
  if (form.get('confirm') !== 'on') return { ok: false, error: 'Confirm that you understand exclusions cannot be shortened.' };
  const until = new Date(Date.now() + days * 86400_000).toISOString();
  const { error } = await supabase.from('profiles').update({ self_excluded_until: until }).eq('id', user.id);
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard', 'layout');
  return { ok: true, message: `You are excluded from playing until ${until.slice(0, 10)}.` };
}

export async function giftTicketAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase } = await authed();
  const rl = await rateLimit('gift', 10, 60 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many gifts. Try again later.' };
  const { data, error } = await supabase.rpc('gift_ticket', {
    p_ticket: String(form.get('ticket_id')), p_email: String(form.get('email') ?? ''), p_message: String(form.get('message') ?? ''),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard/tickets');
  return { ok: true, message: (data as { delivered: boolean }).delivered ? 'Ticket gifted.' : 'Gift saved — it will be delivered when they create a Winnet account with that email.' };
}

export async function spinWheelAction(): Promise<{ ok: true; label: string; points: number; segmentId: string } | { ok: false; error: string }> {
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc('spin_wheel');
  if (error) return { ok: false, error: friendlyError(error) };
  const d = data as { label: string; points: number; segment_id: string };
  revalidatePath('/dashboard/rewards');
  return { ok: true, label: d.label, points: d.points, segmentId: d.segment_id };
}

export async function redeemCashbackAction(_: ActionResult | null): Promise<ActionResult> {
  const { supabase } = await authed();
  const { data, error } = await supabase.rpc('redeem_cashback');
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard', 'layout');
  return { ok: true, message: `${Number(data).toFixed(2)} moved to your wallet.` };
}

export async function withdrawAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase } = await authed();
  const amount = Number(form.get('amount'));
  const { error } = await supabase.rpc('request_withdrawal', {
    p_amount: amount, p_method: String(form.get('method') ?? 'bank'), p_details: { account: String(form.get('account') ?? '').slice(0, 120) },
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard/wallet');
  return { ok: true, message: 'Withdrawal requested. Finance will review it shortly.' };
}

export async function markAllReadAction() {
  const { supabase } = await authed();
  await supabase.rpc('mark_all_notifications_read');
  revalidatePath('/dashboard', 'layout');
}

export async function submitClaimAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const winnerId = String(form.get('winner_id'));
  let docPath: string | null = null;
  const file = form.get('id_document');
  if (file instanceof File && file.size > 0) {
    if (file.size > 5 * 1024 * 1024) return { ok: false, error: 'ID document must be under 5 MB.' };
    if (!['image/jpeg', 'image/png', 'application/pdf', 'image/webp'].includes(file.type)) return { ok: false, error: 'Upload a JPG, PNG, WEBP or PDF.' };
    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    docPath = `${user.id}/${winnerId}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from('claims').upload(docPath, file, { contentType: file.type, upsert: false });
    if (upErr) return { ok: false, error: 'Upload failed. Please try again.' };
  }
  const { error } = await supabase.rpc('submit_claim', {
    p_winner: winnerId, p_full_name: String(form.get('full_name') ?? ''), p_phone: String(form.get('phone') ?? ''),
    p_address: String(form.get('address') ?? ''), p_payout_method: String(form.get('payout_method') ?? ''),
    p_id_document_path: docPath, p_notes: String(form.get('notes') ?? ''),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard/claims');
  return { ok: true, message: 'Claim submitted. We will review it and contact you.' };
}

export async function createSupportTicketAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const rl = await rateLimit('support', 5, 60 * 60_000, user.id);
  if (!rl.ok) return { ok: false, error: 'Too many new tickets. Please reply on an existing one.' };
  const subject = String(form.get('subject') ?? '').trim().slice(0, 140);
  const body = String(form.get('body') ?? '').trim();
  if (subject.length < 3 || body.length < 5) return { ok: false, error: 'Add a subject and a message.' };
  const { data, error } = await supabase.from('support_tickets').insert({ user_id: user.id, subject, category: String(form.get('category') ?? 'general') }).select('id').single();
  if (error) return { ok: false, error: friendlyError(error) };
  await supabase.from('support_messages').insert({ ticket_id: data.id, author_id: user.id, body: body.slice(0, 5000) });
  revalidatePath('/dashboard/support');
  return { ok: true, message: 'Ticket opened. We usually reply within a day.' };
}

export async function replySupportAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await authed();
  const ticketId = String(form.get('ticket_id'));
  const body = String(form.get('body') ?? '').trim();
  if (body.length < 1) return { ok: false, error: 'Write a message.' };
  const { error } = await supabase.from('support_messages').insert({ ticket_id: ticketId, author_id: user.id, body: body.slice(0, 5000) });
  if (error) return { ok: false, error: friendlyError(error) };
  revalidatePath('/dashboard/support');
  return { ok: true, message: 'Reply sent.' };
}

export async function submitTestimonialAction(_: { ok: boolean; error?: string; message?: string } | null, form: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const quote = String(form.get('quote') ?? '').trim();
  const rating = Math.max(1, Math.min(5, Number(form.get('rating') ?? 5) || 5));
  const city = String(form.get('city') ?? '').trim().slice(0, 60);
  const { error } = await supabase.rpc('submit_testimonial', { p_quote: quote, p_rating: rating, p_city: city || null });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: 'Thank you! Our team will review your words before they appear on the site.' };
}
