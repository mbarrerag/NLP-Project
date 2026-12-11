"""Arma el grafo del KAG en tres capas y lo guarda en pipeline/out/{nodes,edges}.csv.

1. graphify (graph.json de feat/graphify-full): aristas entre papers y conceptos; cada hiperarista se vuelve
   un nodo 'group' unido a sus miembros. Se descartan las aristas AMBIGUOUS.
2. similitud: los K vecinos más cercanos por coseno de los embeddings (cubre a los 20 051 papers).
3. coautoría: para cada paper, los M papers con más coautores en común (pesando menos a los autores muy
   prolíficos, para no unir todo con todo).

Las aristas se guardan una sola vez por par (src < dst) y con el peso mayor si se repiten en una capa.
Uso: python pipeline/build_graph.py   (necesita pipeline/out/embeddings.npy de embed.py)
"""
import collections
import csv
import json
import math
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import GRAPH_JSON, OUT, normalize_author, read_papers  # noqa: E402

KNN = 8
COAUTHOR_TOP = 5
CONF_WEIGHT = {'EXTRACTED': 1.0, 'INFERRED': 0.7}
PAPER_ID = re.compile(r'horus_(\d{6})')


def graphify_layer(paper_ids):
    g = json.loads(GRAPH_JSON.read_text(encoding='utf-8'))
    node_map, nodes = {}, {}
    for n in g['nodes']:
        m = PAPER_ID.fullmatch(n['id'])
        if m and f'HORUS_{m.group(1)}' in paper_ids:
            node_map[n['id']] = f'HORUS_{m.group(1)}'
        else:
            nid = 'c:' + n['id']
            node_map[n['id']] = nid
            nodes[nid] = {'id': nid, 'kind': 'concept', 'label': n.get('label') or n['id'], 'paper_id': ''}
    edges = []
    for e in g['links']:
        w = CONF_WEIGHT.get(e.get('confidence'))
        if w is None:
            continue
        s, d = node_map.get(e['source']), node_map.get(e['target'])
        if s and d and s != d:
            score = e.get('confidence_score')
            weight = w * (0.5 + 0.5 * score) if isinstance(score, (int, float)) else w
            edges.append((s, d, e.get('relation') or 'related_to', 'graphify', round(weight, 4)))
    for h in g.get('hyperedges') or []:
        w = CONF_WEIGHT.get(h.get('confidence'), 0.7)
        gid = 'g:' + h['id']
        nodes[gid] = {'id': gid, 'kind': 'group', 'label': h.get('label') or h['id'], 'paper_id': ''}
        for member in h.get('nodes') or []:
            if member in node_map:
                edges.append((node_map[member], gid, 'member_of', 'graphify', w))
    return nodes, edges


def knn_layer(ids, vecs):
    edges = []
    for start in range(0, len(ids), 2048):
        sims = vecs[start:start + 2048] @ vecs.T
        for row, i in enumerate(range(start, min(start + 2048, len(ids)))):
            sims[row, i] = -1
        top = np.argpartition(-sims, KNN, axis=1)[:, :KNN]
        for row, cols in enumerate(top):
            i = start + row
            for j in cols:
                edges.append((ids[i], ids[j], 'semantically_similar', 'knn', round(float(sims[row, j]), 4)))
    return edges


def coauthor_layer(papers):
    by_author = collections.defaultdict(set)
    keys = {}
    for p in papers:
        keys[p['paper_id']] = {k for k in (normalize_author(a) for a in p['authors']) if k}
        for k in keys[p['paper_id']]:
            by_author[k].add(p['paper_id'])
    edges = []
    for pid, authors in keys.items():
        score = collections.Counter()
        for a in authors:
            others = by_author[a]
            if len(others) < 2:
                continue
            w = 1 / math.log(1 + len(others))
            for o in others:
                if o != pid:
                    score[o] += w
        for o, s in score.most_common(COAUTHOR_TOP):
            edges.append((pid, o, 'shares_author', 'coauthor', round(min(1.0, 0.5 * s), 4)))
    return edges


def dedupe(edges):
    best = {}
    for s, d, rel, src, w in edges:
        a, b = (s, d) if s < d else (d, s)
        key = (a, b, src)
        if key not in best or w > best[key][4]:
            best[key] = (a, b, rel, src, w)
    return list(best.values())


def main():
    papers = read_papers()
    ids = [p['paper_id'] for p in papers]
    meta = json.loads((OUT / 'embeddings_meta.json').read_text())
    if meta['ids'] != ids:
        raise SystemExit('embeddings.npy no está alineado con el corpus: vuelve a correr embed.py')
    vecs = np.load(OUT / 'embeddings.npy')

    nodes = {pid: {'id': pid, 'kind': 'paper', 'label': p['title'], 'paper_id': pid}
             for pid, p in zip(ids, papers)}
    g_nodes, g_edges = graphify_layer(set(ids))
    nodes.update(g_nodes)
    edges = dedupe(g_edges) + dedupe(knn_layer(ids, vecs)) + dedupe(coauthor_layer(papers))

    with open(OUT / 'nodes.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=['id', 'kind', 'label', 'paper_id'])
        w.writeheader()
        w.writerows(nodes.values())
    with open(OUT / 'edges.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['src', 'dst', 'relation', 'source', 'weight'])
        w.writerows(edges)

    degree = collections.Counter()
    for s, d, *_ in edges:
        degree[s] += 1
        degree[d] += 1
    isolated = sum(1 for pid in ids if degree[pid] == 0)
    by_source = collections.Counter(e[3] for e in edges)
    print(f'Nodos: {len(nodes)} ({len(ids)} papers). Aristas: {len(edges)} {dict(by_source)}. '
          f'Papers aislados: {isolated}')


if __name__ == '__main__':
    main()
