import type { Metadata } from 'next';
import { getPage, getSettings } from '@/lib/data';
import { ContactForm } from '@/components/ContactForm';
import { Markdown } from '@/components/Markdown';
import { Card, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Contact Us' };
export const dynamic = 'force-dynamic';

export default async function ContactPage() {
  const [page, s] = await Promise.all([getPage('contact'), getSettings()]);
  return (
    <>
      <PageHeader title={page?.title ?? 'Contact Us'} />
      <div className="container grid gap-10 py-12 lg:grid-cols-[1fr_0.6fr]">
        <Card className="p-6 md:p-8"><ContactForm /></Card>
        <div className="space-y-6">
          {page?.body && <Markdown>{page.body}</Markdown>}
          <dl className="space-y-3 text-sm">
            {s.support_email && <div><dt className="text-muted">Email</dt><dd><a className="font-semibold underline" href={`mailto:${s.support_email}`}>{s.support_email}</a></dd></div>}
            {s.contact_phone && <div><dt className="text-muted">Phone</dt><dd className="font-semibold">{s.contact_phone}</dd></div>}
            {s.contact_address && <div><dt className="text-muted">Address</dt><dd className="font-semibold">{s.contact_address}</dd></div>}
          </dl>
        </div>
      </div>
    </>
  );
}
