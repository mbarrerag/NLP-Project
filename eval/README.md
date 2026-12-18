# Evaluación RAGAS: RAG vs KAG

Compara los dos modos del chat de HORUS-asistente (`mode: "rag"` y `mode: "kag"`) con las mismas
30 preguntas y el mismo juez. Plan completo: [Claude Doc](https://claude.ai/artifact/VxSP4C1kHuRsJ36KTabFqS).
Diagrama del método: `metodo-evaluacion.excalidraw` (se abre en https://excalidraw.com).

## Métricas

| Métrica | Cómo se mide | Preguntas |
| --- | --- | --- |
| Latencia | `retrieval_ms` y `total_ms` del endpoint (mediana y p90) | todas |
| Faithfulness | RAGAS, juez Gemini, sobre los contextos que vio el LLM | con respuesta |
| Answer relevancy | RAGAS, juez Gemini + embeddings BGE-M3 | con respuesta |
| Context precision | RAGAS con referencia | con respuesta |
| Context recall | RAGAS con referencia | con respuesta |
| Abstención | `DiscreteMetric` de RAGAS: ¿la respuesta dice que no hay evidencia? | todas |
| Gasto de tokens | Entrada, salida y total del LLM de respuesta por pregunta: `usageMetadata` de Gemini, que el chat devuelve en el evento `done` (`usage`); si la versión desplegada no lo trae, se estima con `countTokens` sobre el prompt reconstruido (sin tokens de razonamiento) | todas |

## Dataset de prueba (`dataset/preguntas.jsonl`)

30 preguntas, mitad en español y mitad en inglés dentro de cada tipo. Cada línea tiene
`id`, `tipo`, `idioma`, `pregunta`, `referencia` (respuesta esperada, escrita desde los abstracts),
`papers_oro` (los `paper_id` que la sustentan) y `origen`.

| Tipo | N | De dónde sale |
| --- | --- | --- |
| `factual` | 12 | Un paper, muestreado por año y tipo de documento |
| `multisalto_concepto` | 6 | 2-3 papers unidos por un concepto del grafo graphify |
| `multisalto_coautoria` | 4 | 2 papers con un autor en común, de años distintos |
| `panorama` | 2 | Escritas a mano: varios papers de un tema |
| `sin_respuesta` | 6 | Temas con 0 apariciones en el corpus (tokamak, Tour de France, Shakespeare…) |

`dataset/construir_candidatos.py` elige los papers de forma reproducible (semilla fija) y deja
`dataset/candidatos.json`; las preguntas y referencias se redactaron a partir de esos abstracts y deben
pasar por revisión humana antes de la corrida final. Las preguntas multi-salto salen de aristas del mismo
grafo que usa KAG, así que lo favorecen por construcción: por eso el informe separa los resultados por tipo.

## Cómo correrlo

```bash
python -m venv .venv-eval && source .venv-eval/bin/activate
pip install -r eval/requirements.txt
cp eval/.env.example eval/.env      # llenar JUEZ_API_KEY y, si aplica, CHAT_URL y ACCESS_CODE

# App en local (recomendado): en otra terminal, cd web && npm run dev  (mismas variables que Vercel)
python eval/run_chat.py --limite 2     # prueba de humo: 2 preguntas x 2 modos
python eval/run_chat.py                # las 30 preguntas x 2 modos (~20 min)
python eval/evaluar.py --solo Q01,Q02  # prueba del juez
python eval/evaluar.py                 # todas (~1 h con cupo gratis)
python eval/analisis.py                # informe.md y comparacion.png
```

Todo queda en `eval/resultados/`. Los tres pasos guardan cada fila al terminarla y, si se cortan
(cupo de Gemini agotado, por ejemplo), continúan donde iban al volver a correrlos.

Los contextos que se califican se reconstruyen con la misma función que arma el prompt
(`paperBlock()` de `web/lib/prompt.ts`, copiada en `comun.py`) desde `graphify/corpus_full`, porque el
evento `sources` del chat recorta los abstracts a 600 caracteres y el LLM ve hasta 1 200. En KAG se agregan
las conexiones del grafo como un contexto más.
