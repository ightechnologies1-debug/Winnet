import { NextResponse, type NextRequest } from 'next/server';
import crypto from 'node:crypto';
import { createClient as createSupabase } from '@supabase/supabase-js';
import { env } from '@/lib/env';
import { sendEmptyPush, vapidHeader } from '@/lib/push/webpush';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called by the database (pg_net) whenever a broadcast is created. Protected by a shared secret. */
export async function POST(req: NextRequest) {
  const secret = process.env.PUSH_DISPATCH_SECRET ?? '';
  const given = req.headers.get('x-push-secret') ?? '';
  if (secret.length < 32 || given.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
  const priv = process.env.VAPID_PRIVATE_KEY ?? '';
  if (!pub || !priv) return NextResponse.json({ error: 'push not configured' }, { status: 503 });

  const db = createSupabase(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('push_pending', { p_secret: secret });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const { broadcasts, endpoints } = data as { broadcasts: { id: string }[]; endpoints: string[] };
  if (!broadcasts.length) return NextResponse.json({ sent: 0 });

  const subject = process.env.VAPID_SUBJECT ?? 'mailto:support@winnet.com';
  const dead: string[] = [];
  const ok: string[] = [];
  // One push per subscriber; the service worker shows the newest broadcast.
  for (let i = 0; i < endpoints.length; i += 25) {
    await Promise.all(endpoints.slice(i, i + 25).map(async (ep) => {
      let status = 0;
      try { status = await sendEmptyPush(ep, vapidHeader(ep, pub, priv, subject)); } catch { status = 0; }
      if (status === 404 || status === 410) dead.push(ep);
      else if (status >= 200 && status < 300) ok.push(ep);
    }));
  }
  await db.rpc('push_mark_sent', { p_secret: secret, p_ids: broadcasts.map((b) => b.id), p_count: ok.length, p_dead: dead, p_ok: ok });
  return NextResponse.json({ sent: ok.length, removed: dead.length, broadcasts: broadcasts.length });
}
