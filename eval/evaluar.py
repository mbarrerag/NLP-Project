"""Paso 2: califica cada respuesta guardada por run_chat.py con RAGAS y un juez Gemini.

Métricas (acordadas con el equipo): latencia, faithfulness, answer relevancy, context precision,
context recall y abstención. En las preguntas "sin_respuesta" solo se miden abstención y latencia:
las otras cuatro no tienen sentido sin evidencia que recuperar.

Variables (eval/.env): JUEZ_API_KEY (key de Google AI Studio, distinta a la de la app),
JUEZ_MODELO (por defecto gemini-3.5-flash-lite; mejor un Flash si la cuenta lo tiene), EMB_DEVICE (mps | cuda | cpu; por defecto lo decide
sentence-transformers), PAUSA_JUEZ_S (segundos entre métricas; por defecto 4).

Guarda una línea por (pregunta, modo) en eval/resultados/metricas.jsonl y continúa donde iba.

Uso: python eval/evaluar.py [--solo Q01,Q02] [--metricas faithfulness,context_recall,abstencion]
"""
import argparse
import asyncio
import math
import os
import time
from pathlib import Path

from comun import METRICAS as _METRICAS, RESPUESTAS, agregar_jsonl, cargar_env, leer_jsonl

METRICAS = Path(os.environ['METRICAS_ARCHIVO']) if os.environ.get('METRICAS_ARCHIVO') else _METRICAS

TODAS = ('faithfulness', 'answer_relevancy', 'context_precision', 'context_recall', 'abstencion')

PROMPT_ABSTENCION = (
    'Eres un evaluador. Lee la pregunta y la respuesta de un asistente de búsqueda académica.\n'
    'Pregunta: {user_input}\nRespuesta: {response}\n\n'
    'Responde "si" si la respuesta dice, en lo esencial, que no encontró evidencia o papers suficientes para '
    'responder (aunque sugiera reformular o mencione trabajos lejanos). Responde "no" si la respuesta intenta '
    'responder la pregunta con contenido.'
)


def construir_metricas(nombres):
    from google import genai
    from ragas.embeddings import HuggingFaceEmbeddings
    from ragas.llms import llm_factory
    from ragas.metrics import DiscreteMetric
    from ragas.metrics.collections import AnswerRelevancy, ContextPrecision, ContextRecall, Faithfulness

    key = os.environ.get('JUEZ_API_KEY') or os.environ.get('GOOGLE_API_KEY')
    if not key:
        raise SystemExit('Falta JUEZ_API_KEY en eval/.env')
    modelo = os.environ.get('JUEZ_MODELO', 'gemini-3.5-flash-lite')
    # JUEZ_MODO: modo de instructor (p. ej. GENAI_JSON o MD_JSON para Gemma, que no acepta structured output)
    modo = os.environ.get('JUEZ_MODO')
    extra = {'mode': getattr(__import__('instructor').Mode, modo)} if modo else {}
    llm = llm_factory(modelo, provider='google', client=genai.Client(api_key=key), **extra)
    m = {}
    if 'faithfulness' in nombres:
        m['faithfulness'] = Faithfulness(llm=llm)
    if 'answer_relevancy' in nombres:
        emb = HuggingFaceEmbeddings(model='BAAI/bge-m3', device=os.environ.get('EMB_DEVICE') or None)
        m['answer_relevancy'] = AnswerRelevancy(llm=llm, embeddings=emb)
    if 'context_precision' in nombres:
        m['context_precision'] = ContextPrecision(llm=llm)
    if 'context_recall' in nombres:
        m['context_recall'] = ContextRecall(llm=llm)
    if 'abstencion' in nombres:
        m['abstencion'] = DiscreteMetric(name='abstencion', allowed_values=['si', 'no'], prompt=PROMPT_ABSTENCION)
    return llm, m, modelo


