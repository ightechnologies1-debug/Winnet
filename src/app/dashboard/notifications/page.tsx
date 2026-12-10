import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { markAllReadAction } from '@/app/actions/account';
import { DashHeader } from '@/components/dashboard/DashHeader';
import { BrowserNotify } from '@/components/dashboard/BrowserNotify';
import { Button, Card, EmptyState } from '@/components/ui';
import { dateTime } from '@/lib/format';
import type { Notification } from '@/lib/types';

export default async function Notifications() {
  const { supabase, user } = await requireUser('/dashboard/notifications');
  const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
  const list = (data ?? []) as Notification[];
  return (
    <>
      <DashHeader title="Notifications" action={<form action={markAllReadAction}><Button variant="outline" size="sm">Mark all as read</Button></form>} />
      <BrowserNotify latest={list.find((n) => !n.is_read) ?? null} />
      {list.length ? (
        <Card className="divide-y divide-line">
          {list.map((n) => (
            <div key={n.id} className="flex gap-4 p-5">
              <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.is_read ? 'bg-line' : 'bg-gold'}`} aria-label={n.is_read ? 'Read' : 'Unread'} />
              <div className="min-w-0">
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="text-sm text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{dateTime(n.created_at)}{n.link && <> · <Link href={n.link} className="underline">Open</Link></>}</p>
              </div>
            </div>
          ))}
        </Card>
      ) : <EmptyState title="No notifications" />}
    </>
  );
}
