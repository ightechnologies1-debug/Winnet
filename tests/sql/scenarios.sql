-- End-to-end engine scenarios. Run with: tests/sql/run.sh tests/sql/scenarios.sql
-- Each block raises an exception (and stops the run) if an expectation fails.
\set QUIET on
\set ON_ERROR_STOP on

-- Helpers -------------------------------------------------------------
create or replace function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_like || '%' then
      raise notice 'ok   (expected error) %', sqlerrm;
      return;
    end if;
    raise exception 'FAIL: wrong error for [%]: % (wanted %)', p_sql, sqlerrm, p_like;
  end;
  raise exception 'FAIL: expected error "%" for [%]', p_like, p_sql;
end $$;
create or replace function pg_temp.check(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception 'FAIL: %', p_msg; end if;
  raise notice 'ok   %', p_msg;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- Users ---------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@winnet.test', '{"full_name":"Site Admin","date_of_birth":"1980-01-01","country":"US"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'alice@winnet.test', '{"full_name":"Alice Mwangi","date_of_birth":"1990-05-05","country":"KE"}'),
  ('00000000-0000-0000-0000-0000000000b0', 'bob@winnet.test',   '{"full_name":"Bob Smith","date_of_birth":"1985-02-02","country":"GB"}'),
  ('00000000-0000-0000-0000-0000000000c0', 'carol@winnet.test', '{"full_name":"Carol"}');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000a', 'super_admin');

select pg_temp.expect_error($$insert into auth.users (email, raw_user_meta_data) values ('kid@winnet.test', '{"date_of_birth":"2015-01-01"}')$$, 'at least 18');
select pg_temp.check((select count(*) from public.profiles) = 4, 'profiles + wallets created by signup trigger');
select pg_temp.check((select reward_points from public.profiles where email = 'alice@winnet.test') = 100, 'signup bonus points awarded');
select pg_temp.check((select count(*) from public.draws where status = 'scheduled') = 8, 'one scheduled draw per published lottery (sync trigger)');

-- referral: dave signs up with alice's code
insert into auth.users (id, email, raw_user_meta_data)
select '00000000-0000-0000-0000-0000000000d0', 'dave@winnet.test',
       jsonb_build_object('full_name', 'Dave', 'date_of_birth', '1992-03-03', 'referral_code', referral_code)
from public.profiles where email = 'alice@winnet.test';
select pg_temp.check((select count(*) from public.referrals where status = 'pending') = 1, 'referral recorded');

-- ===================== As Alice ======================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false),
       set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;

select pg_temp.check(jsonb_array_length(public.quick_pick((select id from public.lotteries where slug = 'mega-jackpot'), 3)) = 3, 'quick pick returns 3 combos');
select pg_temp.check((select bool_and(jsonb_array_length(x) = 6) from jsonb_array_elements(public.quick_pick((select id from public.lotteries where slug = 'mega-jackpot'), 5)) x), 'quick pick combos have 6 numbers');

select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='mega-jackpot'), 'numbers', '[1,2,3,4,5,50]'::jsonb)), 'demo', 'alice-bad-0001')$$, 'Choose exactly 6');
select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='mega-jackpot'), 'numbers', '[1,1,3,4,5,6]'::jsonb)), 'demo', 'alice-bad-0002')$$, 'Choose exactly 6');
select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='mega-jackpot'), 'numbers', '[1,2,3,4,5,6]'::jsonb)), 'stripe', 'alice-bad-0003')$$, 'Payment method unavailable');

create temp table t_ctx (k text primary key, v text);
grant all on t_ctx to authenticated, service_role;

insert into t_ctx select 'pay1', public.create_checkout(jsonb_build_array(
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='mega-jackpot'), 'numbers', '[7,3,19,22,41,8]'::jsonb),
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='mega-jackpot'), 'quick_pick', true),
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-toyota-land-cruiser'), 'numbers', '[777]'::jsonb),
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-iphone-pro'), 'numbers', '[12]'::jsonb)
), 'demo', 'alice-order-0001') ->> 'payment_id';

