import { getViewer } from '@/lib/auth';
import { drawAction, settleCompetitionAction } from '@/app/actions/admin';
import { ActionForm } from '@/components/admin/ActionForm';
import { BallRow } from '@/components/Ball';
import { Button, Card, StatusBadge, inputClass } from '@/components/ui';
import { dateTime, money, number } from '@/lib/format';
import type { Competition, Draw } from '@/lib/types';

export function DrawControls({ d }: { d: Draw }) {
  const due = new Date(d.scheduled_at) <= new Date();
  return (
    <div className="flex flex-wrap gap-2">
      {d.status === 'scheduled' && (
        <ActionForm action={drawAction} confirm={due ? undefined : 'Close ticket sales now, before the scheduled time?'}>
          <input type="hidden" name="op" value="close" /><input type="hidden" name="draw_id" value={d.id} />
          <Button size="sm" variant="outline">Close sales</Button>
        </ActionForm>
      )}
      {(d.status === 'closed' || (d.status === 'scheduled' && due)) && (
        <ActionForm action={drawAction} confirm="Run the draw now? This reveals the seed and selects winners. It cannot be undone.">
          <input type="hidden" name="op" value="run" /><input type="hidden" name="draw_id" value={d.id} />
          <Button size="sm">Run draw</Button>
        </ActionForm>
      )}
      {d.status === 'drawn' && (
        <ActionForm action={drawAction} confirm="Publish results and notify every ticket holder?">
          <input type="hidden" name="op" value="publish" /><input type="hidden" name="draw_id" value={d.id} />
          <Button size="sm">Publish results</Button>
        </ActionForm>
      )}
      {(d.status === 'scheduled' || d.status === 'closed') && (
        <ActionForm action={drawAction} confirm="Cancel this draw? Demo tickets are voided; real-money tickets must be refunded first.">
          <input type="hidden" name="op" value="cancel" /><input type="hidden" name="draw_id" value={d.id} />
          <Button size="sm" variant="ghost">Cancel</Button>
        </ActionForm>
      )}
    </div>
  );
}

export async function LotteryPanel({ lotteryId }: { lotteryId: string }) {
  const { supabase } = await getViewer();
  if (!supabase) return null;
  const { data } = await supabase.from('draws').select('*').eq('lottery_id', lotteryId).order('draw_number', { ascending: false }).limit(8);
  const draws = (data ?? []) as Draw[];
  const hasScheduled = draws.some((d) => d.status === 'scheduled');
  return (
    <Card className="p-5">
      <h2 className="font-display text-base">Draws</h2>
      <ul className="mt-3 space-y-3">
        {draws.map((d) => (
          <li key={d.id} className="rounded-xl border border-line p-3 text-sm">
            <div className="flex items-center justify-between"><span className="font-semibold">#{d.draw_number}</span><StatusBadge status={d.status} /></div>
            <p className="text-xs text-muted">{dateTime(d.scheduled_at)}. {number(d.total_tickets)} tickets at close.</p>
            {d.winning_numbers?.length ? <BallRow numbers={d.winning_numbers} size="xs" className="mt-2" /> : null}
            <div className="mt-2"><DrawControls d={d} /></div>
          </li>
        ))}
        {!draws.length && <li className="text-sm text-muted">Publish the lottery with a future draw date to schedule its first draw.</li>}
      </ul>
      {!hasScheduled && (
        <ActionForm action={drawAction} className="mt-4 space-y-2">
          <input type="hidden" name="op" value="schedule" /><input type="hidden" name="lottery_id" value={lotteryId} />
          <label htmlFor="at" className="text-sm font-semibold">Schedule next draw (UTC)</label>
          <input id="at" name="at" type="datetime-local" required className={inputClass} />
          <Button size="sm">Schedule draw</Button>
        </ActionForm>
      )}
    </Card>
  );
}

export async function CompetitionPanel({ competitionId }: { competitionId: string }) {
  const { supabase } = await getViewer();
  if (!supabase) return null;
  const [{ data: c }, { data: bids }] = await Promise.all([
    supabase.from('competitions').select('*').eq('id', competitionId).single(),
    supabase.from('bids').select('id, amount, user_id, created_at').eq('competition_id', competitionId).order('amount').limit(500),
  ]);
  const comp = c as Competition;
  const list = (bids ?? []) as { id: string; amount: number; user_id: string; created_at: string }[];
  const counts = new Map<string, number>();
  list.forEach((b) => counts.set(Number(b.amount).toFixed(2), (counts.get(Number(b.amount).toFixed(2)) ?? 0) + 1));
  const ended = new Date(comp.closes_at) <= new Date();
  return (
    <Card className="p-5">
      <h2 className="font-display text-base">Participants and settlement</h2>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div><dt className="text-muted">Bids</dt><dd className="font-semibold">{list.length}</dd></div>
        <div><dt className="text-muted">Players</dt><dd className="font-semibold">{new Set(list.map((b) => b.user_id)).size}</dd></div>
        <div><dt className="text-muted">Unique</dt><dd className="font-semibold">{[...counts.values()].filter((n) => n === 1).length}</dd></div>
      </dl>
      {comp.status === 'settled' ? (
        <p className="mt-4 text-sm">Settled {dateTime(comp.settled_at)}. {comp.result_summary?.winner_public_name ? `Winner: ${comp.result_summary.winner_public_name}.` : 'No winner.'}</p>
      ) : ended && ['open', 'closed'].includes(comp.status) ? (
        <ActionForm action={settleCompetitionAction} confirm="Settle and publish the result? This cannot be undone." className="mt-4 space-y-2">
          <input type="hidden" name="competition_id" value={comp.id} />
          {comp.type === 'custom' && (
            <>
              <label htmlFor="wb" className="text-sm font-semibold">Winning entry (per published rules)</label>
              <select id="wb" name="winner_bid" className={inputClass} required={list.length > 0}>
                <option value="">Select</option>
                {list.map((b) => <option key={b.id} value={b.id}>{money(b.amount, comp.currency)} from player {b.user_id.slice(0, 8)}</option>)}
              </select>
            </>
          )}
          <Button size="sm">Settle and publish</Button>
        </ActionForm>
      ) : <p className="mt-4 text-sm text-muted">Settlement unlocks after the deadline ({dateTime(comp.closes_at)}).</p>}
      {list.length > 0 && (
        <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold">Bid distribution</summary>
          <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
            {[...counts.entries()].slice(0, 100).map(([amt, n]) => <li key={amt} className="flex justify-between"><span className="tabular">{amt}</span><span className={n === 1 ? 'font-semibold text-success' : 'text-muted'}>{n === 1 ? 'unique' : `${n} bids`}</span></li>)}
          </ul>
        </details>
      )}
    </Card>
  );
}
