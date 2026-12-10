import 'server-only';
import { headers } from 'next/headers';

// Sliding-window limiter. In-memory per server instance: a first line of defence.
// The database enforces its own hard limits (checkouts, bids, contact messages),
// and Supabase Auth rate-limits sign-ins. For multi-region deployments swap the
// store for Upstash Redis (same interface).
const hits = new Map<string, number[]>();

export async function clientIp() {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? h.get('x-real-ip') ?? 'unknown';
}

export async function rateLimit(bucket: string, limit: number, windowMs: number, identity?: string) {
  const key = `${bucket}:${identity ?? (await clientIp())}`;
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    hits.set(key, list);
    return { ok: false as const, retryAfter: Math.ceil((windowMs - (now - list[0])) / 1000) };
  }
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return { ok: true as const };
}
