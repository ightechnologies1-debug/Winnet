// Row types for the tables the UI reads. Regenerate exact types with `npm run db:types`.
export type AppRole = 'super_admin' | 'lottery_manager' | 'finance_manager' | 'support_manager' | 'content_manager';
export type LotteryMode = 'pick' | 'raffle';
export type LotteryStatus = 'draft' | 'published' | 'closed' | 'drawn' | 'archived';
export type DrawStatus = 'scheduled' | 'closed' | 'drawn' | 'published' | 'cancelled';
export type TicketStatus = 'active' | 'won' | 'lost' | 'refunded' | 'void';

export interface SiteSettings {
  site_name: string; tagline: string; currency: string;
  demo_mode: boolean; real_money_enabled: boolean; paid_competitions_enabled: boolean;
  withdrawals_enabled: boolean; deposits_enabled: boolean; cashback_redemption_enabled: boolean;
  gifting_enabled: boolean; wheel_enabled: boolean; min_age: number;
  blocked_countries: string[]; allowed_countries: string[]; cashback_hold_days: number;
  support_email: string | null; contact_phone: string | null; contact_address: string | null;
  social_links: Record<string, string>; seo: { title?: string; description?: string; og_image?: string; keywords?: string };
  footer: { about?: string; copyright?: string }; legal_approval_reference: string | null;
}

export interface Category { id: string; slug: string; name: string; description: string | null; icon: string | null; image_url: string | null; sort_order: number; is_active: boolean }
export interface Prize { id: string; slug: string | null; name: string; kind: string; brand: string | null; description: string | null; value: number; currency: string; image_url: string | null }

export interface PrizeTier { tier: number; matches?: number; label?: string; prize_amount?: number; share_pct?: number; prize_label?: string }

export interface Lottery {
  id: string; slug: string; title: string; subtitle: string | null; description: string | null;
  category_id: string | null; prize_id: string | null; image_url: string | null;
  mode: LotteryMode; number_min: number; number_max: number; pick_count: number;
  ticket_price: number; currency: string; max_tickets: number | null; max_tickets_per_user: number | null;
  tickets_sold: number; draw_frequency: string; is_featured: boolean; is_mega: boolean; is_promotional: boolean;
  jackpot_amount: number; jackpot_seed_amount: number; jackpot_growth_pct: number; number_of_winners: number;
  prize_structure: PrizeTier[]; sales_open_at: string | null; sales_close_at: string | null; next_draw_at: string | null;
  status: LotteryStatus; rules: string | null; sort_order: number; created_at: string;
  category?: Category | null; prize?: Prize | null;
}

export interface Draw {
  id: string; lottery_id: string; draw_number: number; scheduled_at: string; status: DrawStatus;
  seed_commit: string; seed: string | null; tickets_hash: string | null; total_tickets: number | null;
  winning_numbers: number[] | null; winning_ticket_ids: string[]; jackpot_at_draw: number | null;
  livestream_url: string | null; drawn_at: string | null; published_at: string | null;
  lottery?: Pick<Lottery, 'slug' | 'title' | 'mode' | 'pick_count' | 'number_min' | 'number_max' | 'image_url' | 'currency' | 'is_mega'> | null;
}

export interface DrawResult { id: string; draw_id: string; tier: number; label: string; matches: number | null; winners_count: number; prize_amount: number | null; prize_label: string | null }

export interface Ticket {
  id: string; ticket_code: string; lottery_id: string; draw_id: string; numbers: number[]; raffle_number: number | null;
  is_quick_pick: boolean; price: number; status: TicketStatus; matched: number | null; prize_tier: number | null;
  is_demo: boolean; gifted_by: string | null; created_at: string;
  lottery?: Pick<Lottery, 'slug' | 'title' | 'image_url' | 'currency'> | null;
  draw?: Pick<Draw, 'draw_number' | 'scheduled_at' | 'status' | 'winning_numbers'> | null;
}

