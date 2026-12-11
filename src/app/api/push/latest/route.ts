import { NextResponse } from 'next/server';
import { createClient as createSupabase } from '@supabase/supabase-js';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

/** Public: the newest broadcast, read by the service worker when a push arrives. */
export async function GET() {
  const db = createSupabase(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
  const { data } = await db.from('broadcasts').select('id, title, body, url').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return NextResponse.json(data ?? { id: 'winnet', title: 'Winnet', body: 'Something new is waiting for you.', url: '/' }, { headers: { 'Cache-Control': 'no-store' } });
}
