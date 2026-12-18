"""Elige, de forma reproducible, los papers a partir de los cuales se redactan las preguntas de evaluación.

Salida: eval/dataset/candidatos.json con tres grupos:
- factual: papers sueltos, estratificados por año y tipo de documento.
- concepto: grupos de 2-3 papers unidos por un mismo concepto del grafo graphify.
- coautoria: pares de papers con un autor en común y temas distintos.

Uso: python eval/dataset/construir_candidatos.py   (lee graphify/corpus_full y graph.json del repo)
"""
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline'))
from common import GRAPH_JSON, normalize_author, read_papers  # noqa: E402

SEED = 20261212
N_FACTUAL, N_CONCEPTO, N_COAUTORIA = 24, 16, 10
TIPOS = {'JOURNAL_ARTICLE', 'MASTER_THESIS', 'DOCTORAL_THESIS', 'CONFERENCE_PAPER', 'BOOK_CHAPTER', 'PROJECT'}


def resumen(p):
    return {k: p[k] for k in ('paper_id', 'title', 'year', 'document_type', 'authors')} | {'abstract': p['abstract'][:1200]}


def main():
    rng = random.Random(SEED)
    papers = {p['paper_id']: p for p in read_papers()}
    buenos = {pid for pid, p in papers.items() if 500 <= len(p['abstract']) <= 2500 and p['document_type'] in TIPOS}

    # Factual: un paper por celda (año, tipo) hasta completar
    celdas = defaultdict(list)
    for pid in sorted(buenos):
        celdas[(papers[pid]['year'], papers[pid]['document_type'])].append(pid)
    factual, claves = [], sorted(celdas)
    while len(factual) < N_FACTUAL:
        for c in rng.sample(claves, len(claves)):
            if celdas[c] and len(factual) < N_FACTUAL:
                factual.append(celdas[c].pop(rng.randrange(len(celdas[c]))))

    # Concepto: nodos concepto del grafo con 2-3 papers vecinos
    g = json.loads(GRAPH_JSON.read_text())
    kind = {n['id']: n.get('file_type') for n in g['nodes']}
    label = {n['id']: n.get('label', '') for n in g['nodes']}
    vecinos = defaultdict(set)
    for e in g['links']:
        for a, b in ((e['source'], e['target']), (e['target'], e['source'])):
            if kind.get(a) == 'concept' and kind.get(b) == 'paper':
                vecinos[a].add(b.upper())
    grupos = [(c, sorted(ps)) for c, ps in vecinos.items() if 2 <= len(ps) <= 3 and all(p in buenos for p in ps)]
    grupos.sort()
    concepto = rng.sample(grupos, min(N_CONCEPTO, len(grupos)))

    # Coautoría: pares con un autor normalizado en común, de años distintos
    por_autor = defaultdict(set)
    for pid in buenos:
        for a in papers[pid]['authors']:
            k = normalize_author(a)
            if k:
                por_autor[k].add(pid)
    pares = set()
    for k, ps in por_autor.items():
        ps = sorted(ps)
        if 2 <= len(ps) <= 8:
            for i in range(len(ps)):
                for j in range(i + 1, len(ps)):
                    if papers[ps[i]]['year'] != papers[ps[j]]['year']:
                        pares.add((k, ps[i], ps[j]))
    coautoria = rng.sample(sorted(pares), N_COAUTORIA)

    out = {
        'seed': SEED,
        'factual': [resumen(papers[p]) for p in factual],
        'concepto': [{'concepto': label[c], 'nodo': c, 'papers': [resumen(papers[p]) for p in ps]} for c, ps in concepto],
        'coautoria': [{'autor': k, 'papers': [resumen(papers[a]), resumen(papers[b])]} for k, a, b in coautoria],
    }
    dest = Path(__file__).with_name('candidatos.json')
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(f'{dest}: {len(factual)} factual, {len(concepto)} concepto, {len(coautoria)} coautoria')


if __name__ == '__main__':
    main()
