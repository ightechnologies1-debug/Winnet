import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { Badge, StatusBadge, Table, buttonClass, inputClass } from '@/components/ui';
import { date } from '@/lib/format';
import type { Profile } from '@/lib/types';

export const metadata = { title: 'Users' };

export default async function UsersAdmin({ searchParams }: { searchParams: Promise<{ q?: string; flagged?: string; kyc?: string }> }) {
  const { supabase } = await requireStaff('users');
  const sp = await searchParams;
  let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
  if (sp.q) { const t = sp.q.replace(/[%,()]/g, ' ').trim().slice(0, 60); if (t) q = q.or(`email.ilike.%${t}%,full_name.ilike.%${t}%,display_name.ilike.%${t}%`); }
  if (sp.flagged) q = q.neq('risk_flags', '{}');
  if (sp.kyc) q = q.eq('kyc_status', sp.kyc);
  const { data } = await q;
  return (
    <>
      <AdminTitle title="Users" description="Search accounts, manage verification and suspensions, and review suspicious activity." action={<a href="/api/admin/export/users" className={buttonClass('outline', 'sm')}>Export CSV</a>} />
      <form className="flex flex-wrap gap-2">
        <label htmlFor="uq" className="sr-only">Search users</label>
        <input id="uq" name="q" defaultValue={sp.q} placeholder="Email or name" className={`${inputClass} max-w-xs`} />
        <select name="kyc" defaultValue={sp.kyc ?? ''} className={`${inputClass} w-auto`} aria-label="Verification"><option value="">Any verification</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="unverified">Unverified</option><option value="rejected">Rejected</option></select>
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" name="flagged" value="1" defaultChecked={!!sp.flagged} /> Flagged only</label>
        <button className={buttonClass('ink', 'md')}>Search</button>
      </form>
      <Table head={['User', 'Country', 'Joined', 'Verification', 'Points', 'Flags', '']}>
        {((data ?? []) as Profile[]).map((u) => (
          <tr key={u.id}>
            <td className="px-4 py-3"><p className="font-semibold">{u.full_name ?? '—'}</p><p className="text-xs text-muted">{u.email}</p></td>
            <td className="px-4 py-3">{u.country ?? '—'}</td><td className="px-4 py-3">{date(u.created_at)}</td>
            <td className="px-4 py-3"><StatusBadge status={u.kyc_status} /> {u.is_suspended && <Badge tone="danger">Suspended</Badge>}</td>
            <td className="px-4 py-3 tabular">{u.reward_points}</td>
            <td className="px-4 py-3">{u.risk_flags.map((f) => <Badge key={f} tone="danger">{f.replace(/_/g, ' ')}</Badge>)}</td>
            <td className="px-4 py-3 text-right"><Link href={`/admin/users/${u.id}`} className="font-semibold text-gold-deep hover:underline">Open</Link></td>
          </tr>
        ))}
      </Table>
    </>
  );
}
