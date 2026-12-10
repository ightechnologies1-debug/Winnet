// Turns Postgres / Supabase errors into messages safe to show to users.
type PgError = { message?: string; code?: string; details?: string } | null | undefined;

export function friendlyError(err: PgError | unknown, fallback = 'Something went wrong. Please try again.'): string {
  const e = err as PgError;
  if (!e) return fallback;
  // P0001 = business rule raised by our SQL functions: message is written for users.
  if (e.code === 'P0001' && e.message) return e.message;
  if (e.code === '28000') return 'Please sign in to continue.';
  if (e.code === '42501') return 'You do not have permission to do that.';
  if (e.code === '23505') return 'That already exists.';
  if (e.code === '23514') return 'Some values are not allowed. Check the form and try again.';
  if (e.code === 'P0002') return 'Not found.';
  if (process.env.NODE_ENV !== 'production' && e.message) return e.message;
  return fallback;
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };
