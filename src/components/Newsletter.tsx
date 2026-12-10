'use client';
import { useActionState } from 'react';
import { subscribeAction } from '@/app/actions/public';
import { SubmitButton, FormMessage } from '@/components/forms';
import { inputClass } from '@/components/ui';

export function NewsletterForm() {
  const [state, action] = useActionState(subscribeAction, null);
  return (
    <form action={action} className="w-full max-w-md space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="nl-email" className="sr-only">Email address</label>
        <input id="nl-email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputClass} />
        <SubmitButton pendingText="Subscribing">Subscribe</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