export type CompetitionType = 'lowest_unique' | 'fixed_price' | 'custom';
export interface Competition {
  id: string; slug: string; title: string; description: string | null; type: CompetitionType;
  prize_id: string | null; product_name: string; product_image_url: string | null; product_value: number;
  participation_fee: number; bids_per_entry: number; currency: string; min_bid: number; max_bid: number; bid_increment: number;
  max_bids_per_user: number; max_participants: number | null; opens_at: string; closes_at: string;
  status: 'draft' | 'open' | 'closed' | 'settled' | 'cancelled'; rules: string; winner_selection: string | null;
  seed_commit: string | null; seed: string | null; winner_user_id: string | null; is_featured: boolean;
  result_summary: {
    method?: string; total_bids?: number; participants?: number; unique_bids?: number; winning_amount?: number | null;
    winner_public_name?: string | null; seed_commit?: string; seed?: string; bids_hash?: string; settled_at?: string;
  } | null;
  settled_at: string | null;
}

export interface Bid { id: string; competition_id: string; amount: number; is_winner: boolean; is_unique: boolean | null; created_at: string; competition?: Pick<Competition, 'slug' | 'title' | 'status' | 'closes_at' | 'currency' | 'type'> | null }

export interface Winner {
  id: string; user_id: string; draw_id: string | null; competition_id: string | null; tier: number | null;
  public_name: string; prize_label: string; prize_value: number | null; prize_image_url: string | null;
  category: string; status: 'pending_verification' | 'verified' | 'rejected'; verified_at: string | null;
  story: string | null; story_approved: boolean; is_demo: boolean; created_at: string;
  lottery?: Pick<Lottery, 'title' | 'slug' | 'currency'> | null; draw?: Pick<Draw, 'draw_number' | 'scheduled_at'> | null;
  competition?: Pick<Competition, 'title' | 'slug' | 'currency'> | null;
}

export interface Payment { id: string; provider: string; purpose: string; amount: number; currency: string; status: string; items: unknown; is_demo: boolean; failure_reason: string | null; created_at: string; confirmed_at: string | null; user_id: string; provider_ref: string | null }
export interface WalletTx { id: string; type: string; amount: number; affects_balance: boolean; balance_after: number | null; status: string; description: string | null; is_demo: boolean; created_at: string }
export interface CashbackCampaign { id: string; slug: string | null; name: string; description: string | null; kind: string; percentage: number; applies_to: string[]; min_spend: number; max_cashback_per_tx: number | null; max_cashback_per_user: number | null; new_users_only: boolean; starts_at: string; ends_at: string | null; is_active: boolean; terms: string | null }
export interface CashbackRecord { id: string; campaign_id: string; payment_id: string; base_amount: number; amount: number; status: 'pending' | 'available' | 'redeemed' | 'reversed'; available_at: string; is_demo: boolean; created_at: string; campaign?: { name: string } | null }
export interface RewardTier { key: string; name: string; min_points: number; multiplier: number; color: string | null; benefits: string[]; sort_order: number }
export interface Profile {
  id: string; email: string | null; full_name: string | null; display_name: string | null; avatar_url: string | null; phone: string | null;
  country: string | null; date_of_birth: string | null; kyc_status: string; is_suspended: boolean; self_excluded_until: string | null;
  spend_limit_daily: number | null; spend_limit_weekly: number | null; spend_limit_monthly: number | null;
  reward_points: number; lifetime_points: number; referral_code: string | null; marketing_opt_in: boolean;
  notification_prefs: { email?: boolean; sms?: boolean; browser?: boolean }; risk_flags: string[]; created_at: string;
}
export interface Notification { id: string; type: string; title: string; body: string | null; link: string | null; is_read: boolean; created_at: string }
export interface HomeSection { id: string; key: string; title: string | null; subtitle: string | null; body: string | null; image_url: string | null; cta_label: string | null; cta_href: string | null; config: Record<string, unknown>; is_visible: boolean; sort_order: number }
export interface Banner { id: string; title: string; subtitle: string | null; image_url: string | null; href: string | null; cta_label: string | null; placement: string }
export interface Announcement { id: string; title: string; body: string | null; href: string | null; level: 'info' | 'promo' | 'warning' }
export interface Faq { id: string; question: string; answer: string; category: string }
export interface BlogPost { id: string; slug: string; title: string; excerpt: string | null; body: string; cover_url: string | null; author_name: string | null; tags: string[]; published_at: string | null; seo: { title?: string; description?: string } }
export interface CmsPage { slug: string; title: string; body: string; seo: { title?: string; description?: string }; updated_at: string }
