import Link from 'next/link';
import { ShieldCheck, Shuffle, Trophy, UserPlus, Percent, Crown, ChevronDown } from 'lucide-react';
import { Ball } from '@/components/Ball';
import { Countdown } from '@/components/Countdown';
import { JackpotCounter } from '@/components/JackpotCounter';
import { PrizeImage } from '@/components/PrizeImage';
import { LotteryCard, CompetitionCard, WinnerCard } from '@/components/Cards';
import { NewsletterForm } from '@/components/Newsletter';
import { Sequence, SequenceItem, StaggerGrid, PopIn, DrawnBalls } from '@/components/Motion';
import { EmptyState, LinkButton, SectionHeading } from '@/components/ui';
import { money, date } from '@/lib/format';
import type { CashbackCampaign, Competition, Draw, Faq, HomeSection, Lottery, RewardTier, Winner } from '@/lib/types';

type S = HomeSection | undefined;

export function Hero({ s, mega, lastDraw, upcoming, demo }: { s: S; mega: Lottery | null; lastDraw: Draw | null; upcoming: Lottery[]; demo: boolean }) {
  const cfg = (s?.config ?? {}) as { secondary_cta_label?: string; secondary_cta_href?: string };
  return (
    <section className="relative overflow-hidden border-b border-line">
      <div className="dot-grid-animated absolute inset-0" aria-hidden />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-bg" aria-hidden />
      <div className="container relative grid items-center gap-10 py-10 md:py-14 lg:grid-cols-[1.1fr_0.9fr]">
        <Sequence>
          <SequenceItem><h1 className="font-display text-display-xl">{s?.title ?? 'Your Next Big Win Starts Here.'}</h1></SequenceItem>
          <SequenceItem><p className="mt-4 max-w-xl text-base leading-relaxed text-muted">{s?.subtitle ?? 'Discover exciting prize opportunities. Play, participate and make your dreams possible.'}</p></SequenceItem>
          <SequenceItem className="mt-6 flex flex-wrap gap-3">
            <LinkButton href={s?.cta_href ?? '/lotteries'} size="lg">{s?.cta_label ?? 'Explore Lotteries'}</LinkButton>
            <LinkButton href={cfg.secondary_cta_href ?? '/lotteries?sort=value_desc'} size="lg" variant="outline">{cfg.secondary_cta_label ?? 'Explore Prizes'}</LinkButton>
          </SequenceItem>
          {upcoming.length > 0 && (
            <SequenceItem className="mt-9">
              <h2 className="text-sm font-semibold text-muted">Upcoming draws</h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-card/80 backdrop-blur">
                {upcoming.map((l) => (
                  <li key={l.id}>
                    <Link href={`/lotteries/${l.slug}`} className="flex items-center gap-4 px-4 py-3 hover:bg-surface/70">
                      <span className="relative h-10 w-10 shrink-0"><PrizeImage src={l.image_url} alt="" sizes="40px" /></span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{l.title}</span>
                      <Countdown to={l.next_draw_at} className="text-sm text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </SequenceItem>
          )}
        </Sequence>

        {/* Featured jackpot: the signature moment — balls resting on a gold-lit patch of the grid */}
        {mega ? (
          <div className="relative">
            <div className="dot-glow absolute -inset-10 animate-glint" aria-hidden />
            <PopIn className="relative rounded-[24px] border border-line bg-card/90 p-6 shadow-lift backdrop-blur md:p-7">
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold">{mega.title}</p>
                {demo && <span className="rounded-full border border-dashed border-gold px-2.5 py-0.5 text-xs font-semibold text-gold-deep">Demo</span>}
              </div>
              <p className="mt-6 text-sm text-muted">Current jackpot</p>
              <JackpotCounter value={Number(mega.jackpot_amount)} currency={mega.currency} className="mt-1 block font-display text-[clamp(1.8rem,3.8vw,2.8rem)] leading-none tracking-[-0.04em]" />
              <p className="mt-3 text-sm text-muted">Pick {mega.pick_count} numbers from {mega.number_min} to {mega.number_max}. {money(mega.ticket_price, mega.currency)} per line.</p>
              <div className="mt-7">
                <p className="mb-2 text-sm text-muted">Next draw {date(mega.next_draw_at)}</p>
                <Countdown to={mega.next_draw_at} variant="blocks" />
              </div>
              {lastDraw?.winning_numbers?.length ? (
                <div className="mt-7 border-t border-line pt-5">
                  <p className="mb-3 text-sm text-muted">Last draw #{lastDraw.draw_number}</p>
                  <DrawnBalls className="flex flex-wrap gap-1.5">{lastDraw.winning_numbers.map((n, i) => <Ball key={i} n={n} size="md" />)}</DrawnBalls>
                </div>
              ) : null}
              <LinkButton href={`/lotteries/${mega.slug}`} size="lg" className="mt-7 w-full">Pick your numbers</LinkButton>
            </PopIn>
          </div>
        ) : (
          <div className="relative hidden lg:block" aria-hidden>
            <div className="dot-glow absolute -inset-10" />
            <div className="relative flex flex-wrap justify-center gap-3 p-10">{[7, 14, 21, 28, 35, 42].map((n, i) => <span key={n} className="animate-bob" style={{ animationDelay: `${i * 0.35}s` }}><Ball n={n} size="xl" tone={i % 2 ? 'navy' : 'gold'} /></span>)}</div>
          </div>
        )}
      </div>
    </section>
  );
}

export function LotteryRow({ s, lotteries, demo, fallbackTitle, href }: { s: S; lotteries: Lottery[]; demo: boolean; fallbackTitle: string; href: string }) {
  return (
    <section className="container py-8 sm:py-12">
      <SectionHeading title={s?.title ?? fallbackTitle} subtitle={s?.subtitle} action={<LinkButton href={s?.cta_href ?? href} variant="outline" size="sm">{s?.cta_label ?? 'View all'}</LinkButton>} />
      {lotteries.length
        ? <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">{lotteries.map((l) => <LotteryCard key={l.id} l={l} demo={demo} />)}</StaggerGrid>
        : <EmptyState title="New draws are on the way" body="Check back soon or browse all lotteries." action={<LinkButton href="/lotteries" variant="outline">Browse lotteries</LinkButton>} />}
    </section>
  );
}

export function MegaBand({ s, mega, demo }: { s: S; mega: Lottery | null; demo: boolean }) {
  if (!mega) return null;
  return (
    <section className="relative overflow-hidden bg-navy text-white">
      <div className="absolute inset-0 opacity-[0.16] [background-image:radial-gradient(circle,#fff_0.9px,transparent_1.3px)] [background-size:22px_22px]" aria-hidden />
      <div className="container relative grid items-center gap-10 py-12 md:grid-cols-2">
        <div>
          <h2 className="font-display text-display-lg">{s?.title ?? 'Mega Jackpot'}</h2>
          <p className="mt-3 max-w-md text-white/70">{s?.subtitle}</p>
          <JackpotCounter value={Number(mega.jackpot_amount)} currency={mega.currency} className="mt-5 block font-display text-[clamp(2rem,4.4vw,3.2rem)] leading-none text-gold" />
          {demo && <p className="mt-2 text-xs text-white/60">Demo jackpot configured by the administrator.</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href={s?.cta_href ?? '/mega-jackpot'} size="lg">{s?.cta_label ?? 'Play Mega Jackpot'}</LinkButton>
          </div>
        </div>
        <div className="md:justify-self-end">
          <p className="mb-3 text-sm text-white/70">Next draw</p>
          <div className="[&_div.rounded-xl]:border-white/15 [&_div.rounded-xl]:bg-white/5 [&_.text-muted]:text-white/60"><Countdown to={mega.next_draw_at} variant="blocks" /></div>
        </div>
      </div>
    </section>
  );
}

export function BidBand({ s, comps, demo }: { s: S; comps: Competition[]; demo: boolean }) {
  return (
    <section className="container py-8 sm:py-12">
      <SectionHeading title={s?.title ?? 'Winnet Bid Challenge'} subtitle={s?.subtitle} action={<LinkButton href={s?.cta_href ?? '/bid-challenge'} variant="outline" size="sm">{s?.cta_label ?? 'All challenges'}</LinkButton>} />
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-7">
          <div className="dot-grid absolute inset-0" aria-hidden />
          <div className="relative">
            <h3 className="font-display text-lg">How the lowest unique bid wins</h3>
            <p className="mt-2 text-sm text-muted">Four players bid. Two choose 10, so 10 is not unique. The lowest amount chosen by exactly one player wins.</p>
            <ul className="mt-6 space-y-2.5">
              {[['A', '10.00', false], ['B', '10.00', false], ['C', '15.00', true], ['D', '20.00', false]].map(([p, v, win]) => (
                <li key={p as string} className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${win ? 'border-gold bg-gold-soft' : 'border-line bg-card'}`}>
                  <span className="text-sm">Participant {p}</span>
                  <span className={`font-display tabular ${v === '10.00' ? 'text-muted line-through' : ''}`}>{v}</span>
                  {win ? <span className="text-xs font-bold text-gold-deep">Winner</span> : <span className="w-12" />}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {comps.slice(0, 2).map((c) => <CompetitionCard key={c.id} c={c} demo={demo} />)}
          {!comps.length && <EmptyState title="No open challenges right now" body="New product challenges open regularly." />}
        </div>
      </div>
    </section>
  );
}

export function CashbackBand({ s, campaigns, tiers }: { s: S; campaigns: CashbackCampaign[]; tiers: RewardTier[] }) {
  return (
    <section className="border-y border-line bg-surface">
      <div className="container grid gap-10 py-12 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-display-md">{s?.title ?? 'Cashback & Rewards'}</h2>
          <p className="mt-3 max-w-lg text-muted">{s?.subtitle}</p>
          <ul className="mt-8 space-y-3">
            {campaigns.slice(0, 3).map((c) => (
              <li key={c.id} className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-soft font-display text-gold-deep"><Percent className="h-5 w-5" /></span>
                <div className="min-w-0"><p className="font-semibold">{c.name}</p><p className="text-sm text-muted">{c.description}</p></div>
                <span className="ml-auto font-display text-xl tabular">{Number(c.percentage)}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">Promotional cashback with published terms. Not a guaranteed return.</p>
          <LinkButton href={s?.cta_href ?? '/rewards'} variant="outline" className="mt-6">{s?.cta_label ?? 'Learn about rewards'}</LinkButton>
        </div>
        <div className="self-center">
          <ol className="grid grid-cols-5 items-end gap-2" aria-label="Loyalty levels">
            {tiers.map((t, i) => (
              <li key={t.key} className="text-center">
                <div className="mx-auto flex items-end justify-center rounded-t-2xl border border-b-0 border-line bg-card" style={{ height: `${70 + i * 34}px` }}>
                  <Crown className="mb-3 h-5 w-5" style={{ color: t.color ?? undefined }} />
                </div>
                <p className="mt-2 text-xs font-semibold">{t.name}</p>
                <p className="text-[0.7rem] text-muted tabular">{t.min_points.toLocaleString()} pts</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function WinnersBand({ s, winners }: { s: S; winners: Winner[] }) {
  return (
    <section className="container py-8 sm:py-12">
      <SectionHeading title={s?.title ?? 'Recent Winners'} subtitle={s?.subtitle} action={<LinkButton href={s?.cta_href ?? '/winners'} variant="outline" size="sm">{s?.cta_label ?? 'Winner Center'}</LinkButton>} />
      {winners.length
        ? <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">{winners.map((w) => <WinnerCard key={w.id} w={w} />)}</StaggerGrid>
        : <EmptyState title="Our first winners will appear here" body="Only verified winners from real, published draws are shown. We never display sample winners." action={<LinkButton href="/results" variant="outline">See draw results</LinkButton>} />}
    </section>
  );
}

const STEP_ICONS = [UserPlus, Trophy, Shuffle, ShieldCheck];
export function HowItWorks({ s }: { s: S }) {
  const steps = ((s?.config as { steps?: { title: string; text: string }[] })?.steps) ?? [];
  return (
    <section className="container py-8 sm:py-12">
      <SectionHeading title={s?.title ?? 'How Winnet Works'} subtitle={s?.subtitle} />
      <ol className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {steps.map((st, i) => {
          const Icon = STEP_ICONS[i % STEP_ICONS.length];
          return (
            <li key={st.title} className="relative rounded-2xl border border-line bg-card p-6">
              <div className="flex items-center gap-3">
                <Ball n={i + 1} size="sm" tone={i === steps.length - 1 ? 'gold' : 'navy'} />
                <Icon className="h-5 w-5 text-muted" aria-hidden />
              </div>
              <h3 className="mt-5 font-display text-base">{st.title}</h3>
              <p className="mt-2 text-sm text-muted">{st.text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function FaqBlock({ s, faqs }: { s: S; faqs: Faq[] }) {
  if (!faqs.length) return null;
  return (
    <section className="container grid gap-10 py-12 lg:grid-cols-[0.8fr_1.2fr]">
      <div>
        <h2 className="font-display text-display-md">{s?.title ?? 'Frequently Asked Questions'}</h2>
        {s?.subtitle && <p className="mt-3 text-muted">{s.subtitle}</p>}
        <LinkButton href={s?.cta_href ?? '/faq'} variant="outline" className="mt-6">{s?.cta_label ?? 'All FAQs'}</LinkButton>
      </div>
      <FaqList faqs={faqs} />
    </section>
  );
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-card">
      {faqs.map((f) => (
        <details key={f.id} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
            {f.question}
            <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <p className="mt-3 text-muted">{f.answer}</p>
        </details>
      ))}
    </div>
  );
}

export function NewsletterBand({ s }: { s: S }) {
  return (
    <section className="container pb-8 pt-8">
      <div className="relative overflow-hidden rounded-[28px] border border-line bg-surface px-6 py-12 md:px-12">
        <div className="dot-grid absolute inset-0" aria-hidden />
        <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-lg">
            <h2 className="font-display text-display-md">{s?.title ?? 'Never miss a draw'}</h2>
            {s?.subtitle && <p className="mt-2 text-muted">{s.subtitle}</p>}
          </div>
          <NewsletterForm />
        </div>
      </div>
    </section>
  );
}
