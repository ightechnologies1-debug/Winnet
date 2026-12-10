import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { reviewClaimAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Button, StatusBadge, Table, buttonClass, inputClass } from '@/components/ui';
import { dateTime } from '@/lib/format';

export const metadata = { title: 'Prize claims' };

export default async function ClaimsAdmin({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase } = await requireStaff('claims');
  const status = (await searchParams).status ?? 'open';
  let q = supabase.from('prize_claims').select('*, winner:winners(prize_label, status, user_id)').order('created_at', { ascending: false }).limit(200);
  q = status === 'open' ? q.in('status', ['submitted', 'under_review']) : q.eq('status', status);
  const { data } = await q;
  return (
    <>
      <AdminTitle title="Prize claims" description="Check identity documents, verify the winner, approve the claim, then mark it fulfilled when the prize is delivered or paid." />
      <nav className="flex flex-wrap gap-2">{[['open', 'Open'], ['approved', 'Approved'], ['fulfilled', 'Fulfilled'], ['rejected', 'Rejected']].map(([k, l]) => <Link key={k} href={`?status=${k}`} className={buttonClass(status === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      <Table head={['Submitted', 'Claimant', 'Prize', 'Details', 'Status', 'Review']}>
        {(data ?? []).map((c: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
          <tr key={c.id} className="align-top">
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(c.created_at)}</td>
            <td className="px-4 py-3"><Link className="font-semibold hover:underline" href={`/admin/users/${c.user_id}`}>{c.full_name}</Link><p className="text-xs text-muted">{c.contact_phone}</p></td>
            <td className="px-4 py-3">{c.winner?.prize_label}<div className="mt-1"><StatusBadge status={c.winner?.status ?? ''} /></div></td>
            <td className="max-w-xs px-4 py-3 text-xs"><p>{c.address}</p><p className="text-muted">Payout: {c.payout_method}</p>{c.notes && <p className="text-muted">Note: {c.notes}</p>}{c.id_document_path ? <a className="font-semibold underline" href={`/api/admin/claim-doc?path=${encodeURIComponent(c.id_document_path)}`} target="_blank" rel="noopener noreferrer">View ID document</a> : <p className="text-danger">No ID uploaded</p>}</td>
            <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
            <td className="px-4 py-3">
              <ActionForm action={reviewClaimAction} className="space-y-2">
                <input type="hidden" name="claim_id" value={c.id} />
                <select name="status" defaultValue={c.status} className={`${inputClass} py-1.5 text-xs`} aria-label="Status">
                  <option value="under_review">Under review</option><option value="approved">Approved</option><option value="fulfilled">Fulfilled</option><option value="rejected">Rejected</option>
                </select>
                <input name="notes" defaultValue={c.admin_notes ?? ''} placeholder="Message to player" aria-label="Notes" className={`${inputClass} py-1.5 text-xs`} />
                <Button size="sm">Update</Button>
              </ActionForm>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
