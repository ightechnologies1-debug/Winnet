'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface CartItem {
  key: string;
  lotteryId: string;
  slug: string;
  title: string;
  price: number;
  currency: string;
  numbers: number[] | null;   // null = server Quick Pick at checkout
  quickPick: boolean;
  imageUrl?: string | null;
}

interface CartCtx {
  items: CartItem[];
  add: (items: Omit<CartItem, 'key'>[]) => void;
  remove: (key: string) => void;
  clear: () => void;
  total: number;
  currency: string | null;
  open: boolean;
  setOpen: (v: boolean) => void;
}

const Ctx = createContext<CartCtx | null>(null);
const KEY = 'winnet-cart-v1';

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setItems(JSON.parse(raw)); } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
  }, [items]);

  const add = useCallback((incoming: Omit<CartItem, 'key'>[]) => {
    setItems((prev) => {
      const next = [...prev];
      for (const it of incoming) {
        if (next.length >= 100) break;
        const sig = it.numbers ? `${it.lotteryId}:${it.numbers.join('-')}` : null;
        if (sig && next.some((x) => x.numbers && `${x.lotteryId}:${x.numbers.join('-')}` === sig)) continue;
        next.push({ ...it, key: `${it.lotteryId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` });
      }
      return next;
    });
    setOpen(true);
  }, []);
  const remove = useCallback((key: string) => setItems((p) => p.filter((x) => x.key !== key)), []);
  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => ({
    items, add, remove, clear, open, setOpen,
    total: Math.round(items.reduce((s, x) => s + x.price, 0) * 100) / 100,
    currency: items[0]?.currency ?? null,
  }), [items, add, remove, clear, open]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCart must be used inside CartProvider');
  return c;
}
