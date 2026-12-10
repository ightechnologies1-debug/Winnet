import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AREA_ROLES, ROLE_LABELS, hasRole, type AdminArea } from '@/lib/rbac';
import { RESOURCES } from '@/lib/admin/resources';
import { AdminSidebar, type AdminNavItem } from '@/components/admin/AdminSidebar';
import { ThemeToggle } from '@/components/Theme';
import { getSettings } from '@/lib/data';

export const metadata: Metadata = { title: { default: 'Admin', template: '%s | Winnet Admin' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const CORE: { href: string; label: string; group: string; area: AdminArea }[] = [
  { href: '/admin', label: 'Dashboard', group: 'Overview', area: 'dashboard' },
  { href: '/admin/draws', label: 'Draw management', group: 'Play', area: 'draws' },
  { href: '/admin/winners', label: 'Winners', group: 'Play', area: 'winners' },
  { href: '/admin/claims', label: 'Prize claims', group: 'Play', area: 'claims' },
  { href: '/admin/payments', label: 'Payments & withdrawals', group: 'Money', area: 'payments' },
  { href: '/admin/cashback', label: 'Cashback records', group: 'Money', area: 'cashback' },
  { href: '/admin/users', label: 'Users', group: 'People', area: 'users' },
  { href: '/admin/support', label: 'Support tickets', group: 'People', area: 'support' },
  { href: '/admin/settings', label: 'Platform settings', group: 'System', area: 'settings' },
  { href: '/admin/audit', label: 'Audit log', group: 'System', area: 'audit' },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { roles, profile, user } = await requireUser('/admin');
  if (!roles.length) notFound();
  const settings = await getSettings();
  const items: AdminNavItem[] = [
    ...CORE.filter((c) => hasRole(roles, AREA_ROLES[c.area])).map(({ href, label, group }) => ({ href, label, group })),
    ...RESOURCES.filter((r) => hasRole(roles, r.roles)).map((r) => ({ href: `/admin/${r.key}`, label: r.label, group: r.group })),
  ];
  const order = ['Overview', 'Play', 'Money', 'Engagement', 'Content', 'People', 'System'];
  items.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));

  return (
    <div className="min-h-screen bg-surface">
      <div className="lg:grid lg:grid-cols-[250px_1fr]">
        <aside className="bg-navy text-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
          <div className="flex items-center justify-between px-5 py-5">
            <Link href="/admin" className="font-display text-lg">winnet <span className="text-gold">admin</span></Link>
            <Link href="/" className="text-xs text-white/60 hover:text-white">View site</Link>
          </div>
          <details className="px-3 pb-4 lg:hidden"><summary className="cursor-pointer px-2 py-2 text-sm">Menu</summary><AdminSidebar items={items} /></details>
          <div className="hidden px-3 pb-8 lg:block"><AdminSidebar items={items} /></div>
        </aside>
        <div className="min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg px-6 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {settings.demo_mode && <span className="rounded-full border border-dashed border-gold px-2.5 py-0.5 text-xs font-semibold text-gold-deep">Demo mode</span>}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${settings.real_money_enabled ? 'bg-success/15 text-success' : 'bg-surface text-muted'}`}>Real money {settings.real_money_enabled ? 'ON' : 'OFF'}</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden text-muted sm:inline">{profile?.full_name ?? user.email}: {roles.map((r) => ROLE_LABELS[r]).join(', ')}</span>
              <ThemeToggle />
            </div>
          </header>
          <main id="main" className="space-y-6 p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
