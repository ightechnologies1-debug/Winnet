import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveNumbers, sha256Hex, verifyDraw } from '../../src/lib/engine/verify';
import { validateSelection, toggleNumber, jackpotOdds, normalizeSelection } from '../../src/lib/engine/lottery';
import { lowestUniqueBid, isValidBidAmount } from '../../src/lib/engine/bids';
import { previewCashback, tierFor } from '../../src/lib/engine/cashback';
import fixtures from './sql-fixtures.json' with { type: 'json' };

const pick = { mode: 'pick' as const, number_min: 1, number_max: 49, pick_count: 6 };

test('deriveNumbers returns distinct in-range numbers deterministically', async () => {
  const a = await deriveNumbers('seed', 6, 1, 49);
  const b = await deriveNumbers('seed', 6, 1, 49);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 6);
  assert.ok(a.every((n) => n >= 1 && n <= 49));
  assert.notDeepEqual(a, await deriveNumbers('other', 6, 1, 49));
});

test('deriveNumbers matches the SQL implementation exactly', async () => {
  for (const f of fixtures as { seed: string; count: number; min: number; max: number; result: number[] }[]) {
    assert.deepEqual(await deriveNumbers(f.seed, f.count, f.min, f.max), f.result, `seed ${f.seed}`);
  }
});

test('deriveNumbers can select the full range', async () => {
  const all = await deriveNumbers('x', 10, 1, 10);
  assert.deepEqual([...all].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('verifyDraw checks the commitment', async () => {
  const seed = 'abc123';
  const commit = await sha256Hex(seed);
  const ok = await verifyDraw({ seed, seedCommit: commit, ticketsHash: 'h', mode: 'pick', pickCount: 6, min: 1, max: 49 });
  assert.equal(ok.commitOk, true);
  assert.equal(ok.numbers.length, 6);
  const bad = await verifyDraw({ seed, seedCommit: 'nope', ticketsHash: 'h', mode: 'pick', pickCount: 6, min: 1, max: 49 });
  assert.equal(bad.commitOk, false);
});

test('validateSelection enforces count, range, uniqueness and availability', () => {
  assert.equal(validateSelection(pick, [1, 2, 3, 4, 5, 6]).ok, true);
  assert.equal(validateSelection(pick, [1, 2, 3, 4, 5]).ok, false);
  assert.equal(validateSelection(pick, [1, 1, 3, 4, 5, 6]).ok, false);
  assert.equal(validateSelection(pick, [0, 2, 3, 4, 5, 6]).ok, false);
  const raffle = { mode: 'raffle' as const, number_min: 1, number_max: 100, pick_count: 1 };
  assert.equal(validateSelection(raffle, [7], new Set([7])).ok, false);
  assert.equal(validateSelection(raffle, [8], new Set([7])).ok, true);
});

test('toggleNumber respects limits', () => {
  let s: number[] = [];
  for (const n of [5, 3, 9, 1, 2, 7, 8]) s = toggleNumber(pick, s, n);
  assert.deepEqual(s, [1, 2, 3, 5, 7, 9]);
  assert.deepEqual(toggleNumber(pick, s, 3), [1, 2, 5, 7, 9]);
  const raffle = { mode: 'raffle' as const, number_min: 1, number_max: 9, pick_count: 1 };
  assert.deepEqual(toggleNumber(raffle, [2], 4), [4]);
  assert.deepEqual(toggleNumber(raffle, [2], 4, new Set([4])), [2]);
});

test('jackpot odds 6/49', () => assert.equal(jackpotOdds(pick), 13983816));
test('normalizeSelection sorts and dedupes', () => assert.deepEqual(normalizeSelection([9, 3, 3, 1]), [1, 3, 9]));

test('lowest unique bid example from the brief', () => {
  const w = lowestUniqueBid([
    { id: 'a', participant: 'A', amount: 10 }, { id: 'b', participant: 'B', amount: 10 },
    { id: 'c', participant: 'C', amount: 15 }, { id: 'd', participant: 'D', amount: 20 },
  ]);
  assert.equal(w?.participant, 'C');
  assert.equal(lowestUniqueBid([{ id: 'a', participant: 'A', amount: 1 }, { id: 'b', participant: 'B', amount: 1 }]), null);
});

test('bid amount validation', () => {
  assert.ok(isValidBidAmount(0.07, 0.01, 50, 0.01));
  assert.ok(!isValidBidAmount(0.105, 0.01, 50, 0.01));
  assert.ok(!isValidBidAmount(51, 0.01, 50, 0.01));
  assert.ok(isValidBidAmount(1.5, 0.5, 10, 0.5));
  assert.ok(!isValidBidAmount(1.25, 0.5, 10, 0.5));
});

test('cashback preview mirrors server caps', () => {
  const r = { percentage: 5, min_spend: 0, max_cashback_per_tx: 25, max_cashback_per_user: 25 };
  assert.equal(previewCashback(r, 37), 1.85);
  assert.equal(previewCashback(r, 1000), 25);
  assert.equal(previewCashback(r, 1000, 20), 5);
  assert.equal(previewCashback({ ...r, min_spend: 50 }, 37), 0);
});

test('tier progression', () => {
  const tiers = [{ key: 'bronze', name: 'Bronze', min_points: 0 }, { key: 'silver', name: 'Silver', min_points: 1000 }, { key: 'gold', name: 'Gold', min_points: 5000 }];
  const t = tierFor(tiers, 3000);
  assert.equal(t.current.key, 'silver');
  assert.equal(t.next?.key, 'gold');
  assert.equal(t.progress, 0.5);
  assert.equal(tierFor(tiers, 9000).next, null);
});
