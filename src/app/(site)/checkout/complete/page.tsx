import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { BallRow } from '@/components/Ball';
import { Badge, Card, LinkButton, buttonClass } from '@/components/ui';
import { money } from '@/lib/format';
import type { Ticket } from '@/lib/types';
import { getProvider } from '@/lib/payments';
import { createServiceClient } from '@/lib/supabase/admin';

/** When a player returns from Chapa before the webhook lands, confirm directly with the provider. */
async function reconcile(p: { id: string; provider: string; status: string; amount: number; currency: string }) {
  if (p.status !== 'pending') return false;
  const provider = getProvider(p.provider);
  if (!provider?.verifyByReference) return false;
  try {
    const ev = await provider.verifyByReference(p.id);
    if (!ev) return false;
    const admin = createServiceClient();
    if (ev.status === 'succeeded') await admin.rpc('confirm_payment', { p_payment: p.id, p_provider_ref: ev.providerRef, p_amount: ev.amount, p_currency: ev.currency });
    else await admin.rpc('fail_payment', { p_payment: p.id, p_reason: 'Payment was not completed' });
    return true;
  } catch { return false; }
}

export const metadata: Metadata = { title: 'Order status', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function CompletePage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { payment } = await searchParams;
  const { supabase } = await requireUser('/dashboard/tickets');
  let { data: p } = await supabase.from('payments').select('*').eq('id', payment ?? '00000000-0000-0000-0000-000000000000').maybeSingle();
  if (p && p.metadata?.manual === undefined && await reconcile(p)) {
    ({ data: p } = await supabase.from('payments').select('*').eq('id', p.id).maybeSingle());
  }
  if (!p) return <div className="container py-20"><Card className="p-8">Order not found. <Link className="underline" href="/dashboard/transactions">See your transactions</Link>.</Card></div>;
  const { data: tickets } = await supabase.from('tickets').select('*, lottery:lotteries(title, slug)').eq('payment_id', p.id);
  const status = p.status as string;
  return (
    <div className="container max-w-3xl py-16">
      <Card className="p-8">
        {status === 'succeeded' ? <CheckCircle2 className="h-10 w-10 text-success" /> : status === 'pending' ? <Clock className="h-10 w-10 text-gold-deep" /> : <XCircle className="h-10 w-10 text-danger" />}
        <h1 className="mt-4 font-display text-display-md">
          {status === 'succeeded' ? 'Your tickets are confirmed' : status === 'pending' ? 'Waiting for payment confirmation' : 'Order not completed'}
        </h1>
        <p className="mt-2 text-muted">
          {status === 'succeeded' ? `Paid ${money(p.amount, p.currency)}. Good luck in the draw!` : status === 'pending' ? 'We issue tickets only after the payment provider confirms. This usually takes a few seconds. Refresh this page shortly.' : p.failure_reason ?? 'The payment did not go through. You have not been charged.'}
        </p>
        {p.is_demo && <Badge tone="demo" className="mt-3">Demo purchase, no money taken</Badge>}
        {(tickets as Ticket[] | null)?.length ? (
          <ul className="mt-8 divide-y divide-line rounded-2xl border border-line">
            {(tickets as Ticket[]).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="font-mono text-xs text-muted">{t.ticket_code}</span>
                <span className="font-semibold">{t.lottery?.title}</span>
                <BallRow numbers={t.numbers} size="xs" className="ml-auto" />
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-8 flex flex-wrap gap-3">
          <LinkButton href="/dashboard/tickets">My tickets</LinkButton>
          {status === 'pending' && <Link href={`/checkout/complete?payment=${p.id}`} className={buttonClass('outline')}>Refresh status</Link>}
          <LinkButton href="/lotteries" variant="outline">Keep playing</LinkButton>
        </div>
      </Card>
    </div>
  );
}
