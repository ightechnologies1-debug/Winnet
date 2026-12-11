'use client';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Banknote, Car, Home, Smartphone, Sparkles, Ticket, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS: Record<string, typeof Car> = { cash: Banknote, cars: Car, houses: Home, technology: Smartphone, special: Sparkles };

/** Horizontally scrolling category chips with icons. */
export function CategoryStrip({ cats, active, hrefs, showAll = true }: {
  cats: { id: string; slug: string; name: string }[]; active?: string; hrefs?: Record<string, string>; showAll?: boolean;
}) {
  const reduce = useReducedMotion();
  const href = (slug?: string) => hrefs?.[slug ?? ''] ?? (slug ? `/lotteries?category=${slug}` : '/lotteries');
  const items = [...(showAll ? [{ id: 'all', slug: '', name: 'All' }] : []), ...cats];
  return (
    <motion.nav aria-label="Categories" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      initial={reduce ? false : 'hidden'} whileInView="show" viewport={{ once: true }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}>
      {items.map((c) => {
        const Icon = c.slug ? ICONS[c.slug] ?? Ticket : LayoutGrid;
        const on = (active ?? '') === c.slug;
        return (
          <motion.div key={c.id} className="snap-start" variants={{ hidden: { opacity: 0, y: 10, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 420, damping: 26 } } }}
            whileTap={{ scale: 0.94 }}>
            <Link href={href(c.slug || undefined)} aria-current={on ? 'page' : undefined}
              className={cn('group flex items-center gap-2 whitespace-nowrap rounded-full border py-1.5 pl-1.5 pr-3.5 text-xs font-semibold transition-colors sm:text-sm',
                on ? 'border-ink bg-ink text-bg' : 'border-line bg-card text-ink hover:border-gold')}>
              <span className={cn('flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-110',
                on ? 'bg-gold text-navy' : 'bg-gold-soft text-gold-deep')}>
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              {c.name}
            </Link>
          </motion.div>
        );
      })}
    </motion.nav>
  );
}

/** Slow, continuous ticker of upcoming draws. Pauses on hover; still for reduced motion. */
export function DrawTicker({ items }: { items: { slug: string; title: string; when: string }[] }) {
  if (!items.length) return null;
  const row = items.map((it) => (
    <Link key={it.slug} href={`/lotteries/${it.slug}`} className="inline-flex items-center gap-2 px-5 text-xs hover:text-gold">
      <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden /><span className="font-semibold">{it.title}</span><span className="text-white/60">{it.when}</span>
    </Link>
  ));
  return (
    <div className="group relative overflow-hidden border-y border-white/10 bg-navy py-2 text-white" aria-label="Upcoming draws">
      <div className="flex w-max animate-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none">
        <div className="flex shrink-0">{row}</div>
        <div className="flex shrink-0" aria-hidden>{row}</div>
      </div>
    </div>
  );
}
