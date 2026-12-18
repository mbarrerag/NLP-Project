'use client';
import SendIcon from '@mui/icons-material/Send';
import { Box, Chip, IconButton, InputBase, Paper, Typography } from '@mui/material';
import { useState } from 'react';
import { HORUS } from '@/components/theme';
import { useChat } from './ChatContext';
import { BotAvatar, SUGGESTIONS } from './ChatThread';

// Acceso al chat dentro de la vista Productos: visible, pero del tamaño de una tarjeta más.
export default function AskBar() {
  const { ask, busy, setDrawerOpen } = useChat();
  const [q, setQ] = useState('');
  const go = (text: string, mode?: 'rag' | 'kag') => {
    if (!text.trim() || busy) return;
    setDrawerOpen(true);
    ask(text, mode);
    setQ('');
  };
  return (
    <Paper sx={{ p: { xs: 2, sm: 2.5 }, mb: 2, borderLeft: `4px solid ${HORUS.green}` }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: { xs: 'wrap', md: 'nowrap' } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: { md: 290 } }}>
          <BotAvatar size={40} />
          <Box>
            <Typography sx={{ fontWeight: 700, color: HORUS.navy, lineHeight: 1.2 }}>Pregúntale a HORUS</Typography>
            <Typography variant="caption" color="text.secondary">
              Respuestas con IA citando papers de la Facultad
            </Typography>
          </Box>
        </Box>
        <Box
          component="form"
          onSubmit={(e) => {
            e.preventDefault();
            go(q);
          }}
          sx={{
            flex: 1,
            minWidth: 240,
            display: 'flex',
            alignItems: 'center',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 6,
            pl: 2,
            pr: 0.5,
            '&:focus-within': { borderColor: HORUS.green },
          }}
        >
          <InputBase
            fullWidth
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ej.: ¿qué se ha investigado sobre energía solar en Colombia?"
            sx={{ fontSize: 14, py: 0.8 }}
            inputProps={{ 'aria-label': 'Pregunta para el asistente', maxLength: 800 }}
          />
          <IconButton type="submit" size="small" disabled={busy || !q.trim()} aria-label="Preguntar" sx={{ color: HORUS.green }}>
            <SendIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 0.8, flexWrap: 'wrap', mt: 1.5, pl: { md: '56px' } }}>
        {SUGGESTIONS.slice(0, 3).map((s) => (
          <Chip
            key={s.text}
            label={s.text}
            size="small"
            variant="outlined"
            onClick={() => go(s.text, s.mode)}
            sx={{ maxWidth: '100%', '&:hover': { borderColor: HORUS.green } }}
          />
        ))}
      </Box>
    </Paper>
  );
}
