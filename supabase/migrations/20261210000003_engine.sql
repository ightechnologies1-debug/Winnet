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
