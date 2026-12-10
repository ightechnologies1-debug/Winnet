import Image from 'next/image';
import { cn } from '@/lib/utils';

const optimizable = (src: string) =>
  src.startsWith('/') || /\.supabase\.co\//.test(src) || src.startsWith('https://images.unsplash.com/');

/** SVG illustrations sit inside padding; photos fill the frame edge to edge. */
const isIllustration = (src: string) => /\.svg($|\?)/i.test(src);

export function PrizeImage({ src, alt, className, priority, sizes = '(max-width: 768px) 100vw, 33vw' }: { src: string | null | undefined; alt: string; className?: string; priority?: boolean; sizes?: string }) {
  const url = src || '/prizes/placeholder.svg';
  const fit = isIllustration(url) ? 'object-contain' : 'object-cover';
  // Padding is only meant for illustrations; drop it for photos so they fill the card.
  const cls = isIllustration(url) ? className : className?.split(/\s+/).filter((c) => !/^p-\d+$/.test(c)).join(' ');
  if (optimizable(url)) {
    return <Image src={url} alt={alt} fill sizes={sizes} priority={priority} className={cn(fit, cls)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading={priority ? 'eager' : 'lazy'} className={cn('absolute inset-0 h-full w-full', fit, cls)} />;
}
