import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldCheck, Ticket, CalendarDays, Trophy } from 'lucide-react';
import { getLottery, getSettings, getTakenNumbers } from '@/lib/data';
import { getViewer } from '@/lib/auth';
import { NumberPicker } from '@/components/NumberPicker';
import { PrizeImage } from '@/components/PrizeImage';
import { Countdown } from '@/components/Countdown';
import { JackpotCounter } from '@/components/JackpotCounter';
import { BallRow } from '@/components/Ball';
import { Badge, Card, LinkButton, Notice } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { dateTime, money, number, date } from '@/lib/format';
import { jackpotOdds, ticketsRemaining } from '@/lib/engine/lottery';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const data = await getLottery((await params).slug);
  if (!data) return { title: 'Lottery not found' };
  const l = data.lottery;
  return {
    title: l.title,
    description: l.subtitle ?? l.description ?? undefined,
    alternates: { canonical: `/lotteries/${l.slug}` },
    openGraph: { title: l.title, description: l.subtitle ?? undefined, images: l.image_url ? [l.image_url] : undefined },
  };
}

export default async function LotteryPage({ params }: { params: Promise<{ slug: string }> }) {
  const data = await getLottery((await params).slug);
  if (!data) notFound();
  const { lottery: l, currentDraw, pastDraws } = data;
  const [settings, taken, viewer] = await Promise.all([getSettings(), l.mode === 'raffle' ? getTakenNumbers(l.id) : Promise.resolve([]), getViewer()]);
  const value = l.is_mega ? Number(l.jackpot_amount) : Number(l.prize?.value ?? 0);
  const remaining = ticketsRemaining(l.max_tickets, l.tickets_sold);
  const salesOpen = l.status === 'published' && !!currentDraw && (!l.sales_close_at || new Date(l.sales_close_at) > new Date()) && remaining !== 0;

  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Event', name: l.title, startDate: currentDraw?.scheduled_at ?? l.next_draw_at,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
    location: { '@type': 'VirtualLocation', url: `${env.siteUrl}/lotteries/${l.slug}` },
    image: l.image_url ? [new URL(l.image_url, env.siteUrl).toString()] : undefined,
    offers: { '@type': 'Offer', price: Number(l.ticket_price), priceCurrency: l.currency, url: `${env.siteUrl}/lotteries/${l.slug}` },
    organizer: { '@type': 'Organization', name: settings.site_name, url: env.siteUrl },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative overflow-hidden border-b border-line bg-surface">
        <div className="dot-grid absolute inset-0" aria-hidden />
        <div className="container relative grid gap-8 py-8 lg:grid-cols-2 lg:py-10">
          <div className="relative aspect-[16/10] overflow-hidden rounded-[24px] border border-line bg-card lg:self-center">
            <div className="dot-glow absolute inset-0" aria-hidden />
            <PrizeImage src={l.image_url || l.prize?.image_url} alt={l.prize?.name ?? l.title} className="p-10" priority sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
          <div className="flex flex-col justify-center">
            <nav aria-label="Breadcrumb" className="text-sm text-muted"><Link href="/lotteries" className="hover:text-ink">Lotteries</Link>{l.category && <> / <Link href={`/lotteries?category=${l.category.slug}`} className="hover:text-ink">{l.category.name}</Link></>}</nav>
            <div className="mt-3 flex flex-wrap gap-2">
              {settings.demo_mode && <Badge tone="demo">Demo</Badge>}
              <Badge>{l.mode === 'raffle' ? 'Pick a ticket number' : `Pick ${l.pick_count} of ${l.number_max - l.number_min + 1}`}</Badge>
              <Badge>{l.draw_frequency === 'once' ? 'One-off draw' : `${l.draw_frequency[0].toUpperCase()}${l.draw_frequency.slice(1)} draw`}</Badge>
            </div>
            <h1 className="mt-4 font-display text-display-lg">{l.title}</h1>
            {l.subtitle && <p className="mt-3 text-lg text-muted">{l.subtitle}</p>}
            <div className="mt-6">
              <p className="text-sm text-muted">{l.is_mega ? 'Current jackpot' : 'Prize value'}</p>
              {l.is_mega ? <JackpotCounter value={value} currency={l.currency} className="font-display text-display-lg" /> : <p className="font-display text-display-lg tabular">{value ? money(value, l.currency) : l.prize?.name}</p>}
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div><dt className="text-muted">Ticket</dt><dd className="font-semibold">{Number(l.ticket_price) === 0 ? 'Free' : money(l.ticket_price, l.currency)}</dd></div>
              <div><dt className="text-muted">Sold</dt><dd className="font-semibold tabular">{number(l.tickets_sold)}</dd></div>
              <div><dt className="text-muted">Remaining</dt><dd className="font-semibold tabular">{remaining == null ? 'Unlimited' : number(remaining)}</dd></div>
              <div><dt className="text-muted">Draw date</dt><dd className="font-semibold">{date(currentDraw?.scheduled_at ?? l.next_draw_at)}</dd></div>
            </dl>
            <div className="mt-6"><Countdown to={currentDraw?.scheduled_at ?? l.next_draw_at} variant="blocks" /></div>
          </div>
        </div>
      </section>

      <div className="container grid gap-10 py-12 lg:grid-cols-[1.3fr_0.7fr]">
        <section aria-labelledby="pick">
          <h2 id="pick" className="font-display text-display-md">{l.mode === 'raffle' ? 'Choose your ticket number' : 'Pick your numbers'}</h2>
          <Card className="mt-6 p-5 md:p-7">
            {!viewer.user && <Notice tone="info" className="mb-5">You can build your tickets now. <Link href={`/login?next=/lotteries/${l.slug}`} className="font-semibold underline">Sign in</Link> to check out.</Notice>}
            <NumberPicker
              lottery={{ id: l.id, slug: l.slug, title: l.title, mode: l.mode, number_min: l.number_min, number_max: l.number_max, pick_count: l.pick_count, ticket_price: Number(l.ticket_price), currency: l.currency, image_url: l.image_url, max_tickets_per_user: l.max_tickets_per_user }}
              taken={taken} open={salesOpen}
              closedReason={remaining === 0 ? 'This draw is sold out.' : 'Ticket sales for this draw are closed. Results appear here after the draw.'} />
          </Card>

          {l.description && <div className="mt-10"><h2 className="font-display text-xl">About this prize</h2><div className="mt-3"><Markdown>{l.description}</Markdown></div></div>}
          {l.rules && <div className="mt-10"><h2 className="font-display text-xl">Rules</h2><div className="mt-3"><Markdown>{l.rules}</Markdown></div></div>}
        </section>

        <aside className="space-y-6">
          {l.prize_structure?.length > 0 && l.mode === 'pick' && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-base"><Trophy className="h-4 w-4 text-gold-deep" /> Prize tiers</h2>
              <ul className="mt-4 divide-y divide-line text-sm">
                {l.prize_structure.map((t) => (
                  <li key={t.tier} className="flex justify-between gap-3 py-2.5">
                    <span>{t.label ?? `Match ${t.matches}`}</span>
                    <span className="font-semibold tabular">{t.prize_amount != null ? money(t.prize_amount, l.currency) : t.share_pct ? `${t.share_pct}% of jackpot` : t.prize_label ?? l.prize?.name}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">Odds of the top prize: 1 in {number(jackpotOdds(l))}</p>
            </Card>
          )}
          {currentDraw && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 font-display text-base"><ShieldCheck className="h-4 w-4 text-success" /> Draw commitment</h2>
              <p className="mt-2 text-sm text-muted">Draw #{currentDraw.draw_number} on {dateTime(currentDraw.scheduled_at)}. This fingerprint of the secret seed is fixed now and revealed after the draw so you can verify it.</p>
              <code className="mt-3 block break-all rounded-lg bg-surface p-3 text-xs">{currentDraw.seed_commit}</code>
              {currentDraw.livestream_url && <a href={currentDraw.livestream_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-gold-deep underline">Watch the live draw</a>}
            </Card>
          )}
          <Card className="p-6">
            <h2 className="flex items-center gap-2 font-display text-base"><CalendarDays className="h-4 w-4" /> Past draws</h2>
            {pastDraws.length ? (
              <ul className="mt-4 space-y-3">
                {pastDraws.map((d) => (
                  <li key={d.id}>
                    <Link href={`/results/${d.id}`} className="block rounded-xl border border-line p-3 hover:border-gold">
                      <p className="text-xs text-muted">Draw #{d.draw_number}, {date(d.scheduled_at)}</p>
                      {d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xs" className="mt-2" /> : <p className="mt-1 text-sm">No tickets sold</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-muted">This is the first draw.</p>}
          </Card>
          <Card className="p-6 text-sm text-muted">
            <p className="flex items-center gap-2 font-semibold text-ink"><Ticket className="h-4 w-4" /> Good to know</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              {l.max_tickets_per_user && <li>Maximum {l.max_tickets_per_user} tickets per player.</li>}
              <li>Numbers are validated and tickets are issued by our server only after payment is confirmed.</li>
              <li>Set spending limits any time in <Link href="/dashboard/settings" className="underline">Account Settings</Link>.</li>
            </ul>
          </Card>
          <LinkButton href="/results" variant="outline" className="w-full">All results</LinkButton>
        </aside>
      </div>
    </>
  );
}