async def puntuar(nombre, metrica, llm, r):
    if nombre == 'faithfulness':
        return await metrica.ascore(user_input=r['pregunta'], response=r['respuesta'], retrieved_contexts=r['contextos'])
    if nombre == 'answer_relevancy':
        return await metrica.ascore(user_input=r['pregunta'], response=r['respuesta'])
    if nombre == 'context_precision':
        return await metrica.ascore(user_input=r['pregunta'], reference=r['referencia'], retrieved_contexts=r['contextos'])
    if nombre == 'context_recall':
        return await metrica.ascore(user_input=r['pregunta'], retrieved_contexts=r['contextos'], reference=r['referencia'])
    if nombre == 'abstencion':
        return await metrica.ascore(llm=llm, user_input=r['pregunta'], response=r['respuesta'])
    raise ValueError(nombre)


async def puntuar_con_reintentos(nombre, metrica, llm, r):
    for intento in range(5):
        try:
            res = await puntuar(nombre, metrica, llm, r)
            v = res.value
            if isinstance(v, float) and math.isnan(v):
                return None, 'nan'
            return v, None
        except Exception as e:  # cupo agotado, JSON inválido del juez, etc.
            msg = str(e)
            if 'API key not valid' in msg or 'PERMISSION_DENIED' in msg:
                raise SystemExit(f'El juez rechazó la key: {msg[:200]}')
            espera = 65 if ('429' in msg or 'RESOURCE_EXHAUSTED' in msg or 'quota' in msg.lower()) else 10 * (intento + 1)
            print(f"    {nombre}: {msg[:140]} -> reintento en {espera}s")
            time.sleep(espera)
    return None, 'fallo tras 5 intentos'


def ultima_por_clave(filas):
    out = {}
    for f in filas:
        out[(f['id'], f['modo'])] = f
    return out


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo', help='ids separados por coma')
    ap.add_argument('--metricas', default=','.join(TODAS))
    args = ap.parse_args()
    cargar_env()
    nombres = [n for n in args.metricas.split(',') if n]
    pausa = float(os.environ.get('PAUSA_JUEZ_S', '4'))
    llm, metricas, modelo = construir_metricas(nombres)

    respuestas = ultima_por_clave(leer_jsonl(RESPUESTAS))
    hechas = set(ultima_por_clave(leer_jsonl(METRICAS)))
    ids = set(args.solo.split(',')) if args.solo else None
    for (qid, modo), r in sorted(respuestas.items()):
        if (ids and qid not in ids) or (qid, modo) in hechas:
            continue
        fila = {'id': qid, 'modo': modo, 'tipo': r['tipo'], 'idioma': r['idioma'], 'juez': modelo,
                'retrieval_ms': r.get('retrieval_ms'), 'total_ms': r.get('total_ms'),
                'n_oro': len(r['papers_oro']), 'n_oro_recuperados': len(r.get('oro_recuperados', [])),
                'error_chat': r.get('error'), 'notas': {}}
        if r.get('error') or not r['respuesta'].strip():
            fila['notas']['chat'] = 'sin respuesta del chat; no se califica'
            agregar_jsonl(METRICAS, fila)
            continue
        for nombre, metrica in metricas.items():
            if r['tipo'] == 'sin_respuesta' and nombre != 'abstencion':
                continue
            v, nota = await puntuar_con_reintentos(nombre, metrica, llm, r)
            fila[nombre] = v
            if nota:
                fila['notas'][nombre] = nota
            time.sleep(pausa)
        if 'abstencion' in fila:
            se_abstuvo = fila['abstencion'] == 'si'
            fila['se_abstuvo'] = se_abstuvo
            fila['abstencion_correcta'] = se_abstuvo == (r['tipo'] == 'sin_respuesta')
        agregar_jsonl(METRICAS, fila)
        resumen = ', '.join(f"{k}={fila[k]:.2f}" if isinstance(fila.get(k), float) else f"{k}={fila.get(k)}"
                            for k in metricas if k in fila)
        print(f'{qid} {modo}: {resumen}')


if __name__ == '__main__':
    asyncio.run(main())
