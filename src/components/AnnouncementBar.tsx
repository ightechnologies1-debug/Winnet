import Link from 'next/link';
import { getAnnouncements, getSettings } from '@/lib/data';

export async function AnnouncementBar() {
  const [items, s] = await Promise.all([getAnnouncements(), getSettings()]);
  const first = items[0];
  if (!first && !s.demo_mode) return null;
  const text = first ? first.title + (first.body ? `: ${first.body}` : '') : 'Demo mode: purchases, tickets and results are simulated and have no monetary value.';
  const tone = (first?.level ?? 'warning') === 'warning' ? 'bg-navy text-white' : 'bg-gold text-navy';
  return (
    <div className={`${tone} text-center text-[0.8rem] font-medium`}>
      <div className="container py-2">
        {first?.href ? <Link href={first.href} className="underline-offset-4 hover:underline">{text}</Link> : text}
      </div>
    </div>
  );
}
