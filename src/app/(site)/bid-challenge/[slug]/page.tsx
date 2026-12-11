import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { getCompetition, getSettings } from '@/lib/data';
import { getViewer } from '@/lib/auth';
import { BidForm } from '@/components/BidForm';
import { PrizeImage } from '@/components/PrizeImage';
import { Countdown } from '@/components/Countdown';
import { Markdown } from '@/components/Markdown';
import { Badge, Card, LinkButton, Notice, StatusBadge } from '@/components/ui';
import { dateTime, money } from '@/lib/format';
import type { Bid } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await getCompetition((await params).slug);
  return c ? { title: c.title, description: c.description ?? undefined, alternates: { canonical: `/bid-challenge/${c.slug}` } } : { title: 'Challenge not found' };
}

export default async function CompetitionPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getCompetition((await params).slug);
  if (!c) notFound();
  const [settings, viewer] = await Promise.all([getSettings(), getViewer()]);
  let myBids: Bid[] = [];
  let allowance = c.max_bids_per_user;
  if (viewer.user && viewer.supabase) {
    const { data } = await viewer.supabase.from('bids').select('*').eq('competition_id', c.id).eq('user_id', viewer.user.id).order('created_at', { ascending: false });
    myBids = (data ?? []) as Bid[];
    if (Number(c.participation_fee) > 0) {
      const { data: entries } = await viewer.supabase.from('competition_entries').select('bids_allowed').eq('competition_id', c.id).eq('user_id', viewer.user.id);
      allowance = Math.min(c.max_bids_per_user, (entries ?? []).reduce((s, e: { bids_allowed: number }) => s + e.bids_allowed, 0));
    }
  }
  const open = c.status === 'open' && new Date(c.closes_at) > new Date() && new Date(c.opens_at) <= new Date();
  const remaining = Math.max(allowance - myBids.length, 0);
  const r = c.result_summary;
  const TYPE: Record<string, string> = { lowest_unique: 'Lowest unique bid', fixed_price: 'Prize competition', custom: 'Custom challenge' };

  return (
    <div className="container grid gap-10 py-10 lg:grid-cols-[1.1fr_0.9fr]">
      <div>
        <nav className="text-sm text-muted" aria-label="Breadcrumb"><Link href="/bid-challenge" className="hover:text-ink">Bid Challenge</Link></nav>
        <div className="mt-3 flex flex-wrap gap-2"><Badge tone="navy">{TYPE[c.type]}</Badge><StatusBadge status={c.status} />{settings.demo_mode && <Badge tone="demo">Demo</Badge>}</div>
        <h1 className="mt-4 font-display text-display-lg">{c.title}</h1>
        <div className="relative mt-6 aspect-[16/9] max-h-[420px] w-full overflow-hidden rounded-[24px] border border-line bg-surface">
          <div className="dot-grid absolute inset-0" />
          <PrizeImage src={c.product_image_url} alt={c.product_name} className="p-10" priority />
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div><dt className="text-muted">Product</dt><dd className="font-semibold">{c.product_name}</dd></div>
          <div><dt className="text-muted">Original value</dt><dd className="font-semibold">{money(c.product_value, c.currency)}</dd></div>
          <div><dt className="text-muted">Participation</dt><dd className="font-semibold">{Number(c.participation_fee) === 0 ? 'Free' : `${money(c.participation_fee, c.currency)} per ${c.bids_per_entry} bid${c.bids_per_entry > 1 ? 's' : ''}`}</dd></div>
          <div><dt className="text-muted">Deadline</dt><dd className="font-semibold">{dateTime(c.closes_at)}</dd></div>
        </dl>
        {c.description && <p className="mt-6 text-muted">{c.description}</p>}
        <h2 className="mt-10 font-display text-xl">Published rules</h2>
        <div className="mt-3"><Markdown>{c.rules}</Markdown></div>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
        {c.status === 'settled' && r ? (
          <Card className="p-6">
            <h2 className="font-display text-xl">Result</h2>
            {r.winner_public_name ? (
              <p className="mt-3 text-lg"><strong>{r.winner_public_name}</strong> won{r.winning_amount != null ? <> with a unique bid of <strong className="tabular">{money(r.winning_amount, c.currency)}</strong></> : ''}.</p>
            ) : <p className="mt-3">No winning bid: {c.type === 'lowest_unique' ? 'no amount was unique.' : 'there were no entries.'}</p>}
            <dl className="mt-5 grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-muted">Bids</dt><dd className="font-semibold tabular">{r.total_bids}</dd></div>
              <div><dt className="text-muted">Players</dt><dd className="font-semibold tabular">{r.participants}</dd></div>
              <div><dt className="text-muted">Unique</dt><dd className="font-semibold tabular">{r.unique_bids}</dd></div>
            </dl>
            <div className="mt-5 space-y-2 border-t border-line pt-4 text-xs">
              <p className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="h-4 w-4 text-success" /> Audit data</p>
              <p className="text-muted">{r.method}</p>
              <p className="break-all"><span className="text-muted">Seed commitment:</span> {r.seed_commit}</p>
              <p className="break-all"><span className="text-muted">Revealed seed:</span> {r.seed}</p>
              <p className="break-all"><span className="text-muted">Bids hash:</span> {r.bids_hash}</p>
            </div>
          </Card>
        ) : (
          <Card className="p-6">
            <p className="text-sm text-muted">{open ? 'Closes in' : 'Status'}</p>
            {open ? <Countdown to={c.closes_at} variant="blocks" className="mt-2" /> : <p className="mt-1 font-semibold">Bidding closed. Results will be published after verification.</p>}
            <div className="mt-6">
              {!open ? null : !viewer.user ? (
                <LinkButton href={`/login?next=/bid-challenge/${c.slug}`} size="lg" className="w-full">Sign in to bid</LinkButton>
              ) : Number(c.participation_fee) > 0 && remaining === 0 ? (
                <Notice tone="warn">{settings.paid_competitions_enabled ? 'Buy an entry to place bids.' : 'Paid entries are disabled until licensing is confirmed.'}</Notice>
              ) : (
                <BidForm competitionId={c.id} slug={c.slug} min={Number(c.min_bid)} max={Number(c.max_bid)} step={Number(c.bid_increment)} currency={c.currency} remaining={remaining} />
              )}
            </div>
            {c.seed_commit && <p className="mt-5 break-all text-xs text-muted">Seed commitment: {c.seed_commit}</p>}
          </Card>
        )}
        {myBids.length > 0 && (
          <Card className="p-6">
            <h2 className="font-display text-base">Your bids</h2>
            <ul className="mt-3 divide-y divide-line text-sm">
              {myBids.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2">
                  <span className="font-display tabular">{money(b.amount, c.currency)}</span>
                  <span className="text-xs text-muted">{b.is_winner ? <Badge tone="success">Winning bid</Badge> : b.is_unique == null ? 'Private until results' : b.is_unique ? 'Unique' : 'Not unique'}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </aside>
    </div>
  );
}
