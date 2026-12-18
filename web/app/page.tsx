'use client';
import BarChartIcon from '@mui/icons-material/BarChartOutlined';
import {
  Box,
  Chip,
  Link as MuiLink,
  MenuItem,
  Pagination,
  Paper,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import AskBar from '@/components/chat/AskBar';
import Shell, { useStats, type Stats } from '@/components/Shell';
import { HORUS, typeLabel } from '@/components/theme';

function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 2 }}>
      <Box sx={{ bgcolor: HORUS.green, color: '#fff', borderRadius: 1, p: 0.6, display: 'flex' }}>
        <BarChartIcon fontSize="small" />
      </Box>
      <Typography variant="h6">{children}</Typography>
    </Box>
  );
}

function ByType({ stats }: { stats: Stats }) {
  const max = Math.max(...stats.by_type.map((t) => t.n));
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
      {stats.by_type.slice(0, 12).map((t) => (
        <Box key={t.type} sx={{ position: 'relative', height: 26, display: 'flex', alignItems: 'center', fontSize: 13 }}>
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              width: `${(100 * t.n) / max}%`,
              minWidth: 4,
              background: 'linear-gradient(90deg, #E3EEFB 0%, #7FB0EA 100%)',
              borderRadius: 0.5,
            }}
          />
          <Box sx={{ position: 'relative', px: 1, flex: 1 }}>{typeLabel(t.type)}</Box>
          <Box sx={{ position: 'relative', px: 1, fontWeight: 600 }}>{t.n.toLocaleString('en-US')}</Box>
        </Box>
      ))}
    </Box>
  );
}

function ByYear({ stats }: { stats: Stats }) {
  const years = stats.by_year.filter((y) => y.year >= 1990);
  const max = Math.max(...years.map((y) => y.n));
  const W = 520, H = 240, L = 44, B = 28;
  const bw = (W - L - 8) / years.length;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  return (
    <Box component="svg" viewBox={`0 0 ${W} ${H}`} sx={{ width: '100%', height: 'auto' }} role="img" aria-label="Productos por año">
      {ticks.map((t) => {
        const y = H - B - ((H - B - 10) * t) / max;
        return (
          <g key={t}>
            <line x1={L} x2={W - 4} y1={y} y2={y} stroke="#e5e5e5" />
            <text x={L - 6} y={y + 4} fontSize="10" textAnchor="end" fill="#666">
              {t.toLocaleString('en-US')}
            </text>
          </g>
        );
      })}
      {years.map((y, i) => {
        const h = ((H - B - 10) * y.n) / max;
        return (
          <g key={y.year}>
            <rect x={L + i * bw + 1} y={H - B - h} width={Math.max(bw - 2, 1)} height={h} fill="#4A8FE0" rx="1">
              <title>{`${y.year}: ${y.n.toLocaleString('en-US')} productos`}</title>
            </rect>
            {(years.length <= 15 || y.year % 5 === 0) && (
              <text x={L + i * bw + bw / 2} y={H - B + 14} fontSize="10" textAnchor="middle" fill="#666">
                {y.year}
              </text>
            )}
          </g>
        );
      })}
    </Box>
  );
}

type Row = { paper_id: string; title: string; year: number | null; document_type: string; journal: string | null; doi: string | null; authors: string[] };

function ProductList({ query, types }: { query: string; types: string[] }) {
  const [page, setPage] = useState(0);
  const [tipo, setTipo] = useState('');
  const [data, setData] = useState<{ total: number; rows: Row[] } | null>(null);
  useEffect(() => {
    setPage(0);
  }, [query, tipo]);
  useEffect(() => {
    const params = new URLSearchParams({ q: query, pagina: String(page) });
    if (tipo) params.set('tipo', tipo);
    setData(null);
    fetch(`/api/papers?${params}`)
      .then((r) => r.json())
      .then(setData);
  }, [query, tipo, page]);
  return (
    <Paper sx={{ p: 2.5 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <CardTitle>Lista de productos{query ? ` · “${query}”` : ''}</CardTitle>
        <Select size="small" value={tipo} displayEmpty onChange={(e) => setTipo(e.target.value)} sx={{ minWidth: 220, mb: 2 }}>
          <MenuItem value="">Todos los tipos</MenuItem>
          {types.map((t) => (
            <MenuItem key={t} value={t}>
              {typeLabel(t)}
            </MenuItem>
          ))}
        </Select>
      </Box>
      <Typography variant="body2" sx={{ mb: 1, color: 'text.secondary' }}>
        {data ? `${data.total.toLocaleString('en-US')} productos` : 'Cargando…'}
      </Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Título</TableCell>
            <TableCell>Tipo</TableCell>
            <TableCell>Año</TableCell>
            <TableCell>Revista / evento</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {data
            ? data.rows.map((r) => (
                <TableRow key={r.paper_id} hover>
                  <TableCell sx={{ maxWidth: 420 }}>
                    {r.doi ? (
                      <MuiLink href={`https://doi.org/${r.doi}`} target="_blank" rel="noopener">
                        {r.title}
                      </MuiLink>
                    ) : (
                      r.title
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {r.authors.slice(0, 3).join('; ')}
                      {r.authors.length > 3 ? ' et al.' : ''}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={typeLabel(r.document_type)} />
                  </TableCell>
                  <TableCell>{r.year ?? ''}</TableCell>
                  <TableCell sx={{ maxWidth: 220, fontSize: 12 }}>{r.journal}</TableCell>
                </TableRow>
              ))
            : Array.from({ length: 6 }, (_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={4}>
                    <Skeleton />
                  </TableCell>
                </TableRow>
              ))}
        </TableBody>
      </Table>
      {data && data.total > 20 && (
        <Pagination
          sx={{ mt: 2, display: 'flex', justifyContent: 'center' }}
          count={Math.ceil(data.total / 20)}
          page={page + 1}
          onChange={(_, p) => setPage(p - 1)}
          color="primary"
        />
      )}
    </Paper>
  );
}

export default function ProductosPage() {
  const stats = useStats();
  const [query, setQuery] = useState('');
  return (
    <Shell active="productos" onSearch={setQuery} searchPlaceholder="Buscar por palabra clave (títulos en inglés)">
      <AskBar />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mb: 2 }}>
        <Paper sx={{ p: 2.5 }}>
          <CardTitle>Cantidad de productos por tipo</CardTitle>
          {stats ? <ByType stats={stats} /> : <Skeleton variant="rectangular" height={280} />}
        </Paper>
        <Paper sx={{ p: 2.5 }}>
          <CardTitle>Cantidad de productos por año</CardTitle>
          {stats ? <ByYear stats={stats} /> : <Skeleton variant="rectangular" height={240} />}
        </Paper>
        <Paper sx={{ p: 2.5, gridColumn: { md: '1 / span 2' } }}>
          <CardTitle>Top publicaciones por revista y/o conferencia</CardTitle>
          {stats ? (
            <Table size="small">
              <TableBody>
                {stats.top_journals.map((j) => (
                  <TableRow key={j.journal}>
                    <TableCell>{j.journal}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {j.n.toLocaleString('en-US')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Skeleton variant="rectangular" height={200} />
          )}
        </Paper>
      </Box>
      <ProductList query={query} types={stats?.by_type.map((t) => t.type) ?? []} />
    </Shell>
  );
}
