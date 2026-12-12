'use client';
import SendIcon from '@mui/icons-material/Send';
import SmartToyIcon from '@mui/icons-material/SmartToyOutlined';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  IconButton,
  Link as MuiLink,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Fragment, useEffect, useRef, useState } from 'react';
import MiniGraph, { type GEdge, type GNode } from '@/components/MiniGraph';
import Shell from '@/components/Shell';
import { HORUS, typeLabel } from '@/components/theme';

type Mode = 'rag' | 'kag';
type Source = {
  n: number;
  paper_id: string;
  title: string;
  year: number | null;
  document_type: string;
  journal: string | null;
  doi: string | null;
  authors: string[];
  abstract: string;
  similarity?: number;
  ppr?: number;
  score?: number;
  seed?: boolean;
};
type Turn = {
  question: string;
  mode: Mode;
  answer: string;
  sources: Source[];
  connections?: string[];
  graph?: { nodes: GNode[]; edges: GEdge[] };
  status: 'buscando' | 'escribiendo' | 'listo' | 'error';
  error?: string;
  invalid?: number[];
  ms?: number;
};

const EXAMPLES = [
  '¿Qué trabajos usan aprendizaje profundo para predecir la calidad del aire en Bogotá?',
  '¿Qué se ha investigado sobre riesgo sísmico y resiliencia urbana?',
  'Optimización multiobjetivo con algoritmos genéticos en logística',
  'Which papers study hydrogen storage materials?',
];

// Fórmulas LaTeX: $$…$$ y \[…\] en bloque; $…$ y \(…\) en línea. El $ de apertura no
// puede ir seguido de espacio ni el de cierre de un dígito, para no confundir precios ($5).
const MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)[^$\n]+?(?<!\s)\$(?!\d))/g;

function mathPart(part: string): { tex: string; display: boolean } | null {
  if (part.length > 4 && part.startsWith('$$') && part.endsWith('$$')) return { tex: part.slice(2, -2), display: true };
  if (part.startsWith('\\[') && part.endsWith('\\]')) return { tex: part.slice(2, -2), display: true };
  if (part.startsWith('\\(') && part.endsWith('\\)')) return { tex: part.slice(2, -2), display: false };
  if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) return { tex: part.slice(1, -1), display: false };
  return null;
}

function TexMath({ tex, display }: { tex: string; display: boolean }) {
  const html = katex.renderToString(tex.trim(), { throwOnError: false, displayMode: display, strict: 'ignore' });
  return (
    <Box
      component="span"
      sx={display ? { display: 'block', overflowX: 'auto', my: 0.5 } : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// Markdown mínimo: párrafos, viñetas, **negrita**, fórmulas LaTeX y citas [n] clicables.
function Answer({ text, onCite, valid }: { text: string; onCite: (n: number) => void; valid: number }) {
  const inline = (line: string, key: string) =>
    line.split(MATH_RE).flatMap((seg, si) => {
      const m = mathPart(seg);
      if (m) return [<TexMath key={`${key}-m${si}`} tex={m.tex} display={m.display} />];
      return rich(seg, `${key}-${si}`);
    });
  const rich = (line: string, key: string) =>
    line.split(/(\*\*[^*]+\*\*|\[\d+\])/g).map((part, i) => {
      const cite = part.match(/^\[(\d+)\]$/);
      if (cite) {
        const n = Number(cite[1]);
        if (n < 1 || n > valid) return null;
        return (
          <Chip
            key={`${key}-${i}`}
            label={n}
            size="small"
            onClick={() => onCite(n)}
            sx={{ height: 18, fontSize: 11, mx: 0.25, bgcolor: HORUS.green, color: '#fff', cursor: 'pointer' }}
          />
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) return <b key={`${key}-${i}`}>{part.slice(2, -2)}</b>;
      return <Fragment key={`${key}-${i}`}>{part}</Fragment>;
    });
  // Une en una sola línea las fórmulas de bloque que ocupan varias líneas.
  const joined = text.replace(/\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]/g, (m) => m.replace(/\s*\n\s*/g, ' '));
  const blocks = joined.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, bi) => {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*([-*•]|\d+\.)\s/.test(l))) {
          return (
            <Box component="ul" key={bi} sx={{ my: 0.5, pl: 3 }}>
              {lines.map((l, li) => (
                <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s/, ''), `${bi}-${li}`)}</li>
              ))}
            </Box>
          );
        }
        return (
          <Typography key={bi} component="div" variant="body2" sx={{ mb: 1, lineHeight: 1.65 }}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {inline(l, `${bi}-${li}`)}
              </Fragment>
            ))}
          </Typography>
        );
      })}
    </>
  );
}

