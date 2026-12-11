import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { refundPaymentAction, reviewManualPaymentAction, reviewWithdrawalAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Badge, Button, StatusBadge, Table, buttonClass, inputClass } from '@/components/ui';
import { dateTime, humanize, money } from '@/lib/format';

export const metadata = { title: 'Payments' };
const TABS = [['review', 'Receipts to review'], ['all', 'All'], ['succeeded', 'Succeeded'], ['pending', 'Pending'], ['failed', 'Failed'], ['refunded', 'Refunded'], ['withdrawals', 'Withdrawals']];

export default async function PaymentsAdmin({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const { supabase } = await requireStaff('payments');
  const { tab = 'all', q } = await searchParams;
  const head = (
    <>
      <AdminTitle title="Payments" description="Tickets are issued only after server-side confirmation. Refunds release tickets and reverse cashback and points automatically." action={<><a href="/api/admin/export/payments" className={buttonClass('outline', 'sm')}>Export payments</a><a href="/api/admin/export/wallet" className={buttonClass('outline', 'sm')}>Export wallet ledger</a><Link href="/admin/payment-providers" className={buttonClass('outline', 'sm')}>Providers</Link></>} />
      <nav className="flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={buttonClass(tab === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      {tab !== 'withdrawals' && <form className="flex max-w-md gap-2"><input type="hidden" name="tab" value={tab} /><label htmlFor="pq" className="sr-only">Find payment</label><input id="pq" name="q" defaultValue={q} placeholder="Payment ID or provider reference" className={inputClass} /><button className={buttonClass('ink', 'md')}>Find</button></form>}
    </>
  );
  if (tab === 'review') {
    const { data } = await supabase.from('payments').select('*, profile:profiles(email, full_name, phone)')
      .eq('status', 'pending').not('metadata->manual', 'is', null).order('created_at', { ascending: true }).limit(200);
    const rows = (data ?? []) as Record<string, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
    const links = await Promise.all(rows.map(async (p) => {
      const path = p.metadata?.manual?.receipt_path as string | undefined;
      if (!path) return null;
      const { data: s } = await supabase.storage.from('receipts').createSignedUrl(path, 600);
      return s?.signedUrl ?? null;
    }));
    return (
      <>
        {head}
        <p className="text-sm text-muted">Check each reference and receipt against your Telebirr / bank statement before approving. Approving issues the tickets immediately.</p>
        {rows.length === 0 ? <p className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">No receipts waiting for review.</p> : (
          <Table head={['Submitted', 'Player', 'Method', 'Amount', 'Reference', 'Receipt', 'Decision']}>
            {rows.map((p, i) => (
              <tr key={p.id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap">{dateTime(p.metadata.manual.submitted_at)}<p className="font-mono text-xs text-muted">WN-{p.id.slice(0, 8).toUpperCase()}</p></td>
                <td className="px-4 py-3"><Link className="font-semibold hover:underline" href={`/admin/users/${p.user_id}`}>{p.profile?.full_name ?? p.profile?.email}</Link><p className="text-xs text-muted">{p.profile?.email}{p.profile?.phone ? ` · ${p.profile.phone}` : ''}</p></td>
                <td className="px-4 py-3">{humanize(p.provider)}</td>
                <td className="px-4 py-3 font-semibold tabular">{money(p.amount, p.currency)}</td>
                <td className="px-4 py-3 font-mono text-xs">{p.metadata.manual.reference}</td>
                <td className="px-4 py-3">{links[i] ? <a href={links[i]!} target="_blank" rel="noreferrer" className="font-semibold text-gold-deep underline">Open receipt</a> : <span className="text-muted">None</span>}</td>
                <td className="px-4 py-3">
                  <ActionForm action={reviewManualPaymentAction} className="space-y-2">
                    <input type="hidden" name="payment_id" value={p.id} />
                    <input name="note" placeholder="Note to player (for rejections)" aria-label="Note" className={`${inputClass} py-1.5 text-xs`} />
                    <div className="flex flex-wrap gap-2"><Button size="sm" name="decision" value="approve">Approve</Button><Button size="sm" variant="ghost" name="decision" value="reject">Reject</Button></div>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </>
    );
  }
  if (tab === 'withdrawals') {
    const { data } = await supabase.from('withdrawal_requests').select('*, profile:profiles!withdrawal_requests_user_id_fkey(email, full_name, kyc_status)').order('created_at', { ascending: false }).limit(200);
    return (
      <>
        {head}
        <Table head={['Requested', 'Player', 'Amount', 'Method', 'Status', 'Review']}>
          {(data ?? []).map((w: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
            <tr key={w.id} className="align-top">
              <td className="px-4 py-3">{dateTime(w.created_at)}</td>
              <td className="px-4 py-3"><Link className="font-semibold hover:underline" href={`/admin/users/${w.user_id}`}>{w.profile?.full_name}</Link><p className="text-xs text-muted">{w.profile?.email} · KYC {w.profile?.kyc_status}</p></td>
              <td className="px-4 py-3 font-semibold tabular">{money(w.amount)}</td>
              <td className="px-4 py-3">{humanize(w.method)}<p className="text-xs text-muted">{w.details?.account}</p></td>
              <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
              <td className="px-4 py-3">{['requested', 'approved'].includes(w.status) && (
                <ActionForm action={reviewWithdrawalAction} className="space-y-2">
                  <input type="hidden" name="request_id" value={w.id} />
                  <input name="note" placeholder="Note" aria-label="Note" className={`${inputClass} py-1.5 text-xs`} />
                  <div className="flex flex-wrap gap-2">{w.status === 'requested' && <Button size="sm" variant="outline" name="status" value="approved">Approve</Button>}<Button size="sm" name="status" value="paid">Mark paid</Button><Button size="sm" variant="ghost" name="status" value="rejected">Reject</Button></div>
                </ActionForm>
              )}</td>
            </tr>
          ))}
        </Table>
      </>
    );
  }
  let query = supabase.from('payments').select('*, profile:profiles(email)').order('created_at', { ascending: false }).limit(200);
  if (tab !== 'all') query = query.eq('status', tab);
  if (q && /^[0-9a-f-]{36}$/i.test(q)) query = query.or(`id.eq.${q},provider_ref.eq.${q}`);
  else if (q) query = query.eq('provider_ref', q.slice(0, 120));
  const { data } = await query;
  return (
    <>
      {head}
      <Table head={['Date', 'Reference', 'Player', 'Purpose', 'Provider', 'Amount', 'Status', '']}>
        {(data ?? []).map((p: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
          <tr key={p.id} className="align-top">
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(p.created_at)}</td>
            <td className="px-4 py-3 font-mono text-xs">{p.id.slice(0, 8).toUpperCase()}<p className="text-muted">{p.provider_ref?.slice(0, 18)}</p></td>
            <td className="px-4 py-3"><Link className="hover:underline" href={`/admin/users/${p.user_id}`}>{p.profile?.email}</Link></td>
            <td className="px-4 py-3">{humanize(p.purpose)}</td>
            <td className="px-4 py-3">{p.provider} {p.is_demo && <Badge tone="demo">Demo</Badge>}</td>
            <td className="px-4 py-3 font-semibold tabular">{money(p.amount, p.currency)}</td>
            <td className="px-4 py-3"><StatusBadge status={p.status} />{p.failure_reason && <p className="mt-1 max-w-[14rem] text-xs text-muted">{p.failure_reason}</p>}{p.metadata?.refund_required && <Badge tone="danger">Refund required</Badge>}</td>
            <td className="px-4 py-3">{p.status === 'succeeded' && (
              <ActionForm action={refundPaymentAction} confirm="Refund this payment? Tickets are released and cashback/points reversed." className="space-y-1">
                <input type="hidden" name="payment_id" value={p.id} />
                <input name="reason" placeholder="Reason" aria-label="Refund reason" className={`${inputClass} py-1.5 text-xs`} />
                <Button size="sm" variant="outline">Refund</Button>
              </ActionForm>
            )}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
