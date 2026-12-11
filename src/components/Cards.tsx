import Link from 'next/link';
import { CalendarDays, Ticket, Users, BadgeCheck } from 'lucide-react';
import { PrizeImage } from '@/components/PrizeImage';
import { Countdown } from '@/components/Countdown';
import { Badge, buttonClass } from '@/components/ui';
import { date, money, number } from '@/lib/format';
import { ticketsRemaining } from '@/lib/engine/lottery';
import type { Competition, Lottery, Winner } from '@/lib/types';

export function LotteryCard({ l, demo }: { l: Lottery; demo?: boolean }) {
  const value = l.is_mega ? Number(l.jackpot_amount) : Number(l.prize?.value ?? 0);
  const remaining = ticketsRemaining(l.max_tickets, l.tickets_sold);
  const pct = l.max_tickets ? Math.min(100, (l.tickets_sold / l.max_tickets) * 100) : null;
  return (
    <article className="ticket group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift motion-reduce:hover:translate-y-0">
      <Link href={`/lotteries/${l.slug}`} className="relative block aspect-[16/10] overflow-hidden bg-surface" tabIndex={-1} aria-hidden>
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={l.image_url || l.prize?.image_url} alt="" className="p-6 transition-transform duration-500 group-hover:scale-[1.06]" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {l.category && <Badge>{l.category.name}</Badge>}
          {Number(l.ticket_price) === 0 && <Badge tone="gold">Free entry</Badge>}
          {demo && <Badge tone="demo">Demo</Badge>}
        </div>
      </Link>
      <div className="flex flex-1 flex-col p-4 pb-3.5">
        <h3 className="font-display text-lg leading-snug"><Link href={`/lotteries/${l.slug}`} className="hover:text-gold-deep">{l.title}</Link></h3>
        {(l.prize?.description || l.subtitle) && <p className="mt-1 line-clamp-2 text-sm text-muted">{l.subtitle || l.prize?.description}</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted">{l.is_mega ? 'Jackpot' : 'Prize value'}</dt><dd className="font-display text-base tabular">{value ? money(value, l.currency, { compact: true }) : '—'}</dd></div>
          <div className="text-right"><dt className="text-muted">Ticket</dt><dd className="font-display text-base tabular">{Number(l.ticket_price) === 0 ? 'Free' : money(l.ticket_price, l.currency)}</dd></div>
        </dl>
        {pct !== null && (
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gold" style={{ width: `${pct}%` }} /></div>
            <p className="mt-1.5 flex justify-between text-xs text-muted"><span>{number(l.tickets_sold)} sold</span><span>{number(remaining)} left</span></p>
          </div>
        )}
        {pct === null && <p className="mt-4 text-xs text-muted"><Ticket className="mr-1 inline h-3.5 w-3.5" />{number(l.tickets_sold)} tickets sold</p>}
      </div>
      <div className="perforation mx-5" aria-hidden />
      <div className="flex items-center justify-between gap-3 p-5 pt-4">
        <div className="min-w-0 text-xs text-muted">
          <p className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> {date(l.next_draw_at)}</p>
          <Countdown to={l.next_draw_at} className="font-semibold text-ink" />
        </div>
        <Link href={`/lotteries/${l.slug}`} className={buttonClass('gold', 'sm')}>Enter now</Link>
      </div>
    </article>
  );
}

const TYPE_LABEL: Record<string, string> = { lowest_unique: 'Lowest unique bid', fixed_price: 'Prize competition', custom: 'Custom challenge' };

export function CompetitionCard({ c, participants, demo }: { c: Competition; participants?: number; demo?: boolean }) {
  return (
    <article className="ticket group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift motion-reduce:hover:translate-y-0">
      <div className="relative aspect-[16/10] overflow-hidden bg-surface">
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={c.product_image_url} alt="" className="p-6 transition-transform duration-500 group-hover:scale-[1.06]" />
        <div className="absolute left-3 top-3 flex gap-1.5"><Badge tone="navy">{TYPE_LABEL[c.type]}</Badge>{demo && <Badge tone="demo">Demo</Badge>}</div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-lg leading-snug">{c.title}</h3>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div><dt className="text-muted">Value</dt><dd className="font-semibold tabular">{money(c.product_value, c.currency, { compact: true })}</dd></div>
          <div><dt className="text-muted">Entry</dt><dd className="font-semibold tabular">{Number(c.participation_fee) === 0 ? 'Free' : money(c.participation_fee, c.currency)}</dd></div>
          <div><dt className="text-muted"><Users className="mr-0.5 inline h-3.5 w-3.5" />Players</dt><dd className="font-semibold tabular">{participants ?? c.result_summary?.participants ?? '—'}</dd></div>
        </dl>
        <p className="mt-4 line-clamp-2 text-sm text-muted">{c.description}</p>
      </div>
      <div className="perforation mx-5" aria-hidden />
      <div className="flex items-center justify-between gap-3 p-5 pt-4">
        <div className="text-xs text-muted">{c.status === 'open' ? <>Closes <Countdown to={c.closes_at} className="font-semibold text-ink" /></> : c.status === 'settled' ? 'Results published' : 'Closed'}</div>
        <Link href={`/bid-challenge/${c.slug}`} className={buttonClass(c.status === 'open' ? 'gold' : 'outline', 'sm')}>{c.status === 'open' ? 'Enter challenge' : 'View result'}</Link>
      </div>
    </article>
  );
}

export function WinnerCard({ w }: { w: Winner }) {
  const source = w.lottery?.title ?? w.competition?.title ?? 'Winnet draw';
  const currency = w.lottery?.currency ?? w.competition?.currency ?? 'USD';
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="relative aspect-[16/10] bg-surface">
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={w.prize_image_url} alt="" className="p-6" />
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-1 text-xs font-bold text-white"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>
      </div>
      <div className="p-5">
        <p className="font-display text-lg">{w.public_name}</p>
        <p className="text-sm text-muted">won {w.prize_label}{w.prize_value ? ` worth ${money(w.prize_value, currency)}` : ''}</p>
        <p className="mt-3 text-xs text-muted">{source}{w.draw ? `, draw #${w.draw.draw_number}, ${date(w.draw.scheduled_at)}` : ''}</p>
        {w.is_demo && <Badge tone="demo" className="mt-2">Demo result</Badge>}
      </div>
    </article>
  );
}
