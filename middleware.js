import { NextResponse } from 'next/server';
import { cashierApiAllowed } from '@/lib/cashierApi';
import { POS_BILLS_SCREEN, isCashierRole, roleScreenDenial } from '@/lib/roles';

/* Gates /admin/* behind a valid session cookie and bounces signed-in users
   away from /login. Verifies the same HMAC that lib/auth.js signs, using Web
   Crypto because middleware runs on the edge runtime (no node:crypto). */

const COOKIE = 'orbit_session';
const SECRET = process.env.AUTH_SECRET || 'orbit-dev-secret-change-me';

const toHex = (buf) =>
  Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

async function readValidSession(token) {
  if (!token || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  if (toHex(sig) !== mac) return null;
  try {
    const json = JSON.parse(
      atob(body.replace(/-/g, '+').replace(/_/g, '/'))
    );
    return json.exp && json.exp > Date.now() ? json : null;
  } catch {
    return null;
  }
}

export async function middleware(req) {
  const { pathname, search } = req.nextUrl;
  const session = await readValidSession(req.cookies.get(COOKIE)?.value);
  const ok = Boolean(session);
  const isCashier = isCashierRole(session?.role);
  const homePath = isCashier ? POS_BILLS_SCREEN : '/admin';

  /* The ERP is the product here, not the marketing site: opening the domain
     should land on the sign-in screen (or the user's home screen when already
     signed in), never on the GROO ERP landing page. app/page.js still holds
     that landing page, but it is no longer what "/" serves. */
  if (pathname === '/') {
    const url = req.nextUrl.clone();
    url.pathname = ok ? homePath : '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith('/api/')) {
    if (!ok) return NextResponse.next();
    const path = pathname.replace(/\/$/, '');
    const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
    if (isCashier && !cashierApiAllowed(path, req.method)) {
      return NextResponse.json({ error: 'This operation is outside Cashier permissions.', code: 'SCREEN_FORBIDDEN' }, { status: 403, headers });
    }
    return NextResponse.next({ headers });
  }

  if (pathname.startsWith('/admin')) {
    if (!ok) {
      const url = req.nextUrl.clone();
      url.pathname = '/login';
      url.search = '?next=' + encodeURIComponent(pathname + search);
      return NextResponse.redirect(url);
    }
    if ((pathname === '/admin/pos/add' || pathname === '/admin/pos/add/') && req.nextUrl.searchParams.get('invoice')) {
      // Set the status before Next.js can start streaming the edit page.
      const restriction = roleScreenDenial(session.role, POS_BILLS_SCREEN, 'update');
      if (restriction) {
        return new NextResponse(restriction.message, {
          status: 403,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' },
        });
      }
    }
    if (isCashier && (pathname === '/admin' || pathname === '/admin/')) {
      const url = req.nextUrl.clone();
      url.pathname = POS_BILLS_SCREEN;
      url.search = '';
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (pathname === '/login' && ok) {
    const url = req.nextUrl.clone();
    url.pathname = homePath;
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/admin/:path*', '/login', '/api/:path*'],
};
