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
  const free = Number(l.ticket_price) === 0;
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition duration-300 hover:-translate-y-1 hover:border-gold/50 hover:shadow-lift motion-reduce:hover:translate-y-0">
      <Link href={`/lotteries/${l.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-surface sm:aspect-[16/10]" tabIndex={-1} aria-hidden>
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={l.image_url || l.prize?.image_url} alt="" sizes="(max-width: 640px) 50vw, (max-width: 1280px) 33vw, 25vw" className="p-6 transition-transform duration-700 ease-out group-hover:scale-[1.07]" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent" aria-hidden />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1 sm:left-3 sm:top-3">
          {l.category && <Badge className="hidden sm:inline-flex">{l.category.name}</Badge>}
          {free && <Badge tone="gold">Free</Badge>}
          {demo && <Badge tone="demo">Demo</Badge>}
        </div>
        <p className="absolute bottom-1.5 left-2 font-display text-sm tabular text-white drop-shadow sm:bottom-2 sm:left-3 sm:text-base">{value ? money(value, l.currency, { compact: true }) : ''}</p>
      </Link>
      <div className="flex flex-1 flex-col p-2.5 sm:p-4">
        {l.category && <p className="mb-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-gold-deep sm:hidden">{l.category.name}</p>}
        <h3 className="line-clamp-2 font-display text-[0.8rem] leading-snug sm:text-base"><Link href={`/lotteries/${l.slug}`} className="hover:text-gold-deep">{l.title}</Link></h3>
        {(l.prize?.description || l.subtitle) && <p className="mt-1 hidden line-clamp-1 text-xs text-muted sm:block">{l.subtitle || l.prize?.description}</p>}
        <div className="mt-2 flex items-baseline justify-between text-[0.7rem] sm:mt-3 sm:text-xs">
          <span className="text-muted">Ticket</span>
          <span className="font-display text-xs tabular text-ink sm:text-sm">{free ? 'Free' : money(l.ticket_price, l.currency)}</span>
        </div>
        {pct !== null ? (
          <div className="mt-1.5 sm:mt-2">
            <div className="h-1 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gold transition-[width] duration-700" style={{ width: `${Math.max(pct, 2)}%` }} /></div>
            <p className="mt-1 flex justify-between text-[0.65rem] text-muted sm:text-[0.7rem]"><span>{number(l.tickets_sold)} sold</span><span>{number(remaining)} left</span></p>
          </div>
        ) : <p className="mt-1.5 text-[0.65rem] text-muted sm:text-[0.7rem]"><Ticket className="mr-1 inline h-3 w-3" />{number(l.tickets_sold)} sold</p>}
        <div className="mt-auto flex flex-col gap-2 pt-2.5 sm:flex-row sm:items-center sm:justify-between sm:pt-3">
          <div className="flex min-w-0 items-center gap-1 text-[0.65rem] text-muted sm:text-[0.7rem]">
            <CalendarDays className="h-3 w-3 shrink-0" aria-label={date(l.next_draw_at)} />
            <Countdown to={l.next_draw_at} className="truncate font-semibold text-ink" />
          </div>
          <Link href={`/lotteries/${l.slug}`} className={buttonClass('gold', 'sm', 'h-8 w-full px-3 text-xs sm:w-auto')}>Enter</Link>
        </div>
      </div>
    </article>
  );
}

const TYPE_LABEL: Record<string, string> = { lowest_unique: 'Lowest unique bid', fixed_price: 'Prize competition', custom: 'Custom challenge' };

export function CompetitionCard({ c, participants, demo }: { c: Competition; participants?: number; demo?: boolean }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition duration-300 hover:-translate-y-1 hover:border-gold/50 hover:shadow-lift motion-reduce:hover:translate-y-0">
      <div className="relative aspect-[16/10] overflow-hidden bg-surface">
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={c.product_image_url} alt="" className="p-6 transition-transform duration-500 group-hover:scale-[1.06]" />
        <div className="absolute left-3 top-3 flex gap-1.5"><Badge tone="navy">{TYPE_LABEL[c.type]}</Badge>{demo && <Badge tone="demo">Demo</Badge>}</div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-base leading-snug">{c.title}</h3>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div><dt className="text-muted">Value</dt><dd className="font-semibold tabular">{money(c.product_value, c.currency, { compact: true })}</dd></div>
          <div><dt className="text-muted">Entry</dt><dd className="font-semibold tabular">{Number(c.participation_fee) === 0 ? 'Free' : money(c.participation_fee, c.currency)}</dd></div>
          <div><dt className="text-muted"><Users className="mr-0.5 inline h-3.5 w-3.5" />Players</dt><dd className="font-semibold tabular">{participants ?? c.result_summary?.participants ?? '—'}</dd></div>
        </dl>
        <p className="mt-3 line-clamp-2 text-xs text-muted">{c.description}</p>
      </div>
      <div className="perforation mx-4" aria-hidden />
      <div className="flex items-center justify-between gap-3 p-4 pt-3">
        <div className="text-xs text-muted">{c.status === 'open' ? <>Closes <Countdown to={c.closes_at} className="font-semibold text-ink" /></> : c.status === 'settled' ? 'Results published' : 'Closed'}</div>
        <Link href={`/bid-challenge/${c.slug}`} className={buttonClass(c.status === 'open' ? 'gold' : 'outline', 'sm')}>{c.status === 'open' ? 'Enter challenge' : 'View result'}</Link>
      </div>
    </article>
  );
}

export function WinnerCard({ w }: { w: Winner }) {
  const source = w.lottery?.title ?? w.competition?.title ?? 'Winnet draw';
  const currency = w.lottery?.currency ?? w.competition?.currency ?? 'ETB';
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-card">
      <div className="relative aspect-[16/10] bg-surface">
        <div className="dot-grid absolute inset-0" />
        <PrizeImage src={w.prize_image_url} alt="" className="p-6" />
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-1 text-xs font-bold text-white"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>
      </div>
      <div className="p-3 sm:p-4">
        <p className="font-display text-sm sm:text-base">{w.public_name}</p>
        <p className="text-xs text-muted sm:text-sm">won {w.prize_label}{w.prize_value ? ` worth ${money(w.prize_value, currency)}` : ''}</p>
        <p className="mt-3 text-xs text-muted">{source}{w.draw ? `, draw #${w.draw.draw_number}, ${date(w.draw.scheduled_at)}` : ''}</p>
        {w.is_demo && <Badge tone="demo" className="mt-2">Demo result</Badge>}
      </div>
    </article>
  );
}
