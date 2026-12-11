import Link from 'next/link';
import { getCategories, getSettings } from '@/lib/data';
import { Logo } from '@/components/Logo';

const SOCIAL_LABELS: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', x: 'X', twitter: 'X', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', telegram: 'Telegram', whatsapp: 'WhatsApp' };

export async function Footer() {
  const [s, cats] = await Promise.all([getSettings(), getCategories()]);
  const social = Object.entries(s.social_links ?? {}).filter(([, url]) => typeof url === 'string' && url.startsWith('http'));
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-line bg-surface theme-fade">
      <div className="dot-grid absolute inset-0" aria-hidden />
      <div className="container relative grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo name={s.site_name} />
          <p className="mt-4 text-sm leading-relaxed text-muted">{s.footer.about || s.tagline}</p>
          <p className="mt-4 text-sm text-muted">{s.min_age}+ only. Play responsibly.{s.legal_approval_reference ? ` Licence: ${s.legal_approval_reference}.` : ''}</p>
          {social.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {social.map(([k, url]) => (
                <li key={k}><a href={url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold hover:border-gold">{SOCIAL_LABELS[k] ?? k}</a></li>
              ))}
            </ul>
          )}
        </div>
        <FooterCol title="Play" links={[['/lotteries', 'All lotteries'], ...cats.map((c) => [`/lotteries?category=${c.slug}`, c.name] as [string, string]), ['/mega-jackpot', 'Mega Jackpot'], ['/bid-challenge', 'Bid Challenge']]} />
        <FooterCol title="Winnet" links={[['/about', 'About us'], ['/how-it-works', 'How it works'], ['/winners', 'Winners'], ['/results', 'Results'], ['/blog', 'Blog'], ['/contact', 'Contact us']]} />
        <FooterCol title="Help" links={[['/faq', 'FAQ'], ['/responsible-play', 'Responsible play'], ['/rules', 'Official rules'], ['/terms', 'Terms and conditions'], ['/privacy', 'Privacy policy'], ['/dashboard/support', 'Support tickets']]} />
      </div>
      <div className="container relative flex flex-wrap justify-between gap-3 border-t border-line py-6 text-xs text-muted">
        <p>{s.footer.copyright || `© ${new Date().getFullYear()} ${s.site_name}. All rights reserved.`}</p>
        {s.support_email && <a href={`mailto:${s.support_email}`} className="hover:text-ink">{s.support_email}</a>}
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-display text-sm">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([href, label]) => <li key={href + label}><Link href={href} className="text-muted hover:text-ink">{label}</Link></li>)}
      </ul>
    </div>
  );
}
