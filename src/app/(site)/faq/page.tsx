import type { Metadata } from 'next';
import { FaqList } from '@/components/home/Sections';
import { PageHeader } from '@/components/ui';
import { getFaqs } from '@/lib/data';
import { humanize } from '@/lib/format';

export const metadata: Metadata = { title: 'FAQ', description: 'Answers about draws, tickets, the Bid Challenge, cashback, prizes and accounts.' };
export const dynamic = 'force-dynamic';

export default async function FaqPage() {
  const faqs = await getFaqs();
  const groups = [...new Set(faqs.map((f) => f.category))];
  const jsonLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageHeader title="Frequently asked questions" />
      <div className="container max-w-3xl space-y-10 py-12">
        {groups.map((g) => (
          <section key={g}><h2 className="mb-4 font-display text-xl">{humanize(g)}</h2><FaqList faqs={faqs.filter((f) => f.category === g)} /></section>
        ))}
      </div>
    </>
  );
}
