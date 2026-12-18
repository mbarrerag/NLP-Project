'use client';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import HubIcon from '@mui/icons-material/HubOutlined';
import ManageSearchIcon from '@mui/icons-material/ManageSearch';
import SendIcon from '@mui/icons-material/Send';
import {
  Alert,
  Avatar,
  Box,
  ButtonBase,
  CircularProgress,
  IconButton,
  InputBase,
  Link as MuiLink,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { HORUS, SERIF } from '@/components/theme';
import Answer from './Answer';
import { useChat, type Mode, type Turn } from './ChatContext';

export const SUGGESTIONS: { text: string; mode: Mode }[] = [
  { text: '¿Qué trabajos usan aprendizaje profundo para predecir la calidad del aire en Bogotá?', mode: 'rag' },
  { text: '¿Qué tesis de maestría estudian el tratamiento de aguas residuales?', mode: 'rag' },
  { text: '¿Cómo se conectan los trabajos de movilidad urbana con los de calidad del aire?', mode: 'kag' },
  { text: 'Which papers study hydrogen storage materials?', mode: 'rag' },
];

export const MODE_INFO: Record<Mode, { label: string; tag: string; help: string }> = {
  rag: {
    label: 'Buscar en papers',
    tag: 'RAG',
    help: 'Encuentra los papers más parecidos a tu pregunta y responde citándolos.',
  },
  kag: {
    label: 'Explorar conexiones',
    tag: 'KAG',
    help: 'Además recorre el grafo (conceptos, coautoría y similitud) y explica cómo se relacionan los trabajos.',
  },
};

export function ModeSwitch({ size = 'small', compact = false }: { size?: 'small' | 'medium'; compact?: boolean }) {
  const { mode, setMode, busy } = useChat();
  return (
    <ToggleButtonGroup
      size={size}
      exclusive
      value={mode}
      onChange={(_, v) => v && setMode(v)}
      disabled={busy}
      sx={{ bgcolor: '#fff', '& .MuiToggleButton-root': { px: 1.5, gap: 0.6, borderRadius: 5 } }}
    >
      {(['rag', 'kag'] as const).map((m) => (
        <Tooltip key={m} title={MODE_INFO[m].help}>
          <ToggleButton value={m}>
            {m === 'rag' ? <ManageSearchIcon fontSize="small" /> : <HubIcon fontSize="small" />}
            {compact ? (m === 'rag' ? 'Buscar' : 'Conexiones') : MODE_INFO[m].label}
          </ToggleButton>
        </Tooltip>
      ))}
      {!compact && (
        <Tooltip title="Próximamente">
          <span>
            <ToggleButton value="agentes" disabled>
              Agentes
            </ToggleButton>
          </span>
        </Tooltip>
      )}
    </ToggleButtonGroup>
  );
}

export function BotAvatar({ size = 32 }: { size?: number }) {
  return (
    <Avatar sx={{ bgcolor: HORUS.green, width: size, height: size }}>
      <AutoAwesomeIcon sx={{ fontSize: size * 0.55 }} />
    </Avatar>
  );
}

function Welcome({ compact }: { compact: boolean }) {
  const { ask } = useChat();
  return (
    <Box sx={{ textAlign: 'center', py: compact ? 2 : 4, px: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5 }}>
        <BotAvatar size={compact ? 44 : 56} />
      </Box>
      <Typography sx={{ fontFamily: SERIF, fontSize: compact ? 20 : 24, fontWeight: 700, color: HORUS.navy }}>
        Hola, soy el asistente de HORUS
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, mx: 'auto', mt: 0.5, mb: 2.5 }}>
        Pregúntame en español o inglés sobre la producción de la Facultad de Ingeniería. Respondo citando los papers que
        encuentro, y puedo mostrarte cómo se conectan.
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: compact ? '1fr' : '1fr 1fr' },
          gap: 1,
          textAlign: 'left',
          maxWidth: 680,
          mx: 'auto',
        }}
      >
        {SUGGESTIONS.map((s) => (
          <ButtonBase
            key={s.text}
            onClick={() => ask(s.text, s.mode)}
            sx={{
              justifyContent: 'flex-start',
              textAlign: 'left',
              p: 1.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: '#fff',
              gap: 1,
              alignItems: 'flex-start',
              transition: 'border-color .15s, box-shadow .15s',
              '&:hover': { borderColor: HORUS.green, boxShadow: '0 2px 8px rgba(0,0,0,.06)' },
            }}
          >
            {s.mode === 'kag' ? (
              <HubIcon fontSize="small" sx={{ color: HORUS.green, mt: 0.2 }} />
            ) : (
              <ManageSearchIcon fontSize="small" sx={{ color: HORUS.green, mt: 0.2 }} />
            )}
            <Typography variant="body2" sx={{ lineHeight: 1.4 }}>
              {s.text}
            </Typography>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}

function CompactSources({ turn }: { turn: Turn }) {
  if (!turn.sources.length) return null;
  return (
    <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {turn.sources.map((s) => (
        <Box key={s.paper_id} id={`mini-fuente-${s.n}`} sx={{ display: 'flex', gap: 0.8, fontSize: 12, lineHeight: 1.35 }}>
          <Box
            sx={{
              flex: 'none',
              width: 18,
              height: 18,
              borderRadius: '50%',
              bgcolor: HORUS.green,
              color: '#fff',
              fontSize: 11,
              fontWeight: 700,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {s.n}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            {s.doi ? (
              <MuiLink href={`https://doi.org/${s.doi}`} target="_blank" rel="noopener" color="inherit">
                {s.title}
              </MuiLink>
            ) : (
              s.title
            )}
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {s.year ? ` · ${s.year}` : ''}
            </Box>
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function Messages({
  compact = false,
  onCite,
  onSelect,
  selected,
}: {
  compact?: boolean;
  onCite?: (turn: number, n: number) => void;
  onSelect?: (turn: number) => void;
  selected?: number | null;
}) {
  const { turns } = useChat();
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (turns.length) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns.length]);

  if (!turns.length) return <Welcome compact={compact} />;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, py: 1 }}>
      {turns.map((t, i) => (
        <Box key={i} onClick={() => onSelect?.(i)}>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.2 }}>
            <Box
              sx={{
                bgcolor: HORUS.navy,
                color: '#fff',
                px: 1.8,
                py: 1.1,
                borderRadius: '18px 18px 4px 18px',
                maxWidth: '85%',
                fontSize: 14,
              }}
            >
              {t.question}
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.2, alignItems: 'flex-start' }}>
            <BotAvatar size={28} />
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                bgcolor: '#fff',
                border: '1px solid',
                borderColor: selected === i && !compact ? HORUS.green : 'divider',
                borderRadius: '4px 18px 18px 18px',
                px: 1.8,
                py: 1.2,
              }}
            >
              <Typography variant="caption" sx={{ color: HORUS.green, fontWeight: 700, display: 'block', mb: 0.3 }}>
                {MODE_INFO[t.mode].label} · {MODE_INFO[t.mode].tag}
              </Typography>
              {t.status === 'buscando' && (
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary', fontSize: 14 }}>
                  <CircularProgress size={14} /> {t.mode === 'kag' ? 'Buscando y recorriendo el grafo…' : 'Buscando papers…'}
                </Box>
              )}
              {t.answer && (
                <Answer
                  text={t.answer}
                  valid={t.sources.length}
                  onCite={(n) => {
                    if (onCite) onCite(i, n);
                    else document.getElementById(`mini-fuente-${n}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }}
                />
              )}
              {t.status === 'escribiendo' && !t.answer && (
                <Typography variant="body2" color="text.secondary">
                  Escribiendo…
                </Typography>
              )}
              {t.status === 'error' && <Alert severity="error">{t.error}</Alert>}
              {t.status === 'listo' && (
                <Typography variant="caption" color="text.secondary">
                  {t.sources.length} fuentes{t.ms ? ` · ${(t.ms / 1000).toFixed(1)} s` : ''}
                  {t.invalid?.length ? ` · se omitieron citas inexistentes: ${t.invalid.join(', ')}` : ''}
                </Typography>
              )}
              {compact && t.status === 'listo' && <CompactSources turn={t} />}
            </Box>
          </Box>
        </Box>
      ))}
      <div ref={bottom} />
    </Box>
  );
}

export function Composer({ autoFocus = false, placeholder }: { autoFocus?: boolean; placeholder?: string }) {
  const { ask, busy } = useChat();
  const [input, setInput] = useState('');
  const send = () => {
    if (!input.trim() || busy) return;
    ask(input);
    setInput('');
  };
  return (
    <Box
      component="form"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      sx={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 1,
        bgcolor: '#fff',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 6,
        pl: 2,
        pr: 0.75,
        py: 0.75,
        boxShadow: '0 2px 10px rgba(0,0,0,.06)',
        '&:focus-within': { borderColor: HORUS.green },
      }}
    >
      <InputBase
        fullWidth
        multiline
        maxRows={5}
        autoFocus={autoFocus}
        placeholder={placeholder ?? 'Escribe tu pregunta…'}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        sx={{ fontSize: 15, py: 0.6 }}
        inputProps={{ 'aria-label': 'Pregunta para el asistente', maxLength: 800 }}
      />
      <IconButton
        type="submit"
        disabled={busy || !input.trim()}
        aria-label="Enviar"
        sx={{
          bgcolor: HORUS.green,
          color: '#fff',
          '&:hover': { bgcolor: '#7E9C31' },
          '&.Mui-disabled': { bgcolor: '#E3E3E3', color: '#9E9E9E' },
        }}
      >
        {busy ? <CircularProgress size={20} color="inherit" /> : <SendIcon fontSize="small" />}
      </IconButton>
    </Box>
  );
}
