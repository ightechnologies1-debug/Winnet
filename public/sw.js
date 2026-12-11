/* Winnet service worker: installable app + push notifications. */
const VERSION = 'winnet-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll([OFFLINE_URL, '/icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Network first; show a small offline page only when a page can't load.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate') return;
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
});

// Pushes carry no data. We fetch the latest public broadcast and show it.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let b = null;
    try {
      const res = await fetch('/api/push/latest', { cache: 'no-store' });
      if (res.ok) b = await res.json();
    } catch (_) { /* fall back below */ }
    const title = (b && b.title) || 'Winnet';
    await self.registration.showNotification(title, {
      body: (b && b.body) || 'Something new is waiting for you.',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: (b && b.id) || 'winnet',
      data: { url: (b && b.url) || '/' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.navigate(url).catch(() => {}); return w.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
