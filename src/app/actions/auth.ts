'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { getSettings } from '@/lib/data';
import { geoBlockReason } from '@/lib/geo';
import { rateLimit } from '@/lib/rate-limit';
import type { ActionResult } from '@/lib/errors';

const safeNext = (n: FormDataEntryValue | null) => {
  const v = typeof n === 'string' ? n : '';
  return v.startsWith('/') && !v.startsWith('//') ? v : '/dashboard';
};

export async function signInAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('login', 10, 10 * 60_000);
  if (!rl.ok) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil(rl.retryAfter / 60)} minutes.` };
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || !password) return { ok: false, error: 'Enter your email and password.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { ok: false, error: error.message.includes('confirm') ? 'Please confirm your email first — check your inbox.' : 'Email or password is incorrect.' };
  }
  redirect(safeNext(form.get('next')));
}

const passwordRule = z.string().min(10, 'Use at least 10 characters.')
  .regex(/[a-z]/, 'Include a lowercase letter.').regex(/[A-Z]/, 'Include an uppercase letter.').regex(/\d/, 'Include a number.');

export async function signUpAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('register', 5, 60 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many sign-up attempts from this network. Try again later.' };
  const settings = await getSettings();
  const geo = await geoBlockReason(settings);
  if (geo) return { ok: false, error: geo };

  const schema = z.object({
    full_name: z.string().trim().min(2, 'Enter your full name.').max(100),
    email: z.string().trim().email('Enter a valid email.'),
    password: passwordRule,
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.'),
    country: z.string().trim().length(2, 'Choose your country.'),
    referral_code: z.string().trim().max(16).optional(),
    accept_terms: z.literal('on', { errorMap: () => ({ message: 'You must accept the terms and confirm your age.' }) }),
    marketing_opt_in: z.string().optional(),
  });
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const dob = new Date(d.date_of_birth + 'T00:00:00Z');
  const adult = new Date(dob); adult.setUTCFullYear(adult.getUTCFullYear() + settings.min_age);
  if (Number.isNaN(dob.getTime()) || adult > new Date()) return { ok: false, error: `You must be at least ${settings.min_age} to register.` };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: d.email,
    password: d.password,
    options: {
      emailRedirectTo: `${env.siteUrl}/auth/callback?next=/dashboard`,
      data: {
        full_name: d.full_name, date_of_birth: d.date_of_birth, country: d.country.toUpperCase(),
        referral_code: d.referral_code || null, marketing_opt_in: d.marketing_opt_in === 'on',
      },
    },
  });
  if (error) return { ok: false, error: error.message.includes('registered') ? 'An account with this email already exists.' : error.message };
  return { ok: true, message: 'Check your inbox to confirm your email, then sign in.' };
}

export async function forgotPasswordAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const rl = await rateLimit('forgot', 5, 60 * 60_000);
  if (!rl.ok) return { ok: false, error: 'Too many requests. Try again later.' };
  const email = String(form.get('email') ?? '').trim();
  if (!z.string().email().safeParse(email).success) return { ok: false, error: 'Enter a valid email.' };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${env.siteUrl}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (no account enumeration).
  return { ok: true, message: 'If an account exists for that email, a reset link is on its way.' };
}

export async function resetPasswordAction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  const p = passwordRule.safeParse(password);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (password !== confirm) return { ok: false, error: 'Passwords do not match.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false, error: 'Your reset link has expired. Request a new one.' };
  redirect('/dashboard?password=updated');
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
