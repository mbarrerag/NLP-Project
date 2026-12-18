import { ACCESS_COOKIE, accessToken } from '@/lib/access';

export async function POST(req: Request) {
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const expected = process.env.ACCESS_CODE;
  if (!expected || code !== expected) return Response.json({ ok: false }, { status: 401 });
  const res = Response.json({ ok: true });
  res.headers.append(
    'Set-Cookie',
    `${ACCESS_COOKIE}=${await accessToken(expected)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${
      process.env.NODE_ENV === 'production' ? '; Secure' : ''
    }`,
  );
  return res;
}
