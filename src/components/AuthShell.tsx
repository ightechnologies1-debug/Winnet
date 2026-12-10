import type { ReactNode } from 'react';
import { Ball } from '@/components/Ball';

const BALLS: { n: number; x: number; y: number; tone: 'gold' | 'navy' | 'white' }[] = [
  { n: 7, x: 0, y: 0, tone: 'gold' }, { n: 21, x: 140, y: 30, tone: 'navy' }, { n: 33, x: 60, y: 150, tone: 'gold' },
  { n: 49, x: 190, y: 170, tone: 'white' }, { n: 3, x: 10, y: 250, tone: 'navy' },
];

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="relative overflow-hidden">
      <div className="dot-grid absolute inset-0" aria-hidden />
      <div className="container relative grid min-h-[calc(100vh-4rem)] items-center gap-12 py-12 lg:grid-cols-2">
        <div className="hidden lg:block" aria-hidden>
          <div className="relative mx-auto h-80 w-80">
            <div className="dot-glow absolute -inset-10" />
            {BALLS.map((b) => (
              <div key={b.n} className="absolute" style={{ left: b.x, top: b.y }}><Ball n={b.n} size="xl" tone={b.tone} /></div>
            ))}
          </div>
        </div>
        <div className="mx-auto w-full max-w-md rounded-[28px] border border-line bg-card p-7 shadow-lift md:p-9">
          <h1 className="font-display text-2xl">{title}</h1>
          {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-5 text-sm text-muted">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