function SourceCard({ s, highlighted, mode }: { s: Source; highlighted: boolean; mode: Mode }) {
  return (
    <Paper
      id={`fuente-${s.n}`}
      variant="outlined"
      sx={{ p: 1.5, mb: 1, borderColor: highlighted ? HORUS.green : 'divider', borderWidth: highlighted ? 2 : 1 }}
    >
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <Chip label={s.n} size="small" sx={{ bgcolor: HORUS.green, color: '#fff', fontWeight: 700 }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
            {s.doi ? (
              <MuiLink href={`https://doi.org/${s.doi}`} target="_blank" rel="noopener" color="inherit">
                {s.title}
              </MuiLink>
            ) : (
              s.title
            )}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            {[s.year, typeLabel(s.document_type), s.journal].filter(Boolean).join(' · ')}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            {s.authors.slice(0, 3).join('; ')}
            {s.authors.length > 3 ? ' et al.' : ''}
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
            {s.similarity != null && <Chip size="small" variant="outlined" label={`coseno ${s.similarity.toFixed(2)}`} />}
            {mode === 'kag' && s.score != null && <Chip size="small" variant="outlined" label={`puntaje ${s.score.toFixed(2)}`} />}
            {mode === 'kag' && (s.seed ? <Chip size="small" color="primary" label="semilla" /> : <Chip size="small" label="vía grafo" />)}
          </Box>
          <Tooltip title={s.abstract} placement="left">
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: 'text.secondary', cursor: 'help' }}>
              {s.abstract.slice(0, 160)}…
            </Typography>
          </Tooltip>
        </Box>
      </Box>
    </Paper>
  );
}

