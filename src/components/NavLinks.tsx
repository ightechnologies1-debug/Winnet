'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function NavLinks({ items, className }: { items: { href: string; label: string; wide?: boolean }[]; className?: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className={cn('items-center gap-0.5', className)}>
      {items.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} aria-current={active ? 'page' : undefined}
            className={cn('relative whitespace-nowrap rounded-full px-2 py-2 text-[0.82rem] font-medium transition-colors 2xl:px-3 2xl:text-sm', it.wide && 'hidden 2xl:inline-block',
              active ? 'text-ink after:absolute after:inset-x-3 after:-bottom-[13px] after:h-[2px] after:bg-gold' : 'text-muted hover:text-ink')}>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
