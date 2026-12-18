"""Crea el esquema y carga papers, embeddings y grafo en Postgres (Supabase).

Uso:
    DATABASE_URL='postgresql://postgres.<ref>:<clave>@aws-0-<region>.pooler.supabase.com:5432/postgres' \
        python pipeline/load_db.py

En Supabase: Project Settings > Database > Connection string > "Session pooler" (puerto 5432).
Necesita pipeline/out/embeddings.npy (embed.py) y pipeline/out/{nodes,edges}.csv (build_graph.py).
"""
import csv
import json
import os
import sys
import time

import numpy as np
import psycopg

sys.path.insert(0, os.path.dirname(__file__))
from common import OUT, read_papers  # noqa: E402

SCHEMA = os.path.join(os.path.dirname(__file__), 'schema.sql')


def main():
    url = os.environ.get('DATABASE_URL')
    if not url:
        raise SystemExit('Falta DATABASE_URL')
    papers = read_papers()
    meta = json.loads((OUT / 'embeddings_meta.json').read_text())
    if meta['ids'] != [p['paper_id'] for p in papers]:
        raise SystemExit('embeddings.npy no está alineado con el corpus')
    vecs = np.load(OUT / 'embeddings.npy')

    t0 = time.time()
    with psycopg.connect(url, autocommit=True) as conn, conn.cursor() as cur:
        # Supabase corta las sentencias largas (statement_timeout); el COPY y el índice HNSW tardan más
        cur.execute('set statement_timeout = 0')
        cur.execute(open(SCHEMA, encoding='utf-8').read())
        print('Esquema creado')
        with cur.copy('copy papers (paper_id, title, abstract, year, document_type, journal, doi, authors, '
                      'embedding) from stdin') as copy:
            for p, v in zip(papers, vecs):
                copy.write_row((p['paper_id'], p['title'], p['abstract'], p['year'], p['document_type'],
                                p['journal'], p['doi'], p['authors'],
                                '[' + ','.join(f'{x:.6f}' for x in v) + ']'))
        print(f'Papers: {len(papers)} ({time.time() - t0:.0f}s)')
        with cur.copy('copy graph_nodes (id, kind, label, paper_id) from stdin') as copy:
            with open(OUT / 'nodes.csv', encoding='utf-8') as f:
                for r in csv.DictReader(f):
                    copy.write_row((r['id'], r['kind'], r['label'], r['paper_id'] or None))
        with cur.copy('copy graph_edges (src, dst, relation, source, weight) from stdin') as copy:
            with open(OUT / 'edges.csv', encoding='utf-8') as f:
                for r in csv.DictReader(f):
                    copy.write_row((r['src'], r['dst'], r['relation'], r['source'], float(r['weight'])))
        print(f'Grafo cargado ({time.time() - t0:.0f}s)')
        cur.execute('create index papers_embedding_idx on papers using hnsw (embedding vector_cosine_ops)')
        cur.execute('analyze papers; analyze graph_nodes; analyze graph_edges;')
        cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
        print(f'Listo en {time.time() - t0:.0f}s. Tamaño de la base: {cur.fetchone()[0]}')


if __name__ == '__main__':
    main()