select pg_temp.check((select amount from public.payments where id = (select v::uuid from t_ctx where k='pay1')) = 750.00, 'server computed total in ETB (100+100+500+50)');
select pg_temp.check((select (public.create_checkout('[]'::jsonb, 'demo', 'alice-order-0001') ->> 'duplicate')::boolean), 'idempotency key returns existing payment');
select pg_temp.check((select count(*) from public.tickets) = 0, 'no tickets before server confirmation');
select pg_temp.expect_error($$select public.confirm_payment((select v::uuid from t_ctx where k='pay1'), 'x', 750, 'ETB')$$, 'permission denied');
select pg_temp.expect_error($$insert into public.tickets (ticket_code, lottery_id, draw_id, user_id, numbers) select 'WN-HACK', l.id, d.id, auth.uid(), '{1,2,3,4,5,6}' from public.lotteries l join public.draws d on d.lottery_id = l.id limit 1$$, 'row-level security');
update public.profiles set kyc_status = 'verified', reward_points = 999999, is_suspended = false where id = auth.uid();
select pg_temp.check((select kyc_status = 'unverified' and reward_points = 100 from public.profiles where id = auth.uid()), 'protected profile columns cannot be self-edited');
reset role;

-- ===================== Server confirms payment =======================
select set_config('request.jwt.claim.role', 'service_role', false), set_config('request.jwt.claim.sub', '', false);
set role service_role;
select pg_temp.check((select public.confirm_payment((select v::uuid from t_ctx where k='pay1'), 'demo_ref_1', 750, 'ETB') ->> 'status') = 'succeeded', 'payment confirmed');
select pg_temp.check((select (public.confirm_payment((select v::uuid from t_ctx where k='pay1'), 'demo_ref_1', 750, 'ETB') ->> 'duplicate')::boolean), 'duplicate confirmation is a no-op');
reset role;

select pg_temp.check((select count(*) from public.tickets where payment_id = (select v::uuid from t_ctx where k='pay1')) = 4, '4 tickets issued');
select pg_temp.check((select numbers = '{3,7,8,19,22,41}' from public.tickets where is_quick_pick = false and raffle_number is null), 'manual numbers stored sorted');
select pg_temp.check((select tickets_sold from public.lotteries where slug = 'mega-jackpot') = 2, 'tickets_sold updated');
select pg_temp.check((select jackpot_amount from public.lotteries where slug = 'mega-jackpot') = 50000000, 'demo purchases do not inflate real jackpot');
select pg_temp.check((select count(*) from public.cashback_records where status = 'pending') = 2, 'welcome + weekly cashback pending');
select pg_temp.check((select sum(amount) from public.cashback_records) = round(750 * 0.05, 2) + round(750 * 0.02, 2), 'cashback amounts computed server-side');
select pg_temp.check((select reward_points from public.profiles where email = 'alice@winnet.test') = 100 + 375, 'purchase points 0.5 per ETB');
select pg_temp.check((select count(*) from public.wallet_transactions where type = 'purchase' and is_demo) = 1, 'demo purchase in wallet history');
select pg_temp.check((select reward_points from public.profiles where email = 'alice@winnet.test') = 475, 'referral not paid to referred user');

-- ===================== As Bob ========================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false),
       set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select pg_temp.check(777 = any (public.get_taken_numbers((select id from public.lotteries where slug='win-toyota-land-cruiser'))), 'taken raffle numbers exposed anonymously');
select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-toyota-land-cruiser'), 'numbers', '[777]'::jsonb)), 'demo', 'bob-order-0001')$$, 'no longer available');
select pg_temp.check((select count(*) from public.tickets) = 0, 'Bob cannot see Alice''s tickets (RLS)');
select pg_temp.check((select count(*) from public.payments) = 0, 'Bob cannot see Alice''s payments (RLS)');
select pg_temp.expect_error($$select public.admin_stats()$$, 'Permission denied');
update public.site_settings set real_money_enabled = true, legal_approval_reference = 'fake';
select pg_temp.check((select not real_money_enabled from public.site_settings), 'non-admin cannot change settings (RLS)');
-- self exclusion cannot be shortened
update public.profiles set self_excluded_until = now() + interval '30 days' where id = auth.uid();
update public.profiles set self_excluded_until = now() where id = auth.uid();
select pg_temp.check((select self_excluded_until > now() + interval '29 days' from public.profiles where id = auth.uid()), 'self-exclusion cannot be shortened');
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.05)$$, 'self-excluded');
reset role;
update public.profiles set self_excluded_until = null where email = 'bob@winnet.test';  -- staff lifts for the test

-- Carol has no DOB -> cannot play
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000c0', false);
set role authenticated;
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.05)$$, 'date of birth');
reset role;

-- ===================== Bid Challenge =================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.05);
select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.10);
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.105)$$, 'steps');
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.05)$$, 'already placed');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
set role authenticated;
select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.05);
select public.submit_bid((select id from public.competitions where slug='iphone-lowest-unique'), 0.07);
select pg_temp.check((select count(*) from public.bids) = 2, 'Bob sees only his own bids');
reset role;

