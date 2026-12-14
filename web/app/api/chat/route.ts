import { embedQuery } from '@/lib/embeddings';
import { streamAnswer, type ChatMessage, type TokenUsage } from '@/lib/llm';
import { SYSTEM_KAG, SYSTEM_RAG, buildUserPrompt, describeConnections } from '@/lib/prompt';
import { hybridSearch, kagExpand, papersByIds, type Filters } from '@/lib/retrieval';

export const runtime = 'nodejs';
export const maxDuration = 60;

type Body = { question: string; mode?: 'rag' | 'kag'; history?: ChatMessage[]; filters?: Filters };

export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  const question = (body.question ?? '').trim().slice(0, 1000);
  if (!question) return Response.json({ error: 'Pregunta vacía' }, { status: 400 });
  const mode = body.mode === 'kag' ? 'kag' : 'rag';
  const k = 6;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(new TextEncoder().encode(JSON.stringify(obj) + '\n'));
      try {
        const t0 = Date.now();
        const qv = await embedQuery(question);
        const hits = await hybridSearch(qv, question, mode === 'kag' ? 5 : k, body.filters);
        let order = hits.map((h) => h.paper_id);
        let connections: string[] | undefined;
        let graph: unknown = undefined;
        const scores = new Map(hits.map((h) => [h.paper_id, { similarity: h.similarity }]));
        if (mode === 'kag' && hits.length) {
          const kag = await kagExpand(qv, hits, k);
          order = kag.ranked.map((r) => r.paper_id);
          for (const r of kag.ranked) scores.set(r.paper_id, { similarity: r.similarity, ppr: r.ppr, score: r.score, seed: r.seed } as never);
          connections = describeConnections(kag, order);
          graph = { nodes: kag.nodes, edges: kag.edges };
        }
        const byId = await papersByIds(order);
        const papers = order.map((id) => byId.get(id)!).filter(Boolean);
        send({
          type: 'sources',
          mode,
          sources: papers.map((p, i) => ({
            n: i + 1,
            paper_id: p.paper_id,
            title: p.title,
            year: p.year,
            document_type: p.document_type,
            journal: p.journal,
            doi: p.doi,
            authors: p.authors,
            abstract: p.abstract.slice(0, 600),
            ...scores.get(p.paper_id),
          })),
          connections,
          graph,
          retrieval_ms: Date.now() - t0,
        });

        const history = (body.history ?? []).slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
        let full = '';
        const usage: TokenUsage = {};
        const userPrompt = buildUserPrompt(question, papers, connections);
        for await (const chunk of streamAnswer(mode === 'kag' ? SYSTEM_KAG : SYSTEM_RAG, [
          ...history,
          { role: 'user', content: userPrompt },
        ], usage)) {
          full += chunk;
          send({ type: 'token', text: chunk });
        }
        const cited = [...new Set([...full.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))];
        send({
          type: 'done',
          cited: cited.filter((n) => n >= 1 && n <= papers.length),
          invalid: cited.filter((n) => n < 1 || n > papers.length),
          total_ms: Date.now() - t0,
          usage,
          prompt_chars: userPrompt.length,
        });
      } catch (err) {
        send({ type: 'error', message: err instanceof Error ? err.message : String(err) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
}
