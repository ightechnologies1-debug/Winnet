'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { signOutAction } from '@/app/actions/auth';

export function UserMenu({ name, isStaff }: { name: string; isStaff: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  const initials = name.split(/[\s@]/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return (
    <div ref={ref} className="relative hidden sm:block">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
        className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card pl-1 pr-3 hover:border-gold">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{initials}</span>
        <span className="max-w-[9rem] truncate text-sm font-semibold">{name}</span>
        <ChevronDown className="h-4 w-4 text-muted" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-line bg-card py-1 shadow-lift">
          {[['/dashboard', 'Dashboard'], ['/dashboard/tickets', 'My tickets'], ['/dashboard/wallet', 'Wallet'], ['/dashboard/settings', 'Account settings']].map(([h, l]) => (
            <Link key={h} role="menuitem" href={h} className="block px-4 py-2.5 text-sm hover:bg-surface">{l}</Link>
          ))}
          {isStaff && <Link role="menuitem" href="/admin" className="block px-4 py-2.5 text-sm font-semibold text-gold-deep hover:bg-surface">Admin panel</Link>}
          <form action={signOutAction} className="border-t border-line">
            <button role="menuitem" className="w-full px-4 py-2.5 text-left text-sm hover:bg-surface">Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
