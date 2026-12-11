'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShoppingBag, Trash2, X, Shuffle } from 'lucide-react';
import { useCart } from './CartProvider';
import { BallRow } from '@/components/Ball';
import { buttonClass } from '@/components/ui';
import { money } from '@/lib/format';

export function CartButton() {
  const { items, setOpen } = useCart();
  return (
    <button type="button" onClick={() => setOpen(true)} className="relative inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-line bg-card hover:border-gold" aria-label={`Open cart, ${items.length} tickets`}>
      <ShoppingBag className="h-[18px] w-[18px]" />
      {items.length > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[0.7rem] font-bold text-navy">{items.length}</span>}
    </button>
  );
}

export function CartDrawer() {
  const { items, open, setOpen, remove, clear, total, currency } = useCart();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-50 bg-navy/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.aside role="dialog" aria-modal="true" aria-label="Your tickets"
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="font-display text-lg">Your tickets <span className="text-muted">({items.length})</span></h2>
              <button onClick={() => setOpen(false)} className="rounded-full p-2 hover:bg-surface" aria-label="Close cart"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {items.length === 0 && <p className="py-12 text-center text-muted">No tickets yet. Pick your numbers on any lottery to add them here.</p>}
              {items.map((it) => (
                <div key={it.key} className="rounded-xl border border-line bg-card p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{it.title}</p>
                      <p className="text-sm text-muted">{money(it.price, it.currency)}</p>
                    </div>
                    <button onClick={() => remove(it.key)} className="rounded-full p-1.5 text-muted hover:bg-surface hover:text-danger" aria-label="Remove ticket"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-2">
                    {it.numbers ? <BallRow numbers={it.numbers} size="xs" /> : <span className="inline-flex items-center gap-1.5 text-sm text-gold-deep"><Shuffle className="h-4 w-4" /> Quick Pick at checkout</span>}
                  </div>
                </div>
              ))}
            </div>
            {items.length > 0 && (
              <div className="space-y-3 border-t border-line px-5 py-4">
                <div className="flex items-center justify-between font-semibold"><span>Total</span><span className="font-display text-xl tabular">{money(total, currency ?? 'USD')}</span></div>
                <Link href="/checkout" onClick={() => setOpen(false)} className={buttonClass('gold', 'lg', 'w-full')}>Go to checkout</Link>
                <button onClick={clear} className="w-full text-sm text-muted hover:text-ink">Empty cart</button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
