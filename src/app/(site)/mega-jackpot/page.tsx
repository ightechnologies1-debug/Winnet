import type { Metadata } from 'next';
import Link from 'next/link';
import { getJackpotHistory, getLottery, getMegaLottery, getSettings, getVerifiedWinners } from '@/lib/data';
import { JackpotCounter } from '@/components/JackpotCounter';
import { Countdown } from '@/components/Countdown';
import { BallRow } from '@/components/Ball';
import { WinnerCard } from '@/components/Cards';
import { Badge, Card, EmptyState, LinkButton, Table } from '@/components/ui';
import { date, money, number } from '@/lib/format';
import { jackpotOdds } from '@/lib/engine/lottery';

export const metadata: Metadata = { title: 'Mega Jackpot', description: 'Pick 6 numbers for a chance at the Winnet Mega Jackpot. Rolls over every week it is not won.' };
export const dynamic = 'force-dynamic';

export default async function MegaJackpotPage() {
  const mega = await getMegaLottery();
  if (!mega) {
    return <div className="container py-24"><EmptyState title="The Mega Jackpot is coming soon" body="Follow our newsletter to hear when it opens." action={<LinkButton href="/lotteries">Browse lotteries</LinkButton>} /></div>;
  }
  const [settings, detail, history, winners] = await Promise.all([getSettings(), getLottery(mega.slug), getJackpotHistory(mega.id), getVerifiedWinners({ category: 'cash', limit: 8 })]);
  const megaWinners = winners.filter((w) => w.lottery?.slug === mega.slug);
  const pastDraws = detail?.pastDraws ?? [];

  return (
    <>
      <section className="relative overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 animate-drift opacity-[0.16] [background-image:radial-gradient(circle,#fff_0.9px,transparent_1.3px)] [background-size:22px_22px]" aria-hidden />
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 opacity-80 [background-image:radial-gradient(circle,rgb(216_178_74)_1.2px,transparent_1.7px)] [background-size:22px_22px] [mask-image:radial-gradient(closest-side,#000,transparent)]" aria-hidden />
        <div className="container relative py-20 text-center md:py-28">
          {settings.demo_mode && <Badge tone="demo" className="mb-4 border-gold text-gold">Demo jackpot</Badge>}
          <h1 className="font-display text-display-md text-white/80">{mega.title}</h1>
          <JackpotCounter value={Number(mega.jackpot_amount)} currency={mega.currency} className="mt-4 block font-display text-[clamp(3rem,10vw,7rem)] leading-none tracking-[-0.05em] text-gold" />
          <p className="mx-auto mt-6 max-w-xl text-white/70">Pick {mega.pick_count} numbers from {mega.number_min} to {mega.number_max}. Match all {mega.pick_count} to win. If nobody does, the jackpot rolls over to the next draw.</p>
          <div className="mt-10 flex justify-center [&_div.rounded-xl]:border-white/15 [&_div.rounded-xl]:bg-white/5 [&_.text-muted]:text-white/60"><Countdown to={mega.next_draw_at} variant="blocks" /></div>
          <LinkButton href={`/lotteries/${mega.slug}`} size="lg" className="mt-10">Pick your numbers for {money(mega.ticket_price, mega.currency)}</LinkButton>
        </div>
      </section>

      <div className="container grid gap-10 py-14 lg:grid-cols-3">
        <Card className="p-6">
          <h2 className="font-display text-lg">Entry information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Price per line</dt><dd className="font-semibold">{money(mega.ticket_price, mega.currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Numbers</dt><dd className="font-semibold">{mega.pick_count} from {mega.number_min}–{mega.number_max}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Draws</dt><dd className="font-semibold capitalize">{mega.draw_frequency}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Jackpot odds</dt><dd className="font-semibold">1 in {number(jackpotOdds(mega))}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Jackpot growth</dt><dd className="font-semibold">{Number(mega.jackpot_growth_pct)}% of each ticket</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Starting jackpot</dt><dd className="font-semibold">{money(mega.jackpot_seed_amount, mega.currency)}</dd></div>
          </dl>
        </Card>
        <Card className="p-6 lg:col-span-2">
          <h2 className="font-display text-lg">Prize details</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {mega.prize_structure.map((t) => (
              <li key={t.tier} className="rounded-xl border border-line p-4">
                <p className="text-sm text-muted">{t.label}</p>
                <p className="mt-1 font-display text-xl tabular">{t.prize_amount != null ? money(t.prize_amount, mega.currency) : `${t.share_pct}% of jackpot`}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <section className="container pb-6">
        <h2 className="font-display text-display-md">Results and previous jackpots</h2>
        <div className="mt-6">
          {history.length || pastDraws.length ? (
            <Table head={['Draw', 'Date', 'Winning numbers', 'Jackpot', 'Outcome']}>
              {pastDraws.map((d) => {
                const h = history.find((x) => x.draw?.draw_number === d.draw_number);
                return (
                  <tr key={d.id}>
                    <td className="px-4 py-3"><Link className="font-semibold underline-offset-4 hover:underline" href={`/results/${d.id}`}>#{d.draw_number}</Link></td>
                    <td className="px-4 py-3">{date(d.scheduled_at)}</td>
                    <td className="px-4 py-3">{d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xs" /> : '—'}</td>
                    <td className="px-4 py-3 tabular">{h ? money(h.amount, mega.currency) : '—'}</td>
                    <td className="px-4 py-3">{h ? (h.won ? <Badge tone="success">Won</Badge> : <Badge tone="gold">Rolled over</Badge>) : '—'}</td>
                  </tr>
                );
              })}
            </Table>
          ) : <EmptyState title="No draws yet" body="The first Mega Jackpot draw results will be published here." />}
        </div>
      </section>

      <section className="container py-14">
        <h2 className="font-display text-display-md">Previous winners</h2>
        <div className="mt-6">
          {megaWinners.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{megaWinners.map((w) => <WinnerCard key={w.id} w={w} />)}</div>
            : <EmptyState title="No verified Mega Jackpot winners yet" body="Only verified winners are shown." />}
        </div>
      </section>
    </>
  );
}
