import { NextResponse, type NextRequest } from 'next/server';
import crypto from 'node:crypto';
import { createServiceClient } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { sendEmail } from '@/lib/notify/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Scheduled maintenance (Vercel Cron every 15 min, or any scheduler sending
 * "Authorization: Bearer CRON_SECRET"):
 *  1. close sales on draws whose scheduled time has passed (results stay manual + audited)
 *  2. move cashback past its holding period to "available"
 *  3. deliver queued notification emails
 */
export async function GET(req: NextRequest) {
  const secret = serverEnv().cronSecret;
  const auth = req.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  if (!secret || auth.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(expected))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const admin = createServiceClient();
  const report: Record<string, unknown> = {};

  const { data: due } = await admin.from('draws').select('id').eq('status', 'scheduled').lte('scheduled_at', new Date().toISOString()).limit(50);
  let closed = 0;
  for (const d of due ?? []) {
    const { error } = await admin.rpc('close_draw', { p_draw: d.id });
    if (!error) closed++;
  }
  report.draws_closed = closed;

  const { data: cb } = await admin.rpc('process_due_cashback');
  report.cashback_available = cb;

  const { data: queued } = await admin.from('notifications')
    .select('id, title, body, link, user:profiles(email, notification_prefs)')
    .is('emailed_at', null).contains('channels', ['email']).order('created_at').limit(100);
  let sent = 0;
  for (const n of (queued ?? []) as unknown as { id: string; title: string; body: string | null; link: string | null; user: { email: string | null; notification_prefs: { email?: boolean } } | null }[]) {
    const wants = n.user?.notification_prefs?.email !== false;
    if (wants && n.user?.email) { if (await sendEmail(n.user.email, n.title, n.body ?? '', n.link)) sent++; }
    await admin.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', n.id);
  }
  report.emails_sent = sent;
  return NextResponse.json({ ok: true, ...report });
}
