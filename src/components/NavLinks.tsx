'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function NavLinks({ items, className }: { items: { href: string; label: string }[]; className?: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className={cn('items-center gap-0.5', className)}>
      {items.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? 'page' : undefined}
            className={cn('relative rounded-full px-3 py-2 text-sm font-medium transition-colors',
              active ? 'text-ink after:absolute after:inset-x-3 after:-bottom-[13px] after:h-[2px] after:bg-gold' : 'text-muted hover:text-ink')}>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
