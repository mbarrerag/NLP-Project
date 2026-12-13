'use client';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Box, Button, Chip, Link as MuiLink, Paper, Tooltip, Typography } from '@mui/material';
import { useState } from 'react';
import { useChat, type Mode, type Source } from '@/components/chat/ChatContext';
import { Composer, Messages, MODE_INFO, ModeSwitch } from '@/components/chat/ChatThread';
import MiniGraph from '@/components/MiniGraph';
import Shell from '@/components/Shell';
import { HORUS, typeLabel } from '@/components/theme';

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
  const { turns, mode, reset, busy } = useChat();
  const [selected, setSelected] = useState<number | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const current = turns[selected ?? turns.length - 1];

  const cite = (turnIndex: number, n: number) => {
    setSelected(turnIndex);
    setHighlight(n);
    setTimeout(() => {
      document.getElementById(`fuente-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  return (
    <Shell active="asistente">
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: turns.length ? '3fr 2fr' : '1fr' }, gap: 2, alignItems: 'start' }}>
        <Paper
          sx={{
            display: 'flex',
            flexDirection: 'column',
            height: { md: 'calc(100vh - 120px)' },
            minHeight: 560,
            maxHeight: { md: 820 },
            bgcolor: '#F7F8F5',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              flexWrap: 'wrap',
              px: 2.5,
              py: 1.5,
              bgcolor: '#fff',
              borderBottom: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box>
              <Typography variant="h6">Asistente de investigación</Typography>
              <Typography variant="caption" color="text.secondary">
                {MODE_INFO[mode].help}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ModeSwitch />
              {turns.length > 0 && (
                <Tooltip title="Nueva conversación">
                  <span>
                    <Button size="small" startIcon={<RestartAltIcon />} onClick={() => { reset(); setSelected(null); }} disabled={busy}>
                      Nueva
                    </Button>
                  </span>
                </Tooltip>
              )}
            </Box>
          </Box>
          <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 1.5, sm: 3 }, py: 1.5 }}>
            <Messages onCite={cite} onSelect={setSelected} selected={selected ?? turns.length - 1} />
          </Box>
          <Box sx={{ px: { xs: 1.5, sm: 3 }, pb: 2, pt: 1 }}>
            <Composer placeholder="Escribe tu pregunta sobre la producción de la Facultad…" />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center', mt: 0.8 }}>
              Las respuestas se generan con IA a partir de los resúmenes; revisa siempre las fuentes citadas.
            </Typography>
          </Box>
        </Paper>

        {turns.length > 0 && (
          <Paper sx={{ p: 2.5, position: { md: 'sticky' }, top: 16, maxHeight: { md: 'calc(100vh - 120px)' }, overflowY: 'auto' }}>
            <Typography variant="h6" sx={{ mb: 1.5 }}>
              Fuentes {current ? `· ${MODE_INFO[current.mode].label}` : ''}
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
        )}
      </Box>
    </Shell>
  );
}
