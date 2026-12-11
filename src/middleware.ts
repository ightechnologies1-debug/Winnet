import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

const PROTECTED = ['/dashboard', '/admin', '/checkout'];

export async function middleware(request: NextRequest) {
  const { response, user } = await updateSession(request);
  const { pathname } = request.nextUrl;

  if (!user && PROTECTED.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  // Expose the visitor's country (from the edge) to server actions for geo checks.
  const country = request.headers.get('x-vercel-ip-country') ?? request.headers.get('cf-ipcountry');
  if (country) response.headers.set('x-winnet-country', country);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|prizes/|icons/|sw.js|offline.html|manifest.webmanifest|apple-icon.png|robots.txt|sitemap.xml|api/payments/webhook|api/push/).*)'],
};
