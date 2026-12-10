import { NextResponse, type NextRequest } from 'next/server';
import { getProvider } from '@/lib/payments';
import { createServiceClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Payment webhooks. Each provider adapter verifies the signature AND re-fetches
 * the transaction from the provider API. Events are de-duplicated by event id,
 * and confirm_payment is idempotent, so retries are safe.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: key } = await params;
  const provider = getProvider(key);
  if (!provider || provider.isDemo) return NextResponse.json({ error: 'unknown provider' }, { status: 404 });

  const raw = await req.text();
  let event;
  try {
    event = await provider.verifyWebhook(req, raw);
  } catch (e) {
    console.error('webhook verification error', key, e);
    return NextResponse.json({ error: 'verification failed' }, { status: 400 });
  }
  if (!event) return NextResponse.json({ ignored: true }, { status: 200 });
  if (!/^[0-9a-f-]{36}$/i.test(event.paymentId)) return NextResponse.json({ error: 'bad reference' }, { status: 400 });

  const admin = createServiceClient();
  const { error: dupErr } = await admin.from('payment_events').insert({
    provider: key, event_id: event.eventId, payment_id: event.paymentId, type: event.type, payload: event.raw as object,
  });
  if (dupErr?.code === '23505') return NextResponse.json({ duplicate: true });
  if (dupErr) return NextResponse.json({ error: 'storage' }, { status: 500 });

  if (event.status === 'succeeded') {
    const { data, error } = await admin.rpc('confirm_payment', {
      p_payment: event.paymentId, p_provider_ref: event.providerRef, p_amount: event.amount, p_currency: event.currency,
    });
    if (error) return NextResponse.json({ error: 'confirm failed' }, { status: 500 }); // provider will retry
    const result = data as { status: string; reason?: string };
    if (result.status === 'failed' && provider.refund) {
      // Fulfilment failed after money was taken: refund automatically.
      try { await provider.refund(event.providerRef, event.amount, event.currency); } catch (e) { console.error('auto-refund failed', event.paymentId, e); }
    }
    return NextResponse.json({ ok: true, status: result.status });
  }
  await admin.rpc('fail_payment', { p_payment: event.paymentId, p_reason: `Provider reported ${event.type}` });
  return NextResponse.json({ ok: true, status: 'failed' });
}
