import Link from 'next/link';
import { Ball } from '@/components/Ball';
import { buttonClass } from '@/components/ui';

export default function NotFound() {
  return (
    <main id="main" className="relative flex min-h-screen items-center justify-center overflow-hidden">
      <div className="dot-grid absolute inset-0" aria-hidden />
      <div className="relative px-6 text-center">
        <div className="flex justify-center gap-3"><Ball n={4} size="xl" /><Ball n={0} size="xl" tone="navy" /><Ball n={4} size="xl" /></div>
        <h1 className="mt-8 font-display text-display-md">This page did not come up</h1>
        <p className="mt-3 text-muted">The link may be old, or the draw may have ended.</p>
        <Link href="/" className={buttonClass('gold', 'lg', 'mt-8')}>Back to home</Link>
      </div>
    </main>
  );
}
