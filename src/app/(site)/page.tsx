import { Hero, LotteryRow, MegaBand, BidBand, CashbackBand, WinnersBand, HowItWorks, FaqBlock, NewsletterBand } from '@/components/home/Sections';
import { getCashbackCampaigns, getCompetitions, getFaqs, getHomeSections, getLotteries, getMegaLottery, getPublishedDraws, getRewardTiers, getSettings, getVerifiedWinners } from '@/lib/data';
import type { ReactNode } from 'react';
import { CategoryStrip, DrawTicker } from '@/components/CategoryStrip';
import { getCategories, getTestimonials } from '@/lib/data';
import { TestimonialsBand } from '@/components/Testimonials';
import { GameCompare } from '@/components/GameCompare';
import { date } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [sections, settings, mega, featured, cars, houses, tech, comps, campaigns, tiers, winners, faqs, draws] = await Promise.all([
    getHomeSections(), getSettings(), getMegaLottery(), getLotteries({ featured: true, mega: false, limit: 6 }),
    getLotteries({ category: 'cars', limit: 3 }), getLotteries({ category: 'houses', limit: 3 }), getLotteries({ category: 'technology', limit: 3 }),
    getCompetitions(['open']), getCashbackCampaigns(), getRewardTiers(), getVerifiedWinners({ limit: 4 }), getFaqs(true), getPublishedDraws(20),
  ]);
  const demo = settings.demo_mode;
  const lastMegaDraw = mega ? draws.find((d) => d.lottery_id === mega.id) ?? null : null;
  const [soon, cats, testimonials] = await Promise.all([getLotteries({ limit: 10 }), getCategories(), getTestimonials(6)]);
  const upcoming = soon.filter((l) => !l.is_mega).slice(0, 3);
  const ticker = soon.filter((l) => l.next_draw_at).map((l) => ({ slug: l.slug, title: l.title, when: `Draw ${date(l.next_draw_at)}` }));

  const blocks: Record<string, ReactNode> = {
    hero: <>
      <Hero s={sections.get('hero')} mega={mega} lastDraw={lastMegaDraw} upcoming={upcoming} demo={demo} />
      <DrawTicker items={ticker} />
      <section className="container pt-6 sm:pt-8"><CategoryStrip cats={cats} /></section>
    </>,
    featured_lotteries: <LotteryRow s={sections.get('featured_lotteries')} lotteries={featured} demo={demo} fallbackTitle="Featured Lotteries" href="/lotteries" />,
    mega_jackpot: <MegaBand s={sections.get('mega_jackpot')} mega={mega} demo={demo} />,
    win_car: <LotteryRow s={sections.get('win_car')} lotteries={cars} demo={demo} fallbackTitle="Win a Car" href="/lotteries?category=cars" />,
    win_house: <LotteryRow s={sections.get('win_house')} lotteries={houses} demo={demo} fallbackTitle="Win a House" href="/lotteries?category=houses" />,
    win_smartphone: <LotteryRow s={sections.get('win_smartphone')} lotteries={tech} demo={demo} fallbackTitle="Win a Smartphone" href="/lotteries?category=technology" />,
    bid_challenge: <><BidBand s={sections.get('bid_challenge')} comps={comps} demo={demo} /><GameCompare /></>,
    cashback: <CashbackBand s={sections.get('cashback')} campaigns={campaigns} tiers={tiers} />,
    recent_winners: <><WinnersBand s={sections.get('recent_winners')} winners={winners} /><TestimonialsBand items={testimonials} /></>,
    how_it_works: <HowItWorks s={sections.get('how_it_works')} />,
    faq: <FaqBlock s={sections.get('faq')} faqs={faqs} />,
    newsletter: <NewsletterBand s={sections.get('newsletter')} />,
  };

  // Order and visibility come from the CMS; if the CMS is empty, show the default layout.
  const order = sections.size ? [...sections.values()].sort((a, b) => a.sort_order - b.sort_order).map((x) => x.key) : Object.keys(blocks);
  return <>{order.filter((k) => blocks[k]).map((k) => <div key={k}>{blocks[k]}</div>)}</>;
}
