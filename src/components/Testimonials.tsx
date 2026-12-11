import Link from 'next/link';
import { BadgeCheck, MessageSquareQuote, Star } from 'lucide-react';
import { StaggerGrid } from '@/components/Motion';
import { SectionHeading, buttonClass } from '@/components/ui';
import type { Testimonial } from '@/lib/data';

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`h-3.5 w-3.5 ${i <= n ? 'fill-gold text-gold' : 'text-line'}`} aria-hidden />)}
    </span>
  );
}

/** Only real, moderated player reviews are shown. With none yet, we invite players to share theirs. */
export function TestimonialsBand({ items, title, subtitle }: { items: Testimonial[]; title?: string | null; subtitle?: string | null }) {
  return (
    <section className="border-y border-line bg-surface">
      <div className="container py-10 sm:py-14">
        <SectionHeading title={title ?? 'What players say'} subtitle={subtitle ?? 'Real reviews from Winnet players, checked by our team before they appear.'}
          action={<Link href="/dashboard#review" className={buttonClass('outline', 'sm')}>Write a review</Link>} />
        {items.length ? (
          <StaggerGrid className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3 [&>*]:w-[80%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto">
            {items.map((t) => (
              <figure key={t.id} className="flex h-full flex-col rounded-2xl border border-line bg-card p-5">
                <Stars n={t.rating ?? 5} />
                <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-ink/90">“{t.quote}”</blockquote>
                <figcaption className="mt-4 flex items-center gap-3 border-t border-line pt-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold-soft font-display text-sm text-gold-deep">{t.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{t.name}</span>
                    <span className="flex items-center gap-1 text-xs text-muted">{t.winner_id ? <><BadgeCheck className="h-3.5 w-3.5 text-success" /> Verified winner</> : 'Winnet player'}{t.city ? ` · ${t.city}` : ''}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </StaggerGrid>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-line bg-card p-6 sm:flex-row sm:items-center">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold-deep"><MessageSquareQuote className="h-6 w-6" aria-hidden /></span>
            <div className="flex-1">
              <p className="font-semibold">Be one of the first to share your experience</p>
              <p className="text-sm text-muted">We only show genuine reviews from real players. Played on Winnet? Tell others how it went.</p>
            </div>
            <Link href="/dashboard#review" className={buttonClass('gold', 'sm')}>Write a review</Link>
          </div>
        )}
      </div>
    </section>
  );
}
