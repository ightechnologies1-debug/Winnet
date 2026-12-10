'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import type { Notification } from '@/lib/types';

/** Opt-in browser notifications for the newest unread message. */
export function BrowserNotify({ latest }: { latest: Notification | null }) {
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('default');
  useEffect(() => { setPerm(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission); }, []);
  useEffect(() => {
    if (perm !== 'granted' || !latest) return;
    const key = `winnet-notified-${latest.id}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch {}
    new Notification(latest.title, { body: latest.body ?? undefined, icon: '/icon.svg' });
  }, [perm, latest]);
  if (perm !== 'default') return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
      <span>Get browser alerts for results and wins.</span>
      <Button size="sm" variant="outline" onClick={async () => setPerm(await Notification.requestPermission())}>Turn on browser alerts</Button>
    </div>
  );
}
