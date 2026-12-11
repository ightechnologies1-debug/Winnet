import 'server-only';
import { createServiceClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { getProvider } from '@/lib/payments';

export interface CheckoutRow { payment_id: string; amount: number; currency: string; status: string; provider: string; is_demo: boolean; failure_reason?: string | null }

/**
 * Hands a pending payment to its provider. Tickets are only issued when the
 * provider confirms server-side: inline for the demo provider (simulated),
 * or via a signed + re-verified webhook for real providers.
 */
export async function startPayment(row: CheckoutRow, description: string, email: string | null) {
  if (row.status !== 'pending') return { status: row.status, redirect: null as string | null };
  const provider = getProvider(row.provider);
  if (!provider) throw new Error('This payment method is not available.');

  const result = await provider.start({
    paymentId: row.payment_id,
    amount: Number(row.amount),
    currency: row.currency,
    description,
    customerEmail: email,
    successUrl: `${env.siteUrl}/checkout/complete?payment=${row.payment_id}`,
    cancelUrl: `${env.siteUrl}/checkout?cancelled=1`,
  });

  if (result.kind === 'manual') {
    return { status: 'pending', redirect: `/checkout/manual?payment=${row.payment_id}` };
  }
  if (result.kind === 'confirmed') {
    if (!provider.isDemo) throw new Error('Inline confirmation is only allowed for the demo provider.');
    const admin = createServiceClient();
    const { data, error } = await admin.rpc('confirm_payment', {
      p_payment: row.payment_id, p_provider_ref: result.providerRef, p_amount: Number(row.amount), p_currency: row.currency,
    });
    if (error) throw error;
    return { status: (data as { status: string }).status, redirect: null };
  }
  const admin = createServiceClient();
  await admin.from('payments').update({ provider_ref: result.providerRef }).eq('id', row.payment_id).eq('status', 'pending');
  return { status: 'pending', redirect: result.url };
}
