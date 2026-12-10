'use client';
import { useEffect, useRef, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

/**
 * Animates up to the REAL jackpot value supplied by the server.
 * It never invents growth: the final number is exactly `value`.
 */
export function JackpotCounter({ value, currency = 'USD', className }: { value: number; currency?: string; className?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? value : value * 0.82);
  const started = useRef(false);
  useEffect(() => {
    if (reduce) { setShown(value); return; }
    const from = started.current ? shown : value * 0.82;
    started.current = true;
    const controls = animate(from, value, { duration: 1.8, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setShown(v) });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);
  const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 });
  return <span className={className} aria-label={fmt.format(value)}><span aria-hidden className="tabular">{fmt.format(Math.round(shown))}</span></span>;
}
