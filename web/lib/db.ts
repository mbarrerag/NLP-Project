import postgres from 'postgres';

// Una conexión por instancia de función. En Supabase usar el "Transaction pooler" (puerto 6543):
// por eso prepare: false.
const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export function db(): postgres.Sql {
  if (!globalForDb.sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta DATABASE_URL');
    globalForDb.sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 15 });
  }
  return globalForDb.sql;
}

export type Paper = {
  paper_id: string;
  title: string;
  abstract: string;
  year: number | null;
  document_type: string;
  journal: string | null;
  doi: string | null;
  authors: string[];
};

export async function papersByIds(ids: string[]): Promise<Map<string, Paper>> {
  if (!ids.length) return new Map();
  const rows = await db()<Paper[]>`
    select paper_id, title, abstract, year, document_type, journal, doi, authors
    from papers where paper_id = any(${ids})`;
  return new Map(rows.map((r) => [r.paper_id, r]));
}
