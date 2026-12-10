import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { staffReplyAction } from '@/app/actions/admin';
import { AdminTitle } from '@/components/admin/AdminTitle';
import { ActionForm } from '@/components/admin/ActionForm';
import { Button, Card, StatusBadge, buttonClass, inputClass } from '@/components/ui';
import { dateTime } from '@/lib/format';

export const metadata = { title: 'Support' };

export default async function SupportAdmin({ searchParams }: { searchParams: Promise<{ ticket?: string; status?: string }> }) {
  const { supabase } = await requireStaff('support');
  const { ticket, status = 'open' } = await searchParams;
  let q = supabase.from('support_tickets').select('*, profile:profiles!support_tickets_user_id_fkey(email, full_name)').order('updated_at', { ascending: false }).limit(100);
  q = status === 'open' ? q.in('status', ['open', 'pending']) : q.eq('status', status);
  const { data: tickets } = await q;
  const current = ticket ? (await supabase.from('support_tickets').select('*, profile:profiles!support_tickets_user_id_fkey(email, full_name)').eq('id', ticket).maybeSingle()).data : null;
  const { data: msgs } = current ? await supabase.from('support_messages').select('*').eq('ticket_id', current.id).order('created_at') : { data: null };
  return (
    <>
      <AdminTitle title="Support tickets" />
      <nav className="flex gap-2">{[['open', 'Open'], ['resolved', 'Resolved'], ['closed', 'Closed']].map(([k, l]) => <Link key={k} href={`?status=${k}`} className={buttonClass(status === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      <div className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <Card className="divide-y divide-line">
          {(tickets ?? []).map((t: Record<string, any>) => ( // eslint-disable-line @typescript-eslint/no-explicit-any
            <Link key={t.id} href={`?status=${status}&ticket=${t.id}`} className={`block p-4 hover:bg-surface ${t.id === ticket ? 'bg-surface' : ''}`}>
              <div className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{t.subject}</span><StatusBadge status={t.status} /></div>
              <p className="text-xs text-muted">{t.profile?.email}, {t.category}, {t.priority}, {dateTime(t.updated_at)}</p>
            </Link>
          ))}
          {!tickets?.length && <p className="p-4 text-sm text-muted">No tickets.</p>}
        </Card>
        {current && (
          <Card className="p-6">
            <h2 className="font-display text-lg">{current.subject}</h2>
            <p className="text-sm text-muted">{current.profile?.full_name}, {current.profile?.email}. <Link className="underline" href={`/admin/users/${current.user_id}`}>Open account</Link></p>
            <ul className="mt-4 space-y-3">
              {(msgs ?? []).map((m: { id: string; body: string; is_staff: boolean; created_at: string }) => (
                <li key={m.id} className={`rounded-xl p-3 text-sm ${m.is_staff ? 'ml-8 bg-gold-soft' : 'mr-8 bg-surface'}`}><p className="text-xs text-muted">{m.is_staff ? 'Staff' : 'Player'}, {dateTime(m.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{m.body}</p></li>
              ))}
            </ul>
            <ActionForm action={staffReplyAction} className="mt-4 space-y-2">
              <input type="hidden" name="ticket_id" value={current.id} />
              <label htmlFor="sb" className="sr-only">Reply</label>
              <textarea id="sb" name="body" rows={4} className={inputClass} placeholder="Reply to the player" />
              <div className="flex flex-wrap items-center gap-2">
                <select name="status" defaultValue="pending" className={`${inputClass} w-auto`} aria-label="Set status"><option value="pending">Waiting for player</option><option value="open">Open</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select>
                <Button>Send</Button>
              </div>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
