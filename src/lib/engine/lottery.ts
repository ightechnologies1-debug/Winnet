// Pure helpers shared by the number picker UI and tests.
// Authoritative validation happens in public.create_checkout() on the server.

export interface GameConfig { mode: 'pick' | 'raffle'; number_min: number; number_max: number; pick_count: number }

export function normalizeSelection(numbers: number[]) {
  return [...new Set(numbers.map((n) => Math.trunc(n)))].sort((a, b) => a - b);
}

export function validateSelection(cfg: GameConfig, numbers: number[], taken: ReadonlySet<number> = new Set()) {
  const sel = normalizeSelection(numbers);
  if (sel.length !== numbers.length) return { ok: false as const, error: 'Each number can only be chosen once.' };
  if (sel.length !== cfg.pick_count) {
    return { ok: false as const, error: `Choose ${cfg.pick_count} number${cfg.pick_count > 1 ? 's' : ''}.` };
  }
  if (sel.some((n) => n < cfg.number_min || n > cfg.number_max)) {
    return { ok: false as const, error: `Numbers must be between ${cfg.number_min} and ${cfg.number_max}.` };
  }
  if (cfg.mode === 'raffle' && taken.has(sel[0])) return { ok: false as const, error: `Number ${sel[0]} is already taken.` };
  return { ok: true as const, numbers: sel };
}

/** Toggle a number in a selection, respecting pick_count and unavailable numbers. */
export function toggleNumber(cfg: GameConfig, current: number[], n: number, taken: ReadonlySet<number> = new Set()) {
  if (taken.has(n)) return current;
  if (current.includes(n)) return current.filter((x) => x !== n);
  if (cfg.pick_count === 1) return [n];
  if (current.length >= cfg.pick_count) return current;
  return normalizeSelection([...current, n]);
}

export function selectionKey(lotteryId: string, numbers: number[] | null) {
  return `${lotteryId}:${numbers ? normalizeSelection(numbers).join('-') : 'qp-' + Math.random().toString(36).slice(2)}`;
}

/** Odds of matching all numbers in a pick game: 1 / C(n, k). */
export function jackpotOdds(cfg: GameConfig) {
  const n = cfg.number_max - cfg.number_min + 1;
  const k = cfg.pick_count;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return Math.round(c);
}

export function ticketsRemaining(maxTickets: number | null, sold: number) {
  return maxTickets == null ? null : Math.max(maxTickets - sold, 0);
}
