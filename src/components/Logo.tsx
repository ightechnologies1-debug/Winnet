import Link from 'next/link';

export function Logo({ name = 'WINNET' }: { name?: string }) {
  return (
    <Link href="/" className="group inline-flex items-center gap-2.5" aria-label={`${name} home`}>
      <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-full bg-gold shadow-ball sm:h-9 sm:w-9">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden><path d="M4 7 L7.5 17 L12 9.5 L16.5 17 L20 7" fill="none" stroke="#0E1A35" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <span className="font-display text-base sm:text-[1.15rem] font-semibold tracking-[-0.02em]">{name.toLowerCase()}</span>
    </Link>
  );
}
