import type { Metadata } from 'next';
import { StaggerGrid } from '@/components/Motion';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { LotteryCard } from '@/components/Cards';
import { EmptyState, PageHeader, inputClass, buttonClass } from '@/components/ui';
import { getCategories, getLotteries, getSettings, type LotterySort } from '@/lib/data';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'All Lotteries', description: 'Cash jackpots, cars, houses, technology and special draws.' };
export const dynamic = 'force-dynamic';

const SORTS: [LotterySort, string][] = [['closing', 'Closing soonest'], ['value_desc', 'Highest prize value'], ['popular', 'Most popular'], ['price_asc', 'Ticket price: low to high'], ['price_desc', 'Ticket price: high to low'], ['newest', 'Newest']];
const FREQ: [string, string][] = [['', 'Any draw type'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['holiday', 'Holiday'], ['special', 'Special'], ['once', 'One-off']];

export default async function LotteriesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const sort = (SORTS.find(([k]) => k === sp.sort)?.[0] ?? 'closing') as LotterySort;
  const [cats, settings, lotteries] = await Promise.all([
    getCategories(), getSettings(),
    getLotteries({ category: sp.category, q: sp.q, sort, frequency: sp.frequency || undefined, maxPrice: sp.max ? Number(sp.max) : undefined }),
  ]);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    const s = p.toString();
    return `/lotteries${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <PageHeader title="Lotteries" subtitle="Cash jackpots, cars, homes and the latest tech. Pick your numbers or let Quick Pick choose for you." />
      <div className="container py-10">
        <nav aria-label="Categories" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
          <Link href={qs({ category: undefined })} className={cn(buttonClass(!sp.category ? 'ink' : 'outline', 'sm'))}>All</Link>
          {cats.map((c) => <Link key={c.id} href={qs({ category: c.slug })} className={buttonClass(sp.category === c.slug ? 'ink' : 'outline', 'sm')}>{c.name}</Link>)}
        </nav>

        <form className="mt-6 grid gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
          {sp.category && <input type="hidden" name="category" value={sp.category} />}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <label htmlFor="q" className="sr-only">Search lotteries</label>
            <input id="q" name="q" defaultValue={sp.q} placeholder="Search prizes, e.g. Tesla" className={cn(inputClass, 'pl-9')} />
          </div>
          <label className="sr-only" htmlFor="sort">Sort</label>
          <select id="sort" name="sort" defaultValue={sort} className={inputClass}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label className="sr-only" htmlFor="frequency">Draw type</label>
          <select id="frequency" name="frequency" defaultValue={sp.frequency ?? ''} className={inputClass}>{FREQ.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label className="sr-only" htmlFor="max">Max ticket price</label>
          <select id="max" name="max" defaultValue={sp.max ?? ''} className={inputClass}>
            <option value="">Any ticket price</option><option value="0">Free</option><option value="2">Up to 2</option><option value="5">Up to 5</option><option value="20">Up to 20</option>
          </select>
          <button className={buttonClass('gold', 'md')}>Apply</button>
        </form>

        <p className="mt-6 text-sm text-muted" aria-live="polite">{lotteries.length} lotter{lotteries.length === 1 ? 'y' : 'ies'}</p>
        <div className="mt-4">
          {lotteries.length
            ? <StaggerGrid className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">{lotteries.map((l) => <LotteryCard key={l.id} l={l} demo={settings.demo_mode} />)}</StaggerGrid>
            : <EmptyState title="No lotteries match these filters" body="Try another category or clear your search." action={<Link href="/lotteries" className={buttonClass('outline')}>Clear filters</Link>} />}
        </div>
      </div>
    </>
  );
}
