# Testing

## 1. Engine unit tests (no services needed)

```bash
npm test
```

Covers draw derivation, commitment verification, number validation, Quick Pick toggling, jackpot odds,
lowest-unique-bid (including the example from the brief), bid-step validation, cashback caps and tier progression.
`tests/unit/sql-fixtures.json` contains outputs produced by the SQL `derive_numbers()` function; the test proves the
TypeScript verifier used on the public results page reproduces the database exactly.

## 2. Database scenarios (real Postgres)

```bash
npm run test:db          # PGHOST/PGPORT/PGUSER configurable; default socket /tmp/pgsock:5433
```

`tests/sql/run.sh` creates a fresh database, installs a minimal Supabase shim (auth schema, roles, storage),
applies every migration and the seed, then runs `tests/sql/scenarios.sql` as anonymous, player, service and admin
roles with RLS active: 98 assertions, including:

- signup trigger (profile, wallet, welcome points), under-age signup rejected, referrals
- Quick Pick, invalid selections, disabled real-money providers, server-computed totals, idempotency keys
- tickets issued **only** after service-role confirmation; duplicate confirmations are no-ops; players cannot insert
  tickets, confirm payments, read others' data or edit protected profile columns
- raffle number uniqueness, per-player limits, free promotional entries, spending limits, self-exclusion
- commit–reveal: seed matches commitment, winning numbers reproducible from seed + ticket hash
- recurring draw rescheduling, jackpot history, raffle winner selection, unverified winners hidden publicly
- lowest unique bid and fixed-price settlement, custom challenge seeds, paid challenges blocked
- cashback creation, holding period, reversal on refund; points reversal; wheel once per day; gifting
- claims require winner verification; withdrawals (request, reject, funds returned); settings guarded

## 3. Supabase local + app

```bash
supabase start && supabase db reset && npm run dev
```

Manual journey: register (18+), pick numbers, Quick Pick ×5, demo checkout, see tickets → admin: close, run and
publish the draw → player: verify the result in the browser, submit a claim → admin: verify the winner and approve.
Repeat in dark mode and at 360 px width.

## 4. Before launch

`npm run typecheck && npm run lint && npm run build`, Lighthouse on `/`, `/lotteries`, a lottery page and
`/results/<id>`; Supabase **Advisors** (security + performance) must be clean.
