import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';
import type {
  Announcement, Banner, BlogPost, CashbackCampaign, Category, CmsPage, Competition, Draw, DrawResult,
  Faq, HomeSection, Lottery, RewardTier, SiteSettings, Winner,
} from '@/lib/types';

export const DEFAULT_SETTINGS: SiteSettings = {
  site_name: 'WINNET', tagline: 'Play Your Numbers. Win Your Dreams.', currency: 'ETB',
  demo_mode: true, real_money_enabled: false, paid_competitions_enabled: false, withdrawals_enabled: false,
  deposits_enabled: false, cashback_redemption_enabled: false, gifting_enabled: true, wheel_enabled: true,
  min_age: 18, blocked_countries: [], allowed_countries: [], cashback_hold_days: 7,
  support_email: null, contact_phone: null, contact_address: null, social_links: {}, seo: {}, footer: {},
  legal_approval_reference: null,
};

const LOTTERY_SELECT = '*, category:lottery_categories(id, slug, name), prize:prizes(id, name, kind, brand, value, currency, image_url, description)';

async function db() {
  if (!isSupabaseConfigured()) return null;
  return createClient();
}

export const getSettings = cache(async (): Promise<SiteSettings> => {
  const s = await db();
  if (!s) return DEFAULT_SETTINGS;
  const { data } = await s.from('site_settings').select('*').eq('id', 1).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...(data ?? {}) } as SiteSettings;
});

export const getHomeSections = cache(async () => {
  const s = await db();
  if (!s) return new Map<string, HomeSection>();
  const { data } = await s.from('homepage_sections').select('*').eq('is_visible', true).order('sort_order');
  return new Map(((data ?? []) as HomeSection[]).map((x) => [x.key, x]));
});

export const getAnnouncements = cache(async () => {
  const s = await db();
  if (!s) return [] as Announcement[];
  const { data } = await s.from('announcements').select('*').order('created_at', { ascending: false }).limit(3);
  return (data ?? []) as Announcement[];
});

export async function getBanners(placement: string) {
  const s = await db();
  if (!s) return [] as Banner[];
  const { data } = await s.from('banners').select('*').eq('placement', placement).order('sort_order');
  return (data ?? []) as Banner[];
}

export const getCategories = cache(async () => {
  const s = await db();
  if (!s) return [] as Category[];
  const { data } = await s.from('lottery_categories').select('*').eq('is_active', true).order('sort_order');
  return (data ?? []) as Category[];
});

export type LotterySort = 'closing' | 'newest' | 'price_asc' | 'price_desc' | 'value_desc' | 'popular';

export async function getLotteries(opts: {
  category?: string; q?: string; sort?: LotterySort; featured?: boolean; mega?: boolean; limit?: number;
  frequency?: string; maxPrice?: number;
} = {}) {
  const s = await db();
  if (!s) return [] as Lottery[];
  let query = s.from('lotteries').select(LOTTERY_SELECT).eq('status', 'published');
  if (opts.featured) query = query.eq('is_featured', true);
  if (opts.mega !== undefined) query = query.eq('is_mega', opts.mega);
  if (opts.frequency) query = query.eq('draw_frequency', opts.frequency);
  if (opts.maxPrice != null) query = query.lte('ticket_price', opts.maxPrice);
  if (opts.category) {
    const { data: cat } = await s.from('lottery_categories').select('id').eq('slug', opts.category).maybeSingle();
    if (!cat) return [];
    query = query.eq('category_id', cat.id);
  }
  if (opts.q) {
    const term = opts.q.replace(/[%,()]/g, ' ').trim().slice(0, 60);
    if (term) query = query.or(`title.ilike.%${term}%,subtitle.ilike.%${term}%,description.ilike.%${term}%`);
  }
  switch (opts.sort) {
    case 'newest': query = query.order('created_at', { ascending: false }); break;
    case 'price_asc': query = query.order('ticket_price', { ascending: true }); break;
    case 'price_desc': query = query.order('ticket_price', { ascending: false }); break;
    case 'popular': query = query.order('tickets_sold', { ascending: false }); break;
    case 'value_desc': break; // sorted below by prize value
    default: query = query.order('next_draw_at', { ascending: true, nullsFirst: false });
  }
  if (opts.limit) query = query.limit(opts.limit);
  const { data } = await query;
  let rows = (data ?? []) as Lottery[];
  if (opts.sort === 'value_desc') rows = rows.sort((a, b) => prizeValue(b) - prizeValue(a));
  return rows;
}

export const prizeValue = (l: Lottery) => (l.is_mega ? Number(l.jackpot_amount) : Number(l.prize?.value ?? 0));

export const getLottery = cache(async (slug: string) => {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('lotteries').select(LOTTERY_SELECT).eq('slug', slug).maybeSingle();
  if (!data) return null;
  const lottery = data as Lottery;
  const [{ data: current }, { data: past }] = await Promise.all([
    s.from('draws').select('*').eq('lottery_id', lottery.id).eq('status', 'scheduled').order('scheduled_at').limit(1).maybeSingle(),
    s.from('draws').select('*').eq('lottery_id', lottery.id).eq('status', 'published').order('draw_number', { ascending: false }).limit(10),
  ]);
  return { lottery, currentDraw: (current as Draw | null) ?? null, pastDraws: (past ?? []) as Draw[] };
});

export async function getMegaLottery() {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('lotteries').select(LOTTERY_SELECT).eq('is_mega', true)
    .in('status', ['published', 'closed']).order('is_featured', { ascending: false }).limit(1).maybeSingle();
  return (data as Lottery | null) ?? null;
}

