import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'gold' | 'ink' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const base = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap';
const variants: Record<Variant, string> = {
  gold: 'bg-gold text-navy hover:bg-gold-deep hover:text-white dark:hover:text-navy',
  ink: 'bg-ink text-bg hover:bg-ink/85',
  outline: 'border border-line bg-card text-ink hover:border-gold',
  ghost: 'text-ink hover:bg-surface',
  danger: 'bg-danger text-white hover:bg-danger/85',
};
const sizes: Record<Size, string> = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-5 text-[0.95rem]', lg: 'h-12 px-7 text-base' };

export function buttonClass(variant: Variant = 'gold', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({ variant = 'gold', size = 'md', className, ...props }: ComponentProps<'button'> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function LinkButton({ variant = 'gold', size = 'md', className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

export function Badge({ tone = 'neutral', className, children }: { tone?: 'neutral' | 'gold' | 'success' | 'danger' | 'demo' | 'navy'; className?: string; children: ReactNode }) {
  const tones = {
    neutral: 'bg-surface text-muted border-line',
    gold: 'bg-gold-soft text-gold-deep border-gold/40',
    success: 'bg-success/10 text-success border-success/30',
    danger: 'bg-danger/10 text-danger border-danger/30',
    demo: 'bg-navy/85 text-gold border-gold border-dashed backdrop-blur',
    navy: 'bg-navy text-white border-navy',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.65rem] font-semibold sm:px-2.5 sm:text-xs', tones[tone], className)}>{children}</span>;
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border border-line bg-card', className)} {...props} />;
}

export function SectionHeading({ title, subtitle, action, as: Tag = 'h2' }: { title: string; subtitle?: string | null; action?: ReactNode; as?: 'h1' | 'h2' }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <Tag className={cn('font-display text-ink', Tag === 'h1' ? 'text-display-lg' : 'text-display-md')}>{title}</Tag>
        {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string | null; children?: ReactNode }) {
  return (
    <header className="relative overflow-hidden border-b border-line bg-surface">
      <div className="dot-grid absolute inset-0" aria-hidden />
      <div className="container relative py-12 md:py-16">
        <h1 className="font-display text-display-lg max-w-3xl">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-lg text-muted">{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
      <div className="dot-grid-fine absolute inset-0 opacity-60" aria-hidden />
      <div className="relative">
        <p className="font-display text-lg">{title}</p>
        {body && <p className="mx-auto mt-2 max-w-md text-muted">{body}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl tabular">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'success' | 'error'; children: ReactNode; className?: string }) {
  const tones = {
    info: 'border-line bg-surface text-ink',
    warn: 'border-gold/50 bg-gold-soft text-ink',
    success: 'border-success/40 bg-success/10 text-ink',
    error: 'border-danger/40 bg-danger/10 text-ink',
  };
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-xl border px-4 py-3 text-sm', tones[tone], className)}>{children}</div>;
}

export const inputClass = 'w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-muted/70 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/25';

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Table({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-card">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-surface text-left text-muted">
          <tr>{head.map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, 'success' | 'gold' | 'danger' | 'neutral' | 'navy'> = {
    succeeded: 'success', won: 'success', verified: 'success', available: 'success', approved: 'success', fulfilled: 'success', published: 'success', settled: 'success', open: 'gold', active: 'gold',
    pending: 'gold', pending_verification: 'gold', submitted: 'gold', under_review: 'gold', scheduled: 'gold', closed: 'neutral', drawn: 'navy',
    failed: 'danger', rejected: 'danger', refunded: 'neutral', reversed: 'neutral', cancelled: 'neutral', void: 'neutral', lost: 'neutral', redeemed: 'neutral', draft: 'neutral', archived: 'neutral',
  };
  return <Badge tone={map[status] ?? 'neutral'}>{status.replace(/_/g, ' ')}</Badge>;
}
