# Asistente HORUS (RAG + KAG): cómo montarlo

Prueba de concepto académica. El front imita la vista *Productos* de HORUS y agrega una pestaña **Asistente**:
el modo RAG busca los papers más parecidos a la pregunta y responde citándolos; el modo KAG además recorre el
grafo de conocimiento (graphify + similitud + coautoría) y explica cómo se conectan. Los agentes quedan pendientes.

Plan completo: <https://claude.ai/artifact/DNtY7YW4tVZapZrE2SDecW>.

## Piezas

| Parte | Dónde | Qué hace |
|---|---|---|
| `pipeline/` | Colab (Python) | Embebe los 20 051 papers con **BAAI/bge-m3**, arma el grafo y carga todo en Postgres |
| Supabase (gratis) | Nube | Postgres + pgvector: `papers` (con vector y full-text), `graph_nodes`, `graph_edges` |
| `web/` | Vercel (gratis) | Next.js + MUI: front y API (`/api/chat`, `/api/stats`, `/api/papers`) |
| Cloudflare Workers AI (gratis) | Nube | Embebe la **pregunta** con el mismo bge-m3 |
| Google AI Studio | Nube | LLM que redacta la respuesta (`gemini-3.5-flash-lite` por defecto) |

## 1. Cuentas y llaves

1. **Supabase**: crear un proyecto. Copiar dos cadenas de conexión (botón *Connect*): *Session pooler*
   (puerto 5432, para cargar desde Colab) y *Transaction pooler* (puerto 6543, para Vercel).
2. **Cloudflare**: *Account ID* (panel derecho del dashboard) y un *API token* con permiso **Workers AI**.
3. **Google AI Studio**: una API key.
4. **Vercel**: cuenta conectada a GitHub.

Las llaves nunca van en el repositorio: van en los Secretos de Colab y en las variables de entorno de Vercel.

## 2. Cargar los datos (una vez)

Abrir `pipeline/cargar_asistente_colab.ipynb` en Colab con GPU T4 y ejecutar las celdas. Pasos:

```bash
python pipeline/embed.py --provider local          # bge-m3 en GPU → pipeline/out/embeddings.npy
python pipeline/embed.py --check-cloudflare 50     # debe decir OK (coseno ≥ 0,99)
python pipeline/build_graph.py                     # → pipeline/out/nodes.csv y edges.csv
DATABASE_URL=... python pipeline/load_db.py        # crea el esquema (pipeline/schema.sql) y carga
```

Resultado esperado de `build_graph.py`: 20 051 papers, ≈ 25 000 nodos, ≈ 240 000 aristas y **0 papers aislados**
(graphify solo dejaba conectados al 61 %). La base ocupa ≈ 380 MB de los 500 MB del plan gratis.

## 3. Desplegar en Vercel

1. *Add New > Project*, importar `mbarrerag/NLP-Project`, **Root Directory = `web`**.
2. Variables de entorno (ver `web/.env.example`): `DATABASE_URL` (Transaction pooler), `EMBEDDINGS_PROVIDER=cloudflare`,
   `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `GEMINI_API_KEY`, `LLM_MODEL` (opcional) y `ACCESS_CODE`.
3. Compartir el enlace y el código de acceso solo con las personas de la demo.
4. Para que Supabase no se pause: en GitHub, *Settings > Variables > Actions*, crear `ASISTENTE_URL` con la URL de
   Vercel. El workflow `keepalive-supabase` la consulta cada 3 días (corre cuando esté en `main`).

## Probar en local sin llaves

```bash
# Postgres 16 con pgvector en localhost
python pipeline/embed.py --provider fake && python pipeline/build_graph.py
DATABASE_URL=postgresql://usuario:clave@localhost:5432/horus python pipeline/load_db.py
cd web && npm install
printf 'DATABASE_URL=postgresql://usuario:clave@localhost:5432/horus\nEMBEDDINGS_PROVIDER=fake\nLLM_PROVIDER=mock\n' > .env.local
npm run dev
```

Con `fake` y `mock` la búsqueda es por palabras (sin significado) y la respuesta es un texto fijo: sirve para
probar la interfaz y el flujo, no la calidad.

## Cómo responde

- **RAG**: pregunta → vector bge-m3 → `match_papers` (coseno + full-text en inglés, fusionados con RRF) → 6 papers
  numerados → Gemini responde citando `[n]` → el servidor descarta citas a números que no existen.
- **KAG**: las 5 mejores de la búsqueda son semillas → `graph_neighbors` expande 2 saltos → Personalized PageRank
  (damping 0,85) → puntaje `0,5·pct(coseno) + 0,5·pct(PPR)` → 3 semillas + 3 papers que llegan por el grafo →
  Gemini recibe también las conexiones (relación y capa) y explica cómo se relacionan. El chat dibuja el subgrafo.
