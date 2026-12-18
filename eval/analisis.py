"""Paso 3: resume metricas.jsonl en tablas y un gráfico que comparan KAG con RAG.

Salidas: eval/resultados/informe.md y eval/resultados/comparacion.png

- Media por modo de cada métrica, diferencia KAG - RAG pareada por pregunta, intervalo de confianza del
  95 % por bootstrap pareado (2 000 remuestreos) y p-valor de Wilcoxon de rangos con signo.
- Lo mismo separado por tipo de pregunta.
- Latencia: mediana y p90 de total_ms y retrieval_ms.
- Abstención: tasa correcta en preguntas sin respuesta y tasa de abstención innecesaria en las demás.

Uso: python eval/analisis.py
"""
import os

import numpy as np
import pandas as pd

from comun import METRICAS, RESPUESTAS, RESULTADOS, leer_jsonl

CALIDAD = ['faithfulness', 'answer_relevancy', 'context_precision', 'context_recall']
NOMBRES = {'faithfulness': 'Faithfulness', 'answer_relevancy': 'Answer relevancy',
           'context_precision': 'Context precision', 'context_recall': 'Context recall'}
TIPOS = ['factual', 'multisalto_concepto', 'multisalto_coautoria', 'panorama', 'sin_respuesta']
RNG = np.random.default_rng(20261212)


def bootstrap_ic(d, n=2000):
    if len(d) < 2:
        return (np.nan, np.nan)
    medias = RNG.choice(d, size=(n, len(d)), replace=True).mean(axis=1)
    return tuple(np.percentile(medias, [2.5, 97.5]))


def wilcoxon_p(d):
    from scipy.stats import wilcoxon
    d = d[d != 0]
    if len(d) < 5:
        return np.nan
    return float(wilcoxon(d).pvalue)


def comparar(df, metrica):
    p = df.pivot_table(index='id', columns='modo', values=metrica, aggfunc='last').dropna()
    if p.empty or not {'rag', 'kag'} <= set(p.columns):
        return None
    d = (p['kag'] - p['rag']).to_numpy(dtype=float)
    lo, hi = bootstrap_ic(d)
    return {'n': len(d), 'rag': p['rag'].mean(), 'kag': p['kag'].mean(), 'dif': d.mean(), 'ic_lo': lo, 'ic_hi': hi,
            'p': wilcoxon_p(d)}


def fmt(x, nd=2):
    return '' if x is None or (isinstance(x, float) and np.isnan(x)) else f'{x:.{nd}f}'


def tabla(df, titulo):
    filas = ['| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |', '| --- | --- | --- | --- | --- | --- | --- |']
    for m in CALIDAD:
        c = comparar(df, m)
        if c:
            filas.append(f"| {NOMBRES[m]} | {c['n']} | {fmt(c['rag'])} | {fmt(c['kag'])} | {fmt(c['dif'])} | "
                         f"[{fmt(c['ic_lo'])}, {fmt(c['ic_hi'])}] | {fmt(c['p'], 3)} |")
    return f'### {titulo}\n\n' + '\n'.join(filas) + '\n'


def tabla_tokens(tipos=None):
    """Gasto de tokens del LLM de respuesta por pregunta (entrada, salida, total), pareado RAG vs KAG."""
    filas = []
    for r in leer_jsonl(RESPUESTAS):
        t = r.get('tokens') or {}
        if t.get('total') is not None and (not tipos or r['tipo'] in tipos):
            filas.append({'id': r['id'], 'tipo': r['tipo'], 'modo': r['modo'], 'prompt': t.get('prompt'),
                          'output': t.get('output'), 'total': t.get('total'), 'fuente': t.get('fuente')})
    if not filas:
        return '### Tokens\n\nSin datos de tokens en respuestas.jsonl.\n'
    tk = pd.DataFrame(filas).drop_duplicates(subset=['id', 'modo'], keep='last')
    out = ['### Gasto de tokens del LLM (por pregunta)\n',
           '| Modo | Entrada, media | Salida, media | Total, media | Total, mediana | Total en la corrida |',
           '| --- | --- | --- | --- | --- | --- |']
    for modo in ('rag', 'kag'):
        s = tk[tk['modo'] == modo]
        out.append(f"| {modo.upper()} | {fmt(s['prompt'].mean(), 0)} | {fmt(s['output'].mean(), 0)} | "
                   f"{fmt(s['total'].mean(), 0)} | {fmt(s['total'].median(), 0)} | {int(s['total'].sum())} |")
    c = comparar(tk, 'total')
    if c:
        out.append(f"\nKAG − RAG en tokens totales por pregunta: {fmt(c['dif'], 0)} (IC 95 % [{fmt(c['ic_lo'], 0)}, "
                   f"{fmt(c['ic_hi'], 0)}], n = {c['n']}, p = {fmt(c['p'], 3)}); KAG usa {fmt(c['kag'] / c['rag'], 2)}× "
                   "los tokens de RAG.")
    fuentes = ', '.join(f'{k}: {v}' for k, v in tk['fuente'].value_counts().items())
    out.append(f"\nFuente de los conteos: {fuentes}. Los tokens de embeddings (BGE-M3, una consulta por pregunta) son iguales en "
               "ambos modos y no se cuentan.")
    return '\n'.join(out) + '\n'


