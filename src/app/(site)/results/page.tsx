import type { Metadata } from 'next';
import Link from 'next/link';
import { BallRow } from '@/components/Ball';
import { EmptyState, PageHeader, Table } from '@/components/ui';
import { getPublishedDraws } from '@/lib/data';
import { dateTime, number } from '@/lib/format';

export const metadata: Metadata = { title: 'Results', description: 'Published Winnet draw results with verification data.' };
export const dynamic = 'force-dynamic';

export default async function ResultsPage() {
  const draws = await getPublishedDraws(60);
  return (
    <>
      <PageHeader title="Draw results" subtitle="Every published draw with its winning numbers, seed and ticket hash, so anyone can verify the outcome." />
      <div className="container py-10">
        {draws.length ? (
          <Table head={['Lottery', 'Draw', 'Date', 'Winning numbers', 'Tickets', '']}>
            {draws.map((d) => (
              <tr key={d.id}>
                <td className="px-4 py-3 font-semibold">{d.lottery?.title}</td>
                <td className="px-4 py-3">#{d.draw_number}</td>
                <td className="px-4 py-3 whitespace-nowrap">{dateTime(d.scheduled_at)}</td>
                <td className="px-4 py-3">{d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xs" /> : <span className="text-muted">No tickets</span>}</td>
                <td className="px-4 py-3 tabular">{number(d.total_tickets)}</td>
                <td className="px-4 py-3 text-right"><Link href={`/results/${d.id}`} className="font-semibold text-gold-deep underline-offset-4 hover:underline">Verify</Link></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState title="No results published yet" body="Results appear here as soon as each draw is published." />}
      </div>
    </>
  );
}
