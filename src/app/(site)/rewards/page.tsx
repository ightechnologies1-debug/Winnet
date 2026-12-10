import type { Metadata } from 'next';
import { Crown, Gift, Users, Cake, Sparkles } from 'lucide-react';
import { getRewardCampaigns, getRewardTiers } from '@/lib/data';
import { getViewer } from '@/lib/auth';
import { Card, LinkButton, PageHeader } from '@/components/ui';
import { tierFor } from '@/lib/engine/cashback';
import { number } from '@/lib/format';

export const metadata: Metadata = { title: 'Rewards & VIP', description: 'Earn points, climb from Bronze to Diamond, and unlock VIP benefits.' };
export const dynamic = 'force-dynamic';

const ICONS: Record<string, typeof Gift> = { purchase: Sparkles, referral: Users, signup: Gift, birthday: Cake, seasonal: Sparkles, promo: Gift };

export default async function RewardsPage() {
  const [tiers, campaigns, viewer] = await Promise.all([getRewardTiers(), getRewardCampaigns(), getViewer()]);
  const me = viewer.profile && tiers.length ? tierFor(tiers, viewer.profile.lifetime_points) : null;
  return (
    <>
      <PageHeader title="Winnet Rewards" subtitle="Earn points every time you play. The more you collect over time, the higher your level and the better your benefits." />
      <div className="container space-y-14 py-12">
        {me && viewer.profile && (
          <Card className="relative overflow-hidden p-6 md:p-8">
            <div className="dot-grid absolute inset-0 opacity-70" aria-hidden />
            <div className="relative flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="text-sm text-muted">Your level</p>
                <p className="font-display text-display-md">{me.current.name}</p>
                <p className="mt-1 text-sm text-muted">{number(viewer.profile.reward_points)} points to spend, {number(viewer.profile.lifetime_points)} earned in total</p>
              </div>
              <div className="w-full max-w-sm">
                <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gold" style={{ width: `${me.progress * 100}%` }} /></div>
                <p className="mt-2 text-sm text-muted">{me.next ? `${number(me.next.min_points - viewer.profile.lifetime_points)} points to ${me.next.name}` : 'Top level reached'}</p>
              </div>
              <LinkButton href="/dashboard/rewards" variant="outline">Open my rewards</LinkButton>
            </div>
          </Card>
        )}

        <section>
          <h2 className="font-display text-display-md">Loyalty levels</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-5">
            {tiers.map((t) => (
              <li key={t.key} className={`rounded-2xl border bg-card p-5 ${me?.current.key === t.key ? 'border-gold ring-2 ring-gold/30' : 'border-line'}`}>
                <Crown className="h-6 w-6" style={{ color: t.color ?? undefined }} aria-hidden />
                <h3 className="mt-3 font-display text-lg">{t.name}</h3>
                <p className="text-sm text-muted tabular">From {number(t.min_points)} points</p>
                <p className="mt-2 text-sm font-semibold">{Number(t.multiplier)}× points</p>
                <ul className="mt-3 space-y-1 text-sm text-muted">{t.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="font-display text-display-md">Ways to earn</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {campaigns.map((c) => {
              const Icon = ICONS[c.type] ?? Gift;
              return (
                <Card key={c.id} className="p-5">
                  <Icon className="h-5 w-5 text-gold-deep" aria-hidden />
                  <h3 className="mt-3 font-semibold">{c.name}</h3>
                  <p className="mt-1 text-sm text-muted">{c.description}</p>
                </Card>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted">Points have no cash value. Rewards and eligibility are set by Winnet and may change with notice.</p>
        </section>
        {!viewer.user && <LinkButton href="/register" size="lg">Create an account to start earning</LinkButton>}
      </div>
    </>
  );
}
