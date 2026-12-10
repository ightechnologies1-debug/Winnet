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
