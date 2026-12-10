import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { ClaimForm } from '@/components/dashboard/Forms';
import { Card, EmptyState, StatusBadge } from '@/components/ui';
import { dateTime } from '@/lib/format';

export default async function Claims() {
  const { supabase, user, profile } = await requireUser('/dashboard/claims');
  const [{ data: winners }, { data: claims }] = await Promise.all([
    supabase.from('winners').select('id, prize_label, status, created_at, is_demo').eq('user_id', user.id).neq('status', 'rejected'),
    supabase.from('prize_claims').select('*, winner:winners(prize_label)').eq('user_id', user.id).order('created_at', { ascending: false }),
  ]);
  const claimed = new Set((claims ?? []).map((c: { winner_id: string }) => c.winner_id));
  const open = (winners ?? []).filter((w: { id: string }) => !claimed.has(w.id));
  return (
    <>
      <DashHeader title="Prize Claims" subtitle="Submit your details and ID so we can verify and deliver your prize." />
      {open.map((w: { id: string; prize_label: string; created_at: string; is_demo: boolean }) => (
        <Card key={w.id} className="p-6">
          <h2 className="font-display text-lg">Claim: {w.prize_label}{w.is_demo ? ' (demo)' : ''}</h2>
          <p className="mb-5 text-sm text-muted">Won {dateTime(w.created_at)}. Your ID is stored privately and seen only by our verification team.</p>
          <ClaimForm winnerId={w.id} defaultName={profile?.full_name ?? ''} />
        </Card>
      ))}
      {claims?.length ? (
        <div className="space-y-3">
          <h2 className="font-display text-lg">Submitted claims</h2>
          {claims.map((c: { id: string; status: string; created_at: string; admin_notes: string | null; winner: { prize_label: string } | null }) => (
            <Card key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div><p className="font-semibold">{c.winner?.prize_label}</p><p className="text-xs text-muted">Submitted {dateTime(c.created_at)}</p>{c.admin_notes && <p className="mt-1 text-sm">{c.admin_notes}</p>}</div>
              <StatusBadge status={c.status} />
            </Card>
          ))}
        </div>
      ) : !open.length ? <EmptyState title="Nothing to claim yet" /> : null}
    </>
  );
}
