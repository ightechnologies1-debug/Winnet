'use client';
import { useActionState, useState } from 'react';
import { Star } from 'lucide-react';
import { submitTestimonialAction } from '@/app/actions/account';
import { SubmitButton } from '@/components/forms';
import { Field, Notice, inputClass } from '@/components/ui';

export function ReviewForm() {
  const [state, action] = useActionState(submitTestimonialAction, null);
  const [rating, setRating] = useState(5);
  if (state?.ok) return <Notice tone="success">{state.message}</Notice>;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="rating" value={rating} />
      <div role="radiogroup" aria-label="Rating" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onClick={() => setRating(i)}
            className="rounded p-0.5 transition-transform hover:scale-110 active:scale-95">
            <Star className={`h-6 w-6 ${i <= rating ? 'fill-gold text-gold' : 'text-line'}`} />
          </button>
        ))}
      </div>
      <Field label="Your review" htmlFor="quote" hint="20–600 characters. Your first name and last initial are shown.">
        <textarea id="quote" name="quote" required minLength={20} maxLength={600} rows={4} className={inputClass} placeholder="How was playing on Winnet?" />
      </Field>
      <Field label="City (optional)" htmlFor="city"><input id="city" name="city" maxLength={60} className={inputClass} placeholder="Addis Ababa" /></Field>
      {state && !state.ok && <Notice tone="error">{state.error}</Notice>}
      <SubmitButton pendingText="Sending">Submit review</SubmitButton>
    </form>
  );
}
