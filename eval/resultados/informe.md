# Evaluación RAGAS: RAG vs KAG

Preguntas evaluadas: 30 · juez: gemini-3.5-flash-lite

### Todas las preguntas con respuesta

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 24 | 0.89 | 0.94 | 0.05 | [-0.02, 0.16] | 0.496 |
| Answer relevancy | 24 | 0.84 | 0.82 | -0.02 | [-0.07, 0.02] | 0.317 |
| Context precision | 24 | 0.59 | 0.62 | 0.02 | [-0.03, 0.09] | 0.688 |
| Context recall | 24 | 0.67 | 0.74 | 0.07 | [0.01, 0.14] |  |

### Tipo: factual (12 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 12 | 0.97 | 0.96 | -0.01 | [-0.05, 0.02] | 0.688 |
| Answer relevancy | 12 | 0.82 | 0.81 | -0.01 | [-0.07, 0.06] | 0.910 |
| Context precision | 12 | 0.94 | 0.91 | -0.03 | [-0.10, 0.04] |  |
| Context recall | 12 | 1.00 | 1.00 | 0.00 | [0.00, 0.00] |  |

### Tipo: multisalto_concepto (6 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 6 | 0.90 | 0.91 | 0.01 | [-0.08, 0.08] | 1.000 |
| Answer relevancy | 6 | 0.88 | 0.81 | -0.08 | [-0.15, -0.01] | 0.219 |
| Context precision | 6 | 0.33 | 0.37 | 0.03 | [0.00, 0.10] |  |
| Context recall | 6 | 0.36 | 0.50 | 0.14 | [0.00, 0.31] |  |

### Tipo: multisalto_coautoria (4 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 4 | 0.65 | 0.96 | 0.31 | [0.00, 0.75] |  |
| Answer relevancy | 4 | 0.88 | 0.86 | -0.02 | [-0.05, 0.03] |  |
| Context precision | 4 | 0.25 | 0.25 | 0.00 | [0.00, 0.00] |  |
| Context recall | 4 | 0.38 | 0.46 | 0.08 | [0.00, 0.25] |  |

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
| RAG | 3941 | 10305 | 5446 | 11766 |
| KAG | 4572 | 9814 | 6729 | 11349 |

### Gasto de tokens del LLM (por pregunta)

| Modo | Entrada, media | Salida, media | Total, media | Total, mediana | Total en la corrida |
| --- | --- | --- | --- | --- | --- |
| RAG | 1988 | 231 | 2219 | 2265 | 66574 |
| KAG | 2306 | 329 | 2636 | 2714 | 79066 |

KAG − RAG en tokens totales por pregunta: 416 (IC 95 % [363, 472], n = 30, p = 0.000); KAG usa 1.19× los tokens de RAG.

Fuente de los conteos: gemini_usageMetadata: 60. Los tokens de embeddings (BGE-M3, una consulta por pregunta) son iguales en ambos modos y no se cuentan.

### Abstención

| Modo | Se abstiene cuando no hay respuesta | Se abstiene sin necesidad |
| --- | --- | --- |
| RAG | 6/6 | 3/24 |
| KAG | 6/6 | 3/24 |
