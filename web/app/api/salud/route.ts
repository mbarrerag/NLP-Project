import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Consulta mínima que mantiene activa la base de Supabase (el plan gratis la pausa tras una semana sin uso).
export async function GET() {
  const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from papers`;
  return Response.json({ ok: true, papers: n });
}