update public.competitions set opens_at = now() - interval '2 days', closes_at = now() - interval '1 second'
 where slug = 'iphone-lowest-unique';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select public.settle_competition((select id from public.competitions where slug='iphone-lowest-unique'), null);
select pg_temp.check((select winner_user_id = '00000000-0000-0000-0000-0000000000b0' and (result_summary ->> 'winning_amount')::numeric = 0.07
                      from public.competitions where slug='iphone-lowest-unique'), 'lowest unique bid: Bob wins with 0.07 (0.05 was not unique)');
select pg_temp.check((select encode(extensions.digest(seed, 'sha256'), 'hex') = seed_commit from public.competitions where slug='iphone-lowest-unique'), 'competition seed matches its commitment');
reset role;

-- ===================== Draws =========================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select pg_temp.expect_error($$select public.run_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot'))$$, 'Close sales first');
select public.close_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot'));
select public.run_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot'));
select pg_temp.check((select encode(extensions.digest(seed, 'sha256'), 'hex') = seed_commit from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot' and d.draw_number = 1), 'draw seed matches commitment');
select pg_temp.check((select winning_numbers = public.sort_ints(public.derive_numbers(seed || ':' || tickets_hash, 6, 1, 49))
                      from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot' and d.draw_number = 1), 'winning numbers are reproducible from seed + ticket hash');
select pg_temp.check((select count(*) from public.tickets t join public.lotteries l on l.id = t.lottery_id where l.slug='mega-jackpot' and t.status in ('won','lost')) = 2, 'all mega tickets evaluated');
select public.publish_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot' and d.draw_number = 1));
select pg_temp.check((select count(*) from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='mega-jackpot' and d.status='scheduled' and d.draw_number = 2) = 1, 'weekly lottery auto-scheduled next draw');
select pg_temp.check((select status = 'published' and tickets_sold = 0 from public.lotteries where slug='mega-jackpot'), 'recurring lottery reopened for sales');
select pg_temp.check((select count(*) from public.jackpot_history) = 1, 'jackpot history recorded');

-- Raffle: Alice holds the only Toyota ticket -> she must win
update public.draws set scheduled_at = now() - interval '1 minute'
 where lottery_id = (select id from public.lotteries where slug='win-toyota-land-cruiser');
select public.run_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='win-toyota-land-cruiser'));
select pg_temp.check((select winning_numbers = '{777}' from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='win-toyota-land-cruiser'), 'raffle winner is ticket #777');
select public.publish_draw((select d.id from public.draws d join public.lotteries l on l.id = d.lottery_id where l.slug='win-toyota-land-cruiser'));
select pg_temp.check((select status = 'drawn' from public.lotteries where slug='win-toyota-land-cruiser'), 'one-off lottery marked drawn');
reset role;

-- anon can't see unverified winners
set role anon;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
select pg_temp.check((select count(*) from public.winners) = 0, 'unverified winners hidden from the public');
select pg_temp.check((select count(*) from public.draws where status = 'published') >= 2, 'published draws are public');
reset role;

-- Claim + verification
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
insert into t_ctx select 'claim', public.submit_claim((select id from public.winners where category = 'car'), 'Alice Mwangi', '+254700000000', 'Nairobi', 'delivery', null, null);
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select pg_temp.expect_error($$select public.review_claim((select v::uuid from t_ctx where k='claim'), 'approved', 'ok')$$, 'Verify the winner');
select public.verify_winner((select id from public.winners where category = 'car'), true, 'ID checked');
select public.review_claim((select v::uuid from t_ctx where k='claim'), 'approved', 'Delivery booked');
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
select pg_temp.check((select count(*) from public.winners where status = 'verified') = 1, 'verified winner visible publicly');
reset role;

-- ===================== Refund ========================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
insert into t_ctx select 'pay2', public.create_checkout(jsonb_build_array(
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-iphone-pro'), 'quick_pick', true),
  jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-iphone-pro'), 'quick_pick', true)
), 'demo', 'bob-order-0002') ->> 'payment_id';
reset role;
select set_config('request.jwt.claim.role', 'service_role', false);
set role service_role;
select public.confirm_payment((select v::uuid from t_ctx where k='pay2'), 'demo_ref_2', 100, 'ETB');
reset role;
select pg_temp.check((select tickets_sold from public.lotteries where slug='win-iphone-pro') = 3, 'iPhone raffle has 3 tickets');
select pg_temp.check((select count(*) from public.cashback_records where payment_id = (select v::uuid from t_ctx where k='pay2')) = 2, 'Bob got welcome + weekly cashback');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select public.refund_payment((select v::uuid from t_ctx where k='pay2'), 'Customer request');
reset role;
select pg_temp.check((select tickets_sold from public.lotteries where slug='win-iphone-pro') = 1, 'refund released raffle tickets');
select pg_temp.check((select bool_and(status = 'reversed') from public.cashback_records where payment_id = (select v::uuid from t_ctx where k='pay2')), 'refund reversed cashback');
select pg_temp.check((select reward_points from public.profiles where email = 'bob@winnet.test') = 100, 'refund reversed purchase points');

-- ===================== Free daily draw, wheel, gifting, limits =======
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select pg_temp.check((select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='daily-lucky-draw'), 'quick_pick', true)), 'demo', 'alice-free-0001') ->> 'status') = 'succeeded', 'free entry issued without payment provider');
select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='daily-lucky-draw'), 'quick_pick', true)), 'demo', 'alice-free-0002')$$, 'Limit of 1');
select pg_temp.check((select (public.spin_wheel() ->> 'points') is not null), 'wheel spin works');
select pg_temp.expect_error($$select public.spin_wheel()$$, 'already spun');
select pg_temp.check((select (public.gift_ticket((select id from public.tickets where raffle_number = 12), 'bob@winnet.test', 'Good luck!') ->> 'delivered')::boolean), 'ticket gifted to Bob');
select pg_temp.check((select count(*) from public.tickets where raffle_number = 12) = 0, 'gifted ticket left Alice''s account');
update public.profiles set spend_limit_daily = 10 where id = auth.uid();
select pg_temp.expect_error($$select public.create_checkout(jsonb_build_array(jsonb_build_object('lottery_id', (select id from public.lotteries where slug='win-macbook-pro'), 'quick_pick', true)), 'demo', 'alice-limit-0001')$$, 'daily spending limit');
update public.profiles set spend_limit_daily = 1000 where id = auth.uid();
select pg_temp.check((select spend_limit_daily = 10 from public.profiles where id = auth.uid()), 'limit increase not applied instantly');
select pg_temp.expect_error($$select public.redeem_cashback()$$, 'not yet available');
select pg_temp.expect_error($$select public.request_withdrawal(10, 'bank', '{}')$$, 'Withdrawals are disabled');
reset role;

