# Security

## Principles

1. **The database is the authority.** Every rule that touches money, tickets, draws, bids, cashback or points is
   implemented in `SECURITY DEFINER` SQL functions with explicit role checks. The UI and server actions are a
   convenience layer; bypassing them gains nothing.
2. **Deny by default.** RLS is enabled on every table. EXECUTE is revoked from all functions and granted back
   function by function (public, signed-in, staff). Secrets tables (`draw_secrets`, `competition_secrets`) have no
   policies at all.
3. **No client-side trust.** Prices, totals, Quick Pick numbers, cashback amounts, winners and points are computed on
   the server. Tickets are never issued from a front-end confirmation.

## Payments

- `create_checkout` validates the cart and creates a *pending* payment (idempotency key, rate limit, spend limits,
  eligibility, availability).
- Only the **service role** can call `confirm_payment`. It locks the payment row, checks amount and currency, is
  idempotent, and fulfils inside a sub-transaction; on failure nothing is issued and the payment is flagged for refund.
- Webhooks verify the provider signature (HMAC, timing-safe, 5-minute tolerance for Stripe), then **re-fetch** the
  transaction from the provider API, and are de-duplicated by event id (`payment_events`).
- Real providers are unusable unless `REAL_MONEY_ENABLED=true` **and** the provider row is enabled and
  `gaming_approved` **and** the Super Admin switch is on, which requires a licence reference.

## Draw integrity

Commit–reveal: a 256-bit seed from `gen_random_bytes` is generated when a draw is scheduled; only its SHA-256 is
public. At close, all ticket IDs are hashed. Winning numbers = `derive_numbers(seed:ticket_hash)` (SHA-256 with
rejection sampling, no modulo bias). Nobody can steer the result by adding tickets late, and anyone can verify it
in the browser. Draw operations, settlements, refunds and admin edits are written to `audit_logs`.

## Accounts and responsible play

- Supabase Auth (email confirmation, password rules, rate limits). Enable MFA and CAPTCHA for production.
- Age: date of birth required; signup trigger rejects under-age users; DOB locked once set.
- Geography: edge country header + DB settings (blocked/allowed countries) + profile country.
- Protected profile columns (KYC, suspension, points, flags) cannot be changed by players (trigger).
- Spending limits: decreases immediate, increases refused and routed to a reviewed request; self-exclusion cannot
  be shortened.

## Fraud and abuse controls

Per-user checkout and bid rate limits in SQL; in-memory limits on login, registration, contact, newsletter, Quick Pick;
unique constraints prevent duplicate cashback, duplicate rewards, duplicate raffle numbers and duplicate bids;
refunds after redeemed cashback raise a risk flag; honeypot on the contact form; CSV export neutralises
spreadsheet formulas.

## Web hardening

Security headers (HSTS, frame denial, nosniff, referrer and permissions policies), markdown rendered without raw
HTML, uploads type/size-checked, ID documents in a private bucket served via 2-minute signed URLs to staff only,
open-redirect protection on `next` parameters, server-only modules marked with `server-only`.

## Operational recommendations

- Store the service-role key only in server environment variables; rotate on staff changes.
- For multi-region scale, replace the in-memory rate limiter with Upstash Redis (same interface).
- Add a strict Content-Security-Policy once third-party scripts (analytics, payments) are chosen.
- Back up the database daily (Supabase PITR) and monitor `audit_logs` for unusual admin activity.
- Commission an independent RNG/draw audit and a penetration test before going live.
