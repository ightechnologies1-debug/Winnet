'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { buttonClass } from '@/components/ui';

export function MobileNav({ items, signedIn, isStaff }: { items: { href: string; label: string }[]; signedIn: boolean; isStaff: boolean }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; }, [open]);
  return (
    <div className="xl:hidden">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-line bg-card" aria-label="Open menu" aria-expanded={open}>
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="dot-grid absolute inset-0 opacity-70" aria-hidden />
          <div className="container relative flex h-16 items-center justify-end">
            <button type="button" onClick={() => setOpen(false)} className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-line bg-card" aria-label="Close menu"><X className="h-5 w-5" /></button>
          </div>
          <nav className="container relative flex-1 overflow-y-auto pb-10" aria-label="Mobile">
            <ul className="space-y-1">
              {items.map((it) => (
                <li key={it.href}><Link href={it.href} className="block rounded-xl px-2 py-3 font-display text-2xl hover:text-gold-deep">{it.label}</Link></li>
              ))}
            </ul>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {signedIn ? (
                <>
                  <Link href="/dashboard" className={buttonClass('gold', 'lg')}>My dashboard</Link>
                  {isStaff && <Link href="/admin" className={buttonClass('outline', 'lg')}>Admin</Link>}
                </>
              ) : (
                <>
                  <Link href="/register" className={buttonClass('gold', 'lg')}>Register</Link>
                  <Link href="/login" className={buttonClass('outline', 'lg')}>Login</Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
