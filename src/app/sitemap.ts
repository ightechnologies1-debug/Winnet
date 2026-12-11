import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';
import { getBlogPosts, getCompetitions, getLotteries, getPublishedDraws } from '@/lib/data';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.siteUrl.replace(/\/$/, '');
  const statics = ['', '/lotteries', '/mega-jackpot', '/bid-challenge', '/cashback', '/rewards', '/winners', '/results', '/how-it-works', '/about', '/contact', '/blog', '/faq', '/rules', '/terms', '/privacy', '/responsible-play'];
  const [lotteries, comps, posts, draws] = await Promise.all([getLotteries(), getCompetitions(['open', 'settled']), getBlogPosts(200), getPublishedDraws(200)]);
  return [
    ...statics.map((p) => ({ url: `${base}${p}`, changeFrequency: 'daily' as const, priority: p === '' ? 1 : 0.7 })),
    ...lotteries.map((l) => ({ url: `${base}/lotteries/${l.slug}`, changeFrequency: 'hourly' as const, priority: 0.9 })),
    ...comps.map((c) => ({ url: `${base}/bid-challenge/${c.slug}`, changeFrequency: 'hourly' as const, priority: 0.8 })),
    ...posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.published_at ?? undefined, priority: 0.5 })),
    ...draws.map((d) => ({ url: `${base}/results/${d.id}`, lastModified: d.published_at ?? undefined, priority: 0.4 })),
  ];
}
