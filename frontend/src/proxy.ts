import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { buildCsp } from '@/lib/csp';
import { loginUrl } from '@/lib/next-path';
import { LOGIN_ROUTE, SESSION_COOKIES } from '@/lib/session';

export function proxy(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === LOGIN_ROUTE;
  if (!isLogin && !SESSION_COOKIES.some((name) => request.cookies.has(name))) {
    const target = request.nextUrl.clone();
    target.searchParams.delete('_rsc');
    return NextResponse.redirect(new URL(loginUrl(target.pathname + target.search), request.url));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development');
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api/|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
