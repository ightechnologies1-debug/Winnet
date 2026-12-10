import type { Metadata } from 'next';
import { HowItWorks, FaqList } from '@/components/home/Sections';
import { Markdown } from '@/components/Markdown';
import { PageHeader, LinkButton } from '@/components/ui';
import { getFaqs, getHomeSections, getPage } from '@/lib/data';

export const metadata: Metadata = { title: 'How It Works', description: 'How to play, how draws are run and verified, and how prizes are claimed.' };
export const dynamic = 'force-dynamic';

export default async function HowItWorksPage() {
  const [sections, page, faqs] = await Promise.all([getHomeSections(), getPage('how-it-works'), getFaqs()]);
  return (
    <>
      <PageHeader title={page?.title ?? 'How It Works'} subtitle="From picking your numbers to claiming your prize, in plain language." />
      <HowItWorks s={sections.get('how_it_works')} />
      <div className="container grid gap-12 pb-10 lg:grid-cols-2">
        {page?.body && <Markdown>{page.body}</Markdown>}
        <div><h2 className="mb-4 font-display text-xl">Common questions</h2><FaqList faqs={faqs.slice(0, 6)} /></div>
      </div>
      <div className="container"><LinkButton href="/lotteries" size="lg">Explore lotteries</LinkButton></div>
    </>
  );
}
