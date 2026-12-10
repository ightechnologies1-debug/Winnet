import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPage } from '@/lib/data';
import { Markdown } from '@/components/Markdown';
import { PageHeader } from '@/components/ui';
import { date } from '@/lib/format';

// CMS pages: about, terms, privacy, responsible-play and any page the admin creates.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getPage((await params).slug);
  return p ? { title: p.seo?.title || p.title, description: p.seo?.description, alternates: { canonical: `/${p.slug}` } } : {};
}

export default async function CmsPageRoute({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPage((await params).slug);
  if (!p) notFound();
  return (
    <>
      <PageHeader title={p.title} />
      <article className="container py-12">
        <Markdown>{p.body}</Markdown>
        <p className="mt-12 text-xs text-muted">Last updated {date(p.updated_at)}</p>
      </article>
    </>
  );
}
