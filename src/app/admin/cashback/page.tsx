import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { processCashbackAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Badge, Button, Stat, StatusBadge, Table, buttonClass } from '@/components/ui';
import { dateTime, money } from '@/lib/format';

export const metadata = { title: 'Cashback records' };

export default async function CashbackAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireStaff('cashback');
  const status = (await searchParams).status;
  const settings = await getSettings();
  let q = supabase.from('cashback_records').select('*, campaign:cashback_campaigns(name), profile:profiles(email)').order('created_at', { ascending: false }).limit(300);
  if (status) q = q.eq('status', status);
  const [{ data }, { data: totals }] = await Promise.all([q, supabase.from('cashback_records').select('amount, status')]);
  const sum = (s: string) => (totals ?? []).filter((t) => t.status === s).reduce((a, t) => a + Number(t.amount), 0);
  return (
    <>
      <AdminTitle title="Cashback records" description="Server-calculated ledger. Duplicate rewards are prevented per campaign and payment; refunds reverse cashback automatically."
        action={<><Link href="/admin/cashback-campaigns" className={buttonClass('outline', 'sm')}>Campaigns</Link><a href="/api/admin/export/cashback" className={buttonClass('outline', 'sm')}>Export CSV</a></>} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Pending" value={money(sum('pending'), settings.currency)} /><Stat label="Available" value={money(sum('available'), settings.currency)} />
        <Stat label="Redeemed" value={money(sum('redeemed'), settings.currency)} /><Stat label="Reversed" value={money(sum('reversed'), settings.currency)} />
      </div>
      <ActionForm action={processCashbackAction}><Button variant="ink" size="sm">Confirm cashback past its holding period now</Button></ActionForm>
      <nav className="flex flex-wrap gap-2">{[['', 'All'], ['pending', 'Pending'], ['available', 'Available'], ['redeemed', 'Redeemed'], ['reversed', 'Reversed']].map(([k, l]) => <Link key={k} href={k ? `?status=${k}` : '?'} className={buttonClass((status ?? '') === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      <Table head={['Created', 'Player', 'Campaign', 'Base', 'Cashback', 'Status', 'Available from']}>
        {(data ?? []).map((r: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
          <tr key={r.id}>
            <td className="px-4 py-3">{dateTime(r.created_at)}</td><td className="px-4 py-3">{r.profile?.email}</td>
            <td className="px-4 py-3">{r.campaign?.name} {r.is_demo && <Badge tone="demo">Demo</Badge>}</td>
            <td className="px-4 py-3 tabular">{money(r.base_amount, settings.currency)}</td><td className="px-4 py-3 font-semibold tabular">{money(r.amount, settings.currency)}</td>
            <td className="px-4 py-3"><StatusBadge status={r.status} /></td><td className="px-4 py-3">{dateTime(r.available_at)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
