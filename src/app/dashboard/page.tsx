import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getRewardTiers, getSettings } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { BallRow } from '@/components/Ball';
import { Card, EmptyState, LinkButton, Notice, Stat, StatusBadge } from '@/components/ui';
import { money, relative, date } from '@/lib/format';
import { tierFor } from '@/lib/engine/cashback';
import type { Notification, Ticket } from '@/lib/types';
import { ReviewForm } from '@/components/ReviewForm';

export default async function Overview({ searchParams }: { searchParams: Promise<{ password?: string }> }) {
  const { supabase, user, profile } = await requireUser();
  const sp = await searchParams;
  const [settings, tiers, active, entries, cashback, wallet, notes, recent] = await Promise.all([
    getSettings(), getRewardTiers(),
    supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'active'),
    supabase.from('bids').select('competition_id').eq('user_id', user.id),
    supabase.from('cashback_records').select('amount, status').eq('user_id', user.id).in('status', ['pending', 'available']),
    supabase.from('wallets').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5),
    supabase.from('tickets').select('*, lottery:lotteries(title, slug), draw:draws(draw_number, scheduled_at, status)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(5),
  ]);
  const tier = profile && tiers.length ? tierFor(tiers, profile.lifetime_points) : null;
  const cbAvail = (cashback.data ?? []).filter((c) => c.status === 'available').reduce((s, c) => s + Number(c.amount), 0);
  const cbPending = (cashback.data ?? []).filter((c) => c.status === 'pending').reduce((s, c) => s + Number(c.amount), 0);
  const comps = new Set((entries.data ?? []).map((e) => e.competition_id)).size;

  return (
    <>
      <DashHeader title={`Hello, ${profile?.display_name || profile?.full_name?.split(' ')[0] || 'player'}`} subtitle={`Member since ${date(profile?.created_at)}. ${tier ? `${tier.current.name} level.` : ''}`} action={<LinkButton href="/lotteries">Play now</LinkButton>} />
      {sp.password === 'updated' && <Notice tone="success">Your password was updated.</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Active tickets" value={active.count ?? 0} />
        <Stat label="Competitions entered" value={comps} />
        <Stat label="Cashback available" value={money(cbAvail, settings.currency)} hint={`${money(cbPending, settings.currency)} pending`} />
        <Stat label="Reward points" value={(profile?.reward_points ?? 0).toLocaleString()} hint={tier?.next ? `${(tier.next.min_points - (profile?.lifetime_points ?? 0)).toLocaleString()} to ${tier.next.name}` : 'Top level'} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg">Recent tickets</h2><Link href="/dashboard/tickets" className="text-sm text-muted hover:text-ink">All tickets</Link></div>
          {(recent.data as Ticket[] | null)?.length ? (
            <ul className="mt-4 divide-y divide-line">
              {(recent.data as Ticket[]).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1"><p className="truncate font-semibold">{t.lottery?.title}</p><p className="text-xs text-muted">Draw #{t.draw?.draw_number}, {date(t.draw?.scheduled_at)}</p></div>
                  <BallRow numbers={t.numbers} size="xs" />
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          ) : <div className="mt-4"><EmptyState title="No tickets yet" body="Your tickets appear here after checkout." action={<LinkButton href="/lotteries" variant="outline">Find a draw</LinkButton>} /></div>}
        </Card>
        <Card className="p-6">
          <div className="flex items-center justify-between"><h2 className="font-display text-lg">Notifications</h2><Link href="/dashboard/notifications" className="text-sm text-muted hover:text-ink">View all</Link></div>
          <ul className="mt-4 space-y-3">
            {((notes.data ?? []) as Notification[]).map((n) => (
              <li key={n.id} className="flex gap-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-line' : 'bg-gold'}`} aria-hidden />
                <div className="min-w-0"><p className="text-sm font-semibold">{n.link ? <Link href={n.link} className="hover:underline">{n.title}</Link> : n.title}</p><p className="text-xs text-muted">{relative(n.created_at)}</p></div>
              </li>
            ))}
            {!notes.data?.length && <li className="text-sm text-muted">Nothing new.</li>}
          </ul>
        </Card>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="p-6"><h2 className="font-display text-base">Account</h2><dl className="mt-3 space-y-1.5 text-sm"><div className="flex justify-between"><dt className="text-muted">Email</dt><dd className="truncate pl-3">{user.email}</dd></div><div className="flex justify-between"><dt className="text-muted">Verification</dt><dd><StatusBadge status={profile?.kyc_status ?? 'unverified'} /></dd></div><div className="flex justify-between"><dt className="text-muted">Country</dt><dd>{profile?.country ?? '—'}</dd></div></dl></Card>
        <Card className="p-6"><h2 className="font-display text-base">Wallet</h2><p className="mt-3 font-display text-2xl tabular">{money(wallet.data?.available ?? 0, wallet.data?.currency ?? settings.currency)}</p><p className="text-xs text-muted">{money(wallet.data?.pending ?? 0, settings.currency)} pending</p><LinkButton href="/dashboard/wallet" variant="outline" size="sm" className="mt-4">Open wallet</LinkButton></Card>
        <Card className="p-6"><h2 className="font-display text-base">Eligible rewards</h2><p className="mt-3 text-sm text-muted">Spin the daily promotional wheel and share your referral code to earn points.</p><LinkButton href="/dashboard/rewards" variant="outline" size="sm" className="mt-4">Go to rewards</LinkButton></Card>
      </div>
      <Card id="review" className="scroll-mt-24 p-6">
        <h2 className="font-display text-lg">Share your experience</h2>
        <p className="mt-1 text-sm text-muted">Your review helps other players. Our team checks every review before it appears on the site.</p>
        <div className="mt-4 max-w-xl"><ReviewForm /></div>
      </Card>
    </>
  );
}
