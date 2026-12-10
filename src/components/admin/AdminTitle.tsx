import type { ReactNode } from 'react';
export function AdminTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl"><h1 className="font-display text-2xl">{title}</h1>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
