# Evaluación RAGAS: RAG vs KAG

Preguntas evaluadas: 13 · juez: gemini-3.5-flash-lite

### Todas las preguntas con respuesta

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 13 | 0.97 | 0.95 | -0.02 | [-0.05, 0.02] | 0.594 |
| Answer relevancy | 13 | 0.82 | 0.82 | -0.01 | [-0.07, 0.06] | 0.893 |
| Context precision | 13 | 0.94 | 0.92 | -0.03 | [-0.09, 0.04] |  |
| Context recall | 13 | 1.00 | 1.00 | 0.00 | [0.00, 0.00] |  |

### Tipo: factual (12 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 12 | 0.97 | 0.96 | -0.01 | [-0.05, 0.02] | 0.688 |
| Answer relevancy | 12 | 0.82 | 0.81 | -0.01 | [-0.07, 0.07] | 0.910 |
| Context precision | 12 | 0.94 | 0.91 | -0.03 | [-0.09, 0.04] |  |
| Context recall | 12 | 1.00 | 1.00 | 0.00 | [0.00, 0.00] |  |

### Tipo: multisalto_concepto (1 preguntas)

| Métrica | n | RAG | KAG | KAG − RAG | IC 95 % | p (Wilcoxon) |
| --- | --- | --- | --- | --- | --- | --- |
| Faithfulness | 1 | 0.88 | 0.85 | -0.03 | [, ] |  |
| Answer relevancy | 1 | 0.93 | 0.92 | -0.01 | [, ] |  |
| Context precision | 1 | 1.00 | 1.00 | 0.00 | [, ] |  |
| Context recall | 1 | 1.00 | 1.00 | 0.00 | [, ] |  |

### Latencia (ms)

| Modo | Recuperación, mediana | Recuperación, p90 | Total, mediana | Total, p90 |
| --- | --- | --- | --- | --- |
| RAG | 5351 | 10909 | 7161 | 11979 |
| KAG | 3792 | 9546 | 5775 | 10986 |

### Gasto de tokens del LLM (por pregunta)

| Modo | Entrada, media | Salida, media | Total, media | Total, mediana | Total en la corrida |
| --- | --- | --- | --- | --- | --- |
| RAG | 1988 | 231 | 2219 | 2265 | 66574 |
| KAG | 2306 | 329 | 2636 | 2714 | 79066 |

KAG − RAG en tokens totales por pregunta: 416 (IC 95 % [359, 474], n = 30, p = 0.000); KAG usa 1.19× los tokens de RAG.

Fuente de los conteos: gemini_usageMetadata: 60. Los tokens de embeddings (BGE-M3, una consulta por pregunta) son iguales en ambos modos y no se cuentan.

### Abstención

| Modo | Se abstiene cuando no hay respuesta | Se abstiene sin necesidad |
| --- | --- | --- |
| RAG | 0/0 | 0/13 |
| KAG | 0/0 | 0/13 |
