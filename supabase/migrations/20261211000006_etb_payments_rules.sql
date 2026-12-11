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
