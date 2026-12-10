'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { signInAction, signUpAction, forgotPasswordAction, resetPasswordAction } from '@/app/actions/auth';
import { SubmitButton, FormMessage } from '@/components/forms';
import { Field, inputClass } from '@/components/ui';

const COUNTRIES: [string, string][] = [['ET', 'Ethiopia'], ['KE', 'Kenya'], ['NG', 'Nigeria'], ['GH', 'Ghana'], ['ZA', 'South Africa'], ['TZ', 'Tanzania'], ['UG', 'Uganda'], ['RW', 'Rwanda'], ['EG', 'Egypt'], ['MA', 'Morocco'], ['AE', 'United Arab Emirates'], ['SA', 'Saudi Arabia'], ['QA', 'Qatar'], ['IN', 'India'], ['PK', 'Pakistan'], ['PH', 'Philippines'], ['GB', 'United Kingdom'], ['IE', 'Ireland'], ['DE', 'Germany'], ['FR', 'France'], ['ES', 'Spain'], ['IT', 'Italy'], ['NL', 'Netherlands'], ['SE', 'Sweden'], ['CA', 'Canada'], ['US', 'United States'], ['BR', 'Brazil'], ['MX', 'Mexico'], ['AU', 'Australia'], ['NZ', 'New Zealand']];

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signInAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? '/dashboard'} />
      <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
      <Field label="Password" htmlFor="password"><input id="password" name="password" type="password" required autoComplete="current-password" className={inputClass} /></Field>
      <div className="text-right text-sm"><Link href="/forgot-password" className="text-muted underline-offset-4 hover:text-ink hover:underline">Forgot password?</Link></div>
      <SubmitButton size="lg" className="w-full" pendingText="Signing in">Sign in</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function RegisterForm({ minAge, referral }: { minAge: number; referral?: string }) {
  const [state, action] = useActionState(signUpAction, null);
  const maxDob = new Date(Date.now() - minAge * 365.25 * 86400_000).toISOString().slice(0, 10);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-4">
      <Field label="Full legal name" htmlFor="full_name" hint="Used to verify your identity if you win."><input id="full_name" name="full_name" required autoComplete="name" className={inputClass} /></Field>
      <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
      <Field label="Password" htmlFor="password" hint="At least 10 characters with upper and lower case letters and a number."><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className={inputClass} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date of birth" htmlFor="date_of_birth"><input id="date_of_birth" name="date_of_birth" type="date" required max={maxDob} className={inputClass} /></Field>
        <Field label="Country" htmlFor="country">
          <select id="country" name="country" required className={inputClass} defaultValue=""><option value="" disabled>Select</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
        </Field>
      </div>
      <Field label="Referral code (optional)" htmlFor="referral_code"><input id="referral_code" name="referral_code" defaultValue={referral} className={inputClass} maxLength={16} /></Field>
      <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="accept_terms" required className="mt-1 h-4 w-4 accent-[rgb(var(--gold))]" /><span>I am at least {minAge} years old and accept the <Link href="/terms" className="underline">Terms</Link>, <Link href="/privacy" className="underline">Privacy Policy</Link> and <Link href="/responsible-play" className="underline">Responsible Play</Link> policy.</span></label>
      <label className="flex items-start gap-3 text-sm text-muted"><input type="checkbox" name="marketing_opt_in" className="mt-1 h-4 w-4 accent-[rgb(var(--gold))]" /><span>Send me draw reminders and offers by email.</span></label>
      <SubmitButton size="lg" className="w-full" pendingText="Creating account">Create account</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState(forgotPasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" required autoComplete="email" className={inputClass} /></Field>
      <SubmitButton size="lg" className="w-full" pendingText="Sending">Send reset link</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ResetForm() {
  const [state, action] = useActionState(resetPasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <Field label="New password" htmlFor="password"><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className={inputClass} /></Field>
      <Field label="Confirm password" htmlFor="confirm"><input id="confirm" name="confirm" type="password" required autoComplete="new-password" className={inputClass} /></Field>
      <SubmitButton size="lg" className="w-full" pendingText="Saving">Save new password</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
