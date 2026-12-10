import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBlogPost } from '@/lib/data';
import { Markdown } from '@/components/Markdown';
import { date } from '@/lib/format';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getBlogPost((await params).slug);
  return p ? { title: p.seo?.title || p.title, description: p.seo?.description || p.excerpt || undefined, alternates: { canonical: `/blog/${p.slug}` }, openGraph: { type: 'article', title: p.title, images: p.cover_url ? [p.cover_url] : undefined } } : {};
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getBlogPost((await params).slug);
  if (!p) notFound();
  const jsonLd = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, datePublished: p.published_at, author: { '@type': 'Organization', name: p.author_name ?? 'Winnet' }, mainEntityOfPage: `${env.siteUrl}/blog/${p.slug}` };
  return (
    <article className="container max-w-3xl py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Link href="/blog" className="text-sm text-muted hover:text-ink">Blog</Link>
      <h1 className="mt-3 font-display text-display-lg">{p.title}</h1>
      <p className="mt-3 text-sm text-muted">{date(p.published_at)}{p.author_name ? `, ${p.author_name}` : ''}</p>
      <div className="mt-8"><Markdown>{p.body}</Markdown></div>
    </article>
  );
}
