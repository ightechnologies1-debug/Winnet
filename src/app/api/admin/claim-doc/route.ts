import { NextResponse, type NextRequest } from 'next/server';
import { getViewer } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

/** Short-lived signed link to a private ID document (staff only, RLS enforced by storage policy). */
export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get('path') ?? '';
  const { supabase, roles } = await getViewer();
  if (!supabase || !hasRole(roles, ['support_manager', 'finance_manager']) || !/^[0-9a-f-]{36}\/[\w.-]+$/i.test(path)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { data } = await supabase.storage.from('claims').createSignedUrl(path, 120);
  if (!data?.signedUrl) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
