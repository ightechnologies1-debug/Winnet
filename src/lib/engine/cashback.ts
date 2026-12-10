// Preview maths only. The server (public.apply_cashback) is authoritative.
export interface CampaignRule { percentage: number; min_spend: number; max_cashback_per_tx: number | null; max_cashback_per_user: number | null }

export function previewCashback(rule: CampaignRule, base: number, alreadyEarned = 0) {
  if (base <= 0 || base < rule.min_spend) return 0;
  let amt = Math.round(base * rule.percentage) / 100;
  if (rule.max_cashback_per_tx != null) amt = Math.min(amt, rule.max_cashback_per_tx);
  if (rule.max_cashback_per_user != null) amt = Math.min(amt, rule.max_cashback_per_user - alreadyEarned);
  return Math.max(Math.round(amt * 100) / 100, 0);
}

export interface TierLike { key: string; name: string; min_points: number }
export function tierFor<T extends TierLike>(tiers: T[], lifetimePoints: number) {
  const sorted = [...tiers].sort((a, b) => a.min_points - b.min_points);
  let current = sorted[0];
  for (const t of sorted) if (lifetimePoints >= t.min_points) current = t;
  const next = sorted.find((t) => t.min_points > lifetimePoints) ?? null;
  const progress = next ? (lifetimePoints - current.min_points) / (next.min_points - current.min_points) : 1;
  return { current, next, progress: Math.max(0, Math.min(1, progress)) };
}
