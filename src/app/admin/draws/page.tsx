import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { drawAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { DrawControls } from '@/components/admin/Panels';
import { BallRow } from '@/components/Ball';
import { Button, StatusBadge, Table, buttonClass, inputClass } from '@/components/ui';
import { dateTime, number } from '@/lib/format';
import type { Draw } from '@/lib/types';

export const metadata = { title: 'Draw management' };
const TABS = [['active', 'Upcoming & due'], ['drawn', 'Awaiting publication'], ['published', 'Published'], ['cancelled', 'Cancelled']];

export default async function DrawsAdmin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { supabase } = await requireStaff('draws');
  const tab = (await searchParams).tab ?? 'active';
  let q = supabase.from('draws').select('*, lottery:lotteries(id, slug, title, mode)').order('scheduled_at', { ascending: tab === 'active' }).limit(100);
  q = tab === 'active' ? q.in('status', ['scheduled', 'closed']) : q.eq('status', tab);
  const { data } = await q;
  const draws = (data ?? []) as (Draw & { lottery: { id: string; slug: string; title: string } })[];
  return (
    <>
      <AdminTitle title="Draw management" description="Close sales, run draws (server-side, commit–reveal), review, then publish. Every step is audit-logged." />
      <nav className="flex flex-wrap gap-2">{TABS.map(([k, l]) => <Link key={k} href={`?tab=${k}`} className={buttonClass(tab === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      <Table head={['Lottery', 'Draw', 'Scheduled', 'Status', 'Tickets', 'Result', 'Actions']}>
        {draws.map((d) => (
          <tr key={d.id} className="align-top">
            <td className="px-4 py-3 font-semibold"><Link href={`/admin/lotteries/${d.lottery.id}`} className="hover:underline">{d.lottery.title}</Link></td>
            <td className="px-4 py-3">#{d.draw_number}</td>
            <td className="px-4 py-3 whitespace-nowrap">{dateTime(d.scheduled_at)}</td>
            <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
            <td className="px-4 py-3 tabular">{number(d.total_tickets)}</td>
            <td className="px-4 py-3">{d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xs" /> : '—'}{d.status === 'published' && <Link href={`/results/${d.id}`} className="mt-1 block text-xs underline">Public page</Link>}</td>
            <td className="px-4 py-3">
              <DrawControls d={d} />
              {['scheduled', 'closed', 'drawn'].includes(d.status) && (
                <ActionForm action={drawAction} className="mt-2 flex gap-2">
                  <input type="hidden" name="op" value="livestream" /><input type="hidden" name="draw_id" value={d.id} />
                  <input name="url" defaultValue={d.livestream_url ?? ''} placeholder="Livestream URL" aria-label="Livestream URL" className={`${inputClass} py-1.5 text-xs`} />
                  <Button size="sm" variant="ghost">Save</Button>
                </ActionForm>
              )}
            </td>
          </tr>
        ))}
        {!draws.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted">Nothing here.</td></tr>}
      </Table>
    </>
  );
}