export default function AsistentePage() {
  const [mode, setMode] = useState<Mode>('rag');
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const busy = turns.some((t) => t.status === 'buscando' || t.status === 'escribiendo');
  const current = turns[selected ?? turns.length - 1];

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setSelected(null);
    const history = turns
      .filter((t) => t.status === 'listo')
      .slice(-3)
      .flatMap((t) => [
        { role: 'user' as const, content: t.question },
        { role: 'assistant' as const, content: t.answer },
      ]);
    const idx = turns.length;
    const update = (patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) =>
      setTurns((all) => all.map((t, i) => (i === idx ? { ...t, ...(typeof patch === 'function' ? patch(t) : patch) } : t)));
    setTurns((all) => [...all, { question: q, mode, answer: '', sources: [], status: 'buscando' }]);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, mode, history }),
      });
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? 'Acceso vencido: recarga la página.' : `Error ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line);
          if (ev.type === 'sources') update({ sources: ev.sources, connections: ev.connections, graph: ev.graph, status: 'escribiendo' });
          else if (ev.type === 'token') update((t) => ({ answer: t.answer + ev.text }));
          else if (ev.type === 'done') update({ status: 'listo', invalid: ev.invalid, ms: ev.total_ms });
          else if (ev.type === 'error') update({ status: 'error', error: ev.message });
        }
      }
      update((t) => (t.status === 'escribiendo' ? { status: 'listo' } : {}));
    } catch (err) {
      update({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  }

  const cite = (turnIndex: number, n: number) => {
    setSelected(turnIndex);
    setHighlight(n);
    setTimeout(() => {
      document.getElementById(`fuente-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  return (
    <Shell active="asistente">
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '3fr 2fr' }, gap: 2, alignItems: 'start' }}>
        <Paper sx={{ p: 2.5, minHeight: 520, display: 'flex', flexDirection: 'column' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
              <Box sx={{ bgcolor: HORUS.green, color: '#fff', borderRadius: 1, p: 0.6, display: 'flex' }}>
                <SmartToyIcon fontSize="small" />
              </Box>
              <Typography variant="h6">Asistente de investigación</Typography>
            </Box>
            <ToggleButtonGroup size="small" exclusive value={mode} onChange={(_, v) => v && setMode(v)}>
              <ToggleButton value="rag">RAG · buscar en papers</ToggleButton>
              <ToggleButton value="kag">KAG · explorar conexiones</ToggleButton>
              <Tooltip title="Próximamente">
                <span>
                  <ToggleButton value="agentes" disabled>
                    Agentes
                  </ToggleButton>
                </span>
              </Tooltip>
            </ToggleButtonGroup>
          </Box>

          <Box sx={{ flex: 1, overflowY: 'auto', maxHeight: 620, pr: 1 }}>
            {!turns.length && (
              <Box sx={{ color: 'text.secondary' }}>
                <Typography variant="body2" sx={{ mb: 1.5 }}>
                  Pregunta en español o inglés. <b>RAG</b> busca los papers más parecidos a tu pregunta y responde citándolos.{' '}
                  <b>KAG</b> además recorre el grafo de conocimiento (conceptos, coautoría y similitud) y explica cómo se conectan.
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {EXAMPLES.map((e) => (
                    <Chip key={e} label={e} onClick={() => ask(e)} variant="outlined" sx={{ height: 'auto', py: 0.5, '& .MuiChip-label': { whiteSpace: 'normal' } }} />
                  ))}
                </Box>
              </Box>
            )}
            {turns.map((t, i) => (
              <Box key={i} sx={{ mb: 2.5 }} onClick={() => setSelected(i)}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                  <Box sx={{ bgcolor: HORUS.navy, color: '#fff', px: 1.5, py: 1, borderRadius: 2, maxWidth: '85%', fontSize: 14 }}>
                    {t.question}
                    <Typography variant="caption" sx={{ display: 'block', opacity: 0.7 }}>
                      {t.mode.toUpperCase()}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={{ borderLeft: `3px solid ${HORUS.green}`, pl: 1.5 }}>
                  {t.status === 'buscando' && (
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary', fontSize: 14 }}>
                      <CircularProgress size={16} /> {t.mode === 'kag' ? 'Buscando y recorriendo el grafo…' : 'Buscando papers…'}
                    </Box>
                  )}
                  {t.answer && <Answer text={t.answer} valid={t.sources.length} onCite={(n) => cite(i, n)} />}
                  {t.status === 'error' && <Alert severity="error">{t.error}</Alert>}
                  {t.status === 'listo' && (
                    <Typography variant="caption" color="text.secondary">
                      {t.sources.length} fuentes · {t.ms ? `${(t.ms / 1000).toFixed(1)} s` : ''}
                      {t.invalid?.length ? ` · se omitieron citas inexistentes: ${t.invalid.join(', ')}` : ''}
                    </Typography>
                  )}
                </Box>
              </Box>
            ))}
            <div ref={bottom} />
          </Box>

          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            sx={{ display: 'flex', gap: 1, mt: 2 }}
          >
            <TextField
              fullWidth
              size="small"
              placeholder="Escribe tu pregunta sobre la producción de la Facultad…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              multiline
              maxRows={4}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
            />
            <IconButton type="submit" color="primary" disabled={busy || !input.trim()} aria-label="Enviar">
              <SendIcon />
            </IconButton>
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, position: { md: 'sticky' }, top: 16 }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>
            Fuentes {current ? `· ${current.mode.toUpperCase()}` : ''}
          </Typography>
          {!current?.sources.length && (
            <Typography variant="body2" color="text.secondary">
              Aquí aparecen los papers que usó la respuesta. Haz clic en una cita para resaltarla.
            </Typography>
          )}
          {current?.mode === 'kag' && current.graph && current.graph.nodes.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <MiniGraph
                nodes={current.graph.nodes}
                edges={current.graph.edges}
                numbers={new Map(current.sources.map((s) => [s.paper_id, s.n]))}
              />
            </Box>
          )}
          {current?.sources.map((s) => (
            <SourceCard key={s.paper_id} s={s} mode={current.mode} highlighted={highlight === s.n && selected !== null} />
          ))}
        </Paper>
      </Box>
    </Shell>
  );
}
