'use client';
import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ComponentProps } from 'react';
import type { ActionResult } from '@/lib/errors';

export function SubmitButton({ children, pendingText, ...props }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}

export function FormMessage({ state }: { state: ActionResult<unknown> | null | undefined }) {
  if (!state) return null;
  if (state.ok) return state.message ? <p role="status" className="rounded-xl border border-success/40 bg-success/10 px-4 py-3 text-sm">{state.message}</p> : null;
  return <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm">{state.error}</p>;
}
