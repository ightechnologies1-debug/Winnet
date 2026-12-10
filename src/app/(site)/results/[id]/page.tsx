import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDraw } from '@/lib/data';
import { BallRow } from '@/components/Ball';
import { Verifier } from '@/components/Verifier';
import { Card, Table } from '@/components/ui';
import { dateTime, money, number } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Draw result' };

export default async function DrawResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getDraw(id);
  if (!data || data.draw.status !== 'published' || !data.draw.lottery) notFound();
  const { draw: d, results } = data;
  const l = d.lottery!;
  return (
    <div className="container py-12">
      <nav className="text-sm text-muted" aria-label="Breadcrumb"><Link href="/results" className="hover:text-ink">Results</Link> / <Link href={`/lotteries/${l.slug}`} className="hover:text-ink">{l.title}</Link></nav>
      <h1 className="mt-3 font-display text-display-lg">{l.title}, draw #{d.draw_number}</h1>
      <p className="mt-2 text-muted">Drawn {dateTime(d.drawn_at)}. Published {dateTime(d.published_at)}. {number(d.total_tickets)} tickets in the draw.</p>

      <div className="relative mt-8 overflow-hidden rounded-[28px] border border-line bg-surface p-8">
        <div className="dot-grid absolute inset-0" aria-hidden />
        <div className="relative">
          <p className="text-sm text-muted">{l.mode === 'raffle' ? 'Winning ticket numbers' : 'Winning numbers'}</p>
          {d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xl" className="mt-4 gap-3" /> : <p className="mt-3 font-semibold">No tickets were sold for this draw.</p>}
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="font-display text-xl">Prize breakdown</h2>
          <div className="mt-4">
            <Table head={['Tier', 'Match', 'Winners', 'Prize']}>
              {results.map((r) => (
                <tr key={r.id}><td className="px-4 py-3">{r.label}</td><td className="px-4 py-3">{r.matches ?? '—'}</td><td className="px-4 py-3 tabular">{r.winners_count}</td><td className="px-4 py-3">{r.prize_amount != null ? money(r.prize_amount, l.currency) : r.prize_label}</td></tr>
              ))}
            </Table>
          </div>
          {d.livestream_url && <a href={d.livestream_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block font-semibold text-gold-deep underline">Watch the draw recording</a>}
        </section>
        <Card className="p-6">
          <h2 className="font-display text-xl">Verify this draw</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-muted">
            <li>Before sales closed we published the commitment, a SHA-256 fingerprint of a secret seed.</li>
            <li>At close we hashed every ticket ID in the draw, giving the ticket hash.</li>
            <li>The winning numbers come from sha256(seed:ticket hash:i), with rejection sampling.</li>
          </ol>
          <dl className="mt-5 space-y-3 text-xs">
            <div><dt className="text-muted">Commitment</dt><dd className="break-all font-mono">{d.seed_commit}</dd></div>
            <div><dt className="text-muted">Revealed seed</dt><dd className="break-all font-mono">{d.seed}</dd></div>
            <div><dt className="text-muted">Ticket hash</dt><dd className="break-all font-mono">{d.tickets_hash}</dd></div>
          </dl>
          <div className="mt-5">
            <Verifier published={d.winning_numbers ?? []} input={{ seed: d.seed ?? '', seedCommit: d.seed_commit, ticketsHash: d.tickets_hash ?? '', mode: l.mode, pickCount: l.pick_count, min: l.number_min, max: l.number_max, totalTickets: d.total_tickets ?? 0, winners: data.draw.lottery?.number_of_winners ?? 1 }} />
          </div>
        </Card>
      </div>
    </div>
  );
}
