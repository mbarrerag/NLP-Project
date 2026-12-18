import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [row] = await db()<{ stats: unknown }[]>`select paper_stats() as stats`;
  return Response.json(row.stats, { headers: { 'Cache-Control': 's-maxage=3600' } });
}
