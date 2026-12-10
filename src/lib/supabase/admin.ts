import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { env, serverEnv } from '@/lib/env';

/**
 * Service-role client. BYPASSES RLS. Use only on the server for:
 *  - confirming verified payments (confirm_payment)
 *  - webhooks and cron jobs
 * Never pass user-controlled table names or filters into it.
 */
export function createServiceClient() {
  const key = serverEnv().serviceRoleKey;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  return createClient(env.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
