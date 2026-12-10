import { requireUser } from '@/lib/auth';
import { getRewardTiers, getSettings, getWheelSegments } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { Wheel } from '@/components/dashboard/Forms';
import { Card, EmptyState, Stat, Table } from '@/components/ui';
import { tierFor } from '@/lib/engine/cashback';
import { dateTime, number } from '@/lib/format';
import { env } from '@/lib/env';

export default async function MyRewards() {
  const { supabase, user, profile } = await requireUser('/dashboard/rewards');
  const today = new Date().toISOString().slice(0, 10);
  const [settings, tiers, segments, { data: ledger }, { data: spins }, { data: refs }] = await Promise.all([
    getSettings(), getRewardTiers(), getWheelSegments(),
    supabase.from('reward_ledger').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('wheel_spins').select('id').eq('user_id', user.id).eq('spun_on', today),
    supabase.from('referrals').select('status').eq('referrer_id', user.id),
  ]);
  const t = profile && tiers.length ? tierFor(tiers, profile.lifetime_points) : null;
  const link = `${env.siteUrl}/register?ref=${profile?.referral_code ?? ''}`;
  return (
    <>
      <DashHeader title="Rewards" subtitle="Points, levels, referrals and the daily wheel." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Points balance" value={number(profile?.reward_points)} />
        <Stat label="Level" value={t?.current.name ?? '—'} hint={t?.next ? `${number(t.next.min_points - (profile?.lifetime_points ?? 0))} points to ${t.next.name}` : 'Top level'} />
        <Stat label="Friends referred" value={refs?.length ?? 0} hint={`${(refs ?? []).filter((r) => r.status === 'rewarded').length} rewarded`} />
      </div>
      {t && <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gold" style={{ width: `${t.progress * 100}%` }} /></div>}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-display text-lg">Daily promotional wheel</h2>
          <div className="mt-4">{settings.wheel_enabled && segments.length ? <Wheel segments={segments} canSpin={!spins?.length} /> : <p className="text-muted">The wheel is not running right now.</p>}</div>
        </Card>
        <Card className="p-6">
          <h2 className="font-display text-lg">Refer a friend</h2>
          <p className="mt-2 text-sm text-muted">Share your link. When your friend verifies their account and makes their first purchase, you earn referral points.</p>
          <p className="mt-4 rounded-xl border border-line bg-surface p-3 font-mono text-sm break-all">{link}</p>
          <p className="mt-2 text-sm">Your code: <strong className="font-mono">{profile?.referral_code}</strong></p>
        </Card>
      </div>
      <h2 className="font-display text-lg">Points history</h2>
      {ledger?.length ? (
        <Table head={['Date', 'Reason', 'Points']}>
          {ledger.map((l: { id: string; created_at: string; reason: string; points: number; is_demo: boolean }) => (
            <tr key={l.id}><td className="px-4 py-3">{dateTime(l.created_at)}</td><td className="px-4 py-3">{l.reason}{l.is_demo ? ' (demo)' : ''}</td><td className={`px-4 py-3 font-semibold tabular ${l.points > 0 ? 'text-success' : 'text-danger'}`}>{l.points > 0 ? '+' : ''}{l.points}</td></tr>
          ))}
        </Table>
      ) : <EmptyState title="No points yet" />}
    </>
  );
}
