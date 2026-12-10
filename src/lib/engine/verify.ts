// Public draw verification — an exact port of public.derive_numbers() in SQL.
// Works in browsers and Node 20+ (Web Crypto). Anyone can recompute results.

const enc = new TextEncoder();

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Deterministically selects `count` distinct integers in [min, max] from `seed`
 * using sha256(seed + ':' + i) and rejection sampling (no modulo bias).
 * Returns numbers in selection order (callers sort when needed).
 */
export async function deriveNumbers(seed: string, count: number, min: number, max: number): Promise<number[]> {
  const span = max - min + 1;
  if (count < 0 || span <= 0 || count > span) throw new Error('deriveNumbers: invalid arguments');
  const limit = Math.floor(4294967296 / span) * span;
  const result: number[] = [];
  let i = 0;
  while (result.length < count) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`${seed}:${i}`)));
    i++;
    const v = ((h[0] << 24) >>> 0) + (h[1] << 16) + (h[2] << 8) + h[3];
    if (v >= limit) continue;
    const n = min + (v % span);
    if (result.includes(n)) continue;
    result.push(n);
  }
  return result;
}

export interface VerifyInput {
  seed: string; seedCommit: string; ticketsHash: string;
  mode: 'pick' | 'raffle'; pickCount: number; min: number; max: number;
  totalTickets?: number; winners?: number;
}

export async function verifyDraw(v: VerifyInput) {
  const commitOk = (await sha256Hex(v.seed)) === v.seedCommit;
  const mix = `${v.seed}:${v.ticketsHash}`;
  if (v.mode === 'pick') {
    const numbers = (await deriveNumbers(mix, v.pickCount, v.min, v.max)).sort((a, b) => a - b);
    return { commitOk, numbers, ticketPositions: [] as number[] };
  }
  const total = v.totalTickets ?? 0;
  const positions = total > 0 ? await deriveNumbers(mix, Math.min(v.winners ?? 1, total), 1, total) : [];
  return { commitOk, numbers: [] as number[], ticketPositions: positions };
}