-- ===================== Admin settings ================================
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select pg_temp.expect_error($$update public.site_settings set real_money_enabled = true where id = 1$$, 'licence');
select pg_temp.check((select (public.admin_stats() ->> 'total_tickets')::int) > 0, 'admin stats available to staff');
select pg_temp.expect_error($$select public.set_user_role('00000000-0000-0000-0000-00000000000a', 'super_admin', false)$$, 'last Super Admin');
select pg_temp.check((select count(*) from public.audit_logs) > 0, 'audit log readable by super admin');
reset role;
select pg_temp.check((select count(*) from public.audit_logs where action = 'run_draw') = 2, 'draws are audit-logged');


-- ===================== Remaining API surface =========================
set role anon;
select set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
select public.subscribe_newsletter('Fan@Example.com');
select pg_temp.expect_error($$select public.subscribe_newsletter('nope')$$, 'valid email');
select public.send_contact_message('Jane Doe', 'jane@example.com', 'Hello', 'I have a question about draws.');
select pg_temp.check(not public.unsubscribe_newsletter('bad-token'), 'bad unsubscribe token rejected');
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='smart-tv-prize-draw'), 1)$$, 'permission denied');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
select public.submit_bid((select id from public.competitions where slug='smart-tv-prize-draw'), 1);
select pg_temp.expect_error($$select public.submit_bid((select id from public.competitions where slug='smart-tv-prize-draw'), 1)$$, 'limit of 1');
select pg_temp.expect_error($$select public.create_entry_checkout((select id from public.competitions where slug='smart-tv-prize-draw'), 1, 'demo', 'bob-entry-0001')$$, 'free to enter');
select pg_temp.check(public.request_limit_increase(50, null, null) is not null, 'limit increase opens support ticket');
select public.mark_all_notifications_read();
select pg_temp.check((select count(*) from public.notifications where not is_read) = 0, 'notifications marked read');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select public.submit_bid((select id from public.competitions where slug='smart-tv-prize-draw'), 1);
reset role;
update public.competitions set opens_at = now() - interval '2 days', closes_at = now() - interval '1 second' where slug = 'smart-tv-prize-draw';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select public.settle_competition((select id from public.competitions where slug='smart-tv-prize-draw'), null);
select pg_temp.check((select winner_user_id is not null and (result_summary->>'total_bids')::int = 2 from public.competitions where slug='smart-tv-prize-draw'), 'fixed-price competition settled with a random entry');
insert into public.competitions (slug, title, type, product_name, product_value, closes_at, opens_at, status, rules)
values ('custom-test', 'Custom', 'custom', 'Motorcycle', 9500, now() + interval '1 day', now() - interval '1 day', 'open', 'Best photo of your city wins, judged by the panel.');
select pg_temp.check((select seed_commit is not null from public.competitions where slug='custom-test'), 'custom competition got a seed commitment on open');
select pg_temp.check((select count(*) from public.competition_secrets) = 0, 'competition secrets unreadable via API (RLS)');
select pg_temp.expect_error($$insert into public.competitions (slug, title, type, product_name, closes_at, status, rules, participation_fee) values ('paid-x', 'Paid', 'lowest_unique', 'TV', now() + interval '1 day', 'open', 'Rules long enough to be published here.', 2)$$, 'Paid competitions are disabled');
select pg_temp.expect_error($$insert into public.competitions (slug, title, type, product_name, closes_at, status, rules) values ('norules', 'No rules', 'lowest_unique', 'TV', now() + interval '1 day', 'open', 'short')$$, 'Publish clear rules');
select pg_temp.check(public.process_due_cashback() = 0, 'cashback processing runs (nothing due yet)');
reset role;
update public.cashback_records set available_at = now() - interval '1 minute' where status = 'pending';
set role authenticated;
select pg_temp.check(public.process_due_cashback() = 2, 'due cashback becomes available');
select public.verify_winner((select id from public.winners where competition_id is not null and category <> 'car' limit 1), false, 'Test rejection');
select public.schedule_draw((select id from public.lotteries where slug='win-toyota-land-cruiser'), now() + interval '30 days');
select pg_temp.expect_error($$select public.schedule_draw((select id from public.lotteries where slug='win-toyota-land-cruiser'), now() + interval '31 days')$$, 'already scheduled');
select public.cancel_draw((select id from public.draws where status='scheduled' and lottery_id=(select id from public.lotteries where slug='win-toyota-land-cruiser')), 'Test cancel');
select public.staff_reply_support((select id from public.support_tickets limit 1), 'We are reviewing your request.', 'pending');
select pg_temp.check((select count(*) from public.support_messages where is_staff) = 1, 'staff reply recorded');
select public.set_user_role('00000000-0000-0000-0000-0000000000b0', 'content_manager', true);
select pg_temp.check((select count(*) from public.user_roles) = 2, 'role granted');
select public.set_user_role('00000000-0000-0000-0000-0000000000b0', 'content_manager', false);
update public.lotteries set ticket_price = 99 where slug = 'win-macbook-pro';  -- no tickets: allowed
select pg_temp.expect_error($$update public.lotteries set ticket_price = 1 where slug = 'win-iphone-pro'$$, 'Game rules cannot change');
reset role;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
set role authenticated;
update public.lotteries set title = 'hacked' where slug = 'win-macbook-pro';
select pg_temp.check((select title <> 'hacked' from public.lotteries where slug = 'win-macbook-pro'), 'players cannot edit lotteries (RLS)');
reset role;

