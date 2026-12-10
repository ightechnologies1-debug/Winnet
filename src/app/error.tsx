'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main id="main" className="container flex min-h-[60vh] flex-col items-start justify-center py-20">
      <h1 className="font-display text-display-md">This page failed to load</h1>
      <p className="mt-3 text-muted">Try again. If it keeps happening, contact support{error.digest ? ` and quote reference ${error.digest}` : ''}.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
