import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { NewTicketForm, ReplyForm } from '@/components/dashboard/Forms';
import { Card, StatusBadge } from '@/components/ui';
import { dateTime } from '@/lib/format';

export default async function Support({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const { supabase, user } = await requireUser('/dashboard/support');
  const { ticket } = await searchParams;
  const { data: tickets } = await supabase.from('support_tickets').select('*').eq('user_id', user.id).order('updated_at', { ascending: false });
  const current = ticket ? (tickets ?? []).find((t: { id: string }) => t.id === ticket) : null;
  const { data: messages } = current ? await supabase.from('support_messages').select('*').eq('ticket_id', current.id).order('created_at') : { data: null };
  return (
    <>
      <DashHeader title="Support" subtitle="Questions about payments, draws, prizes or your account." />
      <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <Card className="p-6"><h2 className="mb-4 font-display text-lg">Open a ticket</h2><NewTicketForm /></Card>
          <Card className="divide-y divide-line">
            {(tickets ?? []).map((t: { id: string; subject: string; status: string; updated_at: string }) => (
              <Link key={t.id} href={`?ticket=${t.id}`} className={`flex items-center justify-between gap-3 p-4 hover:bg-surface ${t.id === ticket ? 'bg-surface' : ''}`}>
                <span className="min-w-0"><span className="block truncate font-semibold">{t.subject}</span><span className="text-xs text-muted">{dateTime(t.updated_at)}</span></span>
                <StatusBadge status={t.status} />
              </Link>
            ))}
            {!tickets?.length && <p className="p-4 text-sm text-muted">No tickets yet.</p>}
          </Card>
        </div>
        {current && (
          <Card className="p-6">
            <h2 className="font-display text-lg">{current.subject}</h2>
            <ul className="mt-4 space-y-3">
              {(messages ?? []).map((m: { id: string; body: string; is_staff: boolean; created_at: string }) => (
                <li key={m.id} className={`rounded-xl p-3 text-sm ${m.is_staff ? 'bg-gold-soft' : 'bg-surface'}`}>
                  <p className="text-xs font-semibold text-muted">{m.is_staff ? 'Winnet support' : 'You'}, {dateTime(m.created_at)}</p>
                  <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                </li>
              ))}
            </ul>
            {current.status !== 'closed' && <div className="mt-4"><ReplyForm ticketId={current.id} /></div>}
          </Card>
        )}
      </div>
    </>
  );
}
