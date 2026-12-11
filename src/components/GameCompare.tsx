import Link from 'next/link';
import { Gavel, Ticket } from 'lucide-react';
import { buttonClass } from '@/components/ui';

const ROWS: [string, string, string][] = [
  ['What you do', 'Buy a ticket and pick your numbers (or one raffle number).', 'Place bids in ETB, e.g. 12.35, or buy entries.'],
  ['How the winner is chosen', 'Random draw at a fixed time. Luck decides.', 'Lowest amount that only one person chose. Strategy decides.'],
  ['Prize', 'Cash jackpots, cars, houses, tech.', 'A specific product: phone, TV, laptop.'],
  ['When it ends', 'Scheduled draw date.', 'When the challenge closes.'],
  ['How you check it', 'Seed and ticket hash published for every draw.', 'All bids revealed after the close.'],
];

/** Explains the difference between a lottery and a Bid Challenge. */
export function GameCompare({ compact = false }: { compact?: boolean }) {
  return (
    <section className={compact ? '' : 'container py-10 sm:py-14'}>
      {!compact && (
        <div className="mb-6 max-w-2xl">
          <h2 className="font-display text-display-md">Lottery or Bid Challenge?</h2>
          <p className="mt-2 text-sm text-muted sm:text-base">Two different ways to win. Lotteries are pure chance. Bid Challenges reward a smart, unique bid.</p>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {[
          { icon: Ticket, title: 'Lottery & raffle', tone: 'bg-gold text-navy', col: 1, href: '/lotteries', cta: 'Browse lotteries' },
          { icon: Gavel, title: 'Bid Challenge', tone: 'bg-navy text-gold', col: 2, href: '/bid-challenge', cta: 'See challenges' },
        ].map((g) => (
          <div key={g.title} className="flex flex-col rounded-2xl border border-line bg-card p-5">
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full ${g.tone}`}><g.icon className="h-5 w-5" aria-hidden /></span>
              <h3 className="font-display text-base">{g.title}</h3>
            </div>
            <dl className="mt-4 flex-1 divide-y divide-line text-sm">
              {ROWS.map((r) => (
                <div key={r[0]} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5 sm:grid-cols-[9rem_1fr]">
                  <dt className="text-xs font-semibold text-muted">{r[0]}</dt>
                  <dd>{r[g.col]}</dd>
                </div>
              ))}
            </dl>
            <Link href={g.href} className={buttonClass(g.col === 1 ? 'gold' : 'ink', 'sm', 'mt-4 self-start')}>{g.cta}</Link>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Full details in the <Link href="/rules" className="underline">Official Rules</Link>.</p>
    </section>
  );
}
