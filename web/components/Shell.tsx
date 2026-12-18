'use client';
import ChatIcon from '@mui/icons-material/ChatOutlined';
import HubIcon from '@mui/icons-material/HubOutlined';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooksOutlined';
import MenuBookIcon from '@mui/icons-material/MenuBookOutlined';
import PeopleIcon from '@mui/icons-material/PeopleAltOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { Alert, Box, Container, IconButton, InputBase, Link as MuiLink, Typography } from '@mui/material';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { HORUS } from './theme';

export type Stats = {
  total: number;
  with_doi: number;
  authors: number;
  journals: number;
  by_type: { type: string; n: number }[];
  by_year: { year: number; n: number }[];
  top_journals: { journal: string; n: number }[];
  graph: { nodes: number; edges: number; by_source: Record<string, number> };
};

const fmt = (n?: number) => (n == null ? '…' : n.toLocaleString('en-US'));

let statsPromise: Promise<Stats | null> | null = null;

export function useStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    statsPromise ??= fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    statsPromise.then(setStats);
  }, []);
  return stats;
}

function UnalBar() {
  return (
    <Box sx={{ bgcolor: HORUS.black, color: '#fff' }}>
      <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'stretch', minHeight: 72 }}>
        <Box
          sx={{
            bgcolor: '#3A3A3A',
            px: 2.5,
            py: 1.2,
            mr: 3,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            lineHeight: 1.05,
          }}
        >
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5 }}>UNIVERSIDAD</Typography>
          <Typography sx={{ fontSize: 22, fontWeight: 700, letterSpacing: 1 }}>NACIONAL</Typography>
          <Typography sx={{ fontSize: 11, letterSpacing: 1.5 }}>DE COLOMBIA</Typography>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0.5 }}>
          <Typography sx={{ fontSize: 18 }}>horus · prototipo académico</Typography>
          <Box sx={{ display: 'flex', gap: 2.5, fontSize: 12, fontWeight: 700, letterSpacing: 0.3 }}>
            <MuiLink component={Link} href="/" color="inherit" underline="hover">
              INVESTIGACIÓN
            </MuiLink>
            <MuiLink component={Link} href="/asistente" color="inherit" underline="hover">
              ASISTENTE
            </MuiLink>
            <MuiLink href="https://horus.unal.edu.co" color="inherit" underline="hover" target="_blank" rel="noopener">
              HORUS OFICIAL
            </MuiLink>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}

type Card = { key: string; title: string; value?: number; sub?: string; href: string; icon: React.ReactNode };

export default function Shell({
  active,
  children,
  onSearch,
  searchPlaceholder,
}: {
  active: 'productos' | 'asistente';
  children: React.ReactNode;
  onSearch?: (q: string) => void;
  searchPlaceholder?: string;
}) {
  const stats = useStats();
  const [q, setQ] = useState('');
  const cards: Card[] = [
    { key: 'productos', title: 'Productos', value: stats?.total, sub: `Con DOI ${fmt(stats?.with_doi)}`, href: '/', icon: <LibraryBooksIcon /> },
    { key: 'autores', title: 'Autores', value: stats?.authors, href: '/', icon: <PeopleIcon /> },
    { key: 'revistas', title: 'Revistas y eventos', value: stats?.journals, href: '/', icon: <MenuBookIcon /> },
    { key: 'grafo', title: 'Conexiones del grafo', value: stats?.graph?.edges, href: '/asistente', icon: <HubIcon /> },
    { key: 'asistente', title: 'Asistente RAG / KAG', sub: 'Pregunta en español o inglés', href: '/asistente', icon: <ChatIcon /> },
  ];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: HORUS.page, display: 'flex', flexDirection: 'column' }}>
      <UnalBar />
      <Box
        sx={{
          color: '#fff',
          background: `radial-gradient(ellipse at 70% 0%, #2B4A7A 0%, ${HORUS.navy} 45%, ${HORUS.navyDeep} 100%)`,
          pb: 2,
        }}
      >
        <Container maxWidth="lg">
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2, pt: 3, flexWrap: 'wrap' }}>
            <Typography sx={{ fontSize: 30, fontWeight: 800, letterSpacing: 1 }}>
              HORUS{' '}
              <Box component="span" sx={{ bgcolor: '#fff', color: HORUS.navy, px: 0.8, borderRadius: 0.5 }}>
                UNAL
              </Box>
            </Typography>
            {onSearch && (
              <Box
                component="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearch(q);
                }}
                sx={{ bgcolor: '#fff', borderRadius: 1, display: 'flex', alignItems: 'center', width: { xs: '100%', sm: 420 } }}
              >
                <InputBase
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={searchPlaceholder ?? 'Buscar productos'}
                  sx={{ px: 1.5, py: 0.5, flex: 1, fontSize: 14 }}
                  inputProps={{ 'aria-label': searchPlaceholder ?? 'Buscar productos' }}
                />
                <IconButton type="submit" size="small" aria-label="Buscar">
                  <SearchIcon fontSize="small" />
                </IconButton>
              </Box>
            )}
          </Box>
          <Typography variant="h5" sx={{ textAlign: 'center', fontWeight: 700, mt: 2.5, mb: 2.5 }}>
            Facultad de Ingeniería · Sede Bogotá
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'center', flexWrap: 'wrap' }}>
            {cards.map((c) => {
              const on = c.key === active || (active === 'productos' && c.key === 'productos');
              return (
                <Box
                  key={c.key}
                  component={Link}
                  href={c.href}
                  sx={{
                    width: 150,
                    minHeight: 120,
                    p: 1.5,
                    borderRadius: 1,
                    bgcolor: on ? HORUS.green : HORUS.navy,
                    border: on ? '2px solid #fff' : '1px solid rgba(255,255,255,.08)',
                    color: '#fff',
                    textDecoration: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.5,
                    transition: 'transform .15s',
                    '&:hover': { transform: 'translateY(-2px)' },
                  }}
                >
                  {c.icon}
                  <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.15 }}>{c.title}</Typography>
                  {c.value !== undefined || c.key !== 'asistente' ? (
                    <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}>{fmt(c.value)}</Typography>
                  ) : null}
                  {c.sub && <Typography sx={{ fontSize: 11, opacity: 0.9 }}>{c.sub}</Typography>}
                </Box>
              );
            })}
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2, fontSize: 12, flexWrap: 'wrap', gap: 1 }}>
            <span>
              <b>Investigación:</b> / Facultad de Ingeniería / {active === 'asistente' ? 'Asistente' : 'Productos'}
            </span>
            <span>Corpus: bibliografía HORUS Bogotá Ingeniería · 20 051 productos en inglés</span>
          </Box>
        </Container>
      </Box>
      <Container maxWidth="lg" sx={{ py: 3, flex: 1 }}>
        <Alert severity="info" sx={{ mb: 2 }}>
          Prototipo académico del curso de NLP (UNAL). No es el sitio oficial de HORUS y solo cubre la Facultad de
          Ingeniería, sede Bogotá.
        </Alert>
        {children}
      </Container>
      <Box sx={{ bgcolor: HORUS.black, color: '#bbb', fontSize: 12, py: 2, textAlign: 'center' }}>
        Proyecto académico · Similitudes y conexiones entre papers · Universidad Nacional de Colombia
      </Box>
    </Box>
  );
}
