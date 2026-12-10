import type { ReactNode } from 'react';
export function DashHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="font-display text-display-md">{title}</h1>{subtitle && <p className="mt-1 text-muted">{subtitle}</p>}</div>
      {action}
    </div>
  );
}
