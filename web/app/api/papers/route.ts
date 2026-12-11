import { db } from '@/lib/db';

// Lista paginada de productos con búsqueda por texto (full-text en inglés o coincidencia en el título).
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
  const type = url.searchParams.get('tipo') || null;
  const page = Math.max(0, Number(url.searchParams.get('pagina') ?? 0) || 0);
  const size = 20;
  const sql = db();
  const where = sql`
    where (${type}::text is null or document_type = ${type})
      and (${q} = '' or fts @@ websearch_to_tsquery('english', ${q}) or title ilike ${'%' + q + '%'})`;
  const [rows, [{ total }]] = await Promise.all([
    sql`select paper_id, title, year, document_type, journal, doi, authors from papers ${where}
        order by year desc nulls last, paper_id limit ${size} offset ${page * size}`,
    sql<{ total: number }[]>`select count(*)::int as total from papers ${where}`,
  ]);
  return Response.json({ total, page, size, rows });
}
