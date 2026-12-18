# Evaluación RAGAS: RAG vs KAG

Preguntas evaluadas: 20 · juez: gemini-3.5-flash-lite

Tipos incluidos: factual, multisalto_concepto, panorama. Excluidos: multisalto_coautoria, sin_respuesta (reanálisis de la misma corrida, sin llamadas nuevas al juez).

### Todas las preguntas con respuesta

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 20 | 0.94 | 0.94 | -0.00 | [-0.04, 0.03] | 0.897 |
| Answer relevancy | 20 | 0.84 | 0.81 | -0.03 | [-0.08, 0.03] | 0.368 |
| Context precision | 20 | 0.66 | 0.69 | 0.03 | [-0.04, 0.11] | 0.688 |
| Context recall | 20 | 0.73 | 0.80 | 0.07 | [0.00, 0.15] |  |

### Tipo: factual (12 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 12 | 0.97 | 0.96 | -0.01 | [-0.05, 0.02] | 0.688 |
| Answer relevancy | 12 | 0.82 | 0.81 | -0.01 | [-0.07, 0.06] | 0.910 |
| Context precision | 12 | 0.94 | 0.91 | -0.03 | [-0.09, 0.04] |  |
| Context recall | 12 | 1.00 | 1.00 | 0.00 | [0.00, 0.00] |  |

### Tipo: multisalto_concepto (6 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 6 | 0.90 | 0.91 | 0.01 | [-0.08, 0.08] | 1.000 |
| Answer relevancy | 6 | 0.88 | 0.81 | -0.08 | [-0.15, -0.01] | 0.219 |
| Context precision | 6 | 0.33 | 0.37 | 0.03 | [0.00, 0.10] |  |
| Context recall | 6 | 0.36 | 0.50 | 0.14 | [0.00, 0.31] |  |

### Tipo: panorama (2 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 2 | 0.83 | 0.88 | 0.05 | [0.00, 0.10] |  |
| Answer relevancy | 2 | 0.82 | 0.82 | -0.00 | [-0.16, 0.16] |  |
| Context precision | 2 | 0.00 | 0.33 | 0.33 | [0.00, 0.67] |  |
| Context recall | 2 | 0.25 | 0.50 | 0.25 | [0.00, 0.50] |  |

### Latencia (ms)

| Modo | Recuperación, mediana | Recuperación, p90 | Total, mediana | Total, p90 |
| --- | --- | --- | --- | --- |
| RAG | 3941 | 10540 | 5472 | 11766 |
| KAG | 4085 | 9175 | 6168 | 11243 |

### Gasto de tokens del LLM (por pregunta)

| Modo | Entrada, media | Salida, media | Total, media | Total, mediana | Total en la corrida |
| --- | --- | --- | --- | --- | --- |
| RAG | 2013 | 234 | 2247 | 2276 | 44947 |
| KAG | 2360 | 355 | 2715 | 2764 | 54295 |

KAG − RAG en tokens totales por pregunta: 467 (IC 95 % [416, 521], n = 20, p = 0.000); KAG usa 1.21× los tokens de RAG.

Fuente de los conteos: gemini_usageMetadata: 40. Los tokens de embeddings (BGE-M3, una consulta por pregunta) son iguales en ambos modos y no se cuentan.

### Abstención innecesaria

| Modo | Se abstiene teniendo evidencia |
| --- | --- |
| RAG | 1/20 |
| KAG | 1/20 |
