"""Utilidades compartidas por los scripts de carga del asistente HORUS."""
import hashlib
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CORPUS_DIR = ROOT / 'graphify' / 'corpus_full'
GRAPH_JSON = ROOT / 'graphify' / 'out-full' / 'graphify-out' / 'graph.json'
OUT = ROOT / 'pipeline' / 'out'

EMBED_DIM = 1024
EMBED_MODEL = 'BAAI/bge-m3'


def read_papers():
    """Lee los 20 051 .md de graphify/corpus_full: encabezado YAML simple + título + abstract."""
    papers = []
    for path in sorted(CORPUS_DIR.glob('HORUS_*.md')):
        text = path.read_text(encoding='utf-8')
        header, _, body = text[4:].partition('\n---\n')
        meta = {}
        for line in header.strip().splitlines():
            key, _, value = line.partition(':')
            value = value.strip()
            meta[key.strip()] = json.loads(value) if value else None
        body = body.strip()
        lines = body.splitlines()
        if lines and lines[0].startswith('# '):
            body = '\n'.join(lines[1:]).strip()
        year = meta.get('year')
        papers.append({
            'paper_id': meta['paper_id'],
            'title': meta.get('title') or '',
            'abstract': body,
            'year': int(year) if isinstance(year, (int, float)) else None,
            'document_type': meta.get('document_type') or 'OTHER',
            'journal': meta.get('journal') or None,
            'doi': meta.get('doi') or None,
            'authors': meta.get('authors') or [],
        })
    return papers


def embed_text(paper, max_chars=12000):
    """Texto que se embebe: título + abstract, un vector por paper (BGE-M3 no usa prefijos).

    Se corta en 12 000 caracteres (≈ 3 000 tokens): solo afecta a unos pocos textos muy largos.
    """
    return f"{paper['title']}\n\n{paper['abstract']}"[:max_chars]


def normalize_author(name):
    """Clave de autor: sin tildes, minúsculas, tokens de 2+ letras ordenados.

    'Torres Ceron Darwin Augusto' y 'Darwin Augusto Torres Cerón' dan la misma clave.
    Variantes con iniciales ('D. Torres') no se unen: se prefiere perder aristas a inventarlas.
    """
    name = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    tokens = sorted(t for t in re.findall(r'[a-z]+', name.lower()) if len(t) > 1)
    return ' '.join(tokens) if len(tokens) >= 2 else ''


# Embedding "fake": bolsa de palabras con hashing (FNV-1a) a 1024 dimensiones, normalizada.
# Solo sirve para probar el sistema sin GPU ni llaves. La API tiene la misma función en
# web/lib/embeddings.ts (proveedor 'fake'); si cambia aquí, cambia allá.
_TOKEN = re.compile(r'[a-z0-9]+')


def _fnv1a(token):
    h = 0x811c9dc5
    for b in token.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def fake_embed(text):
    import numpy as np
    vec = np.zeros(EMBED_DIM, dtype=np.float32)
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()
    for tok in _TOKEN.findall(text):
        if len(tok) < 3:
            continue
        h = _fnv1a(tok)
        vec[h % EMBED_DIM] += 1.0 if (h >> 31) == 0 else -1.0
    norm = float(np.linalg.norm(vec))
    return vec / norm if norm else vec


def file_digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()[:12]
