import type { Metadata } from 'next';
import { CompetitionCard } from '@/components/Cards';
import { EmptyState, Notice, PageHeader } from '@/components/ui';
import { getCompetitions, getSettings } from '@/lib/data';
import { GameCompare } from '@/components/GameCompare';

export const metadata: Metadata = { title: 'Winnet Bid Challenge', description: 'Product competitions decided by the lowest unique bid and other transparent rules.' };
export const dynamic = 'force-dynamic';

export default async function BidChallengePage() {
  const [open, past, settings] = await Promise.all([getCompetitions(['open']), getCompetitions(['closed', 'settled']), getSettings()]);
  return (
    <>
      <PageHeader title="Winnet Bid Challenge" subtitle="Win phones, laptops, consoles and more by outsmarting the crowd. Every challenge publishes its rules, deadline and how the winner is decided.">
        <div className="mt-6 grid max-w-3xl gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-card p-4"><p className="font-semibold">Lowest unique bid</p><p className="mt-1 text-muted">The lowest amount chosen by exactly one player wins.</p></div>
          <div className="rounded-xl border border-line bg-card p-4"><p className="font-semibold">Prize competition</p><p className="mt-1 text-muted">Fixed entry price, winner drawn from a committed seed.</p></div>
          <div className="rounded-xl border border-line bg-card p-4"><p className="font-semibold">Custom challenge</p><p className="mt-1 text-muted">Special formats with rules published in full.</p></div>
        </div>
      </PageHeader>
      <div className="container py-8 sm:py-12">
        {!settings.paid_competitions_enabled && <Notice tone="warn" className="mb-8">Paid challenges are switched off until licensing is confirmed. Free-to-enter challenges are open.</Notice>}
        <h2 className="font-display text-display-md">Open challenges</h2>
        <div className="mt-6">
          {open.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{open.map((c) => <CompetitionCard key={c.id} c={c} demo={settings.demo_mode} />)}</div>
            : <EmptyState title="No open challenges right now" body="New challenges open regularly. Subscribe to our newsletter to hear first." />}
        </div>
        <div className="mt-14"><h2 className="font-display text-display-md">How is this different from a lottery?</h2><div className="mt-5"><GameCompare compact /></div></div>
        {past.length > 0 && (
          <>
            <h2 className="mt-16 font-display text-display-md">Past challenges</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{past.map((c) => <CompetitionCard key={c.id} c={c} />)}</div>
          </>
        )}
      </div>
    </>
  );
}
