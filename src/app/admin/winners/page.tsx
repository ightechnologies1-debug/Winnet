import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { verifyWinnerAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Badge, Button, StatusBadge, Table, buttonClass, inputClass } from '@/components/ui';
import { dateTime, money } from '@/lib/format';

export const metadata = { title: 'Winners' };

export default async function WinnersAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireStaff('winners');
  const status = (await searchParams).status ?? 'pending_verification';
  const { data } = await supabase.from('winners').select('*, profile:profiles!winners_user_id_fkey(email, full_name, kyc_status), lottery:lotteries(title, currency), competition:competitions(title, currency), claim:prize_claims(status)').eq('status', status).order('created_at', { ascending: false }).limit(200);
  return (
    <>
      <AdminTitle title="Winners" description="Only verified winners appear publicly. Verify identity (via the prize claim) before approving." action={<a href="/api/admin/export/winners" className={buttonClass('outline', 'sm')}>Export CSV</a>} />
      <nav className="flex gap-2">{[['pending_verification', 'Awaiting verification'], ['verified', 'Verified'], ['rejected', 'Rejected']].map(([k, l]) => <Link key={k} href={`?status=${k}`} className={buttonClass(status === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      <Table head={['Won', 'Player', 'Prize', 'From', 'KYC / claim', 'Decision']}>
        {(data ?? []).map((w: Record<string, any>) => { // eslint-disable-line @typescript-eslint/no-explicit-any
          const claim = Array.isArray(w.claim) ? w.claim[0] : w.claim;
          return (
            <tr key={w.id} className="align-top">
              <td className="px-4 py-3 whitespace-nowrap">{dateTime(w.created_at)}</td>
              <td className="px-4 py-3"><Link href={`/admin/users/${w.user_id}`} className="font-semibold hover:underline">{w.profile?.full_name ?? w.public_name}</Link><p className="text-xs text-muted">{w.profile?.email}</p></td>
              <td className="px-4 py-3">{w.prize_label}{w.prize_value ? <p className="text-xs text-muted">{money(w.prize_value, w.lottery?.currency ?? w.competition?.currency ?? 'USD')}</p> : null}{w.is_demo && <Badge tone="demo">Demo</Badge>}</td>
              <td className="px-4 py-3">{w.lottery?.title ?? w.competition?.title}</td>
              <td className="px-4 py-3 space-y-1"><StatusBadge status={w.profile?.kyc_status ?? 'unverified'} />{claim ? <div><StatusBadge status={claim.status} /></div> : <p className="text-xs text-muted">No claim yet</p>}</td>
              <td className="px-4 py-3">
                {w.status === 'pending_verification' ? (
                  <ActionForm action={verifyWinnerAction} className="space-y-2">
                    <input type="hidden" name="winner_id" value={w.id} />
                    <input name="note" placeholder="Note to player (optional)" aria-label="Note" className={`${inputClass} py-1.5 text-xs`} />
                    <div className="flex gap-2"><Button size="sm" name="decision" value="approve">Verify</Button><Button size="sm" variant="outline" name="decision" value="reject">Reject</Button></div>
                  </ActionForm>
                ) : <span className="text-xs text-muted">{dateTime(w.verified_at)}</span>}
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
