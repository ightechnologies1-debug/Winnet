'use client';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Countdown({ to, variant = 'inline', className }: { to: string | null; variant?: 'inline' | 'blocks'; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!to) return <span className={className}>Draw date to be announced</span>;
  const target = new Date(to).getTime();
  const p = parts(target - (now ?? target));
  const done = now !== null && target <= now;
  if (done) return <span className={cn('font-semibold', className)}>Draw in progress</span>;

  if (variant === 'blocks') {
    const cells: [number, string][] = [[p.d, 'days'], [p.h, 'hrs'], [p.m, 'min'], [p.s, 'sec']];
    return (
      <div className={cn('flex gap-2', className)} role="timer" aria-live="off" aria-label="Time until draw">
        {cells.map(([v, l]) => (
          <div key={l} className="min-w-[3.4rem] rounded-xl border border-line bg-card/80 px-2 py-2 text-center backdrop-blur">
            <div className="font-display text-xl tabular">{now === null ? '--' : String(v).padStart(2, '0')}</div>
            <div className="text-[0.7rem] text-muted">{l}</div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <span className={cn('tabular', className)} role="timer">
      {now === null ? '…' : p.d > 0 ? `${p.d}d ${p.h}h ${p.m}m` : `${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')}:${String(p.s).padStart(2, '0')}`}
    </span>
  );
}
