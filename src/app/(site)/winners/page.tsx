import type { Metadata } from 'next';
import Link from 'next/link';
import { WinnerCard } from '@/components/Cards';
import { EmptyState, LinkButton, PageHeader, buttonClass } from '@/components/ui';
import { getVerifiedWinners } from '@/lib/data';

export const metadata: Metadata = { title: 'Winner Center', description: 'Verified Winnet winners: cash, cars, houses, phones and electronics.' };
export const dynamic = 'force-dynamic';

const CATS: [string, string][] = [['', 'All winners'], ['cash', 'Cash'], ['car', 'Cars'], ['house', 'Houses'], ['phone', 'Phones'], ['electronics', 'Electronics']];

export default async function WinnersPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const winners = await getVerifiedWinners({ category: category || undefined });
  return (
    <>
      <PageHeader title="Winner Center" subtitle="Every winner listed here comes from a published draw and has passed identity verification. We never show sample or invented winners." />
      <div className="container py-10">
        <nav aria-label="Winner categories" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          {CATS.map(([k, l]) => <Link key={k} href={k ? `/winners?category=${k}` : '/winners'} className={buttonClass((category ?? '') === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}
        </nav>
        <div className="mt-8">
          {winners.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{winners.map((w) => <WinnerCard key={w.id} w={w} />)}</div>
            : <EmptyState title="No verified winners in this category yet" body="When a draw is published and the winner is verified, they appear here." action={<LinkButton href="/results" variant="outline">See draw results</LinkButton>} />}
        </div>
        <p className="mt-10 text-sm text-muted">Won a prize? Claim it from <Link href="/dashboard/winnings" className="underline">My Winnings</Link>.</p>
      </div>
    </>
  );
}
