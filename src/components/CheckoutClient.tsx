'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import { Shuffle, Lock } from 'lucide-react';
import { useCart } from '@/components/cart/CartProvider';
import { checkoutAction } from '@/app/actions/checkout';
import { BallRow } from '@/components/Ball';
import { Button, Card, Notice, buttonClass } from '@/components/ui';
import { money } from '@/lib/format';

export function CheckoutClient({ providers, demoMode, cancelled }: { providers: { key: string; name: string; kind: string }[]; demoMode: boolean; cancelled: boolean }) {
  const { items, total, currency, remove, clear } = useCart();
  const router = useRouter();
  const [provider, setProvider] = useState(providers[0]?.key ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // One idempotency key per attempt; a double click or retry reuses it.
  const keyRef = useRef<string>(crypto.randomUUID());
  const groups = useMemo(() => {
    const m = new Map<string, typeof items>();
    items.forEach((i) => m.set(i.title, [...(m.get(i.title) ?? []), i]));
    return [...m.entries()];
  }, [items]);

  const pay = () => {
    setError(null);
    start(async () => {
      const res = await checkoutAction({
        items: items.map((i) => ({ lotteryId: i.lotteryId, numbers: i.numbers, quickPick: i.quickPick })),
        provider, idempotencyKey: keyRef.current,
      });
      if (!res.ok) { setError(res.error); keyRef.current = crypto.randomUUID(); return; }
      clear();
      if (res.redirect) { window.location.href = res.redirect; return; }
      router.push(`/checkout/complete?payment=${res.paymentId}`);
    });
  };

  if (!items.length) {
    return <Card className="p-8 text-center"><p className="font-display text-lg">Your cart is empty</p><p className="mt-2 text-muted">Pick numbers on any lottery to add tickets.</p><Link href="/lotteries" className={buttonClass('gold', 'md', 'mt-6')}>Browse lotteries</Link></Card>;
  }
  const multiCurrency = new Set(items.map((i) => i.currency)).size > 1;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-6">
        {cancelled && <Notice tone="warn">Payment was cancelled. Your tickets were not issued.</Notice>}
        {groups.map(([title, list]) => (
          <Card key={title} className="p-5">
            <h2 className="font-display text-base">{title}</h2>
            <ul className="mt-3 divide-y divide-line">
              {list.map((it) => (
                <li key={it.key} className="flex items-center gap-3 py-2.5">
                  {it.numbers ? <BallRow numbers={it.numbers} size="xs" /> : <span className="inline-flex items-center gap-1.5 text-sm text-gold-deep"><Shuffle className="h-4 w-4" /> Server Quick Pick</span>}
                  <span className="ml-auto text-sm tabular">{money(it.price, it.currency)}</span>
                  <button onClick={() => remove(it.key)} className="text-xs text-muted hover:text-danger">Remove</button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      <Card className="h-fit p-6 lg:sticky lg:top-24">
        <h2 className="font-display text-lg">Payment</h2>
        {demoMode && <Notice tone="warn" className="mt-4">Demo mode: this checkout is simulated. No money is taken and tickets are labelled as demo.</Notice>}
        <fieldset className="mt-5 space-y-2">
          <legend className="mb-2 text-sm font-semibold">Payment method</legend>
          {providers.map((p) => (
            <label key={p.key} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${provider === p.key ? 'border-gold bg-gold-soft' : 'border-line'}`}>
              <input type="radio" name="provider" value={p.key} checked={provider === p.key} onChange={() => setProvider(p.key)} className="accent-[rgb(var(--gold))]" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{p.name}</span>
                <span className="block text-xs text-muted">{p.kind === 'demo' ? 'Simulated, no money taken' : p.kind === 'bank' || p.kind === 'mobile_money' ? 'Transfer, then upload your receipt. Tickets issued after we confirm.' : 'Instant confirmation'}</span>
              </span>
            </label>
          ))}
          {!providers.length && <Notice tone="error">No payment method is available right now.</Notice>}
        </fieldset>
        <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
          <span className="font-semibold">{items.length} ticket{items.length === 1 ? '' : 's'}</span>
          <span className="font-display text-2xl tabular">{money(total, currency ?? 'ETB')}</span>
        </div>
        <p className="mt-1 text-xs text-muted">Final price and numbers are confirmed by our server.</p>
        {multiCurrency && <Notice tone="error" className="mt-4">Please check out one currency at a time.</Notice>}
        {error && <Notice tone="error" className="mt-4">{error}</Notice>}
        <Button size="lg" className="mt-5 w-full" onClick={pay} disabled={pending || !provider || multiCurrency}>
          <Lock className="h-4 w-4" /> {pending ? 'Processing' : demoMode && provider === 'demo' ? 'Complete demo purchase' : `Pay ${money(total, currency ?? 'ETB')}`}
        </Button>
        <p className="mt-4 text-xs text-muted">By purchasing you confirm you are of legal age and accept the <Link href="/terms" className="underline">Terms</Link>. Play responsibly.</p>
      </Card>
    </div>
  );
}
