import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { Badge, EmptyState, LinkButton, StatusBadge, Table } from '@/components/ui';
import { dateTime, money } from '@/lib/format';
import type { Bid } from '@/lib/types';

export default async function MyBids() {
  const { supabase, user } = await requireUser('/dashboard/bids');
  const { data } = await supabase.from('bids').select('*, competition:competitions(slug, title, status, closes_at, currency, type)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(300);
  const bids = (data ?? []) as Bid[];
  return (
    <>
      <DashHeader title="My Bids" subtitle="Bids stay private until a challenge is settled." />
      {bids.length ? (
        <Table head={['Placed', 'Challenge', 'Bid', 'Challenge status', 'Bid status']}>
          {bids.map((b) => (
            <tr key={b.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dateTime(b.created_at)}</td>
              <td className="px-4 py-3"><Link href={`/bid-challenge/${b.competition?.slug}`} className="font-semibold hover:underline">{b.competition?.title}</Link></td>
              <td className="px-4 py-3 font-display tabular">{money(b.amount, b.competition?.currency ?? 'USD')}</td>
              <td className="px-4 py-3"><StatusBadge status={b.competition?.status ?? 'open'} /></td>
              <td className="px-4 py-3">{b.is_winner ? <Badge tone="success">Winner</Badge> : b.is_unique == null ? <span className="text-muted">Private</span> : b.is_unique ? <Badge tone="gold">Unique</Badge> : <Badge>Not unique</Badge>}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="No bids yet" action={<LinkButton href="/bid-challenge">Enter a challenge</LinkButton>} />}
    </>
  );
}
