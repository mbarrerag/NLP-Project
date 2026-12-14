import { embedQuery } from '@/lib/embeddings';
import { MESSAGES, MIN_SIMILARITY, checkInput, clientIp, leaks, rateLimited, sanitizeHistory } from '@/lib/guardrails';
import { SafetyBlock, streamAnswer, type ChatMessage, type TokenUsage } from '@/lib/llm';
import { SYSTEM_KAG, SYSTEM_RAG, buildUserPrompt, describeConnections } from '@/lib/prompt';
import { hybridSearch, kagExpand, papersByIds, type Filters } from '@/lib/retrieval';

export const runtime = 'nodejs';
export const maxDuration = 60;

type Body = { question: string; mode?: 'rag' | 'kag'; history?: ChatMessage[]; filters?: Filters };

const ndjson = (events: unknown[]) =>
  new Response(events.map((e) => JSON.stringify(e)).join('\n') + '\n', {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  });

// Respuesta fija de un guardrail, con el mismo formato que una respuesta normal para que el chat la muestre igual.
const refusal = (mode: string, reason: string, message: string) =>
  ndjson([
    { type: 'sources', mode, sources: [], retrieval_ms: 0 },
    { type: 'token', text: message },
    { type: 'done', cited: [], invalid: [], total_ms: 0, guardrail: reason },
  ]);

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: 'Cuerpo inválido' }, { status: 400 });
  }
  const mode = body.mode === 'kag' ? 'kag' : 'rag';
  if (rateLimited(clientIp(req))) return refusal(mode, 'rate_limit', MESSAGES.rate);
  const guard = checkInput(body.question);
  if (!guard.ok) return refusal(mode, guard.reason, guard.message);
  const question = guard.question;
  const k = 6;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(new TextEncoder().encode(JSON.stringify(obj) + '\n'));
      try {
        const t0 = Date.now();
        const qv = await embedQuery(question);
        const hits = await hybridSearch(qv, question, mode === 'kag' ? 5 : k, body.filters);
        // Fuera de dominio: si ningún paper se parece lo suficiente, no se gasta una llamada al LLM.
        const best = Math.max(0, ...hits.map((h) => h.similarity ?? 0));
        if (best < MIN_SIMILARITY) {
          send({ type: 'sources', mode, sources: [], retrieval_ms: Date.now() - t0 });
          send({ type: 'token', text: MESSAGES.offTopic });
          send({ type: 'done', cited: [], invalid: [], total_ms: Date.now() - t0, guardrail: 'off_topic', best_similarity: best });
          return;
        }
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

        const history = sanitizeHistory(body.history);
        let full = '';
        const usage: TokenUsage = {};
        const userPrompt = buildUserPrompt(question, papers, connections);
        for await (const chunk of streamAnswer(mode === 'kag' ? SYSTEM_KAG : SYSTEM_RAG, [
          ...history,
          { role: 'user', content: userPrompt },
        ], usage)) {
          full += chunk;
          // Si la respuesta empieza a filtrar el prompt o una credencial, se corta y se reemplaza.
          if (leaks(full)) {
            send({ type: 'replace', text: MESSAGES.leak });
            send({ type: 'done', cited: [], invalid: [], total_ms: Date.now() - t0, guardrail: 'leak' });
            return;
          }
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
        if (err instanceof SafetyBlock) {
          send({ type: 'replace', text: MESSAGES.blocked });
          send({ type: 'done', cited: [], invalid: [], total_ms: 0, guardrail: 'safety' });
          return;
        }
        send({ type: 'error', message: err instanceof Error ? err.message : String(err) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' } });
}
