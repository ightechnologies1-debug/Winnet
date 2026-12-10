import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { Badge, EmptyState, LinkButton, StatusBadge, Table } from '@/components/ui';
import { date, money } from '@/lib/format';
import type { Winner } from '@/lib/types';

export default async function Winnings() {
  const { supabase, user } = await requireUser('/dashboard/winnings');
  const { data } = await supabase.from('winners').select('*, lottery:lotteries(title, slug, currency), competition:competitions(title, slug, currency), claim:prize_claims(status)').eq('user_id', user.id).order('created_at', { ascending: false });
  const rows = (data ?? []) as (Winner & { claim: { status: string }[] | { status: string } | null })[];
  return (
    <>
      <DashHeader title="My Winnings" subtitle="Your winning history, verification status and claims." />
      {rows.length ? (
        <Table head={['Date', 'Prize', 'From', 'Value', 'Verification', 'Claim']}>
          {rows.map((w) => {
            const claim = Array.isArray(w.claim) ? w.claim[0] : w.claim;
            return (
              <tr key={w.id}>
                <td className="px-4 py-3">{date(w.created_at)}</td>
                <td className="px-4 py-3 font-semibold">{w.prize_label} {w.is_demo && <Badge tone="demo">Demo</Badge>}</td>
                <td className="px-4 py-3">{w.lottery?.title ?? w.competition?.title}</td>
                <td className="px-4 py-3 tabular">{w.prize_value ? money(w.prize_value, w.lottery?.currency ?? w.competition?.currency ?? 'USD') : '—'}</td>
                <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
                <td className="px-4 py-3">{claim ? <StatusBadge status={claim.status} /> : w.status !== 'rejected' ? <Link href="/dashboard/claims" className="font-semibold text-gold-deep hover:underline">Claim prize</Link> : '—'}</td>
              </tr>
            );
          })}
        </Table>
      ) : <EmptyState title="No wins yet" body="When you win, you will be notified and can claim your prize here." action={<LinkButton href="/lotteries">Play now</LinkButton>} />}
    </>
  );
}
