'use client';
import { useMemo, useState, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shuffle, Plus, X, RotateCcw, ShoppingBag, Search } from 'lucide-react';
import { useCart } from '@/components/cart/CartProvider';
import { Ball, BallRow } from '@/components/Ball';
import { Button, inputClass, Notice } from '@/components/ui';
import { quickPickAction, takenNumbersAction } from '@/app/actions/play';
import { toggleNumber, validateSelection } from '@/lib/engine/lottery';
import { money } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Props {
  lottery: { id: string; slug: string; title: string; mode: 'pick' | 'raffle'; number_min: number; number_max: number; pick_count: number; ticket_price: number; currency: string; image_url: string | null; max_tickets_per_user: number | null };
  taken: number[];
  open: boolean;
  closedReason?: string;
}

const PAGE = 100;

export function NumberPicker({ lottery, taken: initialTaken, open, closedReason }: Props) {
  const cfg = lottery;
  const { add } = useCart();
  const [taken, setTaken] = useState(() => new Set(initialTaken));
  const [current, setCurrent] = useState<number[]>([]);
  const [lines, setLines] = useState<{ numbers: number[]; qp: boolean }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [page, setPage] = useState(0);
  const [jump, setJump] = useState('');

  const total = cfg.number_max - cfg.number_min + 1;
  const pages = Math.ceil(total / PAGE);
  const visible = useMemo(() => {
    const from = cfg.mode === 'raffle' && total > PAGE ? cfg.number_min + page * PAGE : cfg.number_min;
    const to = cfg.mode === 'raffle' && total > PAGE ? Math.min(from + PAGE - 1, cfg.number_max) : cfg.number_max;
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  }, [cfg.mode, cfg.number_min, cfg.number_max, page, total]);

  const inLines = useMemo(() => new Set(cfg.mode === 'raffle' ? lines.map((l) => l.numbers[0]) : []), [lines, cfg.mode]);
  const blocked = useMemo(() => new Set([...taken, ...inLines]), [taken, inLines]);
  const complete = current.length === cfg.pick_count;
  const maxLines = Math.min(cfg.max_tickets_per_user ?? 20, 20);

  const pickNumber = (n: number) => {
    setError(null);
    setCurrent((c) => toggleNumber(cfg, c, n, blocked));
  };

  const addLine = (numbers = current, qp = false) => {
    const v = validateSelection(cfg, numbers, blocked);
    if (!v.ok) return setError(v.error);
    if (lines.length >= maxLines) return setError(`You can add up to ${maxLines} lines at a time.`);
    setLines((l) => [...l, { numbers: v.numbers, qp }]);
    setCurrent([]);
  };

  const quickPick = (count: number, toLines: boolean) => {
    setError(null);
    start(async () => {
      const res = await quickPickAction(cfg.id, count);
      if (!res.ok) return setError(res.error);
      if (!toLines) {
        setCurrent(res.combos[0]);
        if (cfg.mode === 'raffle' && total > PAGE) setPage(Math.floor((res.combos[0][0] - cfg.number_min) / PAGE));
        return;
      }
      const room = maxLines - lines.length;
      const fresh = res.combos.filter((c) => !(cfg.mode === 'raffle' && blocked.has(c[0]))).slice(0, room);
      setLines((l) => [...l, ...fresh.map((numbers) => ({ numbers, qp: true }))]);
    });
  };

  const addToCart = () => {
    const all = [...lines];
    if (complete) all.push({ numbers: current, qp: false });
    if (!all.length) return setError(`Choose ${cfg.pick_count} number${cfg.pick_count > 1 ? 's' : ''} or use Quick Pick.`);
    add(all.map((l) => ({ lotteryId: cfg.id, slug: cfg.slug, title: cfg.title, price: Number(cfg.ticket_price), currency: cfg.currency, numbers: l.numbers, quickPick: l.qp, imageUrl: cfg.image_url })));
    setLines([]);
    setCurrent([]);
    // refresh availability for raffle draws
    if (cfg.mode === 'raffle') takenNumbersAction(cfg.id).then((t) => setTaken(new Set(t)));
  };

  if (!open) return <Notice tone="info">{closedReason ?? 'Ticket sales for this draw are closed.'}</Notice>;

  const lineCount = lines.length + (complete ? 1 : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {cfg.mode === 'pick'
            ? <>Choose <strong className="text-ink">{cfg.pick_count}</strong> numbers from {cfg.number_min} to {cfg.number_max}</>
            : <>Choose your ticket number. Greyed numbers are already taken.</>}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="ink" size="sm" onClick={() => quickPick(1, false)} disabled={pending}>
            <Shuffle className="h-4 w-4" /> Quick Pick
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => quickPick(5, true)} disabled={pending || lines.length >= maxLines}>
            Quick Pick ×5
          </Button>
        </div>
      </div>

      {/* Current selection tray */}
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4">
        <div className="dot-grid-fine absolute inset-0" aria-hidden />
        <div className="relative flex min-h-[3rem] flex-wrap items-center gap-2" aria-live="polite">
          {Array.from({ length: cfg.pick_count }).map((_, i) => {
            const n = current[i];
            return n !== undefined
              ? <button key={`s${n}`} type="button" onClick={() => pickNumber(n)} aria-label={`Remove ${n}`}><Ball n={n} size="md" /></button>
              : <span key={`e${i}`} className="h-11 w-11 rounded-full border-2 border-dashed border-line" aria-hidden />;
          })}
          <div className="ml-auto flex gap-2">
            {current.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setCurrent([])}><RotateCcw className="h-4 w-4" /> Clear</Button>}
            <Button type="button" variant="outline" size="sm" onClick={() => addLine()} disabled={!complete}><Plus className="h-4 w-4" /> Add line</Button>
          </div>
        </div>
      </div>

      {/* Raffle paging */}
      {cfg.mode === 'raffle' && total > PAGE && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="range">Number range</label>
          <select id="range" className={cn(inputClass, 'w-auto')} value={page} onChange={(e) => setPage(Number(e.target.value))}>
            {Array.from({ length: pages }).map((_, i) => (
              <option key={i} value={i}>{cfg.number_min + i * PAGE}–{Math.min(cfg.number_min + (i + 1) * PAGE - 1, cfg.number_max)}</option>
            ))}
          </select>
          <form className="flex items-center gap-2" onSubmit={(e) => {
            e.preventDefault();
            const n = Number(jump);
            if (!Number.isInteger(n) || n < cfg.number_min || n > cfg.number_max) return setError(`Enter a number from ${cfg.number_min} to ${cfg.number_max}.`);
            setPage(Math.floor((n - cfg.number_min) / PAGE));
            pickNumber(n);
            if (blocked.has(n)) setError(`Number ${n} is already taken.`);
          }}>
            <label className="sr-only" htmlFor="jump">Find a number</label>
            <input id="jump" inputMode="numeric" className={cn(inputClass, 'w-32')} placeholder="Find number" value={jump} onChange={(e) => setJump(e.target.value.replace(/\D/g, ''))} />
            <Button type="submit" variant="outline" size="sm" aria-label="Find number"><Search className="h-4 w-4" /></Button>
          </form>
        </div>
      )}

      {/* Number grid */}
      <div role="group" aria-label="Number grid" className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
        {visible.map((n) => {
          const isSel = current.includes(n);
          const isTaken = taken.has(n);
          const inCart = inLines.has(n);
          const full = !isSel && complete && cfg.pick_count > 1;
          return (
            <button key={n} type="button" onClick={() => pickNumber(n)} disabled={isTaken || inCart}
              aria-pressed={isSel} aria-label={`${n}${isTaken ? ' (taken)' : ''}`}
              className={cn('aspect-square rounded-full text-sm font-semibold tabular transition',
                isSel ? 'bg-gold text-navy shadow-ball scale-105'
                  : isTaken ? 'cursor-not-allowed bg-surface text-muted/40 line-through'
                  : inCart ? 'cursor-not-allowed border border-gold/50 text-gold-deep'
                  : full ? 'border border-line text-muted hover:border-gold'
                  : 'border border-line bg-card text-ink hover:border-gold hover:text-gold-deep')}>
              {n}
            </button>
          );
        })}
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {/* Lines */}
      <AnimatePresence initial={false}>
        {lines.map((l, i) => (
          <motion.div key={`${l.numbers.join('-')}-${i}`} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-3 rounded-xl border border-line bg-card px-3 py-2">
            <span className="w-14 text-xs text-muted">Line {i + 1}</span>
            <BallRow numbers={l.numbers} size="xs" tone={l.qp ? 'navy' : 'gold'} />
            {l.qp && <span className="text-xs text-muted">Quick Pick</span>}
            <button type="button" className="ml-auto rounded-full p-1.5 text-muted hover:bg-surface hover:text-danger" onClick={() => setLines((x) => x.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p className="text-sm text-muted">
          {lineCount} ticket{lineCount === 1 ? '' : 's'} for <span className="font-semibold text-ink">{money(lineCount * Number(cfg.ticket_price), cfg.currency)}</span>
        </p>
        <Button type="button" size="lg" onClick={addToCart} disabled={lineCount === 0}>
          <ShoppingBag className="h-5 w-5" /> Add to cart
        </Button>
      </div>
    </div>
  );
}
