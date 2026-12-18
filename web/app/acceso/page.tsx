'use client';
import LockIcon from '@mui/icons-material/LockOutlined';
import { Alert, Box, Button, Paper, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { HORUS } from '@/components/theme';

export default function AccesoPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch('/api/acceso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    setBusy(false);
    if (!res.ok) return setError(true);
    const next = new URLSearchParams(window.location.search).get('siguiente') ?? '/';
    window.location.href = next.startsWith('/') && !next.startsWith('//') ? next : '/';
  }
  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: `linear-gradient(${HORUS.navy}, ${HORUS.navyDeep})`, p: 2 }}>
      <Paper component="form" onSubmit={submit} sx={{ p: 4, width: '100%', maxWidth: 380, textAlign: 'center' }}>
        <Box sx={{ bgcolor: HORUS.green, color: '#fff', borderRadius: '50%', width: 48, height: 48, display: 'grid', placeItems: 'center', mx: 'auto', mb: 2 }}>
          <LockIcon />
        </Box>
        <Typography variant="h6">HORUS · prototipo académico</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Acceso restringido. Escribe el código que te compartieron.
        </Typography>
        <TextField fullWidth size="small" type="password" label="Código de acceso" value={code} onChange={(e) => { setCode(e.target.value); setError(false); }} />
        {error && <Alert severity="error" sx={{ mt: 2 }}>Código incorrecto</Alert>}
        <Button type="submit" variant="contained" fullWidth sx={{ mt: 2 }} disabled={busy || !code}>
          Entrar
        </Button>
      </Paper>
    </Box>
  );
}
