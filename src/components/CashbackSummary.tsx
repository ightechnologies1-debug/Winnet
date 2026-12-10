import { Stat, Table, StatusBadge, EmptyState } from '@/components/ui';
import { money, date } from '@/lib/format';
import type { CashbackRecord } from '@/lib/types';

export function CashbackSummary({ records, currency }: { records: CashbackRecord[]; currency: string }) {
  const live = records.filter((r) => !r.is_demo);
  const sum = (rs: CashbackRecord[], st: CashbackRecord['status'][]) => rs.filter((r) => st.includes(r.status)).reduce((s, r) => s + Number(r.amount), 0);
  const demo = records.some((r) => r.is_demo);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total earned" value={money(sum(records, ['pending', 'available', 'redeemed']), currency)} hint={demo ? 'Includes demo cashback' : undefined} />
        <Stat label="Available" value={money(sum(records, ['available']), currency)} hint={live.length !== records.length ? `${money(sum(live, ['available']), currency)} redeemable (non-demo)` : undefined} />
        <Stat label="Pending confirmation" value={money(sum(records, ['pending']), currency)} />
      </div>
      {records.length ? (
        <Table head={['Date', 'Campaign', 'Purchase', 'Cashback', 'Status', 'Available from']}>
          {records.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-3">{date(r.created_at)}</td>
              <td className="px-4 py-3">{r.campaign?.name}{r.is_demo && <span className="ml-1 text-xs text-gold-deep">(demo)</span>}</td>
              <td className="px-4 py-3 tabular">{money(r.base_amount, currency)}</td>
              <td className="px-4 py-3 font-semibold tabular">{money(r.amount, currency)}</td>
              <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
              <td className="px-4 py-3">{date(r.available_at)}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState title="No cashback yet" body="Eligible purchases earn cashback under the active campaigns." />}
    </div>
  );
}
