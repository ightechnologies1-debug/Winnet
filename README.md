# WINNET.COM

**Play Your Numbers. Win Your Dreams.**

An international lottery, prize-competition, Bid Challenge, cashback and VIP-rewards platform built with
Next.js 15 (App Router, TypeScript), Tailwind CSS, Framer Motion and Supabase (Postgres, Auth, Storage).

> **Legal status.** The platform ships in **demo mode**. Real-money purchases, paid bidding, deposits,
> withdrawals and cashback redemption are **off** and are protected by two independent gates (an environment
> flag and a Super-Admin switch that requires a recorded licence reference). Do not enable them until you hold
> the required licences in every jurisdiction you operate in and your payment providers have approved your
> business in writing. Legal page texts are templates and need review by qualified counsel.

## What is included

| Area | Highlights |
|---|---|
| Public site | Homepage built from CMS sections, lottery marketplace (search, sort, filters), lottery detail with interactive number grid and server-side Quick Pick, Mega Jackpot, Bid Challenge, Winner Center, verifiable results, cashback, rewards, blog, FAQ, CMS pages, contact, newsletter |
| Lottery engine | Pick-N and raffle games, unique ticket codes, commit–reveal draws (SHA-256 seed commitment + ticket hash), tiered prize structures, rolling jackpots, recurring draws, in-browser verification of every result |
| Bid Challenge | Lowest unique bid, fixed-price prize competition, custom challenges; private bids, published rules, auditable settlement |
| Money | Modular payment providers (demo, Stripe, Flutterwave; bank and mobile money plug in the same way), idempotent server-side confirmation, signed and re-verified webhooks, refunds, wallet ledger, withdrawals with review |
| Cashback & rewards | Campaign engine (percentage, caps, new-user, tier, category), pending → available ledger with refund reversal, Bronze–Diamond levels, purchase/referral/signup/birthday points, promotional wheel with published odds, gift tickets |
| Accounts | Supabase Auth, age verification, geo restrictions, spending limits, self-exclusion, notifications (in-app, email, SMS, browser), support tickets, prize claims with private ID upload |
| Admin CMS (`/admin`) | Role-based (Super Admin, Lottery, Finance, Support, Content). Every lottery, prize, category, challenge, campaign, tier, wheel segment, provider, homepage section, banner, announcement, FAQ, blog post, page, testimonial, user and setting is editable without code. Draw management, winner verification, claims, refunds, withdrawals, CSV exports, audit log |
| Design | Light and dark themes (saved preference, no flash), signature dotted-grid background, responsive from small phones to desktop, reduced-motion support |

## Project structure

```
supabase/
  migrations/   001 schema · 002 security (RLS, triggers, audit) · 003 engine (all money/draw logic) · 004 storage
  seed.sql      demo catalogue (no winners, no results, no testimonials)
src/
  app/(site)/   public pages            app/dashboard/  customer dashboard
  app/admin/    admin CMS               app/api/        webhooks, cron, CSV export, claim documents
  app/actions/  server actions          components/     UI, picker, cart, admin forms
  lib/          supabase clients, auth/RBAC, engine (verify, lottery, bids, cashback), payments, data access
tests/
  unit/         engine unit tests (incl. TypeScript ↔ SQL draw equivalence)
  sql/          end-to-end database scenarios against real Postgres + Supabase shim
docs/           ADMIN.md · DEPLOYMENT.md · TESTING.md · SECURITY.md
```

## Quick start (local)

Requirements: Node 20+, Docker (for the Supabase CLI), the [Supabase CLI](https://supabase.com/docs/guides/cli).

```bash
npm install
supabase start                      # local Postgres, Auth, Storage
supabase db reset                   # applies migrations + seed
cp .env.example .env.local          # fill in values printed by `supabase status`
npm run dev                         # http://localhost:3000
```

Then create your first Super Admin. See [docs/ADMIN.md](docs/ADMIN.md).

## Documentation

- [Admin setup and CMS guide](docs/ADMIN.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [Security](docs/SECURITY.md)
