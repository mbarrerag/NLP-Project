"""Embebe los 20 051 papers (título + abstract) con BGE-M3 y guarda pipeline/out/embeddings.npy.

Proveedores (todos dan el mismo modelo abierto, BAAI/bge-m3, 1024 dimensiones, normalizado):
    python pipeline/embed.py --provider local        # sentence-transformers; en Colab con GPU tarda minutos
    python pipeline/embed.py --provider cloudflare   # Workers AI (CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN)
    python pipeline/embed.py --provider fake         # bolsa de palabras con hashing, solo para pruebas

    python pipeline/embed.py --check-cloudflare 50   # compara local contra Cloudflare en 50 papers

La API embebe las preguntas con Cloudflare (@cf/baai/bge-m3); --check-cloudflare confirma que las dos vías
dan el mismo vector (coseno ≥ 0,99) antes de publicar.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
from common import EMBED_MODEL, OUT, embed_text, fake_embed, read_papers  # noqa: E402

CF_URL = 'https://api.cloudflare.com/client/v4/accounts/{account}/ai/run/@cf/baai/bge-m3'


def normalize(vecs):
    vecs = np.asarray(vecs, dtype=np.float32)
    return vecs / np.linalg.norm(vecs, axis=1, keepdims=True)


def embed_local(texts, batch_size):
    import torch
    from sentence_transformers import SentenceTransformer
    if torch.cuda.is_available():
        device = 'cuda'
    elif torch.backends.mps.is_available():
        device = 'mps'  # Apple Silicon
    else:
        device = 'cpu'
        print('Aviso: sin GPU esto tarda horas. En Colab: Entorno de ejecución > Cambiar tipo > T4 GPU.')
    model = SentenceTransformer(EMBED_MODEL, device=device)
    # En MPS (memoria compartida) un tope más bajo evita quedarse sin RAM
    model.max_seq_length = 1024 if device == 'mps' else 2048
    if device == 'cuda':
        model.half()
    # Ordenar por largo reduce el relleno y acelera mucho el lote
    order = np.argsort([len(t) for t in texts])
    vecs = model.encode([texts[i] for i in order], batch_size=batch_size, normalize_embeddings=True,
                        show_progress_bar=True, convert_to_numpy=True)
    out = np.empty_like(vecs)
    out[order] = vecs
    return normalize(out)


def embed_cloudflare(texts, batch=50):
    account = os.environ.get('CLOUDFLARE_ACCOUNT_ID')
    token = os.environ.get('CLOUDFLARE_API_TOKEN')
    if not account or not token:
        raise SystemExit('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN')
    out = []
    for start in range(0, len(texts), batch):
        body = json.dumps({'text': texts[start:start + batch], 'truncate_inputs': True}).encode()
        req = urllib.request.Request(CF_URL.format(account=account), data=body, headers={
            'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
        delay = 5
        for attempt in range(6):
            try:
                with urllib.request.urlopen(req, timeout=120) as resp:
                    result = json.loads(resp.read())['result']
                break
            except urllib.error.HTTPError as err:
                detail = err.read().decode(errors='replace')[:300]
                if err.code in (429, 500, 502, 503) and attempt < 5:
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise SystemExit(f'Error {err.code} de Cloudflare: {detail}')
        out.extend(result.get('data') or result.get('response'))
        if start % 1000 == 0:
            print(f'{start + batch}/{len(texts)}', flush=True)
    return normalize(out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--provider', choices=['local', 'cloudflare', 'fake'], default='local')
    parser.add_argument('--batch-size', type=int, default=32)
    parser.add_argument('--limit', type=int, default=None, help='solo los primeros N papers (prueba)')
    parser.add_argument('--check-cloudflare', type=int, default=0, metavar='N')
    args = parser.parse_args()

    papers = read_papers()
    if args.check_cloudflare:
        sample = [embed_text(p) for p in papers[:args.check_cloudflare]]
        a, b = embed_local(sample, args.batch_size), embed_cloudflare(sample)
        cos = (a * b).sum(axis=1)
        print(f'Coseno local vs Cloudflare: mínimo {cos.min():.4f}, promedio {cos.mean():.4f}')
        print('OK' if cos.min() >= 0.99 else 'NO COINCIDEN: embeber el corpus con --provider cloudflare')
        return

    papers = papers[:args.limit]
    ids = [p['paper_id'] for p in papers]
    texts = [embed_text(p) for p in papers]
    t0 = time.time()
    if args.provider == 'fake':
        vecs, model = np.stack([fake_embed(t) for t in texts]), 'fake-hash-1024'
    elif args.provider == 'cloudflare':
        vecs, model = embed_cloudflare(texts), EMBED_MODEL + ' (cloudflare)'
    else:
        vecs, model = embed_local(texts, args.batch_size), EMBED_MODEL

    OUT.mkdir(parents=True, exist_ok=True)
    np.save(OUT / 'embeddings.npy', vecs.astype(np.float32))
    (OUT / 'embeddings_meta.json').write_text(json.dumps(
        {'model': model, 'dim': int(vecs.shape[1]), 'count': len(ids), 'ids': ids}, ensure_ascii=False))
    print(f'Listo: {vecs.shape} con {model} en {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