def main():
    filas = leer_jsonl(METRICAS)
    if not filas:
        raise SystemExit('No hay métricas: corre primero eval/evaluar.py')
    df = pd.DataFrame(filas).drop_duplicates(subset=['id', 'modo'], keep='last')
    # TIPOS_INCLUIR=factual,panorama: informe solo con esos tipos (sufijo -subconjunto en los archivos)
    incluir = [t for t in os.environ.get('TIPOS_INCLUIR', '').split(',') if t]
    sufijo = '-subconjunto' if incluir else ''
    if incluir:
        df = df[df['tipo'].isin(incluir)]
    for m in CALIDAD:
        if m not in df:
            df[m] = np.nan
        df[m] = pd.to_numeric(df[m], errors='coerce')

    partes = ['# Evaluación RAGAS: RAG vs KAG\n',
              f"Preguntas evaluadas: {df['id'].nunique()} · juez: {', '.join(sorted(df['juez'].dropna().unique()))}\n",
              (f"Tipos incluidos: {', '.join(incluir)}. Excluidos: "
               f"{', '.join(t for t in TIPOS if t not in incluir)} (reanálisis de la misma corrida, sin llamadas nuevas al juez).\n"
               if incluir else ''),
              tabla(df[df['tipo'] != 'sin_respuesta'], 'Todas las preguntas con respuesta')]
    for t in TIPOS[:-1]:
        sub = df[df['tipo'] == t]
        if len(sub):
            partes.append(tabla(sub, f'Tipo: {t} ({sub["id"].nunique()} preguntas)'))

    lat = ['### Latencia (ms)\n', '| Modo | Recuperación, mediana | Recuperación, p90 | Total, mediana | Total, p90 |',
           '| --- | --- | --- | --- | --- |']
    for modo in ('rag', 'kag'):
        s = df[df['modo'] == modo]
        r, t = pd.to_numeric(s['retrieval_ms'], errors='coerce'), pd.to_numeric(s['total_ms'], errors='coerce')
        lat.append(f'| {modo.upper()} | {fmt(r.median(), 0)} | {fmt(r.quantile(.9), 0)} | {fmt(t.median(), 0)} | '
                   f'{fmt(t.quantile(.9), 0)} |')
    partes.append('\n'.join(lat) + '\n')

    partes.append(tabla_tokens(incluir))

    if 'se_abstuvo' in df and not (df['tipo'] == 'sin_respuesta').any():
        ab = ['### Abstención innecesaria\n', '| Modo | Se abstiene teniendo evidencia |', '| --- | --- |']
        for modo in ('rag', 'kag'):
            s = df[df['modo'] == modo]
            ab.append(f"| {modo.upper()} | {int(s['se_abstuvo'].sum())}/{len(s)} |")
        partes.append('\n'.join(ab) + '\n')
    if 'se_abstuvo' in df and (df['tipo'] == 'sin_respuesta').any():
        ab = ['### Abstención\n', '| Modo | Se abstiene cuando no hay respuesta | Se abstiene sin necesidad |', '| --- | --- | --- |']
        for modo in ('rag', 'kag'):
            s = df[df['modo'] == modo]
            sr, cr = s[s['tipo'] == 'sin_respuesta'], s[s['tipo'] != 'sin_respuesta']
            ab.append(f"| {modo.upper()} | {int(sr['se_abstuvo'].sum())}/{len(sr)} | {int(cr['se_abstuvo'].sum())}/{len(cr)} |")
        partes.append('\n'.join(ab) + '\n')

    RESULTADOS.mkdir(exist_ok=True)
    (RESULTADOS / f'informe{sufijo}.md').write_text('\n'.join(partes), encoding='utf-8')
    grafico(df, sufijo)
    print('\n'.join(partes))
    print(f"Escrito {RESULTADOS / f'informe{sufijo}.md'} y {RESULTADOS / f'comparacion{sufijo}.png'}")


def grafico(df, sufijo=''):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt

    tipos = [t for t in TIPOS[:-1] if (df['tipo'] == t).any()]
    fig, axes = plt.subplots(1, len(CALIDAD), figsize=(4 * len(CALIDAD), 3.6), sharey=True)
    colores = {'rag': '#4a7ebb', 'kag': '#e08a2c'}
    x = np.arange(len(tipos))
    for ax, m in zip(axes, CALIDAD):
        for j, modo in enumerate(('rag', 'kag')):
            medias, err = [], [[], []]
            for t in tipos:
                v = df[(df['tipo'] == t) & (df['modo'] == modo)][m].dropna().to_numpy()
                mu = v.mean() if len(v) else np.nan
                lo, hi = bootstrap_ic(v) if len(v) > 1 else (mu, mu)
                medias.append(mu)
                err[0].append(max(mu - lo, 0) if not np.isnan(mu) else 0)
                err[1].append(max(hi - mu, 0) if not np.isnan(mu) else 0)
            ax.bar(x + (j - 0.5) * 0.38, medias, 0.36, yerr=err, capsize=3, color=colores[modo], label=modo.upper())
        ax.set_title(NOMBRES[m])
        ax.set_xticks(x, [t.replace('multisalto_', 'multi-salto\n') for t in tipos], fontsize=8)
        ax.set_ylim(0, 1.05)
        ax.spines[['top', 'right']].set_visible(False)
    axes[0].set_ylabel('Puntaje medio (IC 95 %)')
    axes[0].legend(frameon=False)
    fig.tight_layout()
    fig.savefig(RESULTADOS / f'comparacion{sufijo}.png', dpi=160)


if __name__ == '__main__':
    main()
