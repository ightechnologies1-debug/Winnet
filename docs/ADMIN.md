# Admin setup and CMS guide

## 1. Create the first Super Admin

1. Register normally at `/register` (confirm the email).
2. In the Supabase dashboard → SQL editor, run:

```sql
insert into public.user_roles (user_id, role)
select id, 'super_admin' from public.profiles where email = 'you@yourcompany.com';
```

3. Sign in and open `/admin`. From now on, grant roles from **Users → Open → Staff roles** (Super Admin only).

## 2. Roles

| Role | Can manage |
|---|---|
| Super Admin | Everything, including platform settings, roles and the audit log |
| Lottery Manager | Lotteries, categories, prizes, draws, Bid Challenges, winner verification |
| Finance Manager | Payments, refunds, withdrawals, payment providers, cashback, rewards, wheel, claim fulfilment |
| Support Manager | Users, verification, suspensions, support tickets, prize-claim review, contact messages |
| Content Manager | Homepage sections, banners, announcements, FAQ, blog, pages, testimonials, newsletter, categories |

Permissions are enforced **in the database** (Row Level Security and role checks inside every SQL function),
not only in the UI.

## 3. Everyday tasks

**Create a lottery** — Lotteries → New. Choose *Pick numbers* (e.g. 6 of 49) or *Raffle* (each ticket number sold once;
set pick count 1 and max tickets = number range). Set price, limits, draw date and prize structure, then set status
to *Published*. A draw with a SHA-256 seed commitment is scheduled automatically. Game rules lock once tickets are sold.

**Prize structure (pick games)** — JSON array of tiers, e.g.
`[{"tier":1,"matches":6,"label":"Jackpot","share_pct":100},{"tier":2,"matches":5,"label":"Match 5","prize_amount":5000}]`.
`share_pct` splits the jackpot between tier winners (Mega Jackpot); `prize_amount` is a fixed prize per winning ticket.

**Run a draw** — Draw management → *Close sales* (records the ticket hash) → *Run draw* (reveals the seed, selects
winners on the server) → review → *Publish results* (players are notified; recurring lotteries reopen with the next draw).
The cron job closes sales automatically at the scheduled time; running and publishing are deliberate human steps.

**Mega Jackpot** — Flag a lottery as *Mega Jackpot*, set *Current jackpot*, *Reset amount* and *Growth %*.
The jackpot grows only from real (non-demo) ticket sales and rolls over automatically.

**Bid Challenge** — Bid Challenges → New. Write clear rules (required to open). Choose lowest unique bid, fixed-price
competition, or custom. After the deadline, open the challenge and click *Settle and publish* (custom challenges ask
you to pick the winning entry per the published rules).

**Winners and claims** — Winners → verify identity (via the player's claim and ID document) → *Verify*. Only verified
winners appear publicly. Prize claims → move through *Under review → Approved → Fulfilled*.

**Refunds** — Payments → *Refund*. Tickets are released, cashback and points reversed. Tickets already in a closed
draw cannot be refunded.

**Cashback** — Cashback campaigns → New (percentage, caps, eligibility, dates). Cashback stays *pending* for the
holding period (Settings), then becomes *available*. Redemption is off until legally approved.

**Homepage** — Homepage sections: edit any title, text, button and order; hide sections with *Visible*.

**Settings** — Platform settings: brand, contact details, SEO, social links, footer, minimum age, blocked/allowed
countries, and the legal switches.

## 4. Going live with real money (only once licensed)

1. Obtain the licences for every jurisdiction; set *Allowed countries* to exactly those.
2. Get written approval from each payment provider; in Payment providers set *Enabled* and *Provider approved*.
3. Set provider secrets as environment variables and `REAL_MONEY_ENABLED=true`, then redeploy.
4. In Platform settings enter the licence reference, enable *Real-money purchases*, and turn *Demo mode* off.
5. Remove or archive demo lotteries and reset jackpots to the amounts you actually guarantee.

## Installable app and push notifications

- Visitors see a small **Get app** button in the header (Android/Chrome install prompt, or iPhone "Add to Home Screen" steps).
- After a few seconds, visitors are asked once whether to allow notifications (asked again at most weekly if they choose "Not now").
- Notifications are sent automatically when a lottery is **published**, a draw's results are **published**, and a Bid Challenge **opens** or is **settled**.
- To announce an event, go to **Admin → Push notifications → New notification**. Saving sends it immediately.
- Setup (once): generate a VAPID key pair (`node -e "..."` or any web-push tool), set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `PUSH_DISPATCH_SECRET` in Vercel, then run in the SQL editor:
  `insert into public.push_config (dispatch_url, dispatch_secret) values ('https://YOUR-SITE/api/push/dispatch', '<PUSH_DISPATCH_SECRET>');`

## Ethiopian payments (ETB)

All prices are in Ethiopian Birr. Payment methods live in **Admin → Payment providers**:

| Key | Type | How it works |
|---|---|---|
| `chapa` | Instant | Player pays with Telebirr, CBE Birr, M-Pesa, Amole or card on Chapa's page. Confirmed automatically by signed webhook + re-verification with Chapa. Needs `CHAPA_SECRET_KEY` and `CHAPA_WEBHOOK_SECRET` in Vercel; set the webhook URL in Chapa to `https://YOUR-SITE/api/payments/webhook/chapa`. |
| `telebirr` | Manual | Player sends money to your Telebirr number, then enters the transaction ID and uploads a screenshot. |
| `cbe` | Manual | Same, for a Commercial Bank of Ethiopia account. |
| `bank_transfer` | Manual | Any other bank. |

For manual methods, put the account name and number in the provider's **Public config** JSON, e.g.
`{"account_name": "Winnet PLC", "account_number": "1000123456789", "bank": "Commercial Bank of Ethiopia", "instructions": "..."}`.

Review receipts in **Admin → Payments → Receipts to review**. Approve only after you see the money in your statement — approving issues the tickets immediately. Rejecting notifies the player.

Every real payment method stays hidden until **both** `REAL_MONEY_ENABLED=true` (Vercel) and the Super Admin real-money switch (with licence reference) are on, and the provider is marked enabled and approved in writing.

## Player reviews

Players write reviews from their dashboard. They arrive in **Admin → Testimonials** unpublished. Tick "verified" only after checking the review is genuine, then publish.
