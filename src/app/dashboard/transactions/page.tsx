import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { Badge, EmptyState, StatusBadge, Table } from '@/components/ui';
import { dateTime, humanize, money } from '@/lib/format';
import type { Payment } from '@/lib/types';

export default async function Transactions() {
  const { supabase, user } = await requireUser('/dashboard/transactions');
  const { data } = await supabase.from('payments').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
  const rows = (data ?? []) as Payment[];
  return (
    <>
      <DashHeader title="My Transactions" subtitle="Every order and payment, with its server-side status." />
      {rows.length ? (
        <Table head={['Date', 'Reference', 'For', 'Method', 'Amount', 'Status']}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dateTime(p.created_at)}</td>
              <td className="px-4 py-3 font-mono text-xs"><Link href={`/checkout/complete?payment=${p.id}`} className="hover:underline">{p.id.slice(0, 8).toUpperCase()}</Link></td>
              <td className="px-4 py-3">{humanize(p.purpose)}</td>
              <td className="px-4 py-3">{p.provider} {p.is_demo && <Badge tone="demo">Demo</Badge>}</td>
              <td className="px-4 py-3 font-semibold tabular">{money(p.amount, p.currency)}</td>
              <td className="px-4 py-3"><StatusBadge status={p.status} />{p.failure_reason && <p className="mt-1 max-w-xs text-xs text-muted">{p.failure_reason}</p>}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="No transactions yet" />}
    </>
  );
}
