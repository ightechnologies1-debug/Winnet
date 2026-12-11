-- WINNET.COM one-shot database setup: paste into Supabase → SQL Editor → Run.
-- Contains migrations 001–006 and the demo seed. Run it once on a NEW, empty project.

-- ===== 20261210000001_schema.sql =====
-- =====================================================================
-- WINNET.COM — core schema
-- Every money-moving operation lives in server-side SQL functions
-- (see 20261210000003_engine.sql). Clients never write money tables.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum (
  'super_admin', 'lottery_manager', 'finance_manager', 'support_manager', 'content_manager'
);
create type public.lottery_mode       as enum ('pick', 'raffle');
create type public.lottery_status     as enum ('draft', 'published', 'closed', 'drawn', 'archived');
create type public.draw_status        as enum ('scheduled', 'closed', 'drawn', 'published', 'cancelled');
create type public.ticket_status      as enum ('active', 'won', 'lost', 'refunded', 'void');
create type public.payment_status     as enum ('pending', 'succeeded', 'failed', 'refunded', 'cancelled');
create type public.competition_type   as enum ('lowest_unique', 'fixed_price', 'custom');
create type public.competition_status as enum ('draft', 'open', 'closed', 'settled', 'cancelled');
create type public.cashback_status    as enum ('pending', 'available', 'redeemed', 'reversed');
create type public.claim_status       as enum ('submitted', 'under_review', 'approved', 'rejected', 'fulfilled');
create type public.winner_status      as enum ('pending_verification', 'verified', 'rejected');
create type public.wallet_tx_type     as enum ('deposit', 'purchase', 'refund', 'cashback', 'prize', 'withdrawal', 'adjustment');
create type public.support_status     as enum ('open', 'pending', 'resolved', 'closed');
create type public.kyc_status         as enum ('unverified', 'pending', 'verified', 'rejected');

-- ---------------------------------------------------------------------
-- Platform settings (single row). Real-money switches default OFF.
-- ---------------------------------------------------------------------
create table public.site_settings (
  id                          int primary key default 1 check (id = 1),
  site_name                   text not null default 'WINNET',
  tagline                     text not null default 'Play Your Numbers. Win Your Dreams.',
  currency                    text not null default 'USD',
  demo_mode                   boolean not null default true,
  real_money_enabled          boolean not null default false,
  paid_competitions_enabled   boolean not null default false,
  withdrawals_enabled         boolean not null default false,
  deposits_enabled            boolean not null default false,
  cashback_redemption_enabled boolean not null default false,
  gifting_enabled             boolean not null default true,
  wheel_enabled               boolean not null default true,
  min_age                     int not null default 18 check (min_age >= 18),
  blocked_countries           text[] not null default '{}',
  allowed_countries           text[] not null default '{}',   -- empty = all not blocked
  cashback_hold_days          int not null default 7 check (cashback_hold_days >= 0),
  support_email               text,
  contact_phone               text,
  contact_address             text,
  social_links                jsonb not null default '{}'::jsonb,
  seo                         jsonb not null default '{}'::jsonb,
  footer                      jsonb not null default '{}'::jsonb,
  legal_approval_reference    text,                             -- licence numbers once obtained
  updated_at                  timestamptz not null default now()
);
insert into public.site_settings (id) values (1);

-- ---------------------------------------------------------------------
-- Users, roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  email                 text,
  full_name             text,
  display_name          text,                    -- public winner name (e.g. "Amina K.")
  avatar_url            text,
  phone                 text,
  country               text,                    -- ISO-3166 alpha-2
  date_of_birth         date,
  kyc_status            public.kyc_status not null default 'unverified',
  is_suspended          boolean not null default false,
  suspension_reason     text,
  self_excluded_until   timestamptz,
  spend_limit_daily     numeric(14,2),
  spend_limit_weekly    numeric(14,2),
  spend_limit_monthly   numeric(14,2),
  reward_points         int not null default 0,
  lifetime_points       int not null default 0,
  referral_code         text unique,
  referred_by           uuid references public.profiles (id) on delete set null,
  marketing_opt_in      boolean not null default false,
  notification_prefs    jsonb not null default '{"email": true, "sms": false, "browser": true}'::jsonb,
  risk_flags            text[] not null default '{}',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.roles (
  key          public.app_role primary key,
  name         text not null,
  description  text,
  permissions  text[] not null default '{}'
);
insert into public.roles (key, name, description, permissions) values
  ('super_admin',     'Super Admin',     'Full platform control, settings and role assignment', '{*}'),
  ('lottery_manager', 'Lottery Manager', 'Lotteries, prizes, draws, competitions, winners',      '{lotteries,prizes,draws,competitions,winners}'),
  ('finance_manager', 'Finance Manager', 'Payments, refunds, cashback, rewards, claims payout',   '{payments,cashback,rewards,claims}'),
  ('support_manager', 'Support Manager', 'Users, verification, support tickets, claims review',  '{users,support,claims}'),
  ('content_manager', 'Content Manager', 'Homepage, banners, blog, FAQ, pages, SEO',             '{content}');

create table public.user_roles (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.app_role not null references public.roles (key),
  granted_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (user_id, role)
);

-- ---------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------
create table public.lottery_categories (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name         text not null,
  description  text,
  icon         text,
  image_url    text,
  parent_id    uuid references public.lottery_categories (id) on delete set null,
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create table public.prizes (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid references public.lottery_categories (id) on delete set null,
  slug         text unique check (slug ~ '^[a-z0-9-]+$'),
  name         text not null,
  kind         text not null default 'product'
               check (kind in ('cash', 'car', 'house', 'phone', 'electronics', 'product', 'other')),
  brand        text,
  description  text,
  value        numeric(14,2) not null default 0 check (value >= 0),
  currency     text not null default 'USD',
  image_url    text,
  gallery      text[] not null default '{}',
  specs        jsonb not null default '{}'::jsonb,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.lotteries (
  id                         uuid primary key default gen_random_uuid(),
  slug                       text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title                      text not null,
  subtitle                   text,
  description                text,
  category_id                uuid references public.lottery_categories (id) on delete set null,
  prize_id                   uuid references public.prizes (id) on delete set null,
  image_url                  text,
  mode                       public.lottery_mode not null default 'pick',
  number_min                 int not null default 1,
  number_max                 int not null default 49,
  pick_count                 int not null default 6,
  ticket_price               numeric(14,2) not null default 1 check (ticket_price >= 0),
  currency                   text not null default 'USD',
  max_tickets                int check (max_tickets is null or max_tickets > 0),
  max_tickets_per_user       int check (max_tickets_per_user is null or max_tickets_per_user > 0),
  tickets_sold               int not null default 0 check (tickets_sold >= 0),
  draw_frequency             text not null default 'once'
                             check (draw_frequency in ('once', 'daily', 'weekly', 'monthly', 'holiday', 'special')),
  is_featured                boolean not null default false,
  is_mega                    boolean not null default false,
  is_promotional             boolean not null default false,   -- free daily lucky draw etc.
  jackpot_amount             numeric(14,2) not null default 0 check (jackpot_amount >= 0),
  jackpot_seed_amount        numeric(14,2) not null default 0 check (jackpot_seed_amount >= 0),
  jackpot_growth_pct         numeric(5,2) not null default 0 check (jackpot_growth_pct between 0 and 100),
  number_of_winners          int not null default 1 check (number_of_winners > 0),
  prize_structure            jsonb not null default '[]'::jsonb,
  sales_open_at              timestamptz,
  sales_close_at             timestamptz,
  next_draw_at               timestamptz,
  status                     public.lottery_status not null default 'draft',
  rules                      text,
  seo                        jsonb not null default '{}'::jsonb,
  sort_order                 int not null default 0,
  created_by                 uuid references public.profiles (id) on delete set null,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint lottery_range_ok check (number_max >= number_min),
  constraint lottery_pick_ok  check (pick_count between 1 and (number_max - number_min + 1)),
  constraint lottery_raffle_ok check (
    mode = 'pick'
    or (pick_count = 1 and max_tickets is not null and max_tickets <= (number_max - number_min + 1))
  ),
  constraint lottery_structure_is_array check (jsonb_typeof(prize_structure) = 'array')
);
create index lotteries_status_idx on public.lotteries (status, next_draw_at);
create index lotteries_category_idx on public.lotteries (category_id);

create table public.draws (
  id                   uuid primary key default gen_random_uuid(),
  lottery_id           uuid not null references public.lotteries (id) on delete cascade,
  draw_number          int not null,
  scheduled_at         timestamptz not null,
  status               public.draw_status not null default 'scheduled',
  seed_commit          text not null,              -- sha256(seed), published before sales close
  seed                 text,                       -- revealed when drawn
  tickets_hash         text,                       -- sha256 of all ticket ids at close
  total_tickets        int,
  winning_numbers      int[],
  winning_ticket_ids   uuid[] not null default '{}',
  jackpot_at_draw      numeric(14,2),
  livestream_url       text,
  notes                text,
  closed_at            timestamptz,
  drawn_at             timestamptz,
  published_at         timestamptz,
  drawn_by             uuid references public.profiles (id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (lottery_id, draw_number)
);
create index draws_lottery_idx on public.draws (lottery_id, status);

-- Secret seeds: no RLS policy grants access; only definer functions read it.
create table public.draw_secrets (
  draw_id  uuid primary key references public.draws (id) on delete cascade,
  seed     text not null
);

create table public.draw_results (
  id             uuid primary key default gen_random_uuid(),
  draw_id        uuid not null references public.draws (id) on delete cascade,
  tier           int not null,
  label          text not null,
  matches        int,
  winners_count  int not null default 0,
  prize_amount   numeric(14,2),
  prize_label    text,
  unique (draw_id, tier)
);

create table public.jackpot_history (
  id           uuid primary key default gen_random_uuid(),
  lottery_id   uuid not null references public.lotteries (id) on delete cascade,
  draw_id      uuid references public.draws (id) on delete set null,
  amount       numeric(14,2) not null,
  won          boolean not null default false,
  rolled_over  boolean not null default false,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Payments & wallet
-- ---------------------------------------------------------------------
create table public.payment_providers (
  id                     uuid primary key default gen_random_uuid(),
  key                    text not null unique,
  name                   text not null,
  kind                   text not null check (kind in ('demo', 'international', 'local', 'bank', 'mobile_money')),
  is_enabled             boolean not null default false,
  gaming_approved        boolean not null default false,   -- provider has confirmed in writing it accepts this business
  countries              text[] not null default '{}',
  config                 jsonb not null default '{}'::jsonb, -- non-secret config only; secrets live in env vars
  sort_order             int not null default 0,
  created_at             timestamptz not null default now()
);

create table public.payments (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete restrict,
  provider          text not null,
  provider_ref      text,
  purpose           text not null check (purpose in ('tickets', 'competition_entry', 'deposit')),
  amount            numeric(14,2) not null check (amount >= 0),
  currency          text not null default 'USD',
  status            public.payment_status not null default 'pending',
  items             jsonb not null default '[]'::jsonb,
  is_demo           boolean not null default false,
  idempotency_key   text not null unique,
  failure_reason    text,
  metadata          jsonb not null default '{}'::jsonb,
  confirmed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index payments_user_idx on public.payments (user_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at desc);

create table public.payment_events (                 -- raw verified webhook log (dedupe by event id)
  id           uuid primary key default gen_random_uuid(),
  provider     text not null,
  event_id     text not null,
  payment_id   uuid references public.payments (id) on delete set null,
  type         text,
  payload      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  unique (provider, event_id)
);

create table public.wallets (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  available   numeric(14,2) not null default 0 check (available >= 0),
  pending     numeric(14,2) not null default 0 check (pending >= 0),
  currency    text not null default 'USD',
  updated_at  timestamptz not null default now()
);

create table public.wallet_transactions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  type             public.wallet_tx_type not null,
  amount           numeric(14,2) not null,           -- signed: + credit, - debit
  affects_balance  boolean not null default false,   -- false for externally-paid purchases (history only)
  balance_after    numeric(14,2),
  status           text not null default 'completed' check (status in ('pending', 'completed', 'failed', 'reversed')),
  reference_type   text,
  reference_id     uuid,
  description      text,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now()
);
create index wallet_tx_user_idx on public.wallet_transactions (user_id, created_at desc);

create table public.withdrawal_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  amount        numeric(14,2) not null check (amount > 0),
  method        text not null,
  details       jsonb not null default '{}'::jsonb,
  status        text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'paid')),
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Tickets
-- ---------------------------------------------------------------------
create table public.tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket_code     text not null unique,
  lottery_id      uuid not null references public.lotteries (id) on delete restrict,
  draw_id         uuid not null references public.draws (id) on delete restrict,
  user_id         uuid not null references public.profiles (id) on delete restrict,
  payment_id      uuid references public.payments (id) on delete set null,
  numbers         int[] not null,
  raffle_number   int,                          -- set for raffle mode; unique per draw
  is_quick_pick   boolean not null default false,
  price           numeric(14,2) not null default 0,
  status          public.ticket_status not null default 'active',
  matched         int,
  prize_tier      int,
  is_demo         boolean not null default false,
  gifted_by       uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index tickets_user_idx on public.tickets (user_id, created_at desc);
create index tickets_draw_idx on public.tickets (draw_id, status);
create unique index tickets_raffle_unique
  on public.tickets (draw_id, raffle_number)
  where raffle_number is not null and status not in ('refunded', 'void');

create table public.number_selections (            -- saved favourite numbers
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  lottery_id  uuid references public.lotteries (id) on delete cascade,
  label       text,
  numbers     int[] not null,
  created_at  timestamptz not null default now()
);

create table public.ticket_gifts (
  id           uuid primary key default gen_random_uuid(),
  ticket_id    uuid not null unique references public.tickets (id) on delete cascade,
  from_user    uuid not null references public.profiles (id) on delete cascade,
  to_email     text not null,
  to_user      uuid references public.profiles (id) on delete set null,
  message      text,
  claimed_at   timestamptz,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Bid Challenge
-- ---------------------------------------------------------------------
create table public.competitions (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title                  text not null,
  description            text,
  type                   public.competition_type not null default 'lowest_unique',
  prize_id               uuid references public.prizes (id) on delete set null,
  product_name           text not null,
  product_image_url      text,
  product_value          numeric(14,2) not null default 0,
  participation_fee      numeric(14,2) not null default 0 check (participation_fee >= 0),
  bids_per_entry         int not null default 1 check (bids_per_entry > 0),
  currency               text not null default 'USD',
  min_bid                numeric(14,2) not null default 0.01 check (min_bid > 0),
  max_bid                numeric(14,2) not null default 100 check (max_bid > 0),
  bid_increment          numeric(14,2) not null default 0.01 check (bid_increment > 0),
  max_bids_per_user      int not null default 10 check (max_bids_per_user > 0),
  max_participants       int,
  opens_at               timestamptz not null default now(),
  closes_at              timestamptz not null,
  status                 public.competition_status not null default 'draft',
  rules                  text not null default '',
  winner_selection       text,                      -- human-readable method for fixed/custom
  seed_commit            text,
  seed                   text,
  winner_bid_id          uuid,
  winner_user_id         uuid references public.profiles (id) on delete set null,
  result_summary         jsonb,
  settled_at             timestamptz,
  is_featured            boolean not null default false,
  sort_order             int not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint competition_bid_range check (max_bid >= min_bid),
  constraint competition_window check (closes_at > opens_at)
);

create table public.competition_secrets (
  competition_id  uuid primary key references public.competitions (id) on delete cascade,
  seed            text not null
);

create table public.competition_entries (
  id               uuid primary key default gen_random_uuid(),
  competition_id   uuid not null references public.competitions (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  payment_id       uuid references public.payments (id) on delete set null,
  bids_allowed     int not null default 1,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now()
);
create index competition_entries_idx on public.competition_entries (competition_id, user_id);

create table public.bids (
  id               uuid primary key default gen_random_uuid(),
  competition_id   uuid not null references public.competitions (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  amount           numeric(14,2) not null check (amount > 0),
  is_winner        boolean not null default false,
  is_unique        boolean,                        -- revealed only after settlement
  created_at       timestamptz not null default now()
);
create index bids_comp_idx on public.bids (competition_id, amount);
create index bids_user_idx on public.bids (user_id, created_at desc);
alter table public.competitions
  add constraint competitions_winner_bid_fk foreign key (winner_bid_id) references public.bids (id) on delete set null;

-- ---------------------------------------------------------------------
-- Winners & claims
-- ---------------------------------------------------------------------
create table public.winners (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete restrict,
  draw_id           uuid references public.draws (id) on delete set null,
  ticket_id         uuid references public.tickets (id) on delete set null,
  lottery_id        uuid references public.lotteries (id) on delete set null,
  competition_id    uuid references public.competitions (id) on delete set null,
  bid_id            uuid references public.bids (id) on delete set null,
  prize_id          uuid references public.prizes (id) on delete set null,
  tier              int,
  public_name       text not null,
  prize_label       text not null,
  prize_value       numeric(14,2),
  prize_image_url   text,
  category          text not null default 'cash'
                    check (category in ('cash', 'car', 'house', 'phone', 'electronics', 'product', 'other')),
  status            public.winner_status not null default 'pending_verification',
  verified_at       timestamptz,
  verified_by       uuid references public.profiles (id) on delete set null,
  story             text,
  story_approved    boolean not null default false,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  constraint winner_source check (draw_id is not null or competition_id is not null)
);
create index winners_status_idx on public.winners (status, created_at desc);

create table public.prize_claims (
  id                uuid primary key default gen_random_uuid(),
  winner_id         uuid not null unique references public.winners (id) on delete cascade,
  user_id           uuid not null references public.profiles (id) on delete cascade,
  status            public.claim_status not null default 'submitted',
  full_name         text not null,
  contact_phone     text,
  address           text,
  id_document_path  text,                         -- path in private 'claims' storage bucket
  payout_method     text,
  notes             text,
  admin_notes       text,
  reviewed_by       uuid references public.profiles (id) on delete set null,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Cashback
-- ---------------------------------------------------------------------
create table public.cashback_campaigns (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text unique,
  name                    text not null,
  description             text,
  kind                    text not null default 'standard'
                          check (kind in ('standard', 'promotional', 'weekly', 'monthly', 'new_user', 'loyalty')),
  percentage              numeric(5,2) not null check (percentage > 0 and percentage <= 100),
  applies_to              text[] not null default '{tickets}',
  category_ids            uuid[] not null default '{}',     -- empty = all categories
  min_spend               numeric(14,2) not null default 0,
  max_cashback_per_tx     numeric(14,2),
  max_cashback_per_user   numeric(14,2),
  new_users_only          boolean not null default false,
  min_tier                text,
  starts_at               timestamptz not null default now(),
  ends_at                 timestamptz,
  is_active               boolean not null default false,
  terms                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create table public.cashback_records (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  campaign_id   uuid not null references public.cashback_campaigns (id) on delete restrict,
  payment_id    uuid not null references public.payments (id) on delete restrict,
  base_amount   numeric(14,2) not null,
  amount        numeric(14,2) not null check (amount >= 0),
  status        public.cashback_status not null default 'pending',
  available_at  timestamptz not null,
  redeemed_at   timestamptz,
  reversed_at   timestamptz,
  reason        text,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (campaign_id, payment_id)                 -- one reward per campaign per payment
);
create index cashback_user_idx on public.cashback_records (user_id, status);

-- ---------------------------------------------------------------------
-- Rewards / VIP / referrals / wheel
-- ---------------------------------------------------------------------
create table public.reward_tiers (
  key          text primary key,
  name         text not null,
  min_points   int not null unique,
  multiplier   numeric(4,2) not null default 1,
  color        text,
  benefits     text[] not null default '{}',
  sort_order   int not null default 0
);

create table public.reward_campaigns (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  type          text not null check (type in ('purchase', 'referral', 'signup', 'birthday', 'seasonal', 'promo')),
  points        int not null default 0,
  points_per_unit numeric(8,2) not null default 0,   -- for 'purchase': points per 1.00 spent
  description   text,
  starts_at     timestamptz not null default now(),
  ends_at       timestamptz,
  is_active     boolean not null default true,
  eligibility   jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create table public.reward_ledger (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles (id) on delete cascade,
  points           int not null,
  reason           text not null,
  campaign_id      uuid references public.reward_campaigns (id) on delete set null,
  reference_type   text,
  reference_id     uuid,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now()
);
create unique index reward_ledger_dedupe
  on public.reward_ledger (user_id, reason, reference_type, reference_id)
  where reference_id is not null;

create table public.referrals (
  id             uuid primary key default gen_random_uuid(),
  referrer_id    uuid not null references public.profiles (id) on delete cascade,
  referred_id    uuid not null unique references public.profiles (id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending', 'qualified', 'rewarded', 'rejected')),
  reward_points  int,
  qualified_at   timestamptz,
  created_at     timestamptz not null default now(),
  check (referrer_id <> referred_id)
);

create table public.wheel_segments (
  id             uuid primary key default gen_random_uuid(),
  label          text not null,
  reward_points  int not null default 0 check (reward_points >= 0),
  weight         int not null check (weight > 0),
  color          text,
  is_active      boolean not null default true,
  sort_order     int not null default 0
);

create table public.wheel_spins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  segment_id   uuid references public.wheel_segments (id) on delete set null,
  points       int not null default 0,
  spun_on      date not null default (now() at time zone 'utc')::date,
  created_at   timestamptz not null default now(),
  unique (user_id, spun_on)
);

-- ---------------------------------------------------------------------
-- Notifications, support, audit
-- ---------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,
  title       text not null,
  body        text,
  link        text,
  is_read     boolean not null default false,
  channels    text[] not null default '{in_app}',
  emailed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, is_read, created_at desc);

create table public.support_tickets (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  subject      text not null,
  category     text not null default 'general',
  status       public.support_status not null default 'open',
  priority     text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  assigned_to  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets (id) on delete cascade,
  author_id   uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (length(body) between 1 and 5000),
  is_staff    boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  entity      text not null,
  entity_id   text,
  data        jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------------
-- CMS
-- ---------------------------------------------------------------------
create table public.homepage_sections (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique,
  title       text,
  subtitle    text,
  body        text,
  image_url   text,
  cta_label   text,
  cta_href    text,
  config      jsonb not null default '{}'::jsonb,
  is_visible  boolean not null default true,
  sort_order  int not null default 0,
  updated_at  timestamptz not null default now()
);

create table public.banners (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  subtitle    text,
  image_url   text,
  href        text,
  cta_label   text,
  placement   text not null default 'home' check (placement in ('hero', 'home', 'dashboard', 'promo', 'jackpot')),
  starts_at   timestamptz,
  ends_at     timestamptz,
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text,
  href        text,
  level       text not null default 'info' check (level in ('info', 'promo', 'warning')),
  starts_at   timestamptz,
  ends_at     timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.faqs (
  id            uuid primary key default gen_random_uuid(),
  question      text not null,
  answer        text not null,
  category      text not null default 'general',
  sort_order    int not null default 0,
  is_published  boolean not null default true,
  show_on_home  boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.blog_posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title         text not null,
  excerpt       text,
  body          text not null default '',
  cover_url     text,
  author_name   text,
  tags          text[] not null default '{}',
  is_published  boolean not null default false,
  published_at  timestamptz,
  seo           jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.pages (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title       text not null,
  body        text not null default '',
  seo         jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- Testimonials must be linked to a verified winner or explicitly verified by staff.
create table public.testimonials (
  id            uuid primary key default gen_random_uuid(),
  winner_id     uuid references public.winners (id) on delete cascade,
  name          text not null,
  quote         text not null,
  avatar_url    text,
  is_verified   boolean not null default false,
  is_published  boolean not null default false,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  constraint testimonial_publish_requires_verification check (not is_published or is_verified)
);

create table public.newsletter_subscribers (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status             text not null default 'subscribed' check (status in ('subscribed', 'unsubscribed')),
  unsubscribe_token  text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at         timestamptz not null default now()
);

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null,
  subject     text,
  message     text not null check (length(message) between 1 and 5000),
  status      text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at  timestamptz not null default now()
);

-- ===== 20261210000002_security.sql =====
-- =====================================================================
-- WINNET.COM — security: role helpers, triggers, Row Level Security
-- =====================================================================

-- ---------------------------------------------------------------------
-- Role helpers (security definer so they can read user_roles under RLS)
-- ---------------------------------------------------------------------
create or replace function public.is_service()
returns boolean language sql stable set search_path = public, extensions as $$
  select coalesce(auth.role(), '') = 'service_role'
$$;

create or replace function public.has_role(required public.app_role[])
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select public.is_service() or exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and (role = any (required) or role = 'super_admin')
  )
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select public.is_service() or exists (select 1 from public.user_roles where user_id = auth.uid())
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public, extensions as $$
  select coalesce(array_agg(role), '{}') from public.user_roles where user_id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public, extensions as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'prizes', 'lotteries', 'payments', 'competitions', 'prize_claims',
    'cashback_campaigns', 'support_tickets', 'homepage_sections', 'blog_posts', 'pages'
  ] loop
    execute format('create trigger %I_touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- Users may edit their own profile but never the protected columns.
-- NOT security definer on purpose: current_user is 'authenticated'/'anon' only when
-- the client updates the row directly; trusted engine functions run as the owner.
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public, extensions as $$
begin
  if current_user not in ('authenticated', 'anon')
     or public.is_service()
     or public.has_role(array['support_manager']::public.app_role[]) then
    return new;
  end if;
  new.id                := old.id;
  new.email             := old.email;
  new.kyc_status        := old.kyc_status;
  new.is_suspended      := old.is_suspended;
  new.suspension_reason := old.suspension_reason;
  new.reward_points     := old.reward_points;
  new.lifetime_points   := old.lifetime_points;
  new.referral_code     := old.referral_code;
  new.referred_by       := old.referred_by;
  new.risk_flags        := old.risk_flags;
  new.created_at        := old.created_at;
  -- Date of birth can be set once (age verification), then only by staff.
  if old.date_of_birth is not null then
    new.date_of_birth := old.date_of_birth;
  end if;
  -- Self-exclusion can be extended by the user but never shortened.
  if old.self_excluded_until is not null and old.self_excluded_until > now()
     and (new.self_excluded_until is null or new.self_excluded_until < old.self_excluded_until) then
    new.self_excluded_until := old.self_excluded_until;
  end if;
  -- Spend limits: decreases apply immediately; increases are refused here
  -- (use request_limit_increase, which applies a 24h cooling-off).
  if old.spend_limit_daily is not null and (new.spend_limit_daily is null or new.spend_limit_daily > old.spend_limit_daily) then
    new.spend_limit_daily := old.spend_limit_daily;
  end if;
  if old.spend_limit_weekly is not null and (new.spend_limit_weekly is null or new.spend_limit_weekly > old.spend_limit_weekly) then
    new.spend_limit_weekly := old.spend_limit_weekly;
  end if;
  if old.spend_limit_monthly is not null and (new.spend_limit_monthly is null or new.spend_limit_monthly > old.spend_limit_monthly) then
    new.spend_limit_monthly := old.spend_limit_monthly;
  end if;
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Audit trail for administrative tables.
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_logs (actor_id, action, entity, entity_id, data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    rec ->> 'id',
    case when tg_op = 'UPDATE'
      then jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
      else rec end
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'site_settings', 'user_roles', 'lottery_categories', 'prizes', 'lotteries', 'draws',
    'competitions', 'winners', 'prize_claims', 'payment_providers', 'cashback_campaigns',
    'reward_tiers', 'reward_campaigns', 'wheel_segments', 'homepage_sections', 'banners',
    'announcements', 'faqs', 'blog_posts', 'pages', 'testimonials', 'withdrawal_requests'
  ] loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.audit_row()', t, t);
  end loop;
end $$;

-- Draft lotteries can be edited freely; once tickets exist, the game rules lock.
create or replace function public.lock_lottery_rules()
returns trigger language plpgsql set search_path = public, extensions as $$
begin
  if old.tickets_sold > 0 and (
       new.mode is distinct from old.mode
    or new.number_min is distinct from old.number_min
    or new.number_max is distinct from old.number_max
    or new.pick_count is distinct from old.pick_count
    or new.ticket_price is distinct from old.ticket_price
    or new.prize_structure is distinct from old.prize_structure
  ) and not public.is_service() then
    raise exception 'Game rules cannot change after tickets have been sold (lottery %)', old.slug
      using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger lotteries_lock_rules before update on public.lotteries
  for each row execute function public.lock_lottery_rules();

-- Competitions need published rules before opening; seed commit is created on open.
create or replace function public.prepare_competition()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare s text;
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
    if coalesce(length(trim(new.rules)), 0) < 20 then
      raise exception 'Publish clear rules (min 20 chars) before opening a competition' using errcode = 'P0001';
    end if;
    if new.participation_fee > 0
       and not (select paid_competitions_enabled and real_money_enabled from public.site_settings where id = 1) then
      raise exception 'Paid competitions are disabled until licensing is confirmed' using errcode = 'P0001';
    end if;
    if new.seed_commit is null then
      s := encode(gen_random_bytes(32), 'hex');
      new.seed_commit := encode(digest(s, 'sha256'), 'hex');
      if tg_op = 'UPDATE' then
        insert into public.competition_secrets (competition_id, seed) values (new.id, s)
        on conflict (competition_id) do update set seed = excluded.seed;
      else
        -- row does not exist yet: stash in a GUC, written by the AFTER trigger
        perform set_config('winnet.seed_' || replace(new.id::text, '-', ''), s, true);
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' and old.status in ('settled', 'cancelled') and not public.is_service()
     and (new.status is distinct from old.status or new.winner_bid_id is distinct from old.winner_bid_id) then
    raise exception 'Settled or cancelled competitions are final' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.store_competition_seed()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare s text := nullif(current_setting('winnet.seed_' || replace(new.id::text, '-', ''), true), '');
begin
  if s is not null then
    insert into public.competition_secrets (competition_id, seed) values (new.id, s)
    on conflict (competition_id) do nothing;
    perform set_config('winnet.seed_' || replace(new.id::text, '-', ''), '', true);
  end if;
  return null;
end $$;

create trigger competitions_prepare before insert or update on public.competitions
  for each row execute function public.prepare_competition();
create trigger competitions_store_seed after insert on public.competitions
  for each row execute function public.store_competition_seed();

-- Only super admins may switch real-money flags on.
create or replace function public.guard_settings()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.has_role(array['super_admin']::public.app_role[]) then
    raise exception 'Only a Super Admin can change platform settings' using errcode = '42501';
  end if;
  if (new.real_money_enabled and not old.real_money_enabled)
     and coalesce(length(trim(new.legal_approval_reference)), 0) < 3 then
    raise exception 'Record the licence / legal approval reference before enabling real money'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger site_settings_guard before update on public.site_settings
  for each row execute function public.guard_settings();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Settings: everyone reads, super admin writes (trigger double-checks).
create policy settings_read on public.site_settings for select using (true);
create policy settings_write on public.site_settings for update
  using (public.has_role(array['super_admin']::public.app_role[]));

-- Profiles
create policy profiles_self_read on public.profiles for select
  using (id = auth.uid() or public.has_role(array['support_manager', 'finance_manager', 'lottery_manager']::public.app_role[]));
create policy profiles_self_update on public.profiles for update
  using (id = auth.uid() or public.has_role(array['support_manager']::public.app_role[]));

create policy roles_read on public.roles for select using (public.is_staff());
create policy user_roles_read on public.user_roles for select
  using (user_id = auth.uid() or public.has_role(array['super_admin']::public.app_role[]));
create policy user_roles_write on public.user_roles for all
  using (public.has_role(array['super_admin']::public.app_role[]))
  with check (public.has_role(array['super_admin']::public.app_role[]));

-- Catalogue: public read for live items, managers write.
create policy categories_read on public.lottery_categories for select
  using (is_active or public.is_staff());
create policy categories_write on public.lottery_categories for all
  using (public.has_role(array['lottery_manager', 'content_manager']::public.app_role[]))
  with check (public.has_role(array['lottery_manager', 'content_manager']::public.app_role[]));

create policy prizes_read on public.prizes for select using (is_active or public.is_staff());
create policy prizes_write on public.prizes for all
  using (public.has_role(array['lottery_manager']::public.app_role[]))
  with check (public.has_role(array['lottery_manager']::public.app_role[]));

create policy lotteries_read on public.lotteries for select
  using (status in ('published', 'closed', 'drawn') or public.is_staff());
create policy lotteries_write on public.lotteries for all
  using (public.has_role(array['lottery_manager']::public.app_role[]))
  with check (public.has_role(array['lottery_manager']::public.app_role[]));

-- Draws: scheduled (commit only) and published draws are public. Writes only via functions.
create policy draws_read on public.draws for select
  using (status in ('scheduled', 'closed', 'published') or public.is_staff());
create policy draws_staff_update on public.draws for update
  using (public.has_role(array['lottery_manager']::public.app_role[]));
-- draw_secrets / competition_secrets: RLS on, no policies => unreadable via API.

create policy draw_results_read on public.draw_results for select
  using (exists (select 1 from public.draws d where d.id = draw_id and (d.status = 'published' or public.is_staff())));
create policy jackpot_history_read on public.jackpot_history for select using (true);

-- Tickets & selections: owner or staff
create policy tickets_read on public.tickets for select
  using (user_id = auth.uid() or public.is_staff());
create policy selections_own on public.number_selections for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy gifts_read on public.ticket_gifts for select
  using (from_user = auth.uid() or to_user = auth.uid() or public.is_staff());

-- Money tables: read own / finance; no client writes.
create policy payments_read on public.payments for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));
create policy payment_events_read on public.payment_events for select
  using (public.has_role(array['finance_manager']::public.app_role[]));
create policy providers_read on public.payment_providers for select
  using (is_enabled or public.has_role(array['finance_manager']::public.app_role[]));
create policy providers_write on public.payment_providers for all
  using (public.has_role(array['finance_manager']::public.app_role[]))
  with check (public.has_role(array['finance_manager']::public.app_role[]));
create policy wallets_read on public.wallets for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));
create policy wallet_tx_read on public.wallet_transactions for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));
create policy withdrawals_read on public.withdrawal_requests for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));

-- Competitions
create policy competitions_read on public.competitions for select
  using (status in ('open', 'closed', 'settled') or public.is_staff());
create policy competitions_write on public.competitions for all
  using (public.has_role(array['lottery_manager']::public.app_role[]))
  with check (public.has_role(array['lottery_manager']::public.app_role[]));
create policy entries_read on public.competition_entries for select
  using (user_id = auth.uid() or public.is_staff());
-- Bids stay private (own only) — results are published via competitions.result_summary.
create policy bids_read on public.bids for select
  using (user_id = auth.uid() or public.has_role(array['lottery_manager']::public.app_role[]));

-- Winners: verified winners are public; owners see their own.
create policy winners_read on public.winners for select
  using (status = 'verified' or user_id = auth.uid() or public.is_staff());
create policy winners_staff_update on public.winners for update
  using (public.has_role(array['lottery_manager', 'support_manager']::public.app_role[]));

create policy claims_read on public.prize_claims for select
  using (user_id = auth.uid() or public.has_role(array['support_manager', 'finance_manager']::public.app_role[]));

-- Cashback & rewards
create policy cb_campaigns_read on public.cashback_campaigns for select
  using (is_active or public.has_role(array['finance_manager']::public.app_role[]));
create policy cb_campaigns_write on public.cashback_campaigns for all
  using (public.has_role(array['finance_manager']::public.app_role[]))
  with check (public.has_role(array['finance_manager']::public.app_role[]));
create policy cb_records_read on public.cashback_records for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));