export async function getJackpotHistory(lotteryId: string) {
  const s = await db();
  if (!s) return [];
  const { data } = await s.from('jackpot_history').select('*, draw:draws(draw_number, scheduled_at, status)')
    .eq('lottery_id', lotteryId).order('created_at', { ascending: false }).limit(12);
  return (data ?? []) as { id: string; amount: number; won: boolean; rolled_over: boolean; created_at: string; draw: { draw_number: number; scheduled_at: string; status: string } | null }[];
}

export async function getTakenNumbers(lotteryId: string) {
  const s = await db();
  if (!s) return [] as number[];
  const { data } = await s.rpc('get_taken_numbers', { p_lottery: lotteryId });
  return (data ?? []) as number[];
}

export async function getCompetitions(status: ('open' | 'closed' | 'settled')[] = ['open']) {
  const s = await db();
  if (!s) return [] as (Competition & { participants?: number })[];
  const { data } = await s.from('competitions').select('*').in('status', status)
    .order('is_featured', { ascending: false }).order('closes_at');
  return (data ?? []) as Competition[];
}

export const getCompetition = cache(async (slug: string) => {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('competitions').select('*').eq('slug', slug).maybeSingle();
  return (data as Competition | null) ?? null;
});

export async function getVerifiedWinners(opts: { category?: string; limit?: number } = {}) {
  const s = await db();
  if (!s) return [] as Winner[];
  let q = s.from('winners')
    .select('*, lottery:lotteries(title, slug, currency), draw:draws(draw_number, scheduled_at), competition:competitions(title, slug, currency)')
    .eq('status', 'verified').order('verified_at', { ascending: false });
  if (opts.category) q = q.eq('category', opts.category);
  if (opts.limit) q = q.limit(opts.limit);
  const { data } = await q;
  return (data ?? []) as Winner[];
}

export async function getPublishedDraws(limit = 30) {
  const s = await db();
  if (!s) return [] as Draw[];
  const { data } = await s.from('draws')
    .select('*, lottery:lotteries(slug, title, mode, pick_count, number_min, number_max, image_url, currency, is_mega)')
    .eq('status', 'published').order('published_at', { ascending: false }).limit(limit);
  return (data ?? []) as Draw[];
}

export async function getDraw(id: string) {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('draws')
    .select('*, lottery:lotteries(slug, title, mode, pick_count, number_min, number_max, image_url, currency, is_mega, number_of_winners)')
    .eq('id', id).maybeSingle();
  if (!data) return null;
  const { data: results } = await s.from('draw_results').select('*').eq('draw_id', id).order('tier');
  return { draw: data as Draw & { lottery: Draw['lottery'] & { number_of_winners: number } }, results: (results ?? []) as DrawResult[] };
}

export async function getFaqs(homeOnly = false) {
  const s = await db();
  if (!s) return [] as Faq[];
  let q = s.from('faqs').select('*').eq('is_published', true).order('sort_order');
  if (homeOnly) q = q.eq('show_on_home', true).limit(6);
  const { data } = await q;
  return (data ?? []) as Faq[];
}

export async function getBlogPosts(limit = 24) {
  const s = await db();
  if (!s) return [] as BlogPost[];
  const { data } = await s.from('blog_posts').select('*').eq('is_published', true)
    .order('published_at', { ascending: false }).limit(limit);
  return (data ?? []) as BlogPost[];
}

export const getBlogPost = cache(async (slug: string) => {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('blog_posts').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
  return (data as BlogPost | null) ?? null;
});

export const getPage = cache(async (slug: string) => {
  const s = await db();
  if (!s) return null;
  const { data } = await s.from('pages').select('*').eq('slug', slug).maybeSingle();
  return (data as CmsPage | null) ?? null;
});

export async function getCashbackCampaigns() {
  const s = await db();
  if (!s) return [] as CashbackCampaign[];
  const { data } = await s.from('cashback_campaigns').select('*').eq('is_active', true).order('percentage', { ascending: false });
  return (data ?? []) as CashbackCampaign[];
}

export async function getRewardTiers() {
  const s = await db();
  if (!s) return [] as RewardTier[];
  const { data } = await s.from('reward_tiers').select('*').order('min_points');
  return (data ?? []) as RewardTier[];
}

export async function getRewardCampaigns() {
  const s = await db();
  if (!s) return [];
  const { data } = await s.from('reward_campaigns').select('*').eq('is_active', true).order('points', { ascending: false });
  return (data ?? []) as { id: string; name: string; type: string; points: number; points_per_unit: number; description: string | null }[];
}

export async function getWheelSegments() {
  const s = await db();
  if (!s) return [];
  const { data } = await s.from('wheel_segments').select('*').eq('is_active', true).order('sort_order');
  return (data ?? []) as { id: string; label: string; reward_points: number; weight: number; color: string | null }[];
}

export interface Testimonial { id: string; name: string; quote: string; rating: number | null; city: string | null; avatar_url: string | null; winner_id: string | null }
export const getTestimonials = cache(async (limit = 6) => {
  const s = await db();
  if (!s) return [] as Testimonial[];
  const { data } = await s.from('testimonials').select('id, name, quote, rating, city, avatar_url, winner_id')
    .eq('is_published', true).order('sort_order').order('created_at', { ascending: false }).limit(limit);
  return (data ?? []) as Testimonial[];
});
