import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { EmptyState, LinkButton, StatusBadge, Table } from '@/components/ui';
import { dateTime, money } from '@/lib/format';

export default async function MyCompetitions() {
  const { supabase, user } = await requireUser('/dashboard/competitions');
  const { data } = await supabase.from('bids').select('competition_id, amount, is_winner, competition:competitions(slug, title, status, closes_at, currency, result_summary)').eq('user_id', user.id);
  const map = new Map<string, { slug: string; title: string; status: string; closes_at: string; currency: string; bids: number; won: boolean; result: string | null }>();
  for (const b of (data ?? []) as unknown as { competition_id: string; is_winner: boolean; competition: { slug: string; title: string; status: string; closes_at: string; currency: string; result_summary: { winning_amount?: number } | null } }[]) {
    const cur = map.get(b.competition_id) ?? { ...b.competition, bids: 0, won: false, result: b.competition.result_summary?.winning_amount != null ? money(b.competition.result_summary.winning_amount, b.competition.currency) : null };
    cur.bids++; cur.won ||= b.is_winner;
    map.set(b.competition_id, cur);
  }
  const rows = [...map.values()];
  return (
    <>
      <DashHeader title="My Competitions" subtitle="Bid Challenges you have entered." />
      {rows.length ? (
        <Table head={['Challenge', 'Your bids', 'Deadline', 'Status', 'Result']}>
          {rows.map((r) => (
            <tr key={r.slug}>
              <td className="px-4 py-3 font-semibold"><Link href={`/bid-challenge/${r.slug}`} className="hover:underline">{r.title}</Link></td>
              <td className="px-4 py-3 tabular">{r.bids}</td>
              <td className="px-4 py-3">{dateTime(r.closes_at)}</td>
              <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
              <td className="px-4 py-3">{r.won ? <strong className="text-success">You won</strong> : r.status === 'settled' ? `Winning bid ${r.result ?? '—'}` : 'Pending'}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="You have not entered a challenge yet" action={<LinkButton href="/bid-challenge">See open challenges</LinkButton>} />}
    </>
  );
}
