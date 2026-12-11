'use client';
import { useActionState } from 'react';
import { submitManualPaymentAction } from '@/app/actions/checkout';
import { SubmitButton } from '@/components/forms';
import { Field, Notice, inputClass } from '@/components/ui';

export function ManualPaymentForm({ paymentId }: { paymentId: string }) {
  const [state, action] = useActionState(submitManualPaymentAction, null);
  if (state?.ok) return <Notice tone="success" className="mt-4">{state.message}</Notice>;
  return (
    <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="payment_id" value={paymentId} />
      <Field label="Transaction reference" htmlFor="reference" hint="The transaction ID from your Telebirr SMS or bank receipt.">
        <input id="reference" name="reference" required minLength={6} maxLength={40} autoComplete="off" className={`${inputClass} font-mono uppercase`} placeholder="e.g. BHK3XY9Q2L" />
      </Field>
      <Field label="Receipt or screenshot (optional, speeds up approval)" htmlFor="receipt" hint="JPG, PNG, WEBP or PDF, up to 5 MB.">
        <input id="receipt" name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-gold-soft file:px-4 file:py-2 file:text-sm file:font-semibold file:text-gold-deep" />
      </Field>
      {state && !state.ok && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton className="w-full" pendingText="Sending">I have paid</SubmitButton>
    </form>
  );
}
