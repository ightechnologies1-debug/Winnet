'use client';
import { useActionState, useState } from 'react';
import { motion } from 'framer-motion';
import { giftTicketAction, redeemCashbackAction, withdrawAction, submitClaimAction, createSupportTicketAction, replySupportAction, updateProfileAction, setLimitsAction, selfExcludeAction, spinWheelAction } from '@/app/actions/account';
import { SubmitButton, FormMessage } from '@/components/forms';
import { Button, Field, inputClass, Notice } from '@/components/ui';
import type { Profile } from '@/lib/types';

export function GiftForm({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(giftTicketAction, null);
  return (
    <form action={action} className="mt-3 space-y-2">
      <input type="hidden" name="ticket_id" value={ticketId} />
      <input name="email" type="email" required placeholder="Friend's email" className={inputClass} aria-label="Recipient email" />
      <input name="message" maxLength={300} placeholder="Message (optional)" className={inputClass} aria-label="Message" />
      <SubmitButton size="sm" pendingText="Sending">Send gift</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function RedeemButton({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState(redeemCashbackAction, null);
  return (
    <form action={action} className="space-y-2">
      <SubmitButton disabled={!enabled} pendingText="Redeeming">Redeem available cashback</SubmitButton>
      {!enabled && <p className="text-xs text-muted">Redemption opens once legally approved terms are in place.</p>}
      <FormMessage state={state} />
    </form>
  );
}

export function WithdrawForm({ enabled, currency }: { enabled: boolean; currency: string }) {
  const [state, action] = useActionState(withdrawAction, null);
  if (!enabled) return <Notice tone="warn">Withdrawals are disabled until licensing is confirmed and your identity is verified.</Notice>;
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_1.4fr_auto] sm:items-end">
      <Field label={`Amount (${currency})`} htmlFor="w-amount"><input id="w-amount" name="amount" type="number" step="0.01" min="1" required className={inputClass} /></Field>
      <Field label="Method" htmlFor="w-method"><select id="w-method" name="method" className={inputClass}><option value="bank">Bank transfer</option><option value="mobile_money">Mobile money</option></select></Field>
      <Field label="Account details" htmlFor="w-account"><input id="w-account" name="account" required className={inputClass} /></Field>
      <SubmitButton pendingText="Requesting">Request withdrawal</SubmitButton>
      <div className="sm:col-span-4"><FormMessage state={state} /></div>
    </form>
  );
}

export function ClaimForm({ winnerId, defaultName }: { winnerId: string; defaultName: string }) {
  const [state, action] = useActionState(submitClaimAction, null);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="winner_id" value={winnerId} />
      <Field label="Full legal name" htmlFor={`fn-${winnerId}`}><input id={`fn-${winnerId}`} name="full_name" required defaultValue={defaultName} className={inputClass} /></Field>
      <Field label="Phone" htmlFor={`ph-${winnerId}`}><input id={`ph-${winnerId}`} name="phone" type="tel" required className={inputClass} /></Field>
      <Field label="Delivery or residential address" htmlFor={`ad-${winnerId}`} className="sm:col-span-2"><textarea id={`ad-${winnerId}`} name="address" rows={2} required className={inputClass} /></Field>
      <Field label="Preferred payout or delivery" htmlFor={`pm-${winnerId}`}><select id={`pm-${winnerId}`} name="payout_method" className={inputClass}><option value="delivery">Prize delivery</option><option value="bank">Bank transfer</option><option value="mobile_money">Mobile money</option><option value="collection">Collect in person</option></select></Field>
      <Field label="Photo ID (JPG, PNG or PDF, max 5 MB)" htmlFor={`id-${winnerId}`}><input id={`id-${winnerId}`} name="id_document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" /></Field>
      <Field label="Notes (optional)" htmlFor={`nt-${winnerId}`} className="sm:col-span-2"><input id={`nt-${winnerId}`} name="notes" className={inputClass} /></Field>
      <div className="sm:col-span-2"><SubmitButton pendingText="Submitting">Submit claim</SubmitButton></div>
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
    </form>
  );
}

export function NewTicketForm() {
  const [state, action] = useActionState(createSupportTicketAction, null);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <Field label="Subject" htmlFor="st-subject"><input id="st-subject" name="subject" required className={inputClass} /></Field>
        <Field label="Topic" htmlFor="st-cat"><select id="st-cat" name="category" className={inputClass}><option value="general">General</option><option value="payments">Payments</option><option value="tickets">Tickets & draws</option><option value="prizes">Prizes & claims</option><option value="account">Account</option><option value="responsible_play">Responsible play</option></select></Field>
      </div>
      <Field label="Message" htmlFor="st-body"><textarea id="st-body" name="body" rows={4} required className={inputClass} /></Field>
      <SubmitButton pendingText="Sending">Open ticket</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ReplyForm({ ticketId }: { ticketId: string }) {
  const [state, action] = useActionState(replySupportAction, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="ticket_id" value={ticketId} />
      <label htmlFor="reply" className="sr-only">Reply</label>
      <textarea id="reply" name="body" rows={3} required className={inputClass} placeholder="Write a reply" />
      <SubmitButton size="sm" pendingText="Sending">Send reply</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ProfileForm({ p }: { p: Profile }) {
  const [state, action] = useActionState(updateProfileAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Full legal name" htmlFor="pf-name"><input id="pf-name" name="full_name" defaultValue={p.full_name ?? ''} required className={inputClass} /></Field>
      <Field label="Public winner name" htmlFor="pf-display" hint="Shown if you win, e.g. Amina K."><input id="pf-display" name="display_name" defaultValue={p.display_name ?? ''} className={inputClass} /></Field>
      <Field label="Phone" htmlFor="pf-phone"><input id="pf-phone" name="phone" type="tel" defaultValue={p.phone ?? ''} className={inputClass} /></Field>
      <Field label="Country (ISO code)" htmlFor="pf-country"><input id="pf-country" name="country" maxLength={2} defaultValue={p.country ?? ''} className={`${inputClass} uppercase`} /></Field>
      <Field label="Date of birth" htmlFor="pf-dob" hint={p.date_of_birth ? 'Locked after verification. Contact support to correct it.' : 'Required to play.'}>
        <input id="pf-dob" name="date_of_birth" type="date" defaultValue={p.date_of_birth ?? ''} disabled={!!p.date_of_birth} className={inputClass} />
      </Field>
      <Field label="Email" htmlFor="pf-email"><input id="pf-email" value={p.email ?? ''} disabled className={inputClass} /></Field>
      <fieldset className="space-y-2 sm:col-span-2">
        <legend className="text-sm font-semibold">Notifications</legend>
        {([['pref_email', 'Email', p.notification_prefs?.email !== false], ['pref_sms', 'SMS', !!p.notification_prefs?.sms], ['pref_browser', 'Browser', p.notification_prefs?.browser !== false], ['marketing_opt_in', 'Offers and newsletters', p.marketing_opt_in]] as [string, string, boolean][]).map(([n, l, v]) => (
          <label key={n} className="mr-6 inline-flex items-center gap-2 text-sm"><input type="checkbox" name={n} defaultChecked={v} className="h-4 w-4 accent-[rgb(var(--gold))]" /> {l}</label>
        ))}
      </fieldset>
      <div className="sm:col-span-2"><SubmitButton pendingText="Saving">Save profile</SubmitButton></div>
      <div className="sm:col-span-2"><FormMessage state={state} /></div>
    </form>
  );
}

export function LimitsForm({ p, currency }: { p: Profile; currency: string }) {
  const [state, action] = useActionState(setLimitsAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-3">
      {([['daily', 'Daily', p.spend_limit_daily], ['weekly', 'Weekly', p.spend_limit_weekly], ['monthly', 'Monthly', p.spend_limit_monthly]] as [string, string, number | null][]).map(([n, l, v]) => (
        <Field key={n} label={`${l} limit (${currency})`} htmlFor={`lim-${n}`}><input id={`lim-${n}`} name={n} type="number" min="0" step="1" defaultValue={v ?? ''} placeholder="No limit" className={inputClass} /></Field>
      ))}
      <div className="sm:col-span-3"><SubmitButton variant="ink" pendingText="Saving">Save limits</SubmitButton></div>
      <div className="sm:col-span-3"><FormMessage state={state} /></div>
    </form>
  );
}

export function SelfExcludeForm() {
  const [state, action] = useActionState(selfExcludeAction, null);
  return (
    <form action={action} className="space-y-3">
      <Field label="Take a break for" htmlFor="se-days">
        <select id="se-days" name="days" className={inputClass} defaultValue="7">
          <option value="1">24 hours</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">3 months</option><option value="180">6 months</option><option value="365">1 year</option><option value="1825">5 years</option>
        </select>
      </Field>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" className="mt-1 h-4 w-4" /> I understand I cannot play or shorten this break until it ends.</label>
      <SubmitButton variant="danger" pendingText="Applying">Start my break</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function Wheel({ segments, canSpin }: { segments: { id: string; label: string; weight: number; color: string | null }[]; canSpin: boolean }) {
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const slice = 360 / Math.max(segments.length, 1);
  const total = segments.reduce((s, x) => s + x.weight, 0);
  const spin = async () => {
    setBusy(true); setError(null); setResult(null);
    const res = await spinWheelAction();
    if (!res.ok) { setError(res.error); setBusy(false); return; }
    const idx = Math.max(segments.findIndex((s) => s.id === res.segmentId), 0);
    setAngle((a) => a + 360 * 5 + (360 - (idx * slice + slice / 2)) - (a % 360));
    setTimeout(() => { setResult(res.points > 0 ? `You won ${res.points} points!` : res.label); setBusy(false); }, 4200);
  };
  const gradient = segments.map((s, i) => `${s.color ?? (i % 2 ? '#0E1A35' : '#C9A227')} ${i * slice}deg ${(i + 1) * slice}deg`).join(',');
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <div className="relative h-60 w-60 shrink-0">
        <div className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent border-t-ink" aria-hidden />
        <motion.div className="h-full w-full rounded-full border-4 border-card shadow-lift" style={{ background: `conic-gradient(${gradient})` }} animate={{ rotate: angle }} transition={{ duration: 4, ease: [0.12, 0.8, 0.2, 1] }} aria-hidden>
          {segments.map((s, i) => (
            <span key={s.id} className="absolute left-1/2 top-1/2 origin-left text-[0.65rem] font-bold text-white mix-blend-difference" style={{ transform: `rotate(${i * slice + slice / 2 - 90}deg) translateX(34px)` }}>{s.label}</span>
          ))}
        </motion.div>
      </div>
      <div className="space-y-3">
        <p className="text-sm text-muted">One free spin per day. Odds are published below and set by Winnet.</p>
        <Button onClick={spin} disabled={!canSpin || busy}>{busy ? 'Spinning' : canSpin ? 'Spin the wheel' : 'Come back tomorrow'}</Button>
        <div aria-live="polite">{result && <p className="font-display text-lg">{result}</p>}{error && <p className="text-sm text-danger">{error}</p>}</div>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted">{segments.map((s) => <li key={s.id}>{s.label}: {((s.weight / total) * 100).toFixed(1)}%</li>)}</ul>
      </div>
    </div>
  );
}
