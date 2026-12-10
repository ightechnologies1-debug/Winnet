import type { Metadata } from 'next';
import { getCashbackCampaigns, getSettings } from '@/lib/data';
import { getViewer } from '@/lib/auth';
import { CashbackSummary } from '@/components/CashbackSummary';
import { Card, LinkButton, Notice, PageHeader } from '@/components/ui';
import { date, money } from '@/lib/format';
import type { CashbackRecord } from '@/lib/types';

export const metadata: Metadata = { title: 'Cashback', description: 'Earn cashback on eligible Winnet purchases. Campaign terms, history and redemption.' };
export const dynamic = 'force-dynamic';

export default async function CashbackPage() {
  const [campaigns, settings, viewer] = await Promise.all([getCashbackCampaigns(), getSettings(), getViewer()]);
  let records: CashbackRecord[] = [];
  if (viewer.user && viewer.supabase) {
    const { data } = await viewer.supabase.from('cashback_records').select('*, campaign:cashback_campaigns(name)').eq('user_id', viewer.user.id).order('created_at', { ascending: false });
    records = (data ?? []) as CashbackRecord[];
  }
  return (
    <>
      <PageHeader title="Cashback" subtitle="Get a percentage of eligible purchases back. Cashback is promotional, follows published terms and is never a guaranteed return." />
      <div className="container space-y-14 py-12">
        <section>
          <h2 className="font-display text-display-md">Your cashback</h2>
          <div className="mt-6">
            {viewer.user ? <CashbackSummary records={records} currency={settings.currency} />
              : <Card className="flex flex-wrap items-center justify-between gap-4 p-6"><p className="text-muted">Sign in to see your earned, available and pending cashback.</p><LinkButton href="/login?next=/cashback">Sign in</LinkButton></Card>}
          </div>
        </section>

        <section>
          <h2 className="font-display text-display-md">Active campaigns</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {campaigns.map((c) => (
              <Card key={c.id} className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div><h3 className="font-display text-lg">{c.name}</h3><p className="mt-1 text-sm text-muted">{c.description}</p></div>
                  <span className="font-display text-3xl tabular text-gold-deep">{Number(c.percentage)}%</span>
                </div>
                <ul className="mt-5 space-y-1.5 text-sm text-muted">
                  <li>Applies to: {c.applies_to.join(', ')}</li>
                  {Number(c.min_spend) > 0 && <li>Minimum spend: {money(c.min_spend, settings.currency)}</li>}
                  {c.max_cashback_per_tx && <li>Maximum per purchase: {money(c.max_cashback_per_tx, settings.currency)}</li>}
                  {c.max_cashback_per_user && <li>Maximum per player: {money(c.max_cashback_per_user, settings.currency)}</li>}
                  {c.new_users_only && <li>First purchase only</li>}
                  <li>Runs {date(c.starts_at)}{c.ends_at ? ` to ${date(c.ends_at)}` : ', until further notice'}</li>
                </ul>
                {c.terms && <p className="mt-4 border-t border-line pt-4 text-xs text-muted">{c.terms}</p>}
              </Card>
            ))}
            {!campaigns.length && <p className="text-muted">No cashback campaigns are running right now.</p>}
          </div>
        </section>

        <section className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-display-md">How cashback works</h2>
            <ol className="mt-6 space-y-3">
              {['We check that the purchase is eligible under an active campaign.', 'Our server calculates the cashback and records it in your ledger.', `It stays pending for ${settings.cashback_hold_days} days in case the purchase is refunded.`, 'Then it becomes available under the campaign rules.'].map((t, i) => (
                <li key={t} className="flex gap-4 rounded-xl border border-line bg-card p-4"><span className="font-display text-gold-deep">{i + 1}</span><span>{t}</span></li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="font-display text-display-md">Redemption</h2>
            <div className="mt-6 space-y-4">
              {settings.cashback_redemption_enabled && settings.real_money_enabled
                ? <Notice tone="success">Available cashback can be moved to your wallet from your dashboard.</Notice>
                : <Notice tone="warn">Redemption opens only once legally approved terms are in place for your country. Until then, cashback is tracked in your ledger.</Notice>}
              <p className="text-sm text-muted">Refunded purchases reverse any related cashback. Duplicate or abusive claims are blocked automatically.</p>
              {viewer.user && <LinkButton href="/dashboard/cashback" variant="outline">Open my cashback</LinkButton>}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
