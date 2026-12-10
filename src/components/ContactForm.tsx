'use client';
import { useActionState } from 'react';
import { contactAction } from '@/app/actions/public';
import { SubmitButton, FormMessage } from '@/components/forms';
import { Field, inputClass } from '@/components/ui';

export function ContactForm() {
  const [state, action] = useActionState(contactAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="hidden" aria-hidden><label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="name"><input id="name" name="name" required className={inputClass} autoComplete="name" /></Field>
        <Field label="Email" htmlFor="email"><input id="email" name="email" type="email" required className={inputClass} autoComplete="email" /></Field>
      </div>
      <Field label="Subject" htmlFor="subject"><input id="subject" name="subject" className={inputClass} /></Field>
      <Field label="Message" htmlFor="message"><textarea id="message" name="message" required rows={6} className={inputClass} /></Field>
      <SubmitButton pendingText="Sending">Send message</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
