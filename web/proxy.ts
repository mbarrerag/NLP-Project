import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, accessToken } from './lib/access';

export async function proxy(request: NextRequest) {
  const code = process.env.ACCESS_CODE;
  if (!code) return NextResponse.next();
  const cookie = request.cookies.get(ACCESS_COOKIE)?.value;
  if (cookie && cookie === (await accessToken(code))) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Acceso restringido' }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = '/acceso';
  url.search = `?siguiente=${encodeURIComponent(request.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/((?!_next/|favicon.ico|acceso|api/acceso|api/salud).*)'],
};
