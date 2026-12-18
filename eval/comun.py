"""Piezas compartidas por los scripts de evaluación RAGAS (RAG vs KAG)."""
import json
import os
import sys
from pathlib import Path

EVAL = Path(__file__).resolve().parent
ROOT = EVAL.parent
PREGUNTAS = EVAL / 'dataset' / 'preguntas.jsonl'
RESULTADOS = EVAL / 'resultados'
RESPUESTAS = RESULTADOS / 'respuestas.jsonl'
METRICAS = RESULTADOS / 'metricas.jsonl'
MODOS = ('rag', 'kag')

sys.path.insert(0, str(ROOT / 'pipeline'))
os.environ.setdefault('RAGAS_DO_NOT_TRACK', 'true')  # sin telemetría


def cargar_env(path=EVAL / '.env'):
    """Lee eval/.env (KEY=valor por línea) sin pisar variables ya definidas."""
    if not path.exists():
        return
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith('#') and '=' in line:
            k, _, v = line.partition('=')
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def leer_jsonl(path):
    if not Path(path).exists():
        return []
    return [json.loads(l) for l in Path(path).read_text(encoding='utf-8').splitlines() if l.strip()]


def agregar_jsonl(path, obj):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'a', encoding='utf-8') as f:
        f.write(json.dumps(obj, ensure_ascii=False) + '\n')


def preguntas():
    return leer_jsonl(PREGUNTAS)


_PAPERS = None


def papers():
    """Papers del corpus versionado (graphify/corpus_full), el mismo texto que se cargó en Supabase."""
    global _PAPERS
    if _PAPERS is None:
        from common import read_papers
        _PAPERS = {p['paper_id']: p for p in read_papers()}
    return _PAPERS


def bloque_evidencia(n, p):
    """Copia de paperBlock() en web/lib/prompt.ts: el texto exacto que recibe el LLM por cada paper."""
    authors = '; '.join(p['authors'][:3]) + (' et al.' if len(p['authors']) > 3 else '')
    partes = [p['title'], p['year'] if p['year'] is not None else 's. f.', p['document_type'], p['journal'], authors,
              f"DOI {p['doi']}" if p['doi'] else None]
    head = ' | '.join(str(x) for x in partes if x)
    a = p['abstract']
    a = f'{a[:1200]}…' if len(a) > 1200 else a
    return f"[{n}] {head}\nAbstract: {a or '(sin abstract)'}"


def _prompts_sistema():
    """Lee SYSTEM_RAG y SYSTEM_KAG de web/lib/prompt.ts para reconstruir el prompt completo."""
    import re
    src = (ROOT / 'web' / 'lib' / 'prompt.ts').read_text(encoding='utf-8')
    rag = re.search(r'export const SYSTEM_RAG = `(.*?)`;', src, re.S).group(1)
    kag = re.search(r'export const SYSTEM_KAG = `(.*?)`;', src, re.S).group(1).replace('${SYSTEM_RAG}', rag)
    return {'rag': rag, 'kag': kag}


def prompt_usuario(pregunta, bloques, conexiones):
    """Copia de buildUserPrompt() en web/lib/prompt.ts."""
    conn = ('\n\nCONEXIONES DEL GRAFO:\n' + '\n'.join(conexiones)) if conexiones else ''
    evidencia = "\n\n".join(bloques)
    return f"EVIDENCIA:\n{evidencia}{conn}\n\nPREGUNTA: {pregunta}"


_CLIENTE = None


def estimar_tokens(modo, pregunta, bloques, conexiones, respuesta):
    """Respaldo cuando el chat no reporta usageMetadata (versión desplegada sin el cambio):
    cuenta tokens con countTokens de Gemini (gratis) sobre el prompt reconstruido y la respuesta.
    No incluye tokens de razonamiento."""
    global _CLIENTE
    from google import genai
    key = os.environ.get('JUEZ_API_KEY') or os.environ.get('GOOGLE_API_KEY')
    if not key:
        return None
    if _CLIENTE is None:
        _CLIENTE = genai.Client(api_key=key)
    modelo = os.environ.get('LLM_MODEL', 'gemini-3.5-flash-lite')
    sistema = _prompts_sistema()[modo]
    entrada = sistema + '\n\n' + prompt_usuario(pregunta, bloques, conexiones)
    p = _CLIENTE.models.count_tokens(model=modelo, contents=entrada).total_tokens
    o = _CLIENTE.models.count_tokens(model=modelo, contents=respuesta).total_tokens if respuesta else 0
    return {'prompt': p, 'output': o, 'thoughts': None, 'total': p + o, 'fuente': 'estimado_countTokens'}
