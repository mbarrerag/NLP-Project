"""Paso 1: hace cada pregunta del dataset al chat en modo RAG y en modo KAG y guarda lo que devuelve.

Guarda una línea por (pregunta, modo) en eval/resultados/respuestas.jsonl con la respuesta, los papers
recuperados en orden, las conexiones del grafo (KAG), los contextos tal como los vio el LLM y los tiempos.
Si se corta, al volver a correrlo continúa donde iba.

Variables (eval/.env): CHAT_URL (por defecto http://localhost:3000), ACCESS_CODE (si el sitio lo pide),
PAUSA_S (segundos entre preguntas; por defecto 8, para no agotar el cupo por minuto de Gemini).

Uso: python eval/run_chat.py [--solo Q01,Q02] [--limite 4]
"""
import argparse
import json
import os
import time

import requests

from comun import (MODOS, RESPUESTAS, agregar_jsonl, bloque_evidencia, cargar_env, estimar_tokens, leer_jsonl, papers,
                   preguntas)


def sesion(base):
    s = requests.Session()
    code = os.environ.get('ACCESS_CODE')
    if code:
        r = s.post(f'{base}/api/acceso', json={'code': code}, timeout=30)
        r.raise_for_status()
    return s


def preguntar(s, base, pregunta, modo):
    t0 = time.time()
    out = {'respuesta': '', 'fuentes': [], 'conexiones': [], 'error': None}
    with s.post(f'{base}/api/chat', json={'question': pregunta, 'mode': modo}, stream=True, timeout=120) as r:
        if r.status_code != 200:
            out['error'] = f'HTTP {r.status_code}: {r.text[:200]}'
            return out
        for line in r.iter_lines(decode_unicode=True):
            if not line:
                continue
            ev = json.loads(line)
            if ev['type'] == 'sources':
                out['fuentes'] = [{k: f.get(k) for k in ('n', 'paper_id', 'title', 'similarity', 'ppr', 'score', 'seed')}
                                  for f in ev['sources']]
                out['conexiones'] = ev.get('connections') or []
                out['retrieval_ms'] = ev.get('retrieval_ms')
            elif ev['type'] == 'token':
                out['respuesta'] += ev['text']
            elif ev['type'] == 'done':
                out.update(citadas=ev.get('cited'), citas_invalidas=ev.get('invalid'), total_ms=ev.get('total_ms'),
                           usage=ev.get('usage'), prompt_chars=ev.get('prompt_chars'))
            elif ev['type'] == 'error':
                out['error'] = ev['message']
    out['reloj_ms'] = round((time.time() - t0) * 1000)
    return out


def tokens(modo, pregunta, r, ctx):
    """Tokens de la llamada al LLM: los que reporta Gemini (usageMetadata) o, si el chat no los manda, una estimación."""
    u = r.get('usage') or {}
    if u.get('prompt') is not None:
        return {'prompt': u.get('prompt'), 'output': u.get('output'), 'thoughts': u.get('thoughts'),
                'total': u.get('total'), 'fuente': 'gemini_usageMetadata'}
    if r['error']:
        return None
    try:
        bloques = [c for c in ctx if not c.startswith('CONEXIONES DEL GRAFO:')]
        return estimar_tokens(modo, pregunta, bloques, r['conexiones'], r['respuesta'])
    except Exception as e:  # sin key o sin red: se deja vacío
        print(f'  no se pudieron estimar tokens: {str(e)[:120]}')
        return None


def contextos(fuentes, conexiones):
    corpus = papers()
    ctx = [bloque_evidencia(f['n'], corpus[f['paper_id']]) for f in fuentes if f['paper_id'] in corpus]
    if conexiones:
        ctx.append('CONEXIONES DEL GRAFO:\n' + '\n'.join(conexiones))
    return ctx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo', help='ids separados por coma')
    ap.add_argument('--limite', type=int)
    args = ap.parse_args()
    cargar_env()
    base = os.environ.get('CHAT_URL', 'http://localhost:3000').rstrip('/')
    pausa = float(os.environ.get('PAUSA_S', '8'))

    qs = preguntas()
    if args.solo:
        ids = set(args.solo.split(','))
        qs = [q for q in qs if q['id'] in ids]
    if args.limite:
        qs = qs[: args.limite]
    hechas = {(r['id'], r['modo']) for r in leer_jsonl(RESPUESTAS) if not r.get('error')}
    s = sesion(base)
    for i, q in enumerate(qs):
        # Se alterna el orden de los modos para que el estado del cupo no favorezca siempre al mismo
        for modo in (MODOS if i % 2 == 0 else MODOS[::-1]):
            if (q['id'], modo) in hechas:
                continue
            for intento in range(4):
                r = preguntar(s, base, q['pregunta'], modo)
                if not r['error']:
                    break
                espera = 65 if ('cupo' in r['error'] or '429' in r['error']) else 15
                print(f"  {q['id']} {modo}: {r['error'][:120]} -> reintento en {espera}s")
                time.sleep(espera)
            ids = [f['paper_id'] for f in r['fuentes']]
            ctx = contextos(r['fuentes'], r['conexiones'])
            fila = {
                'id': q['id'], 'tipo': q['tipo'], 'idioma': q['idioma'], 'modo': modo,
                'pregunta': q['pregunta'], 'referencia': q['referencia'], 'papers_oro': q['papers_oro'],
                **r,
                'contextos': ctx,
                'tokens': tokens(modo, q['pregunta'], r, ctx),
                'oro_recuperados': [p for p in q['papers_oro'] if p in ids],
                'oro_en_semillas': [f['paper_id'] for f in r['fuentes'] if f['paper_id'] in q['papers_oro']
                                    and (modo == 'rag' or f.get('seed'))],
            }
            agregar_jsonl(RESPUESTAS, fila)
            tk = fila['tokens'] or {}
            print(f"{q['id']} {modo}: {r.get('total_ms')} ms, {tk.get('total')} tokens, {len(ids)} papers, oro {len(fila['oro_recuperados'])}/"
                  f"{len(q['papers_oro'])}{' ERROR' if r['error'] else ''}")
            time.sleep(pausa)


if __name__ == '__main__':
    main()
