import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { DashboardSidebar } from '@/components/dashboard/Sidebar';
import { requireUser } from '@/lib/auth';
import { Notice } from '@/components/ui';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, profile } = await requireUser('/dashboard');
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('is_read', false);
  return (
    <>
      <AnnouncementBar />
      <Header />
      <div className="relative">
        <div className="dot-grid-fine pointer-events-none absolute inset-x-0 top-0 h-48 opacity-70 [mask-image:linear-gradient(#000,transparent)]" aria-hidden />
        <div className="container relative grid gap-8 py-8 lg:grid-cols-[230px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start"><DashboardSidebar unread={count ?? 0} /></aside>
          <main id="main" className="min-w-0 space-y-6">
            {profile?.is_suspended && <Notice tone="error">Your account is suspended. Contact support to resolve this.</Notice>}
            {!profile?.date_of_birth && <Notice tone="warn">Add your date of birth in Account Settings to verify your age before playing.</Notice>}
            {children}
          </main>
        </div>
      </div>
      <CartDrawer />
    </>
  );
}
