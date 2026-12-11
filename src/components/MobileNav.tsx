'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { buttonClass } from '@/components/ui';

export function MobileNav({ items, signedIn, isStaff }: { items: { href: string; label: string }[]; signedIn: boolean; isStaff: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const path = usePathname();
  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // The header uses a blur effect, which traps fixed elements inside it, so the menu renders into <body>.
  const panel = (
    <AnimatePresence>
      {open && (
        <motion.div key="menu" className="fixed inset-0 z-[70] flex flex-col bg-bg" role="dialog" aria-modal="true" aria-label="Menu"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="dot-grid absolute inset-0 opacity-70" aria-hidden />
          <div className="container relative flex h-14 items-center justify-between">
            <span className="font-display text-sm text-muted">Menu</span>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card" aria-label="Close menu"><X className="h-5 w-5" /></button>
          </div>
          <nav className="container relative flex-1 overflow-y-auto pb-10" aria-label="Mobile">
            <motion.ul className="space-y-0.5" initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.05 } } }}>
              {items.map((it) => {
                const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
                return (
                  <motion.li key={it.href} variants={{ hidden: { opacity: 0, x: 24 }, show: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 380, damping: 30 } } }}>
                    <Link href={it.href} onClick={() => setOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2.5 font-display text-lg transition-colors ${active ? 'bg-gold-soft text-gold-deep' : 'hover:bg-surface'}`}>
                      {it.label}<span className="text-muted" aria-hidden>›</span>
                    </Link>
                  </motion.li>
                );
              })}
            </motion.ul>
            <motion.div className="mt-6 grid grid-cols-2 gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              {signedIn ? (
                <>
                  <Link href="/dashboard" onClick={() => setOpen(false)} className={buttonClass('gold', 'md')}>My dashboard</Link>
                  {isStaff && <Link href="/admin" onClick={() => setOpen(false)} className={buttonClass('outline', 'md')}>Admin</Link>}
                </>
              ) : (
                <>
                  <Link href="/register" onClick={() => setOpen(false)} className={buttonClass('gold', 'md')}>Register</Link>
                  <Link href="/login" onClick={() => setOpen(false)} className={buttonClass('outline', 'md')}>Login</Link>
                </>
              )}
            </motion.div>
          </nav>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="xl:hidden">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card sm:h-10 sm:w-10" aria-label="Open menu" aria-expanded={open}>
        <Menu className="h-5 w-5" />
      </button>
      {mounted && createPortal(panel, document.body)}
    </div>
  );
}
