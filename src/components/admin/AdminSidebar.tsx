'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export interface AdminNavItem { href: string; label: string; group: string }

export function AdminSidebar({ items }: { items: AdminNavItem[] }) {
  const path = usePathname();
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <nav aria-label="Admin" className="space-y-6">
      {groups.map((g) => (
        <div key={g}>
          <p className="px-3 text-xs font-semibold text-white/40">{g}</p>
          <ul className="mt-2 space-y-0.5">
            {items.filter((i) => i.group === g).map((i) => {
              const active = i.href === '/admin' ? path === '/admin' : path === i.href || path.startsWith(i.href + '/');
              return (
                <li key={i.href}>
                  <Link href={i.href} aria-current={active ? 'page' : undefined}
                    className={cn('block rounded-lg px-3 py-2 text-sm', active ? 'bg-gold font-semibold text-navy' : 'text-white/75 hover:bg-white/5 hover:text-white')}>{i.label}</Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