create policy tiers_read on public.reward_tiers for select using (true);
create policy tiers_write on public.reward_tiers for all
  using (public.has_role(array['finance_manager']::public.app_role[]))
  with check (public.has_role(array['finance_manager']::public.app_role[]));
create policy reward_campaigns_read on public.reward_campaigns for select
  using (is_active or public.has_role(array['finance_manager']::public.app_role[]));
create policy reward_campaigns_write on public.reward_campaigns for all
  using (public.has_role(array['finance_manager']::public.app_role[]))
  with check (public.has_role(array['finance_manager']::public.app_role[]));
create policy reward_ledger_read on public.reward_ledger for select
  using (user_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));
create policy referrals_read on public.referrals for select
  using (referrer_id = auth.uid() or referred_id = auth.uid() or public.has_role(array['finance_manager']::public.app_role[]));
create policy wheel_segments_read on public.wheel_segments for select using (is_active or public.is_staff());
create policy wheel_segments_write on public.wheel_segments for all
  using (public.has_role(array['finance_manager']::public.app_role[]))
  with check (public.has_role(array['finance_manager']::public.app_role[]));
create policy wheel_spins_read on public.wheel_spins for select
  using (user_id = auth.uid() or public.is_staff());

-- Notifications: own; users may mark read.
create policy notifications_read on public.notifications for select using (user_id = auth.uid());
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Support
create policy support_read on public.support_tickets for select
  using (user_id = auth.uid() or public.has_role(array['support_manager']::public.app_role[]));
create policy support_insert on public.support_tickets for insert
  with check (user_id = auth.uid() and status = 'open');
create policy support_staff_update on public.support_tickets for update
  using (public.has_role(array['support_manager']::public.app_role[]));
create policy support_msg_read on public.support_messages for select
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id
                 and (t.user_id = auth.uid() or public.has_role(array['support_manager']::public.app_role[]))));
create policy support_msg_insert on public.support_messages for insert
  with check (
    author_id = auth.uid() and (
      (is_staff = false and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()))
      or (is_staff = true and public.has_role(array['support_manager']::public.app_role[]))
    )
  );

create policy audit_read on public.audit_logs for select
  using (public.has_role(array['super_admin']::public.app_role[]));

-- CMS: public read of live content, content manager writes.
create policy home_read on public.homepage_sections for select using (is_visible or public.is_staff());
create policy banners_read on public.banners for select
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or public.is_staff());
create policy announcements_read on public.announcements for select
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())) or public.is_staff());
create policy faqs_read on public.faqs for select using (is_published or public.is_staff());
create policy blog_read on public.blog_posts for select using (is_published or public.is_staff());
create policy pages_read on public.pages for select using (true);
create policy testimonials_read on public.testimonials for select using (is_published or public.is_staff());

do $$
declare t text;
begin
  foreach t in array array['homepage_sections', 'banners', 'announcements', 'faqs', 'blog_posts', 'pages', 'testimonials'] loop
    execute format(
      'create policy %I on public.%I for all
         using (public.has_role(array[''content_manager'']::public.app_role[]))
         with check (public.has_role(array[''content_manager'']::public.app_role[]))',
      t || '_write', t);
  end loop;
end $$;

create policy newsletter_staff on public.newsletter_subscribers for select
  using (public.has_role(array['content_manager']::public.app_role[]));
create policy contact_staff on public.contact_messages for select
  using (public.has_role(array['support_manager']::public.app_role[]));
create policy contact_staff_update on public.contact_messages for update
  using (public.has_role(array['support_manager']::public.app_role[]));

-- ===== 20261210000003_engine.sql =====
-- =====================================================================
-- WINNET.COM — server-side engine
-- Ticket allocation, Quick Pick, draws, bids, payments, cashback, rewards.
-- All randomness comes from pgcrypto (gen_random_bytes) or from a
-- commit–reveal seed so every draw can be re-verified by anyone.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilities
-- ---------------------------------------------------------------------
create or replace function public.sort_ints(a int[])
returns int[] language sql immutable set search_path = public, extensions as $$
  select coalesce(array_agg(x order by x), '{}') from unnest(a) as x
$$;

-- Deterministic, unbiased selection of p_count distinct integers in [p_min, p_max]
-- from a seed string. Uses sha256(seed:i) with rejection sampling.
-- The same algorithm is implemented in src/lib/engine/verify.ts for public verification.
create or replace function public.derive_numbers(p_seed text, p_count int, p_min int, p_max int)
returns int[] language plpgsql immutable set search_path = public, extensions as $$
declare
  span    bigint := p_max::bigint - p_min::bigint + 1;
  lim     bigint;
  result  int[] := '{}';
  i       int := 0;
  h       bytea;
  v       bigint;
  n       int;
begin
  if p_count < 0 or span <= 0 or p_count > span then
    raise exception 'derive_numbers: invalid arguments (% of %..%)', p_count, p_min, p_max;
  end if;
  lim := (4294967296 / span) * span;
  while coalesce(array_length(result, 1), 0) < p_count loop
    h := digest(p_seed || ':' || i::text, 'sha256');
    i := i + 1;
    v := (get_byte(h, 0)::bigint << 24) | (get_byte(h, 1)::bigint << 16)
       | (get_byte(h, 2)::bigint << 8) | get_byte(h, 3)::bigint;
    continue when v >= lim;
    n := (p_min + (v % span))::int;
    continue when n = any (result);
    result := result || n;
  end loop;
  return result;
end $$;

create or replace function public.random_hex(p_bytes int default 32)
returns text language sql volatile set search_path = public, extensions as $$
  select encode(gen_random_bytes(p_bytes), 'hex')
$$;

create or replace function public.gen_ticket_code()
returns text language sql volatile set search_path = public, extensions as $$
  select 'WN-' || upper(encode(gen_random_bytes(5), 'hex'))