-- ===================== Withdrawals (licensed mode simulation) ========
select set_config('request.jwt.claim.role', 'service_role', false);
update public.site_settings set real_money_enabled = true, withdrawals_enabled = true, legal_approval_reference = 'TEST-LIC-1' where id = 1;
update public.profiles set kyc_status = 'verified', spend_limit_daily = null where email = 'alice@winnet.test';
update public.wallets set available = 100 where user_id = '00000000-0000-0000-0000-0000000000a1';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false), set_config('request.jwt.claim.role', 'authenticated', false);
set role authenticated;
insert into t_ctx select 'wd', public.request_withdrawal(40, 'bank', '{"account":"123"}');
select pg_temp.expect_error($$select public.request_withdrawal(500, 'bank', '{}')$$, 'Insufficient');
reset role;
select pg_temp.check((select available = 60 and pending = 40 from public.wallets where user_id = '00000000-0000-0000-0000-0000000000a1'), 'withdrawal moved funds to pending');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select public.review_withdrawal((select v::uuid from t_ctx where k='wd'), 'rejected', 'Name mismatch');
select pg_temp.expect_error($$select public.review_withdrawal((select v::uuid from t_ctx where k='wd'), 'paid', null)$$, 'already rejected');
reset role;
select pg_temp.check((select available = 100 and pending = 0 from public.wallets where user_id = '00000000-0000-0000-0000-0000000000a1'), 'rejected withdrawal returned funds');

select pg_temp.check((select count(*) from public.competition_secrets) = 3, 'each competition has its own secret');
\echo ALL SCENARIOS PASSED
