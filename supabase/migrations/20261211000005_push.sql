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
