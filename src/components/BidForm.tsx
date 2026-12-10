'use client';
import { useActionState } from 'react';
import { submitBidAction } from '@/app/actions/bids';
import { SubmitButton, FormMessage } from '@/components/forms';
import { Field, inputClass } from '@/components/ui';

export function BidForm({ competitionId, slug, min, max, step, currency, remaining }: { competitionId: string; slug: string; min: number; max: number; step: number; currency: string; remaining: number }) {
  const [state, action] = useActionState(submitBidAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="competition_id" value={competitionId} />
      <input type="hidden" name="slug" value={slug} />
      <Field label={`Your bid (${currency})`} htmlFor="amount" hint={`Between ${min.toFixed(2)} and ${max.toFixed(2)}, in steps of ${step.toFixed(2)}. ${remaining} bid${remaining === 1 ? '' : 's'} left.`}>
        <input id="amount" name="amount" type="number" inputMode="decimal" min={min} max={max} step={step} required className={`${inputClass} font-display text-xl tabular`} placeholder={min.toFixed(2)} />
      </Field>
      <SubmitButton size="lg" className="w-full" disabled={remaining <= 0} pendingText="Placing bid">Place bid</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
