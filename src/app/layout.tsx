import type { Metadata, Viewport } from 'next';
import { Manrope, Unbounded } from 'next/font/google';
import { CartProvider } from '@/components/cart/CartProvider';
import { themeScript } from '@/components/Theme';
import { getSettings } from '@/lib/data';
import { env } from '@/lib/env';
import './globals.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' });
const unbounded = Unbounded({ subsets: ['latin'], variable: '--font-unbounded', display: 'swap', weight: ['400', '500', '600', '700'] });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const title = s.seo.title || `${s.site_name} — ${s.tagline}`;
  const description = s.seo.description || 'Lotteries, prize competitions, the Winnet Bid Challenge, cashback and VIP rewards. Transparent, verifiable draws.';
  return {
    metadataBase: new URL(env.siteUrl),
    title: { default: title, template: `%s | ${s.site_name}` },
    description,
    keywords: s.seo.keywords,
    openGraph: { type: 'website', siteName: s.site_name, title, description, images: s.seo.og_image ? [s.seo.og_image] : ['/opengraph-image'] },
    twitter: { card: 'summary_large_image', title, description },
    alternates: { canonical: '/' },
  };
}

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#04060b' }],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} ${unbounded.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-gold focus:px-4 focus:py-2 focus:text-navy">Skip to content</a>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
