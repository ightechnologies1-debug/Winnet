'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Continue with Google (Supabase OAuth). New Google accounts add their date of birth in Settings before playing. */
export function GoogleButton({ next = '/dashboard', label = 'Continue with Google' }: { next?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`, queryParams: { prompt: 'select_account' } },
    });
    if (error) { setBusy(false); setError('Google sign-in is not available right now. Use email instead, or try again later.'); }
  }
  return (
    <div>
      <button type="button" onClick={go} disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line bg-card font-semibold text-ink transition hover:-translate-y-0.5 hover:border-ink/30 hover:shadow-lift disabled:opacity-60 motion-reduce:hover:translate-y-0">
        <GoogleLogo />{busy ? 'Opening Google…' : label}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="my-5 flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
    </div>
  );
}
