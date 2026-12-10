import { requireUser } from '@/lib/auth';
import { getCashbackCampaigns, getSettings } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { CashbackSummary } from '@/components/CashbackSummary';
import { RedeemButton } from '@/components/dashboard/Forms';
import { Card, LinkButton } from '@/components/ui';
import type { CashbackRecord } from '@/lib/types';

export default async function MyCashback() {
  const { supabase, user } = await requireUser('/dashboard/cashback');
  const [settings, campaigns, { data }] = await Promise.all([
    getSettings(), getCashbackCampaigns(),
    supabase.from('cashback_records').select('*, campaign:cashback_campaigns(name)').eq('user_id', user.id).order('created_at', { ascending: false }),
  ]);
  return (
    <>
      <DashHeader title="Cashback" subtitle={`Cashback is confirmed after a ${settings.cashback_hold_days}-day holding period.`} action={<LinkButton href="/cashback" variant="outline" size="sm">Campaign terms</LinkButton>} />
      <CashbackSummary records={(data ?? []) as CashbackRecord[]} currency={settings.currency} />
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div><h2 className="font-display text-lg">Redeem</h2><p className="text-sm text-muted">{campaigns.length} active campaign{campaigns.length === 1 ? '' : 's'}. Demo cashback cannot be redeemed.</p></div>
        <RedeemButton enabled={settings.cashback_redemption_enabled && settings.real_money_enabled} />
      </Card>
    </>
  );
}
