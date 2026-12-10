'use client';
import { useActionState, type ReactNode } from 'react';
import { FormMessage } from '@/components/forms';
import type { ActionResult } from '@/lib/errors';

/** Wraps a server action in a form with inline success/error feedback and optional confirmation. */
export function ActionForm({ action, children, confirm, className }: {
  action: (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;
  children: ReactNode; confirm?: string; className?: string;
}) {
  const [state, run] = useActionState(action, null);
  return (
    <form action={run} className={className} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {children}
      {state && <div className="mt-2"><FormMessage state={state} /></div>}
    </form>
  );
}
