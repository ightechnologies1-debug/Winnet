'use client';
import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { verifyDraw, type VerifyInput } from '@/lib/engine/verify';
import { Button } from '@/components/ui';
import { BallRow } from '@/components/Ball';

/** Recomputes the draw in the visitor's own browser. */
export function Verifier({ input, published }: { input: VerifyInput; published: number[] }) {
  const [res, setRes] = useState<Awaited<ReturnType<typeof verifyDraw>> | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { setRes(await verifyDraw(input)); } finally { setBusy(false); } };
  const numbersMatch = res && input.mode === 'pick' ? res.numbers.join(',') === [...published].sort((a, b) => a - b).join(',') : null;
  return (
    <div className="space-y-4">
      <Button type="button" variant="ink" onClick={run} disabled={busy}>{busy ? 'Verifying' : 'Verify in my browser'}</Button>
      {res && (
        <div className="space-y-3 rounded-xl border border-line bg-surface p-4 text-sm" aria-live="polite">
          <p className="flex items-center gap-2">{res.commitOk ? <CheckCircle2 className="h-5 w-5 text-success" /> : <XCircle className="h-5 w-5 text-danger" />} SHA-256(seed) {res.commitOk ? 'matches' : 'does NOT match'} the published commitment.</p>
          {input.mode === 'pick' ? (
            <>
              <p className="flex items-center gap-2">{numbersMatch ? <CheckCircle2 className="h-5 w-5 text-success" /> : <XCircle className="h-5 w-5 text-danger" />} Recomputed numbers {numbersMatch ? 'match' : 'do NOT match'} the published result.</p>
              <BallRow numbers={res.numbers} size="sm" />
            </>
          ) : (
            <p>Winning ticket position(s) when tickets are ordered by number: <strong>{res.ticketPositions.join(', ') || 'none'}</strong> of {input.totalTickets}.</p>
          )}
        </div>
      )}
    </div>
  );
}
