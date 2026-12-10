import Image from 'next/image';
import { cn } from '@/lib/utils';

const optimizable = (src: string) => src.startsWith('/') || /\.supabase\.co\//.test(src);

export function PrizeImage({ src, alt, className, priority, sizes = '(max-width: 768px) 100vw, 33vw' }: { src: string | null | undefined; alt: string; className?: string; priority?: boolean; sizes?: string }) {
  const url = src || '/prizes/placeholder.svg';
  if (optimizable(url)) {
    return <Image src={url} alt={alt} fill sizes={sizes} priority={priority} className={cn('object-contain', className)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading={priority ? 'eager' : 'lazy'} className={cn('absolute inset-0 h-full w-full object-contain', className)} />;
}
