import { cn } from '@/lib/utils';

/** Lottery ball — the visual unit of the Winnet identity. */
export function Ball({ n, size = 'md', tone = 'gold', className }: { n: number | string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; tone?: 'gold' | 'navy' | 'white' | 'muted'; className?: string }) {
  const sizes = { xs: 'h-7 w-7 text-[0.7rem]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-[4.5rem] w-[4.5rem] text-2xl' };
  const tones = {
    gold: 'bg-[radial-gradient(circle_at_32%_28%,#fff6d4_0%,rgb(var(--gold))_45%,rgb(var(--gold-deep))_100%)] text-navy',
    navy: 'bg-[radial-gradient(circle_at_32%_28%,#3a4d80_0%,#0E1A35_60%,#050a17_100%)] text-white',
    white: 'bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#eef1f6_60%,#cfd5e0_100%)] text-navy',
    muted: 'bg-surface text-muted',
  };
  return (
    <span className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-semibold tabular shadow-ball', sizes[size], tones[tone], className)}>
      {n}
    </span>
  );
}

export function BallRow({ numbers, size = 'sm', tone = 'gold', className }: { numbers: number[]; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; tone?: 'gold' | 'navy' | 'white' | 'muted'; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)} aria-label={`Numbers ${numbers.join(', ')}`}>
      {numbers.map((n, i) => <Ball key={`${n}-${i}`} n={n} size={size} tone={tone} />)}
    </div>
  );
}
