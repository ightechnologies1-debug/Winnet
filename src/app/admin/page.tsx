import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { Card, Notice, Stat } from '@/components/ui';
import { money, number } from '@/lib/format';

export const metadata = { title: 'Dashboard' };

export default async function AdminHome() {
  const { supabase } = await requireStaff('dashboard');
  const [settings, { data: s, error }] = await Promise.all([getSettings(), supabase.rpc('admin_stats')]);
  const st = (s ?? {}) as Record<string, number>;
  const cur = settings.currency;
  const queues: [string, number, string][] = [
    ['Draws due to run', st.draws_due, '/admin/draws'], ['Winners awaiting verification', st.winners_pending, '/admin/winners'],
    ['Open prize claims', st.claims_open, '/admin/claims'], ['Pending payments', st.pending_payments, '/admin/payments'],
    ['Open support tickets', st.support_open, '/admin/support'], ['Flagged accounts', st.flagged_users, '/admin/users?flagged=1'],
  ];
  return (
    <>
      <AdminTitle title="Platform overview" description="Live figures from the database. Demo and real-money revenue are always shown separately." />
      {error && <Notice tone="error">Could not load statistics.</Notice>}
      {!settings.real_money_enabled && <Notice tone="warn">Real-money purchases, paid bidding, deposits and withdrawals are disabled. Enable them only after licences are obtained for each operating jurisdiction (Platform settings).</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total users" value={number(st.total_users)} hint={`${number(st.new_users_7d)} new this week`} />
        <Stat label="Active lotteries" value={number(st.active_lotteries)} />
        <Stat label="Total tickets" value={number(st.total_tickets)} hint={`${number(st.tickets_7d)} this week`} />
        <Stat label="Active competitions" value={number(st.active_competitions)} />
        <Stat label="Completed draws" value={number(st.completed_draws)} />
        <Stat label="Winners" value={number(st.winners)} />
        <Stat label="Revenue (real)" value={money(st.revenue_real, cur)} hint={`Demo: ${money(st.revenue_demo, cur)}`} />
        <Stat label="Cashback campaigns" value={number(st.active_cashback)} hint={`${money(st.cashback_pending, cur)} pending`} />
      </div>
      <Card className="p-6">
        <h2 className="font-display text-lg">Work queues</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {queues.map(([l, n, href]) => (
            <li key={l}><Link href={href} className={`flex items-center justify-between rounded-xl border px-4 py-3 hover:border-gold ${n ? 'border-gold/60 bg-gold-soft' : 'border-line'}`}><span className="text-sm">{l}</span><span className="font-display text-lg tabular">{number(n)}</span></Link></li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted">Failed payments in the last 7 days: {number(st.failed_payments_7d)}</p>
      </Card>
    </>
  );
}
