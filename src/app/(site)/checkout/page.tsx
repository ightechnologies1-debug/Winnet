import type { Metadata } from 'next';
import { CheckoutClient } from '@/components/CheckoutClient';
import { Notice, PageHeader } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { geoBlockReason } from '@/lib/geo';
import { getProvider } from '@/lib/payments';

export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const [{ supabase, profile }, settings, sp] = await Promise.all([requireUser('/checkout'), getSettings(), searchParams]);
  const { data } = await supabase.from('payment_providers').select('key, name, kind, gaming_approved').eq('is_enabled', true).order('sort_order');
  const providers = (data ?? []).filter((p: { key: string; kind: string; gaming_approved: boolean }) =>
    p.kind === 'demo' ? settings.demo_mode : settings.real_money_enabled && p.gaming_approved && getProvider(p.key) !== null);
  const geo = await geoBlockReason(settings);
  const blocker = geo
    ?? (profile?.is_suspended ? 'Your account is suspended. Please contact support.' : null)
    ?? (profile?.self_excluded_until && new Date(profile.self_excluded_until) > new Date() ? `You are self-excluded until ${profile.self_excluded_until.slice(0, 10)}.` : null)
    ?? (!profile?.date_of_birth ? 'Add your date of birth in Account Settings to verify your age before playing.' : null);
  return (
    <>
      <PageHeader title="Checkout" />
      <div className="container py-10">
        {blocker ? <Notice tone="error">{blocker}</Notice> : <CheckoutClient providers={providers} demoMode={settings.demo_mode} cancelled={sp.cancelled === '1'} />}
      </div>
    </>
  );
}
