import type { Metadata } from 'next';
import Link from 'next/link';
import { PrizeImage } from '@/components/PrizeImage';
import { EmptyState, PageHeader } from '@/components/ui';
import { getBlogPosts } from '@/lib/data';
import { date } from '@/lib/format';

export const metadata: Metadata = { title: 'Blog', description: 'News, guides and updates from Winnet.' };
export const dynamic = 'force-dynamic';

export default async function BlogPage() {
  const posts = await getBlogPosts();
  return (
    <>
      <PageHeader title="Winnet blog" subtitle="Updates, guides and how our draws work." />
      <div className="container py-12">
        {posts.length ? (
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <article key={p.id} className="group">
                <Link href={`/blog/${p.slug}`} className="block">
                  <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-line bg-surface">
                    <div className="dot-grid absolute inset-0" />
                    {p.cover_url && <PrizeImage src={p.cover_url} alt="" className="object-cover" />}
                  </div>
                  <p className="mt-4 text-xs text-muted">{date(p.published_at)}{p.author_name ? `, ${p.author_name}` : ''}</p>
                  <h2 className="mt-1 font-display text-lg group-hover:text-gold-deep">{p.title}</h2>
                  {p.excerpt && <p className="mt-2 text-sm text-muted">{p.excerpt}</p>}
                </Link>
              </article>
            ))}
          </div>
        ) : <EmptyState title="No articles yet" />}
      </div>
    </>
  );
}
