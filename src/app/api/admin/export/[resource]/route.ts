import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';
import type { AppRole } from '@/lib/types';

export const dynamic = 'force-dynamic';

// Whitelisted exports. Queries run with the staff member's own session, so RLS applies.
const EXPORTS: Record<string, { table: string; select: string; roles: AppRole[]; order: string }> = {
  payments: { table: 'payments', select: 'id, created_at, user_id, provider, provider_ref, purpose, amount, currency, status, is_demo, failure_reason, confirmed_at', roles: ['finance_manager'], order: 'created_at' },
  cashback: { table: 'cashback_records', select: 'id, created_at, user_id, campaign_id, payment_id, base_amount, amount, status, available_at, redeemed_at, reversed_at, is_demo', roles: ['finance_manager'], order: 'created_at' },
  wallet: { table: 'wallet_transactions', select: 'id, created_at, user_id, type, amount, affects_balance, balance_after, status, description, is_demo', roles: ['finance_manager'], order: 'created_at' },
  winners: { table: 'winners', select: 'id, created_at, user_id, public_name, prize_label, prize_value, category, status, verified_at, draw_id, competition_id, is_demo', roles: ['lottery_manager', 'support_manager'], order: 'created_at' },
  users: { table: 'profiles', select: 'id, created_at, email, full_name, country, kyc_status, is_suspended, reward_points, lifetime_points', roles: ['support_manager'], order: 'created_at' },
  newsletter: { table: 'newsletter_subscribers', select: 'email, status, created_at', roles: ['content_manager'], order: 'created_at' },
  audit: { table: 'audit_logs', select: 'id, created_at, actor_id, action, entity, entity_id', roles: ['super_admin'], order: 'created_at' },
};

const csvCell = (v: unknown) => {
  if (v == null) return '';
  let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(req: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const spec = EXPORTS[resource];
  const { supabase, user, roles } = await getViewer();
  if (!spec || !user || !supabase || !hasRole(roles, spec.roles)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const from = req.nextUrl.searchParams.get('from');
  const to = req.nextUrl.searchParams.get('to');
  let q = supabase.from(spec.table).select(spec.select).order(spec.order, { ascending: false }).limit(50_000);
  if (from) q = q.gte('created_at', from);
  if (to) q = q.lte('created_at', to);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: 'query failed' }, { status: 500 });
  const cols = spec.select.split(',').map((c) => c.trim());
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  const body = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
  return new NextResponse(body, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="winnet-${resource}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
