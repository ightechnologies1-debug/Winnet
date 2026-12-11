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

