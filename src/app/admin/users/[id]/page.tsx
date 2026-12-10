import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/auth';
import { hasRole, ROLE_LABELS } from '@/lib/rbac';
import { setRoleAction, updateUserAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Button, Card, Field, Stat, StatusBadge, Table, inputClass } from '@/components/ui';
import { date, dateTime, money } from '@/lib/format';
import type { AppRole, Profile } from '@/lib/types';

export const metadata = { title: 'User' };

export default async function UserAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, roles: myRoles } = await requireStaff('users');
  const { id } = await params;
  const [{ data: u }, { data: roles }, { data: pays }, { count: tickets }, { data: wallet }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', id),
    supabase.from('payments').select('id, created_at, amount, currency, status, is_demo, provider').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.from('tickets').select('id', { count: 'exact', head: true }).eq('user_id', id),
    supabase.from('wallets').select('*').eq('user_id', id).maybeSingle(),
  ]);
  if (!u) notFound();
  const p = u as Profile;
  const userRoles = (roles ?? []).map((r: { role: AppRole }) => r.role);
  const failed = (pays ?? []).filter((x: { status: string }) => x.status === 'failed').length;
  return (
    <>
      <AdminTitle title={p.full_name ?? p.email ?? 'User'} description={`${p.email}. Joined ${date(p.created_at)}. Referral code ${p.referral_code}.`} />
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Tickets" value={tickets ?? 0} /><Stat label="Wallet" value={money(wallet?.available ?? 0, wallet?.currency)} hint={`${money(wallet?.pending ?? 0)} pending`} />
        <Stat label="Points" value={p.reward_points} hint={`${p.lifetime_points} lifetime`} /><Stat label="Failed payments (recent)" value={failed} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-display text-lg">Account controls</h2>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted">Date of birth</dt><dd>{p.date_of_birth ?? 'Not provided'}</dd>
            <dt className="text-muted">Country</dt><dd>{p.country ?? '—'}</dd>
            <dt className="text-muted">Self-excluded until</dt><dd>{p.self_excluded_until ? dateTime(p.self_excluded_until) : '—'}</dd>
            <dt className="text-muted">Spending limits</dt><dd>{[p.spend_limit_daily, p.spend_limit_weekly, p.spend_limit_monthly].map((x) => x ?? '∞').join(' / ')}</dd>
            <dt className="text-muted">Risk flags</dt><dd>{p.risk_flags.join(', ') || 'None'}</dd>
          </dl>
          <ActionForm action={updateUserAction} className="mt-5 space-y-3">
            <input type="hidden" name="user_id" value={p.id} />
            <Field label="Identity verification" htmlFor="kyc"><select id="kyc" name="kyc_status" defaultValue={p.kyc_status} className={inputClass}><option value="unverified">Unverified</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_suspended" defaultChecked={p.is_suspended} /> Suspend account</label>
            <Field label="Suspension reason" htmlFor="sr"><input id="sr" name="suspension_reason" defaultValue={(u as { suspension_reason?: string }).suspension_reason ?? ''} className={inputClass} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="clear_flags" /> Clear risk flags after review</label>
            {p.self_excluded_until && <label className="flex items-center gap-2 text-sm text-danger"><input type="checkbox" name="lift_exclusion" /> Lift self-exclusion (only on documented request after it ends)</label>}
            <Button>Save account</Button>
          </ActionForm>
        </Card>
        <Card className="p-6">
          <h2 className="font-display text-lg">Staff roles</h2>
          <p className="mt-1 text-sm text-muted">{userRoles.length ? userRoles.map((r) => ROLE_LABELS[r]).join(', ') : 'Player (no staff roles)'}</p>
          {hasRole(myRoles, ['super_admin']) ? (
            <ul className="mt-4 space-y-2">
              {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => {
                const has = userRoles.includes(r);
                return (
                  <li key={r}>
                    <ActionForm action={setRoleAction} className="flex items-center justify-between rounded-xl border border-line px-3 py-2">
                      <input type="hidden" name="user_id" value={p.id} /><input type="hidden" name="role" value={r} /><input type="hidden" name="grant" value={has ? '0' : '1'} />
                      <span className="text-sm">{ROLE_LABELS[r]}</span>
                      <Button size="sm" variant={has ? 'outline' : 'ink'}>{has ? 'Remove' : 'Grant'}</Button>
                    </ActionForm>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-4 text-sm text-muted">Only a Super Admin can change roles.</p>}
        </Card>
      </div>
      <h2 className="font-display text-lg">Recent payments</h2>
      <Table head={['Date', 'Provider', 'Amount', 'Status']}>
        {(pays ?? []).map((x: { id: string; created_at: string; provider: string; amount: number; currency: string; status: string; is_demo: boolean }) => (
          <tr key={x.id}><td className="px-4 py-3">{dateTime(x.created_at)}</td><td className="px-4 py-3">{x.provider}{x.is_demo ? ' (demo)' : ''}</td><td className="px-4 py-3 tabular">{money(x.amount, x.currency)}</td><td className="px-4 py-3"><StatusBadge status={x.status} /></td></tr>
        ))}
      </Table>
    </>
  );
}
