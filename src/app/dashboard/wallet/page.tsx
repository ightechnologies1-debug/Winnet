import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { WithdrawForm } from '@/components/dashboard/Forms';
import { Badge, Card, EmptyState, Notice, Stat, StatusBadge, Table } from '@/components/ui';
import { dateTime, humanize, money } from '@/lib/format';
import type { WalletTx } from '@/lib/types';

export default async function WalletPage() {
  const { supabase, user, profile } = await requireUser('/dashboard/wallet');
  const settings = await getSettings();
  const [{ data: w }, { data: tx }] = await Promise.all([
    supabase.from('wallets').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('wallet_transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100),
  ]);
  const cur = w?.currency ?? settings.currency;
  const list = (tx ?? []) as WalletTx[];
  const sum = (type: string) => list.filter((t) => t.type === type && !t.is_demo).reduce((s, t) => s + Number(t.amount), 0);
  return (
    <>
      <DashHeader title="My Wallet" subtitle="Balances, deposits, refunds and withdrawals." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Available balance" value={money(w?.available ?? 0, cur)} />
        <Stat label="Pending balance" value={money(w?.pending ?? 0, cur)} hint="Withdrawals in review" />
        <Stat label="Approved deposits" value={money(sum('deposit'), cur)} />
        <Stat label="Refunds" value={money(sum('refund'), cur)} />
      </div>
      {!settings.deposits_enabled || !settings.real_money_enabled ? <Notice tone="warn">Deposits and real-money balances are switched off until Winnet is licensed in your country. Demo purchases never touch your wallet.</Notice> : null}
      <Card className="p-6">
        <h2 className="font-display text-lg">Eligible withdrawals</h2>
        <p className="mt-1 text-sm text-muted">Withdrawals require verified identity ({profile?.kyc_status ?? 'unverified'}) and are reviewed by our finance team.</p>
        <div className="mt-4"><WithdrawForm enabled={settings.withdrawals_enabled && settings.real_money_enabled && profile?.kyc_status === 'verified'} currency={cur} /></div>
      </Card>
      <h2 className="font-display text-lg">Transaction history</h2>
      {list.length ? (
        <Table head={['Date', 'Type', 'Description', 'Amount', 'Balance after', 'Status']}>
          {list.map((t) => (
            <tr key={t.id}>
              <td className="px-4 py-3 whitespace-nowrap">{dateTime(t.created_at)}</td>
              <td className="px-4 py-3">{humanize(t.type)} {t.is_demo && <Badge tone="demo">Demo</Badge>}</td>
              <td className="px-4 py-3 text-muted">{t.description}</td>
              <td className={`px-4 py-3 font-semibold tabular ${Number(t.amount) >= 0 ? 'text-success' : ''}`}>{Number(t.amount) >= 0 ? '+' : ''}{money(t.amount, cur)}</td>
              <td className="px-4 py-3 tabular">{t.affects_balance && t.balance_after != null ? money(t.balance_after, cur) : <span className="text-muted">External</span>}</td>
              <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="No wallet activity yet" />}
    </>
  );
}
