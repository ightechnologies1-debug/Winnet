import type { Metadata } from 'next';
import Link from 'next/link';
import { Clock, ShieldCheck } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { Card, Notice, PageHeader, buttonClass } from '@/components/ui';
import { ManualPaymentForm } from '@/components/ManualPaymentForm';
import { money } from '@/lib/format';

export const metadata: Metadata = { title: 'Complete your transfer', robots: { index: false } };
export const dynamic = 'force-dynamic';

type ProviderConfig = { bank?: string; account_name?: string; account_number?: string; instructions?: string };

export default async function ManualPaymentPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams;
  const { supabase } = await requireUser('/dashboard/transactions');
  const { data: p } = await supabase.from('payments').select('*').eq('id', payment ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
  if (!p) return <div className="container py-16"><Notice tone="error">Payment not found. <Link className="underline" href="/dashboard/transactions">See your transactions</Link>.</Notice></div>;
  const { data: prov } = await supabase.from('payment_providers').select('name, config').eq('key', p.provider).maybeSingle();
  const cfg = (prov?.config ?? {}) as ProviderConfig;
  const code = `WN-${String(p.id).slice(0, 8).toUpperCase()}`;
  const submitted = Boolean(p.metadata?.manual?.reference);

  return (
    <>
      <PageHeader title="Complete your transfer" subtitle={`${prov?.name ?? 'Manual payment'} · ${money(p.amount, p.currency)}`} />
      <div className="container grid max-w-5xl gap-6 py-8 lg:grid-cols-[1fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-base">1. Send the exact amount</h2>
          <dl className="mt-4 divide-y divide-line rounded-xl border border-line text-sm">
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted">Amount</dt><dd className="font-display tabular">{money(p.amount, p.currency)}</dd></div>
            {cfg.bank && <div className="flex justify-between gap-4 p-3"><dt className="text-muted">Bank</dt><dd className="text-right font-semibold">{cfg.bank}</dd></div>}
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted">Account name</dt><dd className="text-right font-semibold">{cfg.account_name || '—'}</dd></div>
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted">{p.provider === 'telebirr' ? 'Telebirr number' : 'Account number'}</dt><dd className="text-right font-mono font-semibold">{cfg.account_number || '—'}</dd></div>
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted">Payment reason / note</dt><dd className="font-mono font-semibold text-gold-deep">{code}</dd></div>
          </dl>
          {cfg.instructions && <p className="mt-4 text-sm text-muted">{cfg.instructions}</p>}
          {!cfg.account_number && <Notice tone="warn" className="mt-4">This payment method is being set up. Please choose another method or contact support.</Notice>}
          <p className="mt-4 flex items-start gap-2 text-xs text-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />Only pay to the account shown here. Winnet staff will never ask you to send money to a personal number.</p>
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="font-display text-base">2. Tell us you paid</h2>
          {p.status !== 'pending' ? (
            <Notice tone={p.status === 'succeeded' ? 'success' : 'error'} className="mt-4">
              {p.status === 'succeeded' ? 'Your payment is confirmed and your tickets were issued.' : p.failure_reason ?? 'This payment was not approved.'}
            </Notice>
          ) : submitted ? (
            <div className="mt-4 rounded-xl border border-gold/40 bg-gold-soft p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold"><Clock className="h-4 w-4" /> Under review</p>
              <p className="mt-1 text-muted">Reference <span className="font-mono">{p.metadata.manual.reference}</span> was received. We usually confirm within a few hours during working hours, and we’ll notify you.</p>
            </div>
          ) : <ManualPaymentForm paymentId={p.id} />}
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/dashboard/transactions" className={buttonClass('outline', 'sm')}>My transactions</Link>
            <Link href="/lotteries" className={buttonClass('ghost', 'sm')}>Keep browsing</Link>
          </div>
        </Card>
      </div>
    </>
  );
}
