'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Ticket, Trophy, Gavel, Wallet, Percent, Crown, ReceiptText, Medal, FileCheck2, Bell, LifeBuoy, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

export const DASH_NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/tickets', label: 'My Tickets', icon: Ticket },
  { href: '/dashboard/competitions', label: 'My Competitions', icon: Trophy },
  { href: '/dashboard/bids', label: 'My Bids', icon: Gavel },
  { href: '/dashboard/wallet', label: 'My Wallet', icon: Wallet },
  { href: '/dashboard/cashback', label: 'Cashback', icon: Percent },
  { href: '/dashboard/rewards', label: 'Rewards', icon: Crown },
  { href: '/dashboard/transactions', label: 'My Transactions', icon: ReceiptText },
  { href: '/dashboard/winnings', label: 'My Winnings', icon: Medal },
  { href: '/dashboard/claims', label: 'Prize Claims', icon: FileCheck2 },
  { href: '/dashboard/notifications', label: 'Notifications', icon: Bell },
  { href: '/dashboard/support', label: 'Support', icon: LifeBuoy },
  { href: '/dashboard/settings', label: 'Account Settings', icon: Settings },
];

export function DashboardSidebar({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {DASH_NAV.map(({ href, label, icon: Icon }) => {
        const active = href === '/dashboard' ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined}
            className={cn('flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors', active ? 'bg-navy text-white dark:bg-gold dark:text-navy' : 'text-muted hover:bg-surface hover:text-ink')}>
            <Icon className="h-4 w-4" aria-hidden />
            <span>{label}</span>
            {href === '/dashboard/notifications' && unread > 0 && <span className="ml-auto rounded-full bg-gold px-1.5 text-[0.7rem] font-bold text-navy">{unread}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
