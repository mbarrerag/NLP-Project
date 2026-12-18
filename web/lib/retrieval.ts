import { db, papersByIds, type Paper } from './db';

export type Filters = { yearMin?: number; yearMax?: number; types?: string[] };
export type Hit = { paper_id: string; similarity: number; rrf_score: number };

const vec = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(',')}]`;

export async function hybridSearch(queryVec: number[], question: string, k: number, f: Filters = {}): Promise<Hit[]> {
  const rows = await db()<Hit[]>`
    select * from match_papers(${vec(queryVec)}::vector, ${question}, ${k},
      ${f.yearMin ?? null}::int, ${f.yearMax ?? null}::int, ${f.types?.length ? f.types : null}::text[])`;
  return rows.map((r) => ({ ...r, similarity: Number(r.similarity), rrf_score: Number(r.rrf_score) }));
}

// ---------- KAG ----------

type Edge = { src: string; dst: string; relation: string; source: string; weight: number };
export type GraphNode = { id: string; kind: 'paper' | 'concept' | 'group'; label: string; seed?: boolean };
export type PathStep = { from: string; to: string; relation: string; source: string };
export type KagResult = {
  ranked: { paper_id: string; similarity: number; ppr: number; score: number; seed: boolean; path: PathStep[] }[];
  nodes: GraphNode[];
  edges: PathStep[];
  labels: Map<string, string>;
  extra: PathStep[];
};

async function neighbors(ids: string[], perNode: number): Promise<Edge[]> {
  if (!ids.length) return [];
  const rows = await db()<Edge[]>`select * from graph_neighbors(${ids}, ${perNode})`;
  return rows.map((r) => ({ ...r, weight: Number(r.weight) }));
}

function pct(values: Map<string, number>): Map<string, number> {
  const sorted = [...values.values()].sort((a, b) => a - b);
  const out = new Map<string, number>();
  for (const [k, v] of values) {
    let lo = 0;
    while (lo < sorted.length && sorted[lo] < v) lo++;
    out.set(k, sorted.length > 1 ? lo / (sorted.length - 1) : 1);
  }
  return out;
}

function personalizedPageRank(adj: Map<string, Map<string, number>>, seeds: Map<string, number>, damping = 0.85, iters = 40) {
  const total = [...seeds.values()].reduce((a, b) => a + b, 0) || 1;
  const p = new Map([...seeds].map(([k, v]) => [k, v / total]));
  let rank = new Map(p);
  for (let i = 0; i < iters; i++) {
    const next = new Map<string, number>();
    for (const [k, v] of p) next.set(k, (1 - damping) * v);
    for (const [node, r] of rank) {
      const out = adj.get(node);
      if (!out || !out.size) continue;
      const wsum = [...out.values()].reduce((a, b) => a + b, 0);
      for (const [nb, w] of out) next.set(nb, (next.get(nb) ?? 0) + (damping * r * w) / wsum);
    }
    rank = next;
  }
  return rank;
}

function shortestPath(adjEdges: Map<string, Edge[]>, seeds: Set<string>, target: string): PathStep[] {
  if (seeds.has(target)) return [];
  const prev = new Map<string, Edge & { from: string }>();
  const queue = [...seeds];
  const seen = new Set(seeds);
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of adjEdges.get(cur) ?? []) {
      const nb = e.src === cur ? e.dst : e.src;
      if (seen.has(nb)) continue;
      seen.add(nb);
      prev.set(nb, { ...e, from: cur });
      if (nb === target) {
        const steps: PathStep[] = [];
        let node = target;
        while (prev.has(node)) {
          const p = prev.get(node)!;
          steps.unshift({ from: p.from, to: node, relation: p.relation, source: p.source });
          node = p.from;
        }
        return steps;
      }
      queue.push(nb);
    }
  }
  return [];
}

export async function kagExpand(queryVec: number[], seeds: Hit[], k: number, alpha = 0.5): Promise<KagResult> {
  const seedIds = seeds.map((s) => s.paper_id);
  const hop1 = await neighbors(seedIds, 12);
  const strength = new Map<string, number>();
  for (const e of hop1) {
    for (const n of [e.src, e.dst]) if (!seedIds.includes(n)) strength.set(n, (strength.get(n) ?? 0) + e.weight);
  }
  const frontier = [...strength].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n]) => n);
  const hop2 = await neighbors(frontier, 6);
  const edges = [...hop1, ...hop2];

  const adj = new Map<string, Map<string, number>>();
  const adjEdges = new Map<string, Edge[]>();
  for (const e of edges) {
    for (const [a, b] of [[e.src, e.dst], [e.dst, e.src]]) {
      if (!adj.has(a)) adj.set(a, new Map());
      adj.get(a)!.set(b, Math.max(adj.get(a)!.get(b) ?? 0, e.weight));
      if (!adjEdges.has(a)) adjEdges.set(a, []);
      adjEdges.get(a)!.push(e);
    }
  }
  // Recorrido por las aristas más fuertes primero, para que el camino explicado sea el más claro
  for (const list of adjEdges.values()) list.sort((x, y) => y.weight - x.weight);

  const ppr = personalizedPageRank(adj, new Map(seeds.map((s) => [s.paper_id, Math.max(s.similarity, 0.01)])));
  const paperIds = [...adj.keys(), ...seedIds].filter((id, i, all) => id.startsWith('HORUS_') && all.indexOf(id) === i);
  const sims = new Map<string, number>();
  if (paperIds.length) {
    const rows = await db()<{ paper_id: string; sim: number }[]>`
      select paper_id, 1 - (embedding <=> ${vec(queryVec)}::vector) as sim from papers where paper_id = any(${paperIds})`;
    for (const r of rows) sims.set(r.paper_id, Number(r.sim));
  }
  const pprPapers = new Map(paperIds.map((id) => [id, ppr.get(id) ?? 0]));
  const pc = pct(sims), pp = pct(pprPapers);
  const seedSet = new Set(seedIds);
  const ranked = paperIds
    .map((id) => ({
      paper_id: id,
      similarity: sims.get(id) ?? 0,
      ppr: pprPapers.get(id) ?? 0,
      score: alpha * (pc.get(id) ?? 0) + (1 - alpha) * (pp.get(id) ?? 0),
      seed: seedSet.has(id),
      path: [] as PathStep[],
    }))
    .sort((a, b) => b.score - a.score);
  // La mitad de la lista son semillas y la otra mitad papers que solo aparecen por el grafo: así el modo KAG
  // muestra lo que la búsqueda directa no encuentra.
  const half = Math.ceil(k / 2);
  const viaGraph = ranked.filter((r) => !r.seed).slice(0, k - half);
  const chosen = [...ranked.filter((r) => r.seed).slice(0, k - viaGraph.length), ...viaGraph]
    .sort((a, b) => b.score - a.score);
  for (const r of chosen) r.path = shortestPath(adjEdges, seedSet, r.paper_id);

  // Conexiones directas entre los papers elegidos, o a través de un mismo concepto
  const chosenSet = new Set(chosen.map((r) => r.paper_id));
  const extra: PathStep[] = [];
  for (const e of edges) {
    if (chosenSet.has(e.src) && chosenSet.has(e.dst)) extra.push({ from: e.src, to: e.dst, relation: e.relation, source: e.source });
  }
  for (const [node, list] of adjEdges) {
    if (node.startsWith('HORUS_')) continue;
    const linked = list.filter((e) => chosenSet.has(e.src === node ? e.dst : e.src));
    if (linked.length < 2) continue;
    for (const e of linked.slice(0, 3)) {
      const paper = e.src === node ? e.dst : e.src;
      extra.push({ from: paper, to: node, relation: e.relation, source: e.source });
    }
  }

  // Subgrafo para dibujar: papers elegidos + nodos intermedios de sus caminos
  const pathEdges = [...chosen.flatMap((r) => r.path), ...extra];
  const nodeIds = new Set([...chosen.map((r) => r.paper_id), ...pathEdges.flatMap((s) => [s.from, s.to])]);
  const labelRows = await db()<{ id: string; kind: GraphNode['kind']; label: string }[]>`
    select id, kind, label from graph_nodes where id = any(${[...nodeIds]})`;
  const labels = new Map(labelRows.map((r) => [r.id, r.label]));
  const nodes = labelRows.map((r) => ({ ...r, seed: seedSet.has(r.id) }));
  const uniq = new Map(pathEdges.map((e) => [[e.from, e.to].sort().join('|'), e]));
  return { ranked: chosen, nodes, edges: [...uniq.values()], labels, extra };
}

export { papersByIds, type Paper };
