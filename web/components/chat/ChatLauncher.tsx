'use client';
import CloseIcon from '@mui/icons-material/Close';
import OpenInFullIcon from '@mui/icons-material/OpenInFull';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { Box, Drawer, Fab, IconButton, Tooltip, Typography } from '@mui/material';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HORUS } from '@/components/theme';
import { useChat } from './ChatContext';
import { BotAvatar, Composer, Messages, ModeSwitch } from './ChatThread';

// Botón flotante + panel lateral: el chat está a mano en cualquier vista sin tapar el contenido.
export default function ChatLauncher() {
  const pathname = usePathname();
  const { drawerOpen, setDrawerOpen, turns, reset, busy } = useChat();
  if (pathname?.startsWith('/asistente') || pathname?.startsWith('/acceso')) return null;

  return (
    <>
      {!drawerOpen && (
        <Fab
          variant="extended"
          onClick={() => setDrawerOpen(true)}
          aria-label="Abrir asistente"
          sx={{
            position: 'fixed',
            right: { xs: 16, md: 28 },
            bottom: { xs: 16, md: 28 },
            bgcolor: HORUS.green,
            color: '#fff',
            textTransform: 'none',
            fontWeight: 700,
            gap: 1,
            pl: 1,
            '&:hover': { bgcolor: '#7E9C31' },
            zIndex: 1200,
          }}
        >
          <BotAvatar size={30} />
          {turns.length ? 'Seguir conversación' : 'Pregúntale a HORUS'}
        </Fab>
      )}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: '100%', sm: 440 }, bgcolor: '#F4F5F2' } } }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Box sx={{ bgcolor: HORUS.navy, color: '#fff', px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.2 }}>
            <BotAvatar size={34} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, lineHeight: 1.2 }}>Asistente HORUS</Typography>
              <Typography sx={{ fontSize: 12, opacity: 0.8 }}>Respuestas con fuentes de la Facultad</Typography>
            </Box>
            {turns.length > 0 && (
              <Tooltip title="Nueva conversación">
                <span>
                  <IconButton size="small" color="inherit" onClick={reset} disabled={busy} aria-label="Nueva conversación">
                    <RestartAltIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            )}
            <Tooltip title="Abrir en pantalla completa (con grafo y fuentes)">
              <IconButton
                size="small"
                color="inherit"
                component={Link}
                href="/asistente"
                onClick={() => setDrawerOpen(false)}
                aria-label="Pantalla completa"
              >
                <OpenInFullIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <IconButton size="small" color="inherit" onClick={() => setDrawerOpen(false)} aria-label="Cerrar">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <Box sx={{ px: 2, pt: 1.5, display: 'flex', justifyContent: 'center' }}>
            <ModeSwitch compact />
          </Box>
          <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 1 }}>
            <Messages compact />
          </Box>
          <Box sx={{ p: 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#fff' }}>
            <Composer autoFocus />
          </Box>
        </Box>
      </Drawer>
    </>
  );
}