$$;

create or replace function public.public_name_for(p_user uuid)
returns text language sql stable security definer set search_path = public, extensions as $$
  select coalesce(
    nullif(trim(p.display_name), ''),
    case when nullif(trim(p.full_name), '') is not null then
      split_part(trim(p.full_name), ' ', 1)
      || coalesce(' ' || nullif(left(split_part(trim(p.full_name), ' ', 2), 1), '') || '.', '')
    end,
    'Winnet player')
  from public.profiles p where p.id = p_user
$$;

create or replace function public.notify(p_user uuid, p_type text, p_title text, p_body text default null, p_link text default null)
returns void language sql security definer set search_path = public, extensions as $$
  insert into public.notifications (user_id, type, title, body, link, channels)
  values (p_user, p_type, p_title, p_body, p_link, '{in_app,email}')
$$;

create or replace function public.log_action(p_action text, p_entity text, p_entity_id text, p_data jsonb default null)
returns void language sql security definer set search_path = public, extensions as $$
  insert into public.audit_logs (actor_id, action, entity, entity_id, data)
  values (auth.uid(), p_action, p_entity, p_entity_id, p_data)
$$;

create or replace function public.require_role(p_roles public.app_role[])
returns void language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.has_role(p_roles) then
    raise exception 'Permission denied' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Eligibility & responsible play
-- ---------------------------------------------------------------------
create or replace function public.assert_can_participate(p_user uuid)
returns public.profiles language plpgsql stable security definer set search_path = public, extensions as $$
declare
  prof public.profiles;
  s    public.site_settings;
begin
  select * into s from public.site_settings where id = 1;
  select * into prof from public.profiles where id = p_user;
  if not found then
    raise exception 'Account not found' using errcode = 'P0001';
  end if;
  if prof.is_suspended then
    raise exception 'Your account is suspended. Please contact support.' using errcode = 'P0001';
  end if;
  if prof.self_excluded_until is not null and prof.self_excluded_until > now() then
    raise exception 'You are self-excluded until %', to_char(prof.self_excluded_until, 'YYYY-MM-DD')
      using errcode = 'P0001';
  end if;
  if prof.date_of_birth is null then
    raise exception 'Please add your date of birth in Account Settings to verify your age.' using errcode = 'P0001';
  end if;
  if prof.date_of_birth > (current_date - make_interval(years => s.min_age)) then
    raise exception 'You must be at least % years old to participate.', s.min_age using errcode = 'P0001';
  end if;
  if prof.country is not null and upper(prof.country) = any (s.blocked_countries) then
    raise exception 'Participation is not available in your country.' using errcode = 'P0001';
  end if;
  if cardinality(s.allowed_countries) > 0
     and (prof.country is null or not upper(prof.country) = any (s.allowed_countries)) then
    raise exception 'Participation is not available in your country.' using errcode = 'P0001';
  end if;
  return prof;
end $$;

create or replace function public.assert_spend_limits(p_user uuid, p_amount numeric)
returns void language plpgsql stable security definer set search_path = public, extensions as $$
declare
  prof public.profiles;
  d numeric; w numeric; m numeric;
begin
  if p_amount <= 0 then return; end if;
  select * into prof from public.profiles where id = p_user;
  select
    coalesce(sum(amount) filter (where created_at > now() - interval '1 day'), 0),
    coalesce(sum(amount) filter (where created_at > now() - interval '7 days'), 0),
    coalesce(sum(amount) filter (where created_at > now() - interval '30 days'), 0)
  into d, w, m
  from public.payments
  where user_id = p_user and status in ('pending', 'succeeded') and purpose <> 'deposit';
  if prof.spend_limit_daily is not null and d + p_amount > prof.spend_limit_daily then
    raise exception 'This exceeds your daily spending limit.' using errcode = 'P0001';
  end if;
  if prof.spend_limit_weekly is not null and w + p_amount > prof.spend_limit_weekly then
    raise exception 'This exceeds your weekly spending limit.' using errcode = 'P0001';
  end if;
  if prof.spend_limit_monthly is not null and m + p_amount > prof.spend_limit_monthly then
    raise exception 'This exceeds your monthly spending limit.' using errcode = 'P0001';
  end if;
end $$;

-- Limit increases are never instant: they open a support request for review.
create or replace function public.request_limit_increase(p_daily numeric, p_weekly numeric, p_monthly numeric)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  insert into public.support_tickets (user_id, subject, category, priority)
  values (auth.uid(), 'Spending limit increase request', 'responsible_play', 'normal')
  returning id into t;
  insert into public.support_messages (ticket_id, author_id, body)
  values (t, auth.uid(), format('Requested limits — daily: %s, weekly: %s, monthly: %s. (24h cooling-off applies.)',
          coalesce(p_daily::text, 'none'), coalesce(p_weekly::text, 'none'), coalesce(p_monthly::text, 'none')));
  return t;
end $$;

-- ---------------------------------------------------------------------
-- Rewards
-- ---------------------------------------------------------------------
create or replace function public.tier_for_points(p_points int)
returns public.reward_tiers language sql stable security definer set search_path = public, extensions as $$
  select * from public.reward_tiers where min_points <= greatest(p_points, 0)
  order by min_points desc limit 1
$$;

create or replace function public.award_points(
  p_user uuid, p_points int, p_reason text, p_ref_type text default null, p_ref_id uuid default null,
  p_campaign uuid default null, p_is_demo boolean default false)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare inserted int;
begin
  if p_points = 0 then return 0; end if;
  insert into public.reward_ledger (user_id, points, reason, reference_type, reference_id, campaign_id, is_demo)
  values (p_user, p_points, p_reason, p_ref_type, p_ref_id, p_campaign, p_is_demo)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 0; end if;
  update public.profiles
     set reward_points   = greatest(reward_points + p_points, 0),
         lifetime_points = lifetime_points + greatest(p_points, 0)
   where id = p_user;
  if p_points > 0 then
    perform public.notify(p_user, 'reward', format('You earned %s reward points', p_points), p_reason, '/dashboard/rewards');
  end if;
  return p_points;
end $$;

create or replace function public.award_purchase_points(p_payment public.payments)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  c    public.reward_campaigns;
  prof public.profiles;
  mult numeric;
  pts  int;
begin
  select * into prof from public.profiles where id = p_payment.user_id;
  mult := coalesce((public.tier_for_points(prof.lifetime_points)).multiplier, 1);
  for c in
    select * from public.reward_campaigns
    where type = 'purchase' and is_active and starts_at <= now() and (ends_at is null or ends_at > now())
  loop
    pts := floor(p_payment.amount * c.points_per_unit * mult)::int + c.points;
    perform public.award_points(p_payment.user_id, pts, 'Purchase: ' || c.name, 'payment', p_payment.id, c.id, p_payment.is_demo);
  end loop;
end $$;

create or replace function public.qualify_referral(p_user uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  r public.referrals;
  c public.reward_campaigns;
begin
  select * into r from public.referrals where referred_id = p_user and status = 'pending' for update;
  if not found then return; end if;
  select * into c from public.reward_campaigns
   where type = 'referral' and is_active and starts_at <= now() and (ends_at is null or ends_at > now())
   order by points desc limit 1;
  update public.referrals
     set status = case when c.id is null then 'qualified' else 'rewarded' end,
         qualified_at = now(), reward_points = c.points
   where id = r.id;
  if c.id is not null then
    perform public.award_points(r.referrer_id, c.points, 'Referral reward', 'referral', r.id, c.id);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- New users (trigger on auth.users)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  meta      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  dob       date;
  s         public.site_settings;
  referrer  uuid;
  c         public.reward_campaigns;
  g         public.ticket_gifts;
begin
  select * into s from public.site_settings where id = 1;
  begin
    dob := nullif(meta ->> 'date_of_birth', '')::date;
  exception when others then
    dob := null;
  end;
  if dob is not null and dob > (current_date - make_interval(years => s.min_age)) then
    raise exception 'You must be at least % years old to register.', s.min_age using errcode = 'P0001';
  end if;

  select id into referrer from public.profiles
   where referral_code = upper(nullif(trim(meta ->> 'referral_code'), ''));

  insert into public.profiles (id, email, full_name, display_name, country, date_of_birth,
                               referral_code, referred_by, marketing_opt_in)
  values (
    new.id, new.email,
    nullif(trim(meta ->> 'full_name'), ''),
    nullif(trim(meta ->> 'display_name'), ''),
    upper(nullif(trim(meta ->> 'country'), '')),
    dob,
    upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
    referrer,
    coalesce((meta ->> 'marketing_opt_in')::boolean, false)
  );
  insert into public.wallets (user_id, currency) values (new.id, s.currency);

  if referrer is not null then
    insert into public.referrals (referrer_id, referred_id) values (referrer, new.id);
  end if;

  for c in
    select * from public.reward_campaigns
    where type = 'signup' and is_active and starts_at <= now() and (ends_at is null or ends_at > now())
  loop
    perform public.award_points(new.id, c.points, 'Welcome bonus', 'signup', new.id, c.id);
  end loop;

  -- Claim tickets gifted to this email before the account existed.
  for g in select * from public.ticket_gifts where to_user is null and lower(to_email) = lower(new.email) loop
    update public.ticket_gifts set to_user = new.id, claimed_at = now() where id = g.id;
    update public.tickets set user_id = new.id, gifted_by = g.from_user where id = g.ticket_id and status = 'active';
  end loop;

  perform public.notify(new.id, 'welcome', 'Welcome to Winnet', 'Your account is ready. Play responsibly.', '/dashboard');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Draw scheduling (commit–reveal)
-- ---------------------------------------------------------------------
create or replace function public._create_draw(p_lottery uuid, p_at timestamptz)
returns public.draws language plpgsql security definer set search_path = public, extensions as $$
declare
  s  text := public.random_hex(32);
  d  public.draws;
  n  int;
begin
  select coalesce(max(draw_number), 0) + 1 into n from public.draws where lottery_id = p_lottery;
  insert into public.draws (lottery_id, draw_number, scheduled_at, seed_commit)
  values (p_lottery, n, p_at, encode(digest(s, 'sha256'), 'hex'))
  returning * into d;
  insert into public.draw_secrets (draw_id, seed) values (d.id, s);
  return d;
end $$;

create or replace function public.schedule_draw(p_lottery uuid, p_at timestamptz)
returns public.draws language plpgsql security definer set search_path = public, extensions as $$
declare d public.draws;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  if p_at <= now() then
    raise exception 'Draw time must be in the future' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.draws where lottery_id = p_lottery and status = 'scheduled') then
    raise exception 'A draw is already scheduled for this lottery' using errcode = 'P0001';
  end if;
  d := public._create_draw(p_lottery, p_at);
  update public.lotteries set next_draw_at = p_at where id = p_lottery;
  return d;
end $$;

-- Keeps one scheduled draw per published lottery in sync with lotteries.next_draw_at.
create or replace function public.sync_lottery_draw()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare d public.draws;
begin
  if tg_op = 'UPDATE'
     and new.status is not distinct from old.status
     and new.next_draw_at is not distinct from old.next_draw_at then
    return null;
  end if;
  if new.status <> 'published' or new.next_draw_at is null or new.next_draw_at <= now() then
    return null;
  end if;
  select * into d from public.draws where lottery_id = new.id and status = 'scheduled' limit 1;
  if found then
    if d.scheduled_at <> new.next_draw_at then
      update public.draws set scheduled_at = new.next_draw_at where id = d.id;
    end if;
  else
    perform public._create_draw(new.id, new.next_draw_at);
  end if;
  return null;
end $$;
create trigger lotteries_sync_draw after insert or update on public.lotteries
  for each row execute function public.sync_lottery_draw();

-- ---------------------------------------------------------------------
-- Quick Pick & availability (public)
-- ---------------------------------------------------------------------
create or replace function public.get_taken_numbers(p_lottery uuid)
returns int[] language sql stable security definer set search_path = public, extensions as $$
  select coalesce(array_agg(t.raffle_number order by t.raffle_number), '{}')
  from public.tickets t
  join public.draws d on d.id = t.draw_id
  where d.lottery_id = p_lottery and d.status = 'scheduled'
    and t.raffle_number is not null and t.status = 'active'
$$;

create or replace function public.quick_pick(p_lottery uuid, p_count int default 1)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  lot    public.lotteries;
  out_   jsonb := '[]'::jsonb;
  taken  int[];
  picks  int[];
  i      int;
begin
  if p_count < 1 or p_count > 20 then
    raise exception 'Quick Pick supports 1 to 20 combinations' using errcode = 'P0001';
  end if;
  select * into lot from public.lotteries where id = p_lottery and status = 'published';
  if not found then raise exception 'Lottery not available' using errcode = 'P0001'; end if;

  if lot.mode = 'raffle' then
    taken := public.get_taken_numbers(p_lottery);
    select coalesce(array_agg(n), '{}') into picks from (
      select n from generate_series(lot.number_min, lot.number_max) n
      where not n = any (taken)
      order by gen_random_bytes(8)
      limit p_count
    ) x;
    if cardinality(picks) < p_count then
      raise exception 'Only % numbers remain available', cardinality(picks) using errcode = 'P0001';
    end if;
    for i in 1 .. cardinality(picks) loop
      out_ := out_ || jsonb_build_array(jsonb_build_array(picks[i]));
    end loop;
  else
    for i in 1 .. p_count loop
      out_ := out_ || jsonb_build_array(to_jsonb(public.sort_ints(
        public.derive_numbers(public.random_hex(32), lot.pick_count, lot.number_min, lot.number_max))));
    end loop;
  end if;
  return out_;
end $$;

-- ---------------------------------------------------------------------
-- Checkout: validates the cart server-side and creates a pending payment.
-- Tickets are only issued by confirm_payment (service role, after the
-- provider verifies the payment server-side or via signed webhook).
-- ---------------------------------------------------------------------
create or replace function public._resolve_provider(p_provider text, p_amount numeric)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  s    public.site_settings;
  prov public.payment_providers;
begin
  select * into s from public.site_settings where id = 1;
  if p_amount = 0 then
    return jsonb_build_object('key', 'free', 'is_demo', false);
  end if;
  select * into prov from public.payment_providers where key = p_provider and is_enabled;
  if not found then
    raise exception 'Payment method unavailable' using errcode = 'P0001';
  end if;
  if prov.kind = 'demo' then
    if not s.demo_mode then
      raise exception 'Demo mode is disabled' using errcode = 'P0001';
    end if;
    return jsonb_build_object('key', prov.key, 'is_demo', true);
  end if;
  if not s.real_money_enabled or not prov.gaming_approved then
    raise exception 'Real-money payments are disabled until licensing and provider approval are confirmed.'
      using errcode = 'P0001';
  end if;
  return jsonb_build_object('key', prov.key, 'is_demo', false);
end $$;

