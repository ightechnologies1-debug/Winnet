import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Winnet — Lotteries, Prizes & Rewards',
    short_name: 'Winnet',
    description: 'Play draws, enter prize challenges and get notified when new draws open and results are published.',
    start_url: '/?source=app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0B1020',
    theme_color: '#0E1A35',
    categories: ['entertainment', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Lotteries', url: '/lotteries', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Results', url: '/results', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'My tickets', url: '/dashboard/tickets', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
