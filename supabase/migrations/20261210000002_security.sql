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