create or replace function public.create_checkout(p_items jsonb, p_provider text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid        uuid := auth.uid();
  existing   public.payments;
  pay        public.payments;
  lot        public.lotteries;
  dr         public.draws;
  item       jsonb;
  nums       int[];
  qp         boolean;
  resolved   jsonb := '[]'::jsonb;
  total      numeric(14,2) := 0;
  cur        text;
  counts     jsonb := '{}'::jsonb;
  cnt        int;
  pick       int;
  taken_keys text[] := '{}';
  owned      int;
  prov       jsonb;
begin
  if uid is null then raise exception 'Please sign in to continue' using errcode = '28000'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 then
    raise exception 'Missing idempotency key' using errcode = 'P0001';
  end if;

  select * into existing from public.payments where idempotency_key = p_idempotency_key;
  if found then
    if existing.user_id <> uid then raise exception 'Idempotency key conflict' using errcode = 'P0001'; end if;
    return jsonb_build_object('payment_id', existing.id, 'amount', existing.amount, 'currency', existing.currency,
                              'status', existing.status, 'provider', existing.provider, 'is_demo', existing.is_demo,
                              'duplicate', true);
  end if;

  perform public.assert_can_participate(uid);

  if (select count(*) from public.payments where user_id = uid and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many checkout attempts. Please wait a few minutes.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Maximum 100 tickets per order' using errcode = 'P0001';
  end if;

  for item in select * from jsonb_array_elements(p_items) loop
    select * into lot from public.lotteries where id = (item ->> 'lottery_id')::uuid;
    if not found or lot.status <> 'published' then
      raise exception 'This lottery is not available' using errcode = 'P0001';
    end if;
    if (lot.sales_open_at is not null and lot.sales_open_at > now())
       or (lot.sales_close_at is not null and lot.sales_close_at <= now()) then
      raise exception 'Ticket sales for "%" are closed', lot.title using errcode = 'P0001';
    end if;
    select * into dr from public.draws where lottery_id = lot.id and status = 'scheduled'
     order by scheduled_at limit 1;
    if not found or dr.scheduled_at <= now() then
      raise exception 'No open draw for "%"', lot.title using errcode = 'P0001';
    end if;
    if cur is null then cur := lot.currency;
    elsif cur <> lot.currency then
      raise exception 'Please check out one currency at a time' using errcode = 'P0001';
    end if;

    qp := coalesce((item ->> 'quick_pick')::boolean, false);
    if jsonb_typeof(item -> 'numbers') = 'array' and jsonb_array_length(item -> 'numbers') > 0 then
      nums := array(select (x)::int from jsonb_array_elements_text(item -> 'numbers') as x);
    elsif lot.mode = 'raffle' then
      pick := null;
      select n into pick from generate_series(lot.number_min, lot.number_max) n
       where not n = any (public.get_taken_numbers(lot.id))
         and not (lot.id::text || ':' || n::text) = any (taken_keys)
       order by gen_random_bytes(8) limit 1;
      if pick is null then raise exception '"%" is sold out', lot.title using errcode = 'P0001'; end if;
      nums := array[pick];
      qp := true;
    else
      nums := public.derive_numbers(public.random_hex(32), lot.pick_count, lot.number_min, lot.number_max);
      qp := true;
    end if;
    nums := public.sort_ints(nums);

    if cardinality(nums) <> lot.pick_count
       or (select count(distinct x) from unnest(nums) x) <> lot.pick_count
       or nums[1] < lot.number_min or nums[cardinality(nums)] > lot.number_max then
      raise exception 'Choose exactly % different numbers from % to %', lot.pick_count, lot.number_min, lot.number_max
        using errcode = 'P0001';
    end if;

    if lot.mode = 'raffle' then
      if nums[1] = any (public.get_taken_numbers(lot.id))
         or (lot.id::text || ':' || nums[1]::text) = any (taken_keys) then
        raise exception 'Number % is no longer available', nums[1] using errcode = 'P0001';
      end if;
      taken_keys := taken_keys || (lot.id::text || ':' || nums[1]::text);
    end if;

    cnt := coalesce((counts ->> lot.id::text)::int, 0) + 1;
    counts := jsonb_set(counts, array[lot.id::text], to_jsonb(cnt));
    if lot.max_tickets is not null and lot.tickets_sold + cnt > lot.max_tickets then
      raise exception 'Not enough tickets remaining for "%"', lot.title using errcode = 'P0001';
    end if;
    if lot.max_tickets_per_user is not null then
      select count(*) into owned from public.tickets
       where draw_id = dr.id and user_id = uid and status = 'active';
      if owned + cnt > lot.max_tickets_per_user then
        raise exception 'Limit of % tickets per player for "%"', lot.max_tickets_per_user, lot.title
          using errcode = 'P0001';
      end if;
    end if;

    total := total + lot.ticket_price;
    resolved := resolved || jsonb_build_array(jsonb_build_object(
      'lottery_id', lot.id, 'draw_id', dr.id, 'title', lot.title,
      'numbers', to_jsonb(nums), 'quick_pick', qp, 'price', lot.ticket_price));
  end loop;

  perform public.assert_spend_limits(uid, total);
  prov := public._resolve_provider(p_provider, total);

  insert into public.payments (user_id, provider, purpose, amount, currency, items, is_demo, idempotency_key)
  values (uid, prov ->> 'key', 'tickets', total, cur, resolved, (prov ->> 'is_demo')::boolean, p_idempotency_key)
  returning * into pay;

  -- Free promotional entries need no payment provider.
  if total = 0 then
    perform public._settle_payment(pay.id, 'free_' || pay.id::text, 0, cur);
    select * into pay from public.payments where id = pay.id;
  end if;

  return jsonb_build_object('payment_id', pay.id, 'amount', pay.amount, 'currency', pay.currency,
                            'status', pay.status, 'provider', pay.provider, 'is_demo', pay.is_demo,
                            'failure_reason', pay.failure_reason);
end $$;

-- Paid Bid Challenge entries (gated by paid_competitions_enabled).
create or replace function public.create_entry_checkout(p_competition uuid, p_quantity int, p_provider text, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  uuid := auth.uid();
  c    public.competitions;
  s    public.site_settings;
  pay  public.payments;
  prov jsonb;
  total numeric(14,2);
begin
  if uid is null then raise exception 'Please sign in to continue' using errcode = '28000'; end if;
  select * into pay from public.payments where idempotency_key = p_idempotency_key and user_id = uid;
  if found then
    return jsonb_build_object('payment_id', pay.id, 'amount', pay.amount, 'currency', pay.currency,
                              'status', pay.status, 'provider', pay.provider, 'is_demo', pay.is_demo, 'duplicate', true);
  end if;
  perform public.assert_can_participate(uid);
  select * into s from public.site_settings where id = 1;
  select * into c from public.competitions where id = p_competition;
  if not found or c.status <> 'open' or now() >= c.closes_at or now() < c.opens_at then
    raise exception 'This competition is not open' using errcode = 'P0001';
  end if;
  if c.participation_fee = 0 then
    raise exception 'This competition is free to enter — just place your bid' using errcode = 'P0001';
  end if;
  if p_quantity < 1 or p_quantity > 20 then
    raise exception 'Choose between 1 and 20 entries' using errcode = 'P0001';
  end if;
  total := c.participation_fee * p_quantity;
  prov := public._resolve_provider(p_provider, total);
  if not (prov ->> 'is_demo')::boolean and not s.paid_competitions_enabled then
    raise exception 'Paid competitions are disabled until licensing is confirmed' using errcode = 'P0001';
  end if;
  perform public.assert_spend_limits(uid, total);
  insert into public.payments (user_id, provider, purpose, amount, currency, items, is_demo, idempotency_key)
  values (uid, prov ->> 'key', 'competition_entry', total, c.currency,
          jsonb_build_array(jsonb_build_object('competition_id', c.id, 'title', c.title, 'quantity', p_quantity,
                                               'price', c.participation_fee)),
          (prov ->> 'is_demo')::boolean, p_idempotency_key)
  returning * into pay;
  return jsonb_build_object('payment_id', pay.id, 'amount', pay.amount, 'currency', pay.currency,
                            'status', pay.status, 'provider', pay.provider, 'is_demo', pay.is_demo);
end $$;

-- ---------------------------------------------------------------------
-- Cashback
-- ---------------------------------------------------------------------
create or replace function public.apply_cashback(p_payment uuid)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare
  p        public.payments;
  c        public.cashback_campaigns;
  s        public.site_settings;
  prof     public.profiles;
  base     numeric(14,2);
  amt      numeric(14,2);
  used     numeric(14,2);
  v_kind   text;
  created  int := 0;
  n        int;
begin
  select * into p from public.payments where id = p_payment;
  if p.status <> 'succeeded' or p.amount <= 0 then return 0; end if;
  select * into s from public.site_settings where id = 1;
  select * into prof from public.profiles where id = p.user_id;
  v_kind := case p.purpose when 'tickets' then 'tickets' when 'competition_entry' then 'competitions' else null end;
  if v_kind is null then return 0; end if;

  for c in
    select * from public.cashback_campaigns
    where is_active and starts_at <= now() and (ends_at is null or ends_at > now())
      and v_kind = any (applies_to)
  loop
    if cardinality(c.category_ids) > 0 and p.purpose = 'tickets' then
      select coalesce(sum((i ->> 'price')::numeric), 0) into base
      from jsonb_array_elements(p.items) i
      join public.lotteries l on l.id = (i ->> 'lottery_id')::uuid
      where l.category_id = any (c.category_ids);
    else
      base := p.amount;
    end if;
    continue when base <= 0 or base < c.min_spend;
    if c.new_users_only and exists (
      select 1 from public.payments q
      where q.user_id = p.user_id and q.status = 'succeeded' and q.id <> p.id and q.created_at < p.created_at and q.amount > 0
    ) then
      continue;
    end if;
    if c.min_tier is not null and coalesce((public.tier_for_points(prof.lifetime_points)).min_points, 0)
         < coalesce((select min_points from public.reward_tiers where key = c.min_tier), 0) then
      continue;
    end if;
    amt := round(base * c.percentage / 100, 2);
    if c.max_cashback_per_tx is not null then amt := least(amt, c.max_cashback_per_tx); end if;
    if c.max_cashback_per_user is not null then
      select coalesce(sum(amount), 0) into used from public.cashback_records
       where user_id = p.user_id and campaign_id = c.id and status <> 'reversed';
      amt := least(amt, c.max_cashback_per_user - used);
    end if;
    continue when amt <= 0;
    insert into public.cashback_records (user_id, campaign_id, payment_id, base_amount, amount, status, available_at, is_demo)
    values (p.user_id, c.id, p.id, base, amt, 'pending', now() + make_interval(days => s.cashback_hold_days), p.is_demo)
    on conflict (campaign_id, payment_id) do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      created := created + 1;
      perform public.notify(p.user_id, 'cashback', format('%s %s cashback pending', amt, p.currency),
                            format('From "%s". Available after the %s-day confirmation period.', c.name, s.cashback_hold_days),
                            '/dashboard/cashback');
    end if;
  end loop;
  return created;
end $$;

create or replace function public.process_due_cashback()
returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int; reversed int;
begin
  perform public.require_role(array['finance_manager']::public.app_role[]);
  update public.cashback_records cr set status = 'reversed', reversed_at = now(), reason = 'Payment no longer valid'
   where cr.status in ('pending', 'available')
     and exists (select 1 from public.payments p where p.id = cr.payment_id and p.status <> 'succeeded');
  get diagnostics reversed = row_count;
  update public.cashback_records cr set status = 'available'
   where cr.status = 'pending' and cr.available_at <= now()
     and exists (select 1 from public.payments p where p.id = cr.payment_id and p.status = 'succeeded');
  get diagnostics n = row_count;
  perform public.log_action('process_cashback', 'cashback_records', null,
                            jsonb_build_object('made_available', n, 'reversed', reversed));
  return n;
end $$;

create or replace function public.redeem_cashback()
returns numeric language plpgsql security definer set search_path = public, extensions as $$
declare
  uid   uuid := auth.uid();
  s     public.site_settings;
  total numeric(14,2);
  bal   numeric(14,2);
begin
  if uid is null then raise exception 'Please sign in' using errcode = '28000'; end if;
  select * into s from public.site_settings where id = 1;
  if not (s.cashback_redemption_enabled and s.real_money_enabled) then
    raise exception 'Cashback redemption is not yet available. It will open once legally approved terms are in place.'
      using errcode = 'P0001';
  end if;
  perform public.assert_can_participate(uid);
  perform 1 from public.wallets where user_id = uid for update;
  with r as (
    update public.cashback_records set status = 'redeemed', redeemed_at = now()
     where user_id = uid and status = 'available' and not is_demo
    returning amount
  ) select coalesce(sum(amount), 0) into total from r;
  if total <= 0 then raise exception 'No cashback available to redeem' using errcode = 'P0001'; end if;
  update public.wallets set available = available + total, updated_at = now() where user_id = uid
  returning available into bal;
  insert into public.wallet_transactions (user_id, type, amount, affects_balance, balance_after, description)
  values (uid, 'cashback', total, true, bal, 'Cashback redeemed to wallet');
  return total;
end $$;

-- ---------------------------------------------------------------------
-- Payment confirmation & fulfilment (service role only)
-- ---------------------------------------------------------------------
create or replace function public._fulfill_payment(p_payment uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  p     public.payments;
  item  jsonb;
  lot   public.lotteries;
  dr    public.draws;
  nums  int[];
  n     int := 0;
  bal   numeric(14,2);
begin
  select * into p from public.payments where id = p_payment;

  if p.purpose = 'tickets' then
    for item in select * from jsonb_array_elements(p.items) loop
      select * into lot from public.lotteries where id = (item ->> 'lottery_id')::uuid for update;
      select * into dr from public.draws where id = (item ->> 'draw_id')::uuid;
      if dr.status <> 'scheduled' then
        raise exception 'The draw closed before payment was confirmed' using errcode = 'P0001';
      end if;
      if lot.max_tickets is not null and lot.tickets_sold + 1 > lot.max_tickets then
        raise exception 'Sold out' using errcode = 'P0001';
      end if;
      nums := array(select (x)::int from jsonb_array_elements_text(item -> 'numbers') x);
      -- unique index tickets_raffle_unique also guards raffle numbers
      insert into public.tickets (ticket_code, lottery_id, draw_id, user_id, payment_id, numbers, raffle_number,
                                  is_quick_pick, price, is_demo)
      values (public.gen_ticket_code(), lot.id, dr.id, p.user_id, p.id, nums,
              case when lot.mode = 'raffle' then nums[1] end,
              coalesce((item ->> 'quick_pick')::boolean, false), (item ->> 'price')::numeric, p.is_demo);
      update public.lotteries
         set tickets_sold = tickets_sold + 1,
             jackpot_amount = jackpot_amount + case
               when is_mega and not p.is_demo then round((item ->> 'price')::numeric * jackpot_growth_pct / 100, 2)
               else 0 end
       where id = lot.id;
      n := n + 1;
    end loop;
    if p.amount > 0 then
      insert into public.wallet_transactions (user_id, type, amount, affects_balance, reference_type, reference_id, description, is_demo)
      values (p.user_id, 'purchase', -p.amount, false, 'payment', p.id,
              format('%s ticket(s) — paid via %s', n, p.provider), p.is_demo);
    end if;
    perform public.notify(p.user_id, 'purchase',
      case when p.is_demo then format('DEMO: %s ticket(s) issued', n) else format('%s ticket(s) confirmed', n) end,
      'Good luck! View your ticket numbers in My Tickets.', '/dashboard/tickets');

  elsif p.purpose = 'competition_entry' then
    item := p.items -> 0;
    insert into public.competition_entries (competition_id, user_id, payment_id, bids_allowed, is_demo)
    select c.id, p.user_id, p.id, (item ->> 'quantity')::int * c.bids_per_entry, p.is_demo
      from public.competitions c where c.id = (item ->> 'competition_id')::uuid;
    insert into public.wallet_transactions (user_id, type, amount, affects_balance, reference_type, reference_id, description, is_demo)
    values (p.user_id, 'purchase', -p.amount, false, 'payment', p.id, 'Bid Challenge entry', p.is_demo);
    perform public.notify(p.user_id, 'purchase', 'Bid Challenge entry confirmed', 'You can now place your bids.', '/dashboard/bids');

  elsif p.purpose = 'deposit' then
    if p.is_demo then raise exception 'Demo deposits are not supported' using errcode = 'P0001'; end if;
    update public.wallets set available = available + p.amount, updated_at = now()
     where user_id = p.user_id returning available into bal;
    insert into public.wallet_transactions (user_id, type, amount, affects_balance, balance_after, reference_type, reference_id, description)
    values (p.user_id, 'deposit', p.amount, true, bal, 'payment', p.id, 'Deposit via ' || p.provider);
  end if;

  perform public.apply_cashback(p.id);
  perform public.award_purchase_points(p);
  perform public.qualify_referral(p.user_id);
end $$;

create or replace function public._settle_payment(p_payment uuid, p_provider_ref text, p_amount numeric, p_currency text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  p public.payments;
begin
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status = 'succeeded' then
    return jsonb_build_object('status', 'succeeded', 'duplicate', true);
  end if;
  if p.status <> 'pending' then
    return jsonb_build_object('status', p.status, 'duplicate', true);
  end if;
  if p.amount <> p_amount or upper(p.currency) <> upper(p_currency) then
    update public.payments set status = 'failed', failure_reason = 'Amount or currency mismatch' where id = p.id;
    perform public.log_action('payment_mismatch', 'payments', p.id::text,
      jsonb_build_object('expected', p.amount, 'got', p_amount, 'currency', p_currency));
    return jsonb_build_object('status', 'failed', 'reason', 'amount_mismatch');
  end if;

  update public.payments
     set status = 'succeeded', provider_ref = coalesce(p_provider_ref, provider_ref), confirmed_at = now()
   where id = p.id;
  begin
    perform public._fulfill_payment(p.id);
  exception when others then
    -- Fulfilment failed (e.g. number taken / draw closed): nothing is issued,
    -- the payment is marked for refund and the customer is told.
    update public.payments set status = 'failed', failure_reason = 'Fulfilment failed: ' || sqlerrm,
           metadata = metadata || jsonb_build_object('refund_required', p.amount > 0 and not p.is_demo)
     where id = p.id;
    perform public.notify(p.user_id, 'payment', 'Order could not be completed',
      'We could not issue your tickets (' || sqlerrm || '). Any charge will be refunded in full.', '/dashboard/transactions');
    perform public.log_action('fulfilment_failed', 'payments', p.id::text, jsonb_build_object('error', sqlerrm));
    return jsonb_build_object('status', 'failed', 'reason', sqlerrm);
  end;
  perform public.log_action('payment_confirmed', 'payments', p.id::text,
    jsonb_build_object('amount', p.amount, 'provider', p.provider, 'demo', p.is_demo));
  return jsonb_build_object('status', 'succeeded', 'duplicate', false);
end $$;

-- Public entry point for the server: only the service role may confirm payments.
create or replace function public.confirm_payment(p_payment uuid, p_provider_ref text, p_amount numeric, p_currency text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_service() then
    raise exception 'Payments can only be confirmed by the server' using errcode = '42501';
  end if;
  return public._settle_payment(p_payment, p_provider_ref, p_amount, p_currency);
end $$;

create or replace function public.fail_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_service() then raise exception 'Forbidden' using errcode = '42501'; end if;
  update public.payments set status = 'failed', failure_reason = left(p_reason, 500)
   where id = p_payment and status = 'pending';
end $$;

create or replace function public.refund_payment(p_payment uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  p   public.payments;
  r   record;
  lr  public.reward_ledger;
begin
  perform public.require_role(array['finance_manager']::public.app_role[]);
  select * into p from public.payments where id = p_payment for update;
  if not found or p.status <> 'succeeded' then
    raise exception 'Only succeeded payments can be refunded' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tickets t join public.draws d on d.id = t.draw_id
             where t.payment_id = p.id and d.status <> 'scheduled') then
    raise exception 'Tickets in this order are already in a closed draw and cannot be refunded' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bids b join public.competition_entries e on e.competition_id = b.competition_id
             where e.payment_id = p.id and b.user_id = p.user_id) then
    raise exception 'Bids were already placed with this entry' using errcode = 'P0001';
  end if;

  for r in select lottery_id, count(*) c, sum(price) s from public.tickets
           where payment_id = p.id and status = 'active' group by lottery_id loop
    update public.lotteries
       set tickets_sold = greatest(tickets_sold - r.c, 0),
           jackpot_amount = greatest(jackpot_amount - case
             when is_mega and not p.is_demo then round(r.s * jackpot_growth_pct / 100, 2) else 0 end, 0)
     where id = r.lottery_id;
  end loop;
  update public.tickets set status = 'refunded' where payment_id = p.id and status = 'active';
  delete from public.competition_entries where payment_id = p.id;

  update public.cashback_records set status = 'reversed', reversed_at = now(), reason = 'Payment refunded'
   where payment_id = p.id and status in ('pending', 'available');
  if exists (select 1 from public.cashback_records where payment_id = p.id and status = 'redeemed') then
    update public.profiles set risk_flags = array_append(risk_flags, 'refund_after_cashback_redeemed')
     where id = p.user_id;
  end if;

  for lr in select * from public.reward_ledger where reference_type = 'payment' and reference_id = p.id and points > 0 loop
    perform public.award_points(p.user_id, -lr.points, 'Reversal: ' || lr.reason, 'payment_refund', p.id, lr.campaign_id, lr.is_demo);
  end loop;

  update public.payments set status = 'refunded',
         metadata = metadata || jsonb_build_object('refund_reason', p_reason, 'refunded_by', auth.uid())
   where id = p.id;
  insert into public.wallet_transactions (user_id, type, amount, affects_balance, reference_type, reference_id, description, is_demo)
  values (p.user_id, 'refund', p.amount, false, 'payment', p.id, 'Refunded to original payment method', p.is_demo);
  perform public.notify(p.user_id, 'payment', 'Refund processed', coalesce(p_reason, 'Your order was refunded.'), '/dashboard/transactions');
  perform public.log_action('refund', 'payments', p.id::text, jsonb_build_object('reason', p_reason));
end $$;

create or replace function public.request_withdrawal(p_amount numeric, p_method text, p_details jsonb)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  uuid := auth.uid();
  s    public.site_settings;
  prof public.profiles;
  w    public.wallets;
  req  uuid;
begin
  if uid is null then raise exception 'Please sign in' using errcode = '28000'; end if;
  select * into s from public.site_settings where id = 1;
  if not (s.withdrawals_enabled and s.real_money_enabled) then
    raise exception 'Withdrawals are disabled until licensing is confirmed.' using errcode = 'P0001';
  end if;
  prof := public.assert_can_participate(uid);
  if prof.kyc_status <> 'verified' then
    raise exception 'Identity verification is required before withdrawing.' using errcode = 'P0001';
  end if;
  select * into w from public.wallets where user_id = uid for update;
  if p_amount <= 0 or w.available < p_amount then
    raise exception 'Insufficient available balance' using errcode = 'P0001';
  end if;
  update public.wallets set available = available - p_amount, pending = pending + p_amount, updated_at = now()
   where user_id = uid;
  insert into public.withdrawal_requests (user_id, amount, method, details)
  values (uid, p_amount, p_method, coalesce(p_details, '{}'::jsonb)) returning id into req;
  insert into public.wallet_transactions (user_id, type, amount, affects_balance, balance_after, status, reference_type, reference_id, description)
  values (uid, 'withdrawal', -p_amount, true, w.available - p_amount, 'pending', 'withdrawal', req, 'Withdrawal requested');
  return req;
end $$;


create or replace function public.review_withdrawal(p_request uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  r   public.withdrawal_requests;
  bal numeric(14,2);
begin
  perform public.require_role(array['finance_manager']::public.app_role[]);
  if p_status not in ('approved', 'rejected', 'paid') then
    raise exception 'Unknown status' using errcode = 'P0001';
  end if;
  select * into r from public.withdrawal_requests where id = p_request for update;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if r.status in ('rejected', 'paid') then
    raise exception 'This request is already %', r.status using errcode = 'P0001';
  end if;
  if p_status = 'rejected' then
    update public.wallets set pending = pending - r.amount, available = available + r.amount, updated_at = now()
     where user_id = r.user_id returning available into bal;
    update public.wallet_transactions set status = 'reversed' where reference_type = 'withdrawal' and reference_id = r.id;
    insert into public.wallet_transactions (user_id, type, amount, affects_balance, balance_after, reference_type, reference_id, description)
    values (r.user_id, 'adjustment', r.amount, true, bal, 'withdrawal', r.id, 'Withdrawal rejected: funds returned');
  elsif p_status = 'paid' then
    update public.wallets set pending = pending - r.amount, updated_at = now() where user_id = r.user_id;
    update public.wallet_transactions set status = 'completed' where reference_type = 'withdrawal' and reference_id = r.id;
  end if;
  update public.withdrawal_requests set status = p_status, reviewed_by = auth.uid(), reviewed_at = now(),
         details = details || jsonb_build_object('review_note', p_note)
   where id = r.id;
  perform public.notify(r.user_id, 'payment', 'Withdrawal ' || p_status, p_note, '/dashboard/wallet');
end $$;


create or replace function public.staff_reply_support(p_ticket uuid, p_body text, p_status public.support_status)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare t public.support_tickets;
begin
  perform public.require_role(array['support_manager']::public.app_role[]);
  select * into t from public.support_tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket not found' using errcode = 'P0002'; end if;
  if length(coalesce(trim(p_body), '')) > 0 then
    insert into public.support_messages (ticket_id, author_id, body, is_staff) values (t.id, auth.uid(), left(trim(p_body), 5000), true);
    perform public.notify(t.user_id, 'support', 'Support replied: ' || t.subject, left(trim(p_body), 200), '/dashboard/support?ticket=' || t.id::text);
  end if;
  update public.support_tickets set status = p_status, assigned_to = coalesce(assigned_to, auth.uid()) where id = t.id;
end $$;

-- ---------------------------------------------------------------------
-- Draws
-- ---------------------------------------------------------------------
create or replace function public.close_draw(p_draw uuid)
returns public.draws language plpgsql security definer set search_path = public, extensions as $$
declare d public.draws;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  select * into d from public.draws where id = p_draw for update;
  if not found or d.status <> 'scheduled' then
    raise exception 'Only scheduled draws can be closed' using errcode = 'P0001';
  end if;
  update public.lotteries set status = 'closed' where id = d.lottery_id and status = 'published';
  update public.draws dd set
    status = 'closed',
    closed_at = now(),
    total_tickets = x.c,
    tickets_hash = x.h,
    jackpot_at_draw = (select jackpot_amount from public.lotteries where id = dd.lottery_id)
  from (
    select count(*)::int c,
           encode(digest(coalesce(string_agg(t.id::text, ',' order by t.id), ''), 'sha256'), 'hex') h
    from public.tickets t where t.draw_id = p_draw and t.status = 'active'
  ) x
  where dd.id = p_draw
  returning dd.* into d;
  perform public.log_action('close_draw', 'draws', d.id::text,
    jsonb_build_object('tickets', d.total_tickets, 'tickets_hash', d.tickets_hash));
  return d;
end $$;

create or replace function public.run_draw(p_draw uuid)
returns public.draws language plpgsql security definer set search_path = public, extensions as $$
declare
  d          public.draws;
  lot        public.lotteries;
  pr         public.prizes;
  sd         text;
  mix        text;
  win        int[];
  tier       jsonb;
  tiers      jsonb;
  cnt        int;
  amount     numeric(14,2);
  label      text;
  t          public.tickets;
  idx        int[];
  winners    uuid[] := '{}';
  jackpot_won boolean := false;
  pos        int;
  w_tier     int;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  select * into d from public.draws where id = p_draw;
  if not found then raise exception 'Draw not found' using errcode = 'P0002'; end if;
  if d.status = 'scheduled' then
    if d.scheduled_at > now() then
      raise exception 'This draw is scheduled for %. Close sales first to draw early.', d.scheduled_at using errcode = 'P0001';
    end if;
    d := public.close_draw(p_draw);
  end if;
  select * into d from public.draws where id = p_draw for update;
  if d.status <> 'closed' then
    raise exception 'Draw must be closed before it is run (current: %)', d.status using errcode = 'P0001';
  end if;

  select * into lot from public.lotteries where id = d.lottery_id for update;
  select * into pr from public.prizes where id = lot.prize_id;
  select seed into sd from public.draw_secrets where draw_id = d.id;
  mix := sd || ':' || coalesce(d.tickets_hash, '');

  if lot.mode = 'pick' then
    win := public.sort_ints(public.derive_numbers(mix, lot.pick_count, lot.number_min, lot.number_max));

    update public.tickets
       set matched = (select count(*) from unnest(numbers) x where x = any (win))
     where draw_id = d.id and status = 'active';

    tiers := case when jsonb_array_length(lot.prize_structure) > 0 then lot.prize_structure
                  else jsonb_build_array(jsonb_build_object('tier', 1, 'matches', lot.pick_count, 'label', 'Jackpot', 'share_pct', 100))
             end;

    for tier in select value from jsonb_array_elements(tiers) order by (value ->> 'matches')::int desc loop
      select count(*) into cnt from public.tickets
       where draw_id = d.id and status = 'active' and matched = (tier ->> 'matches')::int;
      amount := case
        when tier ? 'prize_amount' then (tier ->> 'prize_amount')::numeric
        when tier ? 'share_pct' and lot.is_mega and cnt > 0
          then round(coalesce(d.jackpot_at_draw, lot.jackpot_amount) * (tier ->> 'share_pct')::numeric / 100 / cnt, 2)
        else null end;
      label := coalesce(tier ->> 'prize_label', case when (tier ->> 'tier')::int = 1 then pr.name end, tier ->> 'label');
      insert into public.draw_results (draw_id, tier, label, matches, winners_count, prize_amount, prize_label)
      values (d.id, (tier ->> 'tier')::int, coalesce(tier ->> 'label', 'Tier ' || (tier ->> 'tier')),
              (tier ->> 'matches')::int, cnt, amount, label);
      if lot.is_mega and (tier ->> 'tier')::int = 1 and cnt > 0 then jackpot_won := true; end if;

      for t in select * from public.tickets
               where draw_id = d.id and status = 'active' and matched = (tier ->> 'matches')::int loop
        update public.tickets set status = 'won', prize_tier = (tier ->> 'tier')::int where id = t.id;
        insert into public.winners (user_id, draw_id, ticket_id, lottery_id, prize_id, tier, public_name, prize_label,
                                    prize_value, prize_image_url, category, is_demo)
        values (t.user_id, d.id, t.id, lot.id, case when (tier ->> 'tier')::int = 1 then lot.prize_id end,
                (tier ->> 'tier')::int, public.public_name_for(t.user_id), coalesce(label, 'Prize'),
                coalesce(amount, case when (tier ->> 'tier')::int = 1 then pr.value end),
                case when (tier ->> 'tier')::int = 1 then coalesce(pr.image_url, lot.image_url) end,
                case when (tier ->> 'tier')::int = 1 and pr.kind is not null then pr.kind else 'cash' end,
                t.is_demo);
        winners := winners || t.id;
      end loop;
    end loop;

  else -- raffle
    cnt := coalesce(d.total_tickets, 0);
    win := '{}';
    if cnt > 0 then
      idx := public.derive_numbers(mix, least(lot.number_of_winners, cnt), 1, cnt);
      for pos in 1 .. cardinality(idx) loop
        select * into t from (
          select tt.*, row_number() over (order by tt.raffle_number, tt.id) rn
          from public.tickets tt where tt.draw_id = d.id and tt.status = 'active'
        ) z where z.rn = idx[pos];
        w_tier := case when jsonb_array_length(lot.prize_structure) >= pos then pos else 1 end;
        tier := lot.prize_structure -> (w_tier - 1);
        label := coalesce(tier ->> 'prize_label', pr.name, lot.title);
        amount := coalesce((tier ->> 'prize_amount')::numeric, pr.value);
        update public.tickets set status = 'won', prize_tier = w_tier where id = t.id;
        insert into public.winners (user_id, draw_id, ticket_id, lottery_id, prize_id, tier, public_name, prize_label,
                                    prize_value, prize_image_url, category, is_demo)
        values (t.user_id, d.id, t.id, lot.id, case when w_tier = 1 then lot.prize_id end, w_tier,
                public.public_name_for(t.user_id), label, amount,
                coalesce(pr.image_url, lot.image_url), coalesce(pr.kind, 'product'), t.is_demo);
        winners := winners || t.id;
        win := win || t.raffle_number;
      end loop;
    end if;
    insert into public.draw_results (draw_id, tier, label, matches, winners_count, prize_amount, prize_label)
    values (d.id, 1, 'Raffle winners', null, cardinality(winners), pr.value, coalesce(pr.name, lot.title));
  end if;

  update public.tickets set status = 'lost' where draw_id = d.id and status = 'active';

  if lot.is_mega then
    insert into public.jackpot_history (lottery_id, draw_id, amount, won, rolled_over)
    values (lot.id, d.id, coalesce(d.jackpot_at_draw, lot.jackpot_amount), jackpot_won, not jackpot_won);
  end if;

  update public.draws
     set status = 'drawn', seed = sd, winning_numbers = win, winning_ticket_ids = winners,
         drawn_at = now(), drawn_by = auth.uid()
   where id = d.id
  returning * into d;
  update public.lotteries set status = 'drawn' where id = lot.id and status = 'closed';
  perform public.log_action('run_draw', 'draws', d.id::text,
    jsonb_build_object('winning_numbers', win, 'winners', cardinality(winners), 'seed', sd));
  return d;
end $$;

create or replace function public.publish_draw(p_draw uuid)
returns public.draws language plpgsql security definer set search_path = public, extensions as $$
declare
  d    public.draws;
  lot  public.lotteries;
  u    uuid;
  nxt  timestamptz;
  v_won boolean;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  select * into d from public.draws where id = p_draw for update;
  if not found or d.status <> 'drawn' then
    raise exception 'Only drawn results can be published' using errcode = 'P0001';
  end if;
  update public.draws set status = 'published', published_at = now() where id = d.id returning * into d;
  select * into lot from public.lotteries where id = d.lottery_id for update;

  for u in select distinct user_id from public.tickets where draw_id = d.id loop
    if exists (select 1 from public.winners w where w.draw_id = d.id and w.user_id = u) then
      perform public.notify(u, 'win', 'Congratulations — you have a winning ticket!',
        format('%s draw #%s. Submit your prize claim to start verification.', lot.title, d.draw_number), '/dashboard/winnings');
    else
      perform public.notify(u, 'result', format('%s draw #%s results are out', lot.title, d.draw_number),
        'See the winning numbers and verification data.', '/results/' || d.id::text);
    end if;
  end loop;

  if lot.is_mega then
    select coalesce(bool_or(jh.won), false) into v_won from public.jackpot_history jh where jh.draw_id = d.id;
    if v_won then
      update public.lotteries set jackpot_amount = jackpot_seed_amount where id = lot.id;
    end if;
  end if;

  if lot.draw_frequency in ('daily', 'weekly', 'monthly') and lot.status <> 'archived' then
    nxt := d.scheduled_at + case lot.draw_frequency
      when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end;
    while nxt <= now() loop
      nxt := nxt + case lot.draw_frequency
        when 'daily' then interval '1 day' when 'weekly' then interval '7 days' else interval '1 month' end;
    end loop;
    update public.lotteries set status = 'published', tickets_sold = 0, next_draw_at = nxt where id = lot.id;
  end if;
  perform public.log_action('publish_draw', 'draws', d.id::text, null);
  return d;
end $$;

create or replace function public.cancel_draw(p_draw uuid, p_reason text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare d public.draws;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  select * into d from public.draws where id = p_draw for update;
  if d.status not in ('scheduled', 'closed') then
    raise exception 'Drawn results cannot be cancelled' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tickets where draw_id = d.id and status = 'active' and not is_demo) then
    raise exception 'Refund all real-money tickets before cancelling this draw' using errcode = 'P0001';
  end if;
  update public.tickets set status = 'void' where draw_id = d.id and status = 'active';
  update public.draws set status = 'cancelled', notes = coalesce(notes || E'\n', '') || 'Cancelled: ' || p_reason where id = d.id;
  perform public.log_action('cancel_draw', 'draws', d.id::text, jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------------
-- Winners & prize claims
-- ---------------------------------------------------------------------
create or replace function public.verify_winner(p_winner uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare w public.winners;
begin
  perform public.require_role(array['lottery_manager', 'support_manager']::public.app_role[]);
  select * into w from public.winners where id = p_winner for update;
  if not found then raise exception 'Winner not found' using errcode = 'P0002'; end if;
  update public.winners
     set status = case when p_approve then 'verified'::public.winner_status else 'rejected'::public.winner_status end,
         verified_at = now(), verified_by = auth.uid()
   where id = p_winner;
  perform public.notify(w.user_id, 'claim',
    case when p_approve then 'Your win has been verified' else 'Your win could not be verified' end,
    p_note, '/dashboard/claims');
  perform public.log_action(case when p_approve then 'verify_winner' else 'reject_winner' end,
                            'winners', p_winner::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.submit_claim(
  p_winner uuid, p_full_name text, p_phone text, p_address text, p_payout_method text,
  p_id_document_path text, p_notes text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  w public.winners;
  c uuid;
begin
  select * into w from public.winners where id = p_winner and user_id = auth.uid();
  if not found then raise exception 'Winning record not found' using errcode = 'P0002'; end if;
  if w.status = 'rejected' then raise exception 'This win was not verified' using errcode = 'P0001'; end if;
  if length(coalesce(trim(p_full_name), '')) < 2 then
    raise exception 'Enter your full legal name' using errcode = 'P0001';
  end if;
  if p_id_document_path is not null and p_id_document_path not like auth.uid()::text || '/%' then
    raise exception 'Invalid document path' using errcode = 'P0001';
  end if;
  insert into public.prize_claims (winner_id, user_id, full_name, contact_phone, address, payout_method, id_document_path, notes)
  values (w.id, w.user_id, trim(p_full_name), p_phone, p_address, p_payout_method, p_id_document_path, p_notes)
  on conflict (winner_id) do update
    set full_name = excluded.full_name, contact_phone = excluded.contact_phone, address = excluded.address,
        payout_method = excluded.payout_method,
        id_document_path = coalesce(excluded.id_document_path, prize_claims.id_document_path),
        notes = excluded.notes, status = 'submitted'
    where prize_claims.status in ('submitted', 'rejected')
  returning id into c;
  if c is null then raise exception 'Your claim is already being processed' using errcode = 'P0001'; end if;
  perform public.notify(w.user_id, 'claim', 'Prize claim received', 'Our team will review your claim shortly.', '/dashboard/claims');
  return c;
end $$;

create or replace function public.review_claim(p_claim uuid, p_status public.claim_status, p_admin_notes text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare c public.prize_claims;
begin
  perform public.require_role(array['support_manager', 'finance_manager']::public.app_role[]);
  select * into c from public.prize_claims where id = p_claim for update;
  if not found then raise exception 'Claim not found' using errcode = 'P0002'; end if;
  if p_status = 'fulfilled' and not public.has_role(array['finance_manager']::public.app_role[]) then
    raise exception 'Only Finance can mark a claim fulfilled' using errcode = '42501';
  end if;
  if p_status in ('approved', 'fulfilled')
     and (select status from public.winners where id = c.winner_id) <> 'verified' then
    raise exception 'Verify the winner before approving the claim' using errcode = 'P0001';
  end if;
  update public.prize_claims set status = p_status, admin_notes = p_admin_notes, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_claim;
  perform public.notify(c.user_id, 'claim', 'Prize claim update: ' || replace(p_status::text, '_', ' '),
                        p_admin_notes, '/dashboard/claims');
end $$;

-- ---------------------------------------------------------------------
-- Bid Challenge
-- ---------------------------------------------------------------------
create or replace function public.submit_bid(p_competition uuid, p_amount numeric)
returns public.bids language plpgsql security definer set search_path = public, extensions as $$
declare
  uid       uuid := auth.uid();
  c         public.competitions;
  mine      int;
  allowed   int;
  b         public.bids;
begin
  if uid is null then raise exception 'Please sign in to bid' using errcode = '28000'; end if;
  perform public.assert_can_participate(uid);
  select * into c from public.competitions where id = p_competition for share;
  if not found or c.status <> 'open' or now() < c.opens_at or now() >= c.closes_at then
    raise exception 'This competition is not accepting bids' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount < c.min_bid or p_amount > c.max_bid then
    raise exception 'Bids must be between % and %', c.min_bid, c.max_bid using errcode = 'P0001';
  end if;
  if mod(round(p_amount * 100)::bigint - round(c.min_bid * 100)::bigint, round(c.bid_increment * 100)::bigint) <> 0
     or p_amount <> round(p_amount, 2) then
    raise exception 'Bids must be in steps of %', c.bid_increment using errcode = 'P0001';
  end if;
  select count(*) into mine from public.bids where competition_id = c.id and user_id = uid;
  if mine >= c.max_bids_per_user then
    raise exception 'You have reached the limit of % bids', c.max_bids_per_user using errcode = 'P0001';
  end if;
  if c.participation_fee > 0 then
    select coalesce(sum(bids_allowed), 0) into allowed from public.competition_entries
     where competition_id = c.id and user_id = uid;
    if mine >= allowed then
      raise exception 'Purchase an entry to place another bid' using errcode = 'P0001';
    end if;
  end if;
  if mine = 0 and c.max_participants is not null
     and (select count(distinct user_id) from public.bids where competition_id = c.id) >= c.max_participants then
    raise exception 'This competition is full' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bids where competition_id = c.id and user_id = uid and amount = p_amount) then
    raise exception 'You already placed a bid of this amount' using errcode = 'P0001';
  end if;
  if (select count(*) from public.bids where user_id = uid and created_at > now() - interval '1 minute') >= 10 then
    raise exception 'You are bidding too fast. Please wait a moment.' using errcode = 'P0001';
  end if;
  insert into public.bids (competition_id, user_id, amount) values (c.id, uid, round(p_amount, 2)) returning * into b;
  return b;
end $$;

create or replace function public.settle_competition(p_competition uuid, p_winner_bid uuid default null)
returns public.competitions language plpgsql security definer set search_path = public, extensions as $$
declare
  c         public.competitions;
  sd        text;
  h         text;
  total     int;
  parts     int;
  uniq      int;
  wb        public.bids;
  idx       int;
  pr        public.prizes;
  u         uuid;
  method    text;
begin
  perform public.require_role(array['lottery_manager']::public.app_role[]);
  select * into c from public.competitions where id = p_competition for update;
  if not found or c.status not in ('open', 'closed') then
    raise exception 'Competition cannot be settled (status %)', c.status using errcode = 'P0001';
  end if;
  if now() < c.closes_at then
    raise exception 'The competition closes at %. Settle after the deadline.', c.closes_at using errcode = 'P0001';
  end if;
  select seed into sd from public.competition_secrets where competition_id = c.id;
  select count(*), count(distinct user_id),
         encode(digest(coalesce(string_agg(id::text, ',' order by id), ''), 'sha256'), 'hex')
    into total, parts, h
    from public.bids where competition_id = c.id;

  update public.bids b set is_unique = (
    select count(*) = 1 from public.bids b2 where b2.competition_id = b.competition_id and b2.amount = b.amount)
   where b.competition_id = c.id;
  select count(*) into uniq from public.bids where competition_id = c.id and is_unique;

  if c.type = 'lowest_unique' then
    method := 'Lowest unique bid: the lowest amount submitted by exactly one participant wins.';
    select * into wb from public.bids where competition_id = c.id and is_unique order by amount, created_at limit 1;
  elsif c.type = 'fixed_price' then
    method := 'Random selection: winning bid index = derive_numbers(seed:bids_hash, 1, 1, total_bids) over bids ordered by id.';
    if total > 0 then
      idx := (public.derive_numbers(coalesce(sd, '') || ':' || h, 1, 1, total))[1];
      select * into wb from (select b.*, row_number() over (order by b.id) rn from public.bids b where b.competition_id = c.id) z
       where z.rn = idx;
    end if;
  else
    method := coalesce(c.winner_selection, 'Winner selected by the published custom rules.');
    if p_winner_bid is null and total > 0 then
      raise exception 'Select the winning bid for this custom challenge' using errcode = 'P0001';
    end if;
    if p_winner_bid is not null then
      select * into wb from public.bids where id = p_winner_bid and competition_id = c.id;
      if not found then raise exception 'Winning bid does not belong to this competition' using errcode = 'P0001'; end if;
    end if;
  end if;

  if wb.id is not null then
    select * into pr from public.prizes where id = c.prize_id;
    update public.bids set is_winner = true where id = wb.id;
    insert into public.winners (user_id, competition_id, bid_id, prize_id, tier, public_name, prize_label, prize_value,
                                prize_image_url, category)
    values (wb.user_id, c.id, wb.id, c.prize_id, 1, public.public_name_for(wb.user_id), c.product_name, c.product_value,
            coalesce(c.product_image_url, pr.image_url), coalesce(pr.kind, 'product'));
  end if;

  update public.competitions set
    status = 'settled', seed = sd, settled_at = now(),
    winner_bid_id = wb.id, winner_user_id = wb.user_id,
    result_summary = jsonb_build_object(
      'method', method, 'total_bids', total, 'participants', parts, 'unique_bids', uniq,
      'winning_amount', case when c.type = 'lowest_unique' then wb.amount end,
      'winner_public_name', case when wb.id is not null then public.public_name_for(wb.user_id) end,
      'seed_commit', c.seed_commit, 'seed', sd, 'bids_hash', h, 'settled_at', now())
   where id = c.id returning * into c;

  for u in select distinct user_id from public.bids where competition_id = c.id loop
    if u = wb.user_id then
      perform public.notify(u, 'win', 'You won the ' || c.title || '!', 'Submit your prize claim to start verification.', '/dashboard/winnings');
    else
      perform public.notify(u, 'result', c.title || ' results are published', null, '/bid-challenge/' || c.slug);
    end if;
  end loop;
  perform public.log_action('settle_competition', 'competitions', c.id::text, c.result_summary);
  return c;
end $$;

-- ---------------------------------------------------------------------
-- Promotional wheel & gifting
-- ---------------------------------------------------------------------
create or replace function public.spin_wheel()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid   uuid := auth.uid();
  total int;
  r     int;
  acc   int := 0;
  seg   public.wheel_segments;
  sp    uuid;
begin
  if uid is null then raise exception 'Please sign in' using errcode = '28000'; end if;
  if not (select wheel_enabled from public.site_settings where id = 1) then
    raise exception 'The promotional wheel is currently unavailable' using errcode = 'P0001';
  end if;
  perform public.assert_can_participate(uid);
  if exists (select 1 from public.wheel_spins where user_id = uid and spun_on = (now() at time zone 'utc')::date) then
    raise exception 'You have already spun today. Come back tomorrow!' using errcode = 'P0001';
  end if;
  select sum(weight) into total from public.wheel_segments where is_active;
  if coalesce(total, 0) = 0 then raise exception 'The wheel is not configured' using errcode = 'P0001'; end if;
  r := (public.derive_numbers(public.random_hex(32), 1, 1, total))[1];
  for seg in select * from public.wheel_segments where is_active order by sort_order, id loop
    acc := acc + seg.weight;
    exit when r <= acc;
  end loop;
  insert into public.wheel_spins (user_id, segment_id, points) values (uid, seg.id, seg.reward_points) returning id into sp;
  perform public.award_points(uid, seg.reward_points, 'Promotional wheel: ' || seg.label, 'wheel_spin', sp);
  return jsonb_build_object('segment_id', seg.id, 'label', seg.label, 'points', seg.reward_points);
end $$;

create or replace function public.gift_ticket(p_ticket uuid, p_email text, p_message text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid  uuid := auth.uid();
  t    public.tickets;
  rcp  public.profiles;
begin
  if uid is null then raise exception 'Please sign in' using errcode = '28000'; end if;
  if not (select gifting_enabled from public.site_settings where id = 1) then
    raise exception 'Gifting is currently unavailable' using errcode = 'P0001';
  end if;
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email' using errcode = 'P0001'; end if;
  select * into t from public.tickets where id = p_ticket and user_id = uid and status = 'active' for update;
  if not found then raise exception 'Ticket not found or not giftable' using errcode = 'P0001'; end if;
  if (select status from public.draws where id = t.draw_id) <> 'scheduled' then
    raise exception 'This draw is closed' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.ticket_gifts where ticket_id = t.id) then
    raise exception 'This ticket was already gifted' using errcode = 'P0001';
  end if;
  select * into rcp from public.profiles where lower(email) = lower(trim(p_email));
  if rcp.id = uid then raise exception 'You cannot gift a ticket to yourself' using errcode = 'P0001'; end if;
  if rcp.id is not null then
    perform public.assert_can_participate(rcp.id);
  end if;
  insert into public.ticket_gifts (ticket_id, from_user, to_email, to_user, message, claimed_at)
  values (t.id, uid, lower(trim(p_email)), rcp.id, left(p_message, 300), case when rcp.id is not null then now() end);
  if rcp.id is not null then
    update public.tickets set user_id = rcp.id, gifted_by = uid where id = t.id;
    perform public.notify(rcp.id, 'gift', 'You received a gift ticket!', left(p_message, 300), '/dashboard/tickets');
  end if;
  return jsonb_build_object('delivered', rcp.id is not null);
end $$;

-- ---------------------------------------------------------------------
-- Admin helpers
-- ---------------------------------------------------------------------
create or replace function public.set_user_role(p_user uuid, p_role public.app_role, p_grant boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_role(array['super_admin']::public.app_role[]);
  if p_grant then
    insert into public.user_roles (user_id, role, granted_by) values (p_user, p_role, auth.uid())
    on conflict do nothing;
  else
    if p_role = 'super_admin' and (select count(*) from public.user_roles where role = 'super_admin') <= 1 then
      raise exception 'Cannot remove the last Super Admin' using errcode = 'P0001';
    end if;
    delete from public.user_roles where user_id = p_user and role = p_role;
  end if;
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_staff() then raise exception 'Permission denied' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total_users',         (select count(*) from public.profiles),
    'new_users_7d',        (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_lotteries',    (select count(*) from public.lotteries where status = 'published'),
    'total_tickets',       (select count(*) from public.tickets where status <> 'void'),
    'tickets_7d',          (select count(*) from public.tickets where created_at > now() - interval '7 days'),
    'active_competitions', (select count(*) from public.competitions where status = 'open'),
    'pending_payments',    (select count(*) from public.payments where status = 'pending'),
    'failed_payments_7d',  (select count(*) from public.payments where status = 'failed' and created_at > now() - interval '7 days'),
    'revenue_real',        (select coalesce(sum(amount), 0) from public.payments where status = 'succeeded' and not is_demo),
    'revenue_demo',        (select coalesce(sum(amount), 0) from public.payments where status = 'succeeded' and is_demo),
    'completed_draws',     (select count(*) from public.draws where status = 'published'),
    'draws_due',           (select count(*) from public.draws where status in ('scheduled', 'closed') and scheduled_at <= now()),
    'winners',             (select count(*) from public.winners),
    'winners_pending',     (select count(*) from public.winners where status = 'pending_verification'),
    'claims_open',         (select count(*) from public.prize_claims where status in ('submitted', 'under_review')),
    'active_cashback',     (select count(*) from public.cashback_campaigns where is_active),
    'cashback_pending',    (select coalesce(sum(amount), 0) from public.cashback_records where status = 'pending'),
    'support_open',        (select count(*) from public.support_tickets where status in ('open', 'pending')),
    'flagged_users',       (select count(*) from public.profiles where cardinality(risk_flags) > 0)
  );
end $$;

create or replace function public.mark_all_notifications_read()
returns void language sql security definer set search_path = public, extensions as $$
  update public.notifications set is_read = true where user_id = auth.uid() and not is_read
$$;

create or replace function public.subscribe_newsletter(p_email text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 254 then
    raise exception 'Enter a valid email address' using errcode = 'P0001';
  end if;
  insert into public.newsletter_subscribers (email) values (lower(trim(p_email)))
  on conflict (email) do update set status = 'subscribed';
end $$;

create or replace function public.unsubscribe_newsletter(p_token text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  update public.newsletter_subscribers set status = 'unsubscribed' where unsubscribe_token = p_token;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.send_contact_message(p_name text, p_email text, p_subject text, p_message text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address' using errcode = 'P0001'; end if;
  if length(coalesce(trim(p_name), '')) < 2 or length(coalesce(trim(p_message), '')) < 5 then
    raise exception 'Please fill in your name and message' using errcode = 'P0001';
  end if;
  if (select count(*) from public.contact_messages where lower(email) = lower(p_email) and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many messages. Please try again later.' using errcode = 'P0001';
  end if;
  insert into public.contact_messages (name, email, subject, message)
  values (left(trim(p_name), 120), lower(trim(p_email)), left(p_subject, 200), left(trim(p_message), 5000));
end $$;

-- ---------------------------------------------------------------------
-- Function privileges: deny by default, then allow the public API.
-- (Supabase grants EXECUTE to anon/authenticated by default.)
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon, authenticated;
grant execute on all functions in schema public to service_role;

-- Needed by RLS policies and triggers evaluated as the caller
grant execute on function public.is_service(), public.has_role(public.app_role[]), public.is_staff(),
  public.my_roles(), public.sort_ints(int[]), public.derive_numbers(text, int, int, int)
  to anon, authenticated;

-- Public (anonymous) API
grant execute on function public.get_taken_numbers(uuid), public.quick_pick(uuid, int),
  public.subscribe_newsletter(text), public.unsubscribe_newsletter(text),
  public.send_contact_message(text, text, text, text)
  to anon, authenticated;

-- Signed-in user API
grant execute on function
  public.create_checkout(jsonb, text, text),
  public.create_entry_checkout(uuid, int, text, text),
  public.submit_bid(uuid, numeric),
  public.submit_claim(uuid, text, text, text, text, text, text),
  public.redeem_cashback(),
  public.request_withdrawal(numeric, text, jsonb),
  public.request_limit_increase(numeric, numeric, numeric),
  public.spin_wheel(),
  public.gift_ticket(uuid, text, text),
  public.mark_all_notifications_read()
  to authenticated;

-- Staff API (each function re-checks the caller's role)
grant execute on function
  public.schedule_draw(uuid, timestamptz), public.close_draw(uuid), public.run_draw(uuid),
  public.publish_draw(uuid), public.cancel_draw(uuid, text),
  public.verify_winner(uuid, boolean, text), public.review_claim(uuid, public.claim_status, text),
  public.settle_competition(uuid, uuid), public.refund_payment(uuid, text),
  public.process_due_cashback(), public.set_user_role(uuid, public.app_role, boolean),
  public.review_withdrawal(uuid, text, text), public.staff_reply_support(uuid, text, public.support_status),
  public.admin_stats()
  to authenticated;

-- ===== 20261210000004_storage.sql =====
-- =====================================================================
-- WINNET.COM — storage buckets
--   media  : public images managed by staff (prizes, banners, blog)
--   claims : private identity documents for prize claims (owner + staff)
--   avatars: public profile pictures, users write their own folder
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('media', 'media', true), ('claims', 'claims', false), ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy media_public_read on storage.objects for select
  using (bucket_id = 'media');
create policy media_staff_write on storage.objects for insert
  with check (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));
create policy media_staff_update on storage.objects for update
  using (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));
create policy media_staff_delete on storage.objects for delete
  using (bucket_id = 'media' and public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));

create policy claims_owner_write on storage.objects for insert
  with check (bucket_id = 'claims' and (storage.foldername(name))[1] = auth.uid()::text);
create policy claims_owner_read on storage.objects for select
  using (bucket_id = 'claims' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_role(array['support_manager', 'finance_manager']::public.app_role[])));

create policy avatars_public_read on storage.objects for select
  using (bucket_id = 'avatars');
create policy avatars_owner_write on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_owner_update on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ===== 20261211000005_push.sql =====
-- =====================================================================
-- WINNET.COM — Web push notifications
-- Broadcasts are created automatically (new draw published, results
-- published, challenge opened/settled) or by staff (events). Each new
-- broadcast pings /api/push/dispatch through pg_net; the route sends a
-- payload-less Web Push to every subscriber, and the service worker
-- fetches the text from /api/push/latest. No personal data is pushed.
-- =====================================================================

create extension if not exists pg_net;

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  p256dh      text,
  auth        text,
  user_id     uuid references public.profiles (id) on delete set null,
  user_agent  text,
  failures    int not null default 0,
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz
);
alter table public.push_subscriptions enable row level security;
-- no policies: only the definer functions below touch this table

create table public.broadcasts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'event' check (kind in ('new_draw', 'results', 'challenge', 'event')),
  title       text not null check (length(title) between 1 and 80),
  body        text check (length(body) <= 200),
  url         text not null default '/' check (url ~ '^/'),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  sent_count  int not null default 0
);
create index broadcasts_created_idx on public.broadcasts (created_at desc);
alter table public.broadcasts enable row level security;
create policy broadcasts_read on public.broadcasts for select using (true);
create policy broadcasts_staff_write on public.broadcasts for all
  using (public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]))
  with check (public.has_role(array['content_manager', 'lottery_manager']::public.app_role[]));

create table public.push_config (
  id               int primary key default 1 check (id = 1),
  dispatch_url     text not null,
  dispatch_secret  text not null
);
alter table public.push_config enable row level security;
-- no policies: secret never leaves definer functions

-- ---------------------------------------------------------------------
-- Subscribe / unsubscribe (anyone, including signed-out visitors)
-- ---------------------------------------------------------------------
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception 'Invalid push endpoint' using errcode = 'P0001';
  end if;
  insert into public.push_subscriptions (endpoint, p256dh, auth, user_id, user_agent)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), left(p_user_agent, 300))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth,
        user_id = coalesce(auth.uid(), public.push_subscriptions.user_id), failures = 0;
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

-- ---------------------------------------------------------------------
-- Dispatch helpers (called by the Next.js route with the shared secret)
-- ---------------------------------------------------------------------
create or replace function public._push_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.push_config where dispatch_secret = p_secret and length(p_secret) >= 32);
$$;

create or replace function public.push_pending(p_secret text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public._push_secret_ok(p_secret) then raise exception 'unauthorized' using errcode = '42501'; end if;
  return jsonb_build_object(
    'broadcasts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title) order by created_at)
                            from public.broadcasts where sent_at is null and created_at > now() - interval '1 day'), '[]'::jsonb),
    'endpoints',  coalesce((select jsonb_agg(endpoint) from public.push_subscriptions where failures < 5), '[]'::jsonb)
  );
end $$;

create or replace function public.push_mark_sent(p_secret text, p_ids uuid[], p_count int, p_dead text[], p_ok text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._push_secret_ok(p_secret) then raise exception 'unauthorized' using errcode = '42501'; end if;
  update public.broadcasts set sent_at = now(), sent_count = p_count where id = any(p_ids);
  delete from public.push_subscriptions where endpoint = any(coalesce(p_dead, '{}'));
  update public.push_subscriptions set last_ok_at = now(), failures = 0 where endpoint = any(coalesce(p_ok, '{}'));
end $$;

-- ---------------------------------------------------------------------
-- New broadcast → call the dispatch route right away
-- ---------------------------------------------------------------------
create or replace function public.trg_broadcast_dispatch()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare cfg public.push_config;
begin
  select * into cfg from public.push_config where id = 1;
  if cfg.dispatch_url is not null then
    perform net.http_post(
      url     := cfg.dispatch_url,
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', cfg.dispatch_secret),
      body    := jsonb_build_object('broadcast', new.id)
    );
  end if;
  return new;
exception when others then
  return new; -- never block the insert because of a delivery problem
end $$;
create trigger broadcasts_dispatch after insert on public.broadcasts
  for each row execute function public.trg_broadcast_dispatch();

-- ---------------------------------------------------------------------
-- Automatic broadcasts
-- ---------------------------------------------------------------------
create or replace function public.trg_lottery_broadcast()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.broadcasts (kind, title, body, url)
    values ('new_draw', left('New draw: ' || new.title, 80), left(coalesce(new.subtitle, 'Tickets are on sale now.'), 200), '/lotteries/' || new.slug);
  end if;
  return new;
end $$;
create trigger lotteries_broadcast after insert or update of status on public.lotteries
  for each row execute function public.trg_lottery_broadcast();

create or replace function public.trg_draw_broadcast()
returns trigger language plpgsql security definer set search_path = public as $$
declare l public.lotteries;
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    select * into l from public.lotteries where id = new.lottery_id;
    insert into public.broadcasts (kind, title, body, url)
    values ('results', left('Results are in: ' || coalesce(l.title, 'Winnet draw'), 80),
            'Draw #' || new.draw_number || ' has been published. Check your tickets.', '/results/' || new.id);
  end if;
  return new;
end $$;
create trigger draws_broadcast after update of status on public.draws
  for each row execute function public.trg_draw_broadcast();

create or replace function public.trg_competition_broadcast()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open' and (tg_op = 'INSERT' or old.status is distinct from 'open') then
    insert into public.broadcasts (kind, title, body, url)
    values ('challenge', left('New challenge: ' || new.title, 80), 'Entries are open now.', '/bid-challenge/' || new.slug);
  elsif tg_op = 'UPDATE' and new.status = 'settled' and old.status is distinct from 'settled' then
    insert into public.broadcasts (kind, title, body, url)
    values ('results', left('Challenge finished: ' || new.title, 80), 'The result has been published.', '/bid-challenge/' || new.slug);
  end if;
  return new;
end $$;
create trigger competitions_broadcast after insert or update of status on public.competitions
  for each row execute function public.trg_competition_broadcast();

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
revoke all on function public.push_subscribe(text, text, text, text) from public;
revoke all on function public.push_unsubscribe(text) from public;
revoke all on function public._push_secret_ok(text) from public, anon, authenticated;
revoke all on function public.push_pending(text) from public;
revoke all on function public.push_mark_sent(text, uuid[], int, text[], text[]) from public;
revoke all on function public.trg_broadcast_dispatch() from public, anon, authenticated;
revoke all on function public.trg_lottery_broadcast() from public, anon, authenticated;
revoke all on function public.trg_draw_broadcast() from public, anon, authenticated;
revoke all on function public.trg_competition_broadcast() from public, anon, authenticated;
grant execute on function public.push_subscribe(text, text, text, text) to anon, authenticated;
grant execute on function public.push_unsubscribe(text) to anon, authenticated;
grant execute on function public.push_pending(text) to anon, authenticated, service_role;
grant execute on function public.push_mark_sent(text, uuid[], int, text[], text[]) to anon, authenticated, service_role;

-- After deploying, set the dispatch target once (Super Admin, SQL editor):
--   insert into public.push_config (dispatch_url, dispatch_secret)
--   values ('https://YOUR-SITE/api/push/dispatch', '<same value as PUSH_DISPATCH_SECRET>');

-- ===== 20261211000006_etb_payments_rules.sql =====
-- =====================================================================
-- WINNET.COM — Ethiopia launch: ETB currency, Chapa + manual payments,
-- player testimonials (moderated) and published rules.
-- =====================================================================

-- Run as the platform (guards on settings/catalogue allow the service role).
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select set_config('request.jwt.claim.role', 'service_role', true);

-- ---------------------------------------------------------------------
-- 1. ETB as the default currency
-- ---------------------------------------------------------------------
alter table public.site_settings  alter column currency set default 'ETB';
alter table public.lotteries      alter column currency set default 'ETB';
alter table public.prizes         alter column currency set default 'ETB';
alter table public.payments       alter column currency set default 'ETB';
alter table public.wallets        alter column currency set default 'ETB';
alter table public.competitions   alter column currency set default 'ETB';
alter table public.site_settings disable trigger user;
update public.site_settings set currency = 'ETB';
alter table public.site_settings enable trigger user;
update public.wallets set currency = 'ETB' where available = 0 and pending = 0 and currency <> 'ETB';

-- ---------------------------------------------------------------------
-- 2. Manual payments (Telebirr / CBE / bank transfer) with receipt review
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy receipts_owner_write on storage.objects for insert
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
create policy receipts_read on storage.objects for select
  using (bucket_id = 'receipts' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.has_role(array['finance_manager']::public.app_role[])));

create or replace function public.submit_manual_payment(p_payment uuid, p_reference text, p_receipt_path text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  p    public.payments;
  kind text;
  ref  text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g'));
begin
  select * into p from public.payments where id = p_payment and user_id = auth.uid() for update;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'pending' then raise exception 'This payment is no longer waiting for a receipt' using errcode = 'P0001'; end if;
  select pp.kind into kind from public.payment_providers pp where pp.key = p.provider;
  if kind not in ('bank', 'mobile_money') then raise exception 'This payment method does not use receipts' using errcode = 'P0001'; end if;
  if length(ref) < 6 or length(ref) > 40 then raise exception 'Enter the transaction reference from your receipt' using errcode = 'P0001'; end if;
  if p_receipt_path is not null and p_receipt_path !~ ('^' || auth.uid()::text || '/') then
    raise exception 'Invalid receipt file' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments o where o.id <> p.id and o.provider = p.provider
               and o.metadata -> 'manual' ->> 'reference' = ref and o.status in ('pending', 'succeeded')) then
    raise exception 'This transaction reference has already been used' using errcode = 'P0001';
  end if;
  update public.payments
     set metadata = metadata || jsonb_build_object('manual', jsonb_build_object(
           'reference', ref, 'receipt_path', p_receipt_path, 'submitted_at', now())),
         updated_at = now()
   where id = p.id;
  return jsonb_build_object('status', 'submitted');
end $$;

create or replace function public.review_manual_payment(p_payment uuid, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  p   public.payments;
  res jsonb;
begin
  perform public.require_role(array['finance_manager']::public.app_role[]);
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if p.status <> 'pending' then raise exception 'Payment was already processed' using errcode = 'P0001'; end if;
  if p.metadata -> 'manual' ->> 'reference' is null then raise exception 'No receipt has been submitted yet' using errcode = 'P0001'; end if;
  if p_approve then
    res := public._settle_payment(p.id, 'manual:' || (p.metadata -> 'manual' ->> 'reference'), p.amount, p.currency);
  else
    update public.payments set status = 'failed', failure_reason = left(coalesce(nullif(p_note, ''), 'Receipt could not be verified'), 500), updated_at = now()
     where id = p.id;
    perform public.notify(p.user_id, 'payment', 'Payment not approved',
      left(coalesce(nullif(p_note, ''), 'We could not verify your receipt. No tickets were issued.'), 300), '/dashboard/transactions');
    res := jsonb_build_object('status', 'failed');
  end if;
  perform public.log_action(case when p_approve then 'payment.manual_approved' else 'payment.manual_rejected' end, 'payment', p.id::text,
    jsonb_build_object('reference', p.metadata -> 'manual' ->> 'reference', 'note', p_note, 'amount', p.amount, 'currency', p.currency));
  return res;
end $$;

revoke all on function public.submit_manual_payment(uuid, text, text) from public;
revoke all on function public.review_manual_payment(uuid, boolean, text) from public;
grant execute on function public.submit_manual_payment(uuid, text, text) to authenticated;
grant execute on function public.review_manual_payment(uuid, boolean, text) to authenticated;

-- Ethiopian payment methods. Disabled until real money is licensed and the
-- provider approves the business. Account details are edited in Admin.
insert into public.payment_providers (key, name, kind, is_enabled, gaming_approved, countries, sort_order, config) values
  ('chapa',    'Chapa (Telebirr, CBE Birr, M-Pesa, cards)', 'local',        false, false, '{ET}', 1,
     '{"description": "Pay instantly with Telebirr, CBE Birr, M-Pesa, Amole or a bank card through Chapa."}'),
  ('telebirr', 'Telebirr (manual transfer)',                 'mobile_money', false, false, '{ET}', 2,
     '{"account_name": "", "account_number": "", "instructions": "Send the exact amount with Telebirr, then enter the transaction ID from your SMS and upload a screenshot."}'),
  ('cbe',      'CBE bank transfer',                          'bank',         false, false, '{ET}', 3,
     '{"bank": "Commercial Bank of Ethiopia", "account_name": "", "account_number": "", "instructions": "Transfer the exact amount with CBE Birr, the CBE mobile app or at a branch, then enter the reference and upload your receipt."}')
on conflict (key) do nothing;
update public.payment_providers set name = 'Other bank transfer',
  config = '{"bank": "", "account_name": "", "account_number": "", "instructions": "Transfer the exact amount, then enter the reference and upload your receipt."}'
  where key = 'bank_transfer' and config = '{}'::jsonb;
update public.payment_providers set is_enabled = false where key = 'mobile_money';

-- ---------------------------------------------------------------------
-- 3. Player testimonials: submitted by players, published only after review
-- ---------------------------------------------------------------------
alter table public.testimonials add column if not exists user_id uuid references public.profiles (id) on delete set null;
alter table public.testimonials add column if not exists rating int check (rating between 1 and 5);
alter table public.testimonials add column if not exists city text;

create or replace function public.submit_testimonial(p_quote text, p_rating int, p_city text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare prof public.profiles;
begin
  select * into prof from public.profiles where id = auth.uid();
  if not found then raise exception 'Please sign in first' using errcode = '28000'; end if;
  if length(trim(coalesce(p_quote, ''))) < 20 or length(p_quote) > 600 then
    raise exception 'Please write between 20 and 600 characters' using errcode = 'P0001';
  end if;
  if (select count(*) from public.testimonials where user_id = prof.id and created_at > now() - interval '30 days') >= 2 then
    raise exception 'You can share up to two reviews a month' using errcode = 'P0001';
  end if;
  insert into public.testimonials (user_id, name, quote, rating, city, is_verified, is_published)
  values (prof.id, coalesce(public.public_name_for(prof.id), 'Winnet player'), trim(p_quote), greatest(1, least(5, coalesce(p_rating, 5))),
          nullif(trim(coalesce(p_city, '')), ''), false, false);
end $$;
revoke all on function public.submit_testimonial(text, int, text) from public;
grant execute on function public.submit_testimonial(text, int, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Existing demo catalogue → ETB (no-op on a fresh install; seed.sql is already ETB)
-- ---------------------------------------------------------------------
update public.prizes p set currency = 'ETB', value = v.value, name = coalesce(v.name, p.name)
from (values
  ('cash-1000', 10000::numeric, 'ETB 10,000 Cash'), ('cash-10000', 100000, 'ETB 100,000 Cash'), ('cash-100000', 1000000, 'ETB 1,000,000 Cash'),
  ('mega-jackpot', 50000000, null), ('toyota-land-cruiser', 14500000, null), ('tesla-model-3', 7500000, null), ('mercedes-c-class', 9800000, null),
  ('city-apartment', 12000000, null), ('luxury-villa', 45000000, null), ('iphone-pro', 185000, null), ('galaxy-ultra', 175000, null),
  ('macbook-pro', 260000, null), ('playstation-5', 85000, null), ('smart-tv-65', 120000, null), ('motorcycle', 950000, null)
) as v(slug, value, name)
where p.slug = v.slug and p.currency is distinct from 'ETB';

update public.lotteries l set currency = 'ETB', ticket_price = v.price, title = coalesce(v.title, l.title),
       jackpot_amount = v.jackpot, jackpot_seed_amount = v.jackpot, prize_structure = coalesce(v.structure, l.prize_structure)
from (values
  ('mega-jackpot', 100::numeric, null, 50000000::numeric,
     '[{"tier":1,"label":"Jackpot","matches":6,"share_pct":100},{"tier":2,"label":"Match 5","matches":5,"prize_amount":100000},{"tier":3,"label":"Match 4","matches":4,"prize_amount":2000},{"tier":4,"label":"Match 3","matches":3,"prize_amount":200}]'::jsonb),
  ('daily-cash-1000', 20, 'Daily ETB 10,000 Cash', 0,
     '[{"tier":1,"label":"Match 5","matches":5,"prize_amount":10000},{"tier":2,"label":"Match 4","matches":4,"prize_amount":200}]'::jsonb),
  ('win-toyota-land-cruiser', 500, null, 0, null), ('win-tesla-model-3', 300, null, 0, null), ('win-city-apartment', 500, null, 0, null),
  ('win-iphone-pro', 50, null, 0, null), ('win-macbook-pro', 50, null, 0, null), ('daily-lucky-draw', 0, null, 0, null)
) as v(slug, price, title, jackpot, structure)
where l.slug = v.slug and l.currency <> 'ETB' and l.tickets_sold = 0;

update public.competitions c set currency = 'ETB', product_value = v.value, participation_fee = v.fee
from (values ('iphone-lowest-unique', 185000::numeric, 0::numeric), ('smart-tv-prize-draw', 120000, 0)) as v(slug, value, fee)
where c.slug = v.slug and c.currency <> 'ETB';

update public.cashback_campaigns set max_cashback_per_tx = max_cashback_per_tx * 20, max_cashback_per_user = max_cashback_per_user * 20
where max_cashback_per_tx < 100;

-- Purchase points: ~10 points per USD becomes 1 point per 2 ETB
update public.reward_campaigns set points_per_unit = 0.5 where type = 'purchase' and points_per_unit = 10;

-- ---------------------------------------------------------------------
-- 5. Rules for every lottery (editable in Admin → Lotteries)
-- ---------------------------------------------------------------------
create or replace function public.default_lottery_rules(l public.lotteries)
returns text language sql stable set search_path = public as $$
  select concat_ws(E'\n\n',
    '## How to play',
    case when l.mode = 'pick'
      then format(E'- Choose **%s numbers** from %s to %s, or use **Quick Pick** to let our server choose for you.\n- Each line costs **%s**.', l.pick_count, l.number_min, l.number_max,
                  case when l.ticket_price = 0 then 'nothing (free entry, one per person per draw)' else l.currency || ' ' || to_char(l.ticket_price, 'FM999,999,990') end)
      else format(E'- Choose **one ticket number** from %s to %s. Each number can be sold only once.\n- Each ticket costs **%s**.%s', l.number_min, l.number_max,
                  case when l.ticket_price = 0 then 'nothing (free entry)' else l.currency || ' ' || to_char(l.ticket_price, 'FM999,999,990') end,
                  case when l.max_tickets is not null then format(E'\n- Only **%s tickets** are available.', to_char(l.max_tickets, 'FM999,999,990')) else '' end)
    end,
    case when l.max_tickets_per_user is not null then format('- Maximum %s tickets per person.', l.max_tickets_per_user) end,
    '## How the winner is chosen',
    case when l.mode = 'pick'
      then '- Winning numbers are generated on our server at the scheduled draw time. Prizes are paid by how many of your numbers match, as shown in the prize table.'
      else '- One winning ticket number is selected at random from all tickets sold.' end,
    '- Before sales close we publish a fingerprint (hash) of a secret draw seed. After the draw we reveal the seed so anyone can check the result on the draw page.',
    '- If not enough tickets are sold, the draw may be moved to a new date or all tickets refunded in full. You will be notified either way.',
    '## Who can play',
    '- You must be 18 or older and live where taking part is legal. One account per person.',
    '- Staff and their immediate families cannot win.',
    '## Prizes',
    '- Winners are notified in their dashboard and by email, and must claim within **30 days** with valid identification.',
    '- Physical prizes are delivered in Ethiopia. Any taxes or fees required by law are handled as set out in the full rules.',
    '- Prizes cannot be exchanged for cash unless stated.',
    'Read the full [Official Rules](/rules) and [Terms](/terms).');
$$;

update public.lotteries l set rules = public.default_lottery_rules(l)
where l.rules is null or l.rules ~ '\$' or l.rules not like '%## How the winner is chosen%';

update public.competitions c set rules = c.rules || E'\n\nRead the full [Official Rules](/rules) and [Terms](/terms).'
where c.rules not like '%/rules%';

-- ---------------------------------------------------------------------
-- 6. Official rules page (editable in Admin → Pages)
-- ---------------------------------------------------------------------
insert into public.pages (slug, title, body) values ('rules', 'Official Rules', $md$
These rules apply to every lottery, prize draw, Bid Challenge and promotion on Winnet. Each game also has its own rules on its page. If the two differ, the game's own rules apply.

## 1. Who can take part
- You must be **18 or older** and allowed to take part where you live.
- One account per person. Accounts must use your real name and date of birth; we may ask for ID before paying a prize.
- Winnet staff, partners and their immediate families cannot win.

## 2. Lotteries and prize draws
- **Pick lotteries:** choose the stated amount of numbers, or use Quick Pick. Prizes are paid by how many numbers you match.
- **Raffles (cars, houses, technology):** each ticket number is sold once. One winning ticket is drawn at random.
- Every draw uses a **commit–reveal** method: a fingerprint of the secret seed is published before sales close and the seed is revealed after the draw, so anyone can verify the result.
- Sales close at the time shown. Tickets bought after the close are refunded automatically.
- If a draw is cancelled, every ticket is refunded in full.

## 3. Bid Challenges
- **Lowest Unique Bid:** you place bids (in ETB, to two decimals). The winner is the **lowest amount placed by exactly one person** when the challenge closes. Bids are hidden until the close.
- **Prize Competition:** each entry is one chance. One entry is chosen at random when the challenge closes.
- Each challenge shows its entry fee, number of bids allowed, closing time and any tie-break rule. If no bid is unique, the challenge rules say what happens.

## 4. Payments
- All prices are in **Ethiopian Birr (ETB)**.
- **Instant payments** (Chapa: Telebirr, CBE Birr, M-Pesa, cards) are confirmed automatically.
- **Manual transfers** (Telebirr, CBE or other banks): send the exact amount, then submit the transaction reference and a receipt. Tickets are issued only after our finance team verifies the payment, usually within a few hours during working hours. Payments that cannot be verified are rejected and no tickets are issued.
- Never send money to any account other than the one shown at checkout.

## 5. Winning and claiming prizes
- Winners are notified in their dashboard and by email or SMS.
- Claim within **30 days** with valid identification. Unclaimed prizes may be forfeited as allowed by law.
- Cash prizes are paid to an account in the winner's name. Physical prizes are delivered in Ethiopia, or collected as agreed.
- Taxes and fees required by Ethiopian law are deducted or paid as the law requires.
- We publish winners only with their consent, using first name and last initial.

## 6. Cashback and rewards
- Cashback and reward points follow the terms shown on each campaign. They are promotional, not a guaranteed return.
- We may cancel rewards gained through fraud, multiple accounts or abuse.

## 7. Responsible play
- Only spend what you can afford to lose. Use deposit limits, cool-off or self-exclusion in Account Settings at any time.
- See [Responsible Play](/responsible-play) for help.

## 8. Fair play and disputes
- We may void entries made through fraud, automation or multiple accounts.
- Questions or complaints: open a support ticket from your dashboard. We reply within 3 working days.
- These rules may change; the version shown when you entered applies to that entry.
$md$)
on conflict (slug) do nothing;

-- ===== seed.sql =====
-- =====================================================================
-- WINNET.COM — DEMO seed data
-- Everything here is clearly demo catalogue content for a platform that
-- starts in demo mode. It creates NO winners, NO testimonials and NO
-- results: those only ever come from real draws.
-- Prize values are indicative catalogue values for demo purposes.
-- =====================================================================

-- Categories ----------------------------------------------------------
insert into public.lottery_categories (slug, name, description, icon, sort_order) values
  ('cash',       'Cash Jackpots',    'From ETB 10,000 to multi-million jackpots.',            'banknote', 1),
  ('cars',       'Cars',             'Toyota, Mercedes-Benz, BMW, Tesla, Range Rover and more.', 'car', 2),
  ('houses',     'Houses',           'Apartments, luxury houses, villas and properties.',  'home', 3),
  ('technology', 'Technology',       'Phones, laptops, consoles and smart TVs.',           'smartphone', 4),
  ('special',    'Special Lotteries','Daily, weekly, monthly and holiday draws.',          'sparkles', 5);

-- Prizes --------------------------------------------------------------
insert into public.prizes (slug, category_id, name, kind, brand, description, value, image_url) values
  ('cash-1000',       (select id from public.lottery_categories where slug='cash'), '$1,000 Cash',      'cash', null, 'Cash prize paid after verification.', 1000, 'https://images.unsplash.com/photo-1515548212260-ac87067b15ab?auto=format&fit=crop&w=1200&q=80'),
  ('cash-10000',      (select id from public.lottery_categories where slug='cash'), '$10,000 Cash',     'cash', null, 'Cash prize paid after verification.', 10000, 'https://images.unsplash.com/photo-1515548212260-ac87067b15ab?auto=format&fit=crop&w=1200&q=80'),
  ('cash-100000',     (select id from public.lottery_categories where slug='cash'), '$100,000 Cash',    'cash', null, 'Cash prize paid after verification.', 100000, 'https://images.unsplash.com/photo-1515548212260-ac87067b15ab?auto=format&fit=crop&w=1200&q=80'),
  ('mega-jackpot',    (select id from public.lottery_categories where slug='cash'), 'Mega Jackpot',     'cash', null, 'Growing jackpot. Rolls over when not won.', 1000000, 'https://images.unsplash.com/photo-1771736006753-d911e5115a56?auto=format&fit=crop&w=1200&q=80'),
  ('toyota-land-cruiser', (select id from public.lottery_categories where slug='cars'), 'Toyota Land Cruiser', 'car', 'Toyota', 'Brand-new SUV, delivered and registered.', 85000, 'https://images.unsplash.com/photo-1709620435533-56483034bdd4?auto=format&fit=crop&w=1200&q=80'),
  ('tesla-model-3',   (select id from public.lottery_categories where slug='cars'), 'Tesla Model 3',    'car', 'Tesla', 'All-electric sedan.', 42000, 'https://images.unsplash.com/photo-1648866892016-f193eced1032?auto=format&fit=crop&w=1200&q=80'),
  ('mercedes-c-class',(select id from public.lottery_categories where slug='cars'), 'Mercedes-Benz C-Class', 'car', 'Mercedes-Benz', 'Luxury sedan.', 48000, 'https://images.unsplash.com/photo-1591230735569-17010e8d0270?auto=format&fit=crop&w=1200&q=80'),
  ('city-apartment',  (select id from public.lottery_categories where slug='houses'), 'Two-Bedroom City Apartment', 'house', null, 'Modern apartment, transfer fees covered.', 180000, 'https://images.unsplash.com/photo-1766321258844-6541b34b2940?auto=format&fit=crop&w=1200&q=80'),
  ('luxury-villa',    (select id from public.lottery_categories where slug='houses'), 'Luxury Villa', 'house', null, 'Four-bedroom villa with pool.', 650000, 'https://images.unsplash.com/photo-1721222204126-e7042f2893b1?auto=format&fit=crop&w=1200&q=80'),
  ('iphone-pro',      (select id from public.lottery_categories where slug='technology'), 'iPhone Pro (256 GB)', 'phone', 'Apple', 'Latest generation iPhone Pro.', 1199, 'https://images.unsplash.com/photo-1739617357263-634f94806fbe?auto=format&fit=crop&w=1200&q=80'),
  ('galaxy-ultra',    (select id from public.lottery_categories where slug='technology'), 'Samsung Galaxy Ultra', 'phone', 'Samsung', 'Flagship Galaxy smartphone.', 1299, 'https://images.unsplash.com/photo-1738830256741-5bc3d0d1571c?auto=format&fit=crop&w=1200&q=80'),
  ('macbook-pro',     (select id from public.lottery_categories where slug='technology'), 'MacBook Pro 14"', 'electronics', 'Apple', 'Professional laptop.', 1999, 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&q=80'),
  ('playstation-5',   (select id from public.lottery_categories where slug='technology'), 'PlayStation 5', 'electronics', 'Sony', 'Console with two controllers.', 499, 'https://images.unsplash.com/photo-1752262526779-bd65a9b83c25?auto=format&fit=crop&w=1200&q=80'),
  ('smart-tv-65',     (select id from public.lottery_categories where slug='technology'), '65" 4K Smart TV', 'electronics', null, 'Ultra HD smart television.', 899, 'https://images.unsplash.com/photo-1580504789180-064267820493?auto=format&fit=crop&w=1200&q=80'),
  ('motorcycle',      (select id from public.lottery_categories where slug='technology'), 'Sport Motorcycle', 'product', null, 'Road-legal sport motorcycle.', 9500, 'https://images.unsplash.com/photo-1767275090329-331c0ffb1005?auto=format&fit=crop&w=1200&q=80');

-- Payment providers (only the demo provider is enabled) --------------
insert into public.payment_providers (key, name, kind, is_enabled, gaming_approved, sort_order) values
  ('demo',          'Demo payment (simulated)', 'demo',          true,  false, 0),
  ('stripe',        'Card payments',            'international', false, false, 1),
  ('flutterwave',   'Local cards & wallets',    'local',         false, false, 2),
  ('bank_transfer', 'Bank transfer',            'bank',          false, false, 3),
  ('mobile_money',  'Mobile money',             'mobile_money',  false, false, 4);

-- Lotteries (drafted relative to now so the demo always has live draws) --
insert into public.lotteries
  (slug, title, subtitle, description, category_id, prize_id, image_url, mode, number_min, number_max, pick_count,
   ticket_price, max_tickets, max_tickets_per_user, draw_frequency, is_featured, is_mega, jackpot_amount,
   jackpot_seed_amount, jackpot_growth_pct, number_of_winners, prize_structure, next_draw_at, status, rules, sort_order)
values
  ('mega-jackpot', 'Winnet Mega Jackpot', 'Match 6 numbers to win the jackpot',
   'Pick 6 numbers from 1 to 49. Match all six to win the jackpot. Lower tiers pay fixed prizes.',
   (select id from public.lottery_categories where slug='cash'), (select id from public.prizes where slug='mega-jackpot'),
   'https://images.unsplash.com/photo-1771736006753-d911e5115a56?auto=format&fit=crop&w=1200&q=80', 'pick', 1, 49, 6, 5, null, 50, 'weekly', true, true, 1000000, 1000000, 50, 1,
   '[{"tier":1,"matches":6,"label":"Jackpot","share_pct":100},
     {"tier":2,"matches":5,"label":"Match 5","prize_amount":5000},
     {"tier":3,"matches":4,"label":"Match 4","prize_amount":100},
     {"tier":4,"matches":3,"label":"Match 3","prize_amount":10}]',
   now() + interval '6 days', 'published',
   'Choose 6 different numbers from 1–49 or use Quick Pick. Winning numbers are derived from a seed committed before sales close (SHA-256 commitment shown on the draw page) combined with the hash of all tickets sold. If no ticket matches 6, the jackpot rolls over.', 1),

  ('daily-cash-1000', 'Daily $1,000 Cash', 'A new draw every day',
   'Pick 5 numbers from 1 to 36. Match all five to win ETB 10,000.',
   (select id from public.lottery_categories where slug='special'), (select id from public.prizes where slug='cash-1000'),
   'https://images.unsplash.com/photo-1515548212260-ac87067b15ab?auto=format&fit=crop&w=1200&q=80', 'pick', 1, 36, 5, 1, null, 20, 'daily', true, false, 0, 0, 0, 1,
   '[{"tier":1,"matches":5,"label":"Match 5","prize_amount":1000},{"tier":2,"matches":4,"label":"Match 4","prize_amount":20}]',
   now() + interval '20 hours', 'published',
   'Choose 5 different numbers from 1–36. Prize per winning ticket as listed; draws run daily.', 2),

  ('win-toyota-land-cruiser', 'Win a Toyota Land Cruiser', 'Only 2,000 tickets — pick your number',
   'Raffle draw: choose any available ticket number from 1 to 2,000. One winner is drawn.',
   (select id from public.lottery_categories where slug='cars'), (select id from public.prizes where slug='toyota-land-cruiser'),
   'https://images.unsplash.com/photo-1709620435533-56483034bdd4?auto=format&fit=crop&w=1200&q=80', 'raffle', 1, 2000, 1, 25, 2000, 25, 'once', true, false, 0, 0, 0, 1, '[]',
   now() + interval '12 days', 'published',
   'Each ticket number can be sold only once. One winning ticket is selected from all tickets sold using the committed seed.', 3),

  ('win-tesla-model-3', 'Win a Tesla Model 3', '1,500 tickets available',
   'Raffle draw for a brand-new Tesla Model 3.',
   (select id from public.lottery_categories where slug='cars'), (select id from public.prizes where slug='tesla-model-3'),
   'https://images.unsplash.com/photo-1648866892016-f193eced1032?auto=format&fit=crop&w=1200&q=80', 'raffle', 1, 1500, 1, 15, 1500, 25, 'once', false, false, 0, 0, 0, 1, '[]',
   now() + interval '18 days', 'published',
   'Each ticket number can be sold only once. One winner is selected from all tickets sold.', 4),

  ('win-city-apartment', 'Win a City Apartment', 'Own your home',
   'Raffle draw for a modern two-bedroom apartment.',
   (select id from public.lottery_categories where slug='houses'), (select id from public.prizes where slug='city-apartment'),
   'https://images.unsplash.com/photo-1766321258844-6541b34b2940?auto=format&fit=crop&w=1200&q=80', 'raffle', 1, 10000, 1, 20, 10000, 50, 'once', true, false, 0, 0, 0, 1, '[]',
   now() + interval '30 days', 'published',
   'Each ticket number can be sold only once. One winner is selected from all tickets sold.', 5),

  ('win-iphone-pro', 'Win an iPhone Pro', 'Weekly smartphone draw',
   'Raffle draw for the latest iPhone Pro.',
   (select id from public.lottery_categories where slug='technology'), (select id from public.prizes where slug='iphone-pro'),
   'https://images.unsplash.com/photo-1739617357263-634f94806fbe?auto=format&fit=crop&w=1200&q=80', 'raffle', 1, 500, 1, 2, 500, 20, 'weekly', true, false, 0, 0, 0, 1, '[]',
   now() + interval '4 days', 'published',
   'Each ticket number can be sold only once per draw. One winner per weekly draw.', 6),

  ('win-macbook-pro', 'Win a MacBook Pro', 'For creators and pros',
   'Raffle draw for a MacBook Pro 14".',
   (select id from public.lottery_categories where slug='technology'), (select id from public.prizes where slug='macbook-pro'),
   'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1200&q=80', 'raffle', 1, 800, 1, 3, 800, 20, 'once', false, false, 0, 0, 0, 1, '[]',
   now() + interval '9 days', 'published',
   'Each ticket number can be sold only once. One winner is selected from all tickets sold.', 7),

  ('daily-lucky-draw', 'Daily Lucky Draw (Free)', 'One free entry per day',
   'Free promotional draw. No purchase necessary. One entry per player per draw.',
   (select id from public.lottery_categories where slug='special'), (select id from public.prizes where slug='playstation-5'),
   'https://images.unsplash.com/photo-1752262526779-bd65a9b83c25?auto=format&fit=crop&w=1200&q=80', 'pick', 1, 20, 3, 0, null, 1, 'daily', false, false, 0, 0, 0, 1,
   '[{"tier":1,"matches":3,"label":"Match 3"}]',
   now() + interval '22 hours', 'published',
   'Free entry, limited to one per player per draw. Match all 3 numbers to win.', 8);

-- Bid Challenge (free-to-enter while paid competitions are disabled) ---
insert into public.competitions
  (slug, title, description, type, prize_id, product_name, product_image_url, product_value, participation_fee,
   min_bid, max_bid, bid_increment, max_bids_per_user, opens_at, closes_at, status, rules, is_featured)
values
  ('iphone-lowest-unique', 'iPhone Pro — Lowest Unique Bid', 'Place up to 5 bids. The lowest amount bid by exactly one person wins.',
   'lowest_unique', (select id from public.prizes where slug='iphone-pro'), 'iPhone Pro (256 GB)', 'https://images.unsplash.com/photo-1739617357263-634f94806fbe?auto=format&fit=crop&w=1200&q=80', 1199, 0,
   0.01, 50.00, 0.01, 5, now() - interval '1 hour', now() + interval '7 days', 'open',
   'Lowest unique bid wins: the winning bid is the lowest amount submitted by exactly one participant. Bids are private until settlement. Each participant may place up to 5 different bids between 0.01 and 50.00 in steps of 0.01. If no amount is unique, no winner is declared.', true),
  ('smart-tv-prize-draw', '65" Smart TV Prize Competition', 'Every bid is one entry; one entry is selected at random.',
   'fixed_price', (select id from public.prizes where slug='smart-tv-65'), '65" 4K Smart TV', 'https://images.unsplash.com/photo-1580504789180-064267820493?auto=format&fit=crop&w=1200&q=80', 899, 0,
   1.00, 1.00, 1.00, 1, now() - interval '1 hour', now() + interval '10 days', 'open',
   'Fixed-price prize competition: each player may enter once. After the deadline one entry is chosen using the seed committed when the competition opened combined with the hash of all entries.', false);

-- Cashback campaigns ---------------------------------------------------
insert into public.cashback_campaigns (slug, name, description, kind, percentage, applies_to, max_cashback_per_tx, max_cashback_per_user, new_users_only, is_active, terms) values
  ('welcome-5', 'Welcome 5% Cashback', '5% back on your first purchase.', 'new_user', 5, '{tickets,competitions}', 25, 25, true, true,
   'First successful purchase only. Cashback is confirmed after the holding period and can be redeemed only where legally approved.'),
  ('weekly-2',  'Weekly 2% Cashback', '2% back on all ticket purchases.', 'weekly', 2, '{tickets}', 50, 200, false, true,
   'Applies to successful ticket purchases. Reversed if the purchase is refunded. Not a guaranteed return.');

-- Rewards --------------------------------------------------------------
insert into public.reward_tiers (key, name, min_points, multiplier, color, benefits, sort_order) values
  ('bronze',   'Bronze',   0,     1.00, '#b07a4a', '{"Earn points on every ticket","Birthday bonus"}', 1),
  ('silver',   'Silver',   1000,  1.10, '#a8b0bd', '{"10% bonus points","Early draw announcements"}', 2),
  ('gold',     'Gold',     5000,  1.25, '#d4af37', '{"25% bonus points","Exclusive campaigns"}', 3),
  ('platinum', 'Platinum', 20000, 1.50, '#9fc3d8', '{"50% bonus points","Priority support"}', 4),
  ('diamond',  'Diamond',  50000, 2.00, '#b9f2ff', '{"Double points","Personal account manager","VIP events"}', 5);

insert into public.reward_campaigns (name, type, points, points_per_unit, description) values
  ('Standard purchase points', 'purchase', 0, 10, '10 points for every 1.00 spent (multiplied by your tier).'),
  ('Welcome bonus',            'signup',   100, 0, '100 points when you create your account.'),
  ('Refer a friend',           'referral', 500, 0, '500 points when a friend you referred makes their first purchase.'),
  ('Birthday bonus',           'birthday', 250, 0, '250 points in your birthday month.');

insert into public.wheel_segments (label, reward_points, weight, color, sort_order) values
  ('10 points', 10, 40, '#d4af37', 1), ('25 points', 25, 25, '#0f1b3d', 2), ('50 points', 50, 15, '#d4af37', 3),
  ('100 points', 100, 8, '#0f1b3d', 4), ('250 points', 250, 2, '#d4af37', 5), ('Try again tomorrow', 0, 10, '#0f1b3d', 6);

-- CMS ------------------------------------------------------------------
insert into public.homepage_sections (key, title, subtitle, body, cta_label, cta_href, sort_order, config) values
  ('hero', 'Your Next Big Win Starts Here.', 'Discover exciting prize opportunities. Play, participate and make your dreams possible.', null, 'Explore Lotteries', '/lotteries', 0,
   '{"secondary_cta_label":"Explore Prizes","secondary_cta_href":"/lotteries?category=cars"}'),
  ('featured_lotteries', 'Featured Lotteries', 'Hand-picked draws closing soon', null, 'View all', '/lotteries', 1, '{}'),
  ('mega_jackpot', 'Mega Jackpot', 'One ticket. Six numbers. A life-changing jackpot.', null, 'Play Mega Jackpot', '/mega-jackpot', 2, '{}'),
  ('win_car', 'Win a Car', 'Drive away in your dream car', null, 'See car draws', '/lotteries?category=cars', 3, '{"category":"cars"}'),
  ('win_house', 'Win a House', 'Apartments, villas and family homes', null, 'See property draws', '/lotteries?category=houses', 4, '{"category":"houses"}'),
  ('win_smartphone', 'Win a Smartphone', 'The latest flagship phones and tech', null, 'See tech draws', '/lotteries?category=technology', 5, '{"category":"technology"}'),
  ('bid_challenge', 'Winnet Bid Challenge', 'Outsmart the crowd with the lowest unique bid', null, 'Enter Bid Challenge', '/bid-challenge', 6, '{}'),
  ('cashback', 'Cashback & Rewards', 'Earn cashback on eligible purchases and climb from Bronze to Diamond.', null, 'Learn about rewards', '/rewards', 7, '{}'),
  ('recent_winners', 'Recent Winners', 'Verified winners only — every result is published with its verification data.', null, 'Winner Center', '/winners', 8, '{}'),
  ('how_it_works', 'How Winnet Works', 'Four simple steps', null, 'Learn more', '/how-it-works', 9,
   '{"steps":[{"title":"Create your account","text":"Register and verify your age in under two minutes."},{"title":"Choose your draw","text":"Cash, cars, houses, tech — pick what you want to win."},{"title":"Pick your numbers","text":"Choose your own or tap Quick Pick for a random selection."},{"title":"Check the results","text":"Every draw is published with a verifiable seed and ticket hash."}]}'),
  ('faq', 'Frequently Asked Questions', null, null, 'All FAQs', '/faq', 10, '{}'),
  ('newsletter', 'Never miss a draw', 'Get jackpot updates, new prizes and results in your inbox.', null, 'Subscribe', null, 11, '{}');

insert into public.faqs (question, answer, category, sort_order) values
  ('How are winning numbers chosen?', 'Before sales close we publish a SHA-256 commitment of a secret random seed. At the draw, winning numbers are derived from that seed combined with a hash of every ticket sold. We then publish the seed so anyone can recompute the result.', 'draws', 1),
  ('What is Quick Pick?', 'Quick Pick asks our server to generate a random valid combination for you. You can regenerate it as often as you like before adding it to your cart.', 'tickets', 2),
  ('How does the Lowest Unique Bid work?', 'Each participant submits private bids. After the deadline, the lowest amount that was submitted by exactly one participant wins. If two people bid the same amount, neither of those bids can win.', 'bid', 3),
  ('Is cashback guaranteed?', 'No. Cashback campaigns are promotional, have published terms, are confirmed after a holding period and are reversed if a purchase is refunded.', 'cashback', 4),
  ('How do I claim a prize?', 'Winners are notified in their dashboard. Submit a prize claim with your details and ID; our team verifies the win and arranges delivery or payment.', 'prizes', 5),
  ('Who can play?', 'You must be at least 18 (or the legal age in your country) and located where participation is permitted. We may ask for identity verification.', 'account', 6),
  ('Can I set limits on my spending?', 'Yes. Set daily, weekly or monthly limits, or self-exclude, from Account Settings → Responsible Play. Lower limits apply immediately.', 'responsible', 7);

insert into public.pages (slug, title, body) values
  ('about', 'About Winnet', E'## Play your numbers. Win your dreams.\n\nWinnet is an international prize platform for lotteries, prize competitions and rewards. We focus on three things: **transparent draws**, **real prizes** and **responsible play**.\n\nEvery draw is verifiable, every winner is verified, and every promotion has published terms.'),
  ('contact', 'Contact Us', E'Our support team is here to help. Use the form below or open a support ticket from your dashboard.'),
  ('how-it-works', 'How It Works', E'## 1. Create your account\nRegister with your email and confirm your age.\n\n## 2. Choose a draw\nBrowse cash jackpots, cars, houses and technology.\n\n## 3. Pick your numbers\nSelect numbers on the grid or use **Quick Pick**.\n\n## 4. Check results\nResults are published with the seed and ticket hash so you can verify them yourself.'),
  ('terms', 'Terms and Conditions', E'> **Template — requires review by qualified counsel in every jurisdiction where Winnet operates before launch.**\n\n## 1. Eligibility\nParticipants must be of legal age and located where participation is permitted.\n\n## 2. Draws\nDraw rules are published on each lottery page and are fixed once tickets are sold.\n\n## 3. Prizes\nPrizes are awarded after winner verification. Prize claims require proof of identity.\n\n## 4. Demo mode\nWhile demo mode is active, all purchases, tickets and results are simulated and have no monetary value.'),
  ('privacy', 'Privacy Policy', E'> **Template — requires legal review.**\n\nWe collect the information needed to run your account, verify your age and identity, process prize claims and comply with law. We never sell personal data. You can request a copy or deletion of your data by contacting support.'),
  ('responsible-play', 'Responsible Play', E'Playing should be fun — never a way to make money or solve financial problems.\n\n- Set **daily, weekly or monthly spending limits** in Account Settings. Decreases apply instantly; increases are reviewed.\n- **Self-exclude** for a period of your choice. Exclusions cannot be shortened.\n- Only spend what you can afford to lose.\n\nIf gambling is affecting you or someone close to you, please contact a local support organisation.');

insert into public.blog_posts (slug, title, excerpt, body, author_name, tags, is_published, published_at) values
  ('how-winnet-draws-are-verified', 'How every Winnet draw can be verified', 'Commit, close, reveal: the three steps that make our results checkable by anyone.',
   E'Every draw starts with a secret random seed. We publish its SHA-256 fingerprint (the **commitment**) as soon as the draw is scheduled.\n\nWhen sales close we compute a hash of every ticket sold. The winning numbers are derived from the seed combined with that ticket hash — so nobody, including us, can steer the outcome by adding tickets at the last moment.\n\nAfter the draw we reveal the seed. Anyone can check that it matches the commitment and recompute the winning numbers.',
   'Winnet Team', '{transparency,draws}', true, now()),
  ('playing-responsibly', 'Playing responsibly with Winnet', 'Tools that keep play fun: limits, self-exclusion and reminders.',
   E'Set spending limits, take a break, or self-exclude at any time from Account Settings. Lower limits apply immediately; increases go through a cooling-off review.',
   'Winnet Team', '{responsible-play}', true, now());

insert into public.banners (title, subtitle, href, cta_label, placement, sort_order) values
  ('Mega Jackpot rolls every week', 'Pick 6 numbers or let Quick Pick choose for you.', '/mega-jackpot', 'Play now', 'promo', 1);

insert into public.announcements (title, body, href, level) values
  ('Demo mode', 'Winnet is running in demo mode: purchases, tickets and results are simulated and have no monetary value.', '/responsible-play', 'warning');

-- =====================================================================
-- Ethiopia launch: the demo catalogue is priced in ETB with full rules.
-- (Same conversion as migration 006, applied after the base catalogue.)
-- =====================================================================
-- ---------------------------------------------------------------------
-- 4. Existing demo catalogue → ETB (no-op on a fresh install; seed.sql is already ETB)
-- ---------------------------------------------------------------------
update public.prizes p set currency = 'ETB', value = v.value, name = coalesce(v.name, p.name)
from (values
  ('cash-1000', 10000::numeric, 'ETB 10,000 Cash'), ('cash-10000', 100000, 'ETB 100,000 Cash'), ('cash-100000', 1000000, 'ETB 1,000,000 Cash'),
  ('mega-jackpot', 50000000, null), ('toyota-land-cruiser', 14500000, null), ('tesla-model-3', 7500000, null), ('mercedes-c-class', 9800000, null),
  ('city-apartment', 12000000, null), ('luxury-villa', 45000000, null), ('iphone-pro', 185000, null), ('galaxy-ultra', 175000, null),
  ('macbook-pro', 260000, null), ('playstation-5', 85000, null), ('smart-tv-65', 120000, null), ('motorcycle', 950000, null)
) as v(slug, value, name)
where p.slug = v.slug;

update public.lotteries l set currency = 'ETB', ticket_price = v.price, title = coalesce(v.title, l.title),
       jackpot_amount = v.jackpot, jackpot_seed_amount = v.jackpot, prize_structure = coalesce(v.structure, l.prize_structure)
from (values
  ('mega-jackpot', 100::numeric, null, 50000000::numeric,
     '[{"tier":1,"label":"Jackpot","matches":6,"share_pct":100},{"tier":2,"label":"Match 5","matches":5,"prize_amount":100000},{"tier":3,"label":"Match 4","matches":4,"prize_amount":2000},{"tier":4,"label":"Match 3","matches":3,"prize_amount":200}]'::jsonb),
  ('daily-cash-1000', 20, 'Daily ETB 10,000 Cash', 0,
     '[{"tier":1,"label":"Match 5","matches":5,"prize_amount":10000},{"tier":2,"label":"Match 4","matches":4,"prize_amount":200}]'::jsonb),
  ('win-toyota-land-cruiser', 500, null, 0, null), ('win-tesla-model-3', 300, null, 0, null), ('win-city-apartment', 500, null, 0, null),
  ('win-iphone-pro', 50, null, 0, null), ('win-macbook-pro', 50, null, 0, null), ('daily-lucky-draw', 0, null, 0, null)
) as v(slug, price, title, jackpot, structure)
where l.slug = v.slug and l.tickets_sold = 0;

update public.competitions c set currency = 'ETB', product_value = v.value, participation_fee = v.fee
from (values ('iphone-lowest-unique', 185000::numeric, 0::numeric), ('smart-tv-prize-draw', 120000, 0)) as v(slug, value, fee)
where c.slug = v.slug;

update public.cashback_campaigns set max_cashback_per_tx = max_cashback_per_tx * 20, max_cashback_per_user = max_cashback_per_user * 20
where max_cashback_per_tx < 100;

-- Purchase points: ~10 points per USD becomes 1 point per 2 ETB
update public.reward_campaigns set points_per_unit = 0.5 where type = 'purchase' and points_per_unit = 10;

-- ---------------------------------------------------------------------
-- 5. Rules for every lottery (editable in Admin → Lotteries)
-- ---------------------------------------------------------------------
-- default_lottery_rules() is created in migration 006
create or replace function public.default_lottery_rules(l public.lotteries)
returns text language sql stable set search_path = public as $$
  select concat_ws(E'\n\n',
    '## How to play',
    case when l.mode = 'pick'
      then format(E'- Choose **%s numbers** from %s to %s, or use **Quick Pick** to let our server choose for you.\n- Each line costs **%s**.', l.pick_count, l.number_min, l.number_max,
                  case when l.ticket_price = 0 then 'nothing (free entry, one per person per draw)' else l.currency || ' ' || to_char(l.ticket_price, 'FM999,999,990') end)
      else format(E'- Choose **one ticket number** from %s to %s. Each number can be sold only once.\n- Each ticket costs **%s**.%s', l.number_min, l.number_max,
                  case when l.ticket_price = 0 then 'nothing (free entry)' else l.currency || ' ' || to_char(l.ticket_price, 'FM999,999,990') end,
                  case when l.max_tickets is not null then format(E'\n- Only **%s tickets** are available.', to_char(l.max_tickets, 'FM999,999,990')) else '' end)
    end,
    case when l.max_tickets_per_user is not null then format('- Maximum %s tickets per person.', l.max_tickets_per_user) end,
    '## How the winner is chosen',
    case when l.mode = 'pick'
      then '- Winning numbers are generated on our server at the scheduled draw time. Prizes are paid by how many of your numbers match, as shown in the prize table.'
      else '- One winning ticket number is selected at random from all tickets sold.' end,
    '- Before sales close we publish a fingerprint (hash) of a secret draw seed. After the draw we reveal the seed so anyone can check the result on the draw page.',
    '- If not enough tickets are sold, the draw may be moved to a new date or all tickets refunded in full. You will be notified either way.',
    '## Who can play',
    '- You must be 18 or older and live where taking part is legal. One account per person.',
    '- Staff and their immediate families cannot win.',
    '## Prizes',
    '- Winners are notified in their dashboard and by email, and must claim within **30 days** with valid identification.',
    '- Physical prizes are delivered in Ethiopia. Any taxes or fees required by law are handled as set out in the full rules.',
    '- Prizes cannot be exchanged for cash unless stated.',
    'Read the full [Official Rules](/rules) and [Terms](/terms).');
$$;

update public.lotteries l set rules = public.default_lottery_rules(l)
where l.rules is null or l.rules ~ '\$' or l.rules not like '%## How the winner is chosen%';

update public.competitions c set rules = c.rules || E'\n\nRead the full [Official Rules](/rules) and [Terms](/terms).'
where c.rules not like '%/rules%';


