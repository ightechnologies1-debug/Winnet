'use server';
import { createClient } from '@/lib/supabase/server';
import { friendlyError, type ActionResult } from '@/lib/errors';
import { rateLimit } from '@/lib/rate-limit';

export async function subscribeAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('newsletter', 5, 60 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many requests. Try again later.' };
  const supabase = await createClient();
  const { error } = await supabase.rpc('subscribe_newsletter', { p_email: String(form.get('email') ?? '') });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: 'You are subscribed. Unsubscribe any time from the link in our emails.' };
}

export async function contactAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('contact', 5, 60 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many messages. Try again later.' };
  if (form.get('website')) return { ok: true, message: 'Thanks — we will reply soon.' }; // honeypot
  const supabase = await createClient();
  const { error } = await supabase.rpc('send_contact_message', {
    p_name: String(form.get('name') ?? ''), p_email: String(form.get('email') ?? ''),
    p_subject: String(form.get('subject') ?? ''), p_message: String(form.get('message') ?? ''),
  });
  if (error) return { ok: false, error: friendlyError(error) };
  return { ok: true, message: 'Message sent. Our team replies within one business day.' };
}

export async function unsubscribeAction(token: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc('unsubscribe_newsletter', { p_token: token });
  return Boolean(data);
}
