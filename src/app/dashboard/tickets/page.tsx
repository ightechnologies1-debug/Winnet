import Link from 'next/link';
import { Gift } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { GiftForm } from '@/components/dashboard/Forms';
import { BallRow } from '@/components/Ball';
import { Badge, EmptyState, LinkButton, StatusBadge, buttonClass } from '@/components/ui';
import { date } from '@/lib/format';
import type { Ticket } from '@/lib/types';

const FILTERS = [['', 'All'], ['active', 'Active'], ['won', 'Won'], ['lost', 'Not won'], ['refunded', 'Refunded']];

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { supabase, user } = await requireUser('/dashboard/tickets');
  const { status } = await searchParams;
  const settings = await getSettings();
  let q = supabase.from('tickets').select('*, lottery:lotteries(title, slug, currency), draw:draws(id, draw_number, scheduled_at, status, winning_numbers)').eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
  if (status) q = q.eq('status', status);
  const { data } = await q;
  const tickets = (data ?? []) as (Ticket & { draw: Ticket['draw'] & { id: string } })[];
  return (
    <>
      <DashHeader title="My Tickets" subtitle="Every ticket with its numbers, draw and result." />
      <nav className="flex flex-wrap gap-2" aria-label="Filter tickets">{FILTERS.map(([k, l]) => <Link key={k} href={k ? `?status=${k}` : '?'} className={buttonClass((status ?? '') === k ? 'ink' : 'outline', 'sm')}>{l}</Link>)}</nav>
      {tickets.length ? (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id} className="ticket p-5">
              <div className="flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-muted">{t.ticket_code}</p>
                  <p className="font-semibold"><Link href={`/lotteries/${t.lottery?.slug}`} className="hover:underline">{t.lottery?.title}</Link></p>
                  <p className="text-sm text-muted">Draw #{t.draw?.draw_number}, {date(t.draw?.scheduled_at)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {t.is_demo && <Badge tone="demo">Demo</Badge>}{t.is_quick_pick && <Badge>Quick Pick</Badge>}{t.gifted_by && <Badge tone="gold">Gift</Badge>}<StatusBadge status={t.status} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-6">
                <div><p className="mb-1 text-xs text-muted">Your numbers</p><BallRow numbers={t.numbers} size="sm" /></div>
                {t.draw?.winning_numbers?.length ? <div><p className="mb-1 text-xs text-muted">Winning numbers</p><BallRow numbers={t.draw.winning_numbers} size="sm" tone="navy" /></div> : null}
                {t.matched != null && <p className="text-sm">Matched <strong>{t.matched}</strong></p>}
                {t.draw?.status === 'published' && <Link href={`/results/${t.draw.id}`} className="text-sm font-semibold text-gold-deep underline-offset-4 hover:underline">Verify result</Link>}
              </div>
              {t.status === 'active' && t.draw?.status === 'scheduled' && settings.gifting_enabled && !t.gifted_by && (
                <details className="mt-4 max-w-md"><summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold"><Gift className="h-4 w-4" /> Gift this ticket</summary><GiftForm ticketId={t.id} /></details>
              )}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No tickets here" body="Pick your numbers on any lottery." action={<LinkButton href="/lotteries">Browse lotteries</LinkButton>} />}
    </>
  );
}
