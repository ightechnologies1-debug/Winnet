// Bid Challenge rules — mirrors public.settle_competition() for explanations and tests.

export interface SimpleBid { id: string; participant: string; amount: number; createdAt?: string }

/** Lowest amount submitted by exactly one participant (ties on amount are not unique). */
export function lowestUniqueBid(bids: SimpleBid[]): SimpleBid | null {
  const counts = new Map<string, number>();
  for (const b of bids) counts.set(b.amount.toFixed(2), (counts.get(b.amount.toFixed(2)) ?? 0) + 1);
  const unique = bids
    .filter((b) => counts.get(b.amount.toFixed(2)) === 1)
    .sort((a, b) => a.amount - b.amount || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  return unique[0] ?? null;
}

export function isValidBidAmount(amount: number, min: number, max: number, step: number) {
  if (!Number.isFinite(amount) || amount < min || amount > max) return false;
  const cents = Math.round(amount * 100);
  if (Math.abs(cents - amount * 100) > 1e-6) return false;
  return (cents - Math.round(min * 100)) % Math.round(step * 100) === 0;
}
