'use client';
import { Box, Typography } from '@mui/material';
import { HORUS } from './theme';

export type GNode = { id: string; kind: 'paper' | 'concept' | 'group'; label: string; seed?: boolean };
export type GEdge = { from: string; to: string; relation: string; source: string };

const SOURCE_COLOR: Record<string, string> = { graphify: '#D9822B', knn: '#4A8FE0', coauthor: '#8E6CC9' };

// Dibujo simple: semillas en un anillo interior, el resto en uno exterior, conceptos en naranja.
export default function MiniGraph({ nodes, edges, numbers }: { nodes: GNode[]; edges: GEdge[]; numbers: Map<string, number> }) {
  if (!nodes.length) return null;
  const W = 360, H = 300, cx = W / 2, cy = H / 2;
  const seeds = nodes.filter((n) => n.seed);
  const rest = nodes.filter((n) => !n.seed);
  const pos = new Map<string, { x: number; y: number }>();
  seeds.forEach((n, i) => {
    const a = (2 * Math.PI * i) / Math.max(seeds.length, 1) - Math.PI / 2;
    const r = seeds.length > 1 ? 55 : 0;
    pos.set(n.id, { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  });
  rest.forEach((n, i) => {
    const a = (2 * Math.PI * i) / Math.max(rest.length, 1) - Math.PI / 2 + 0.3;
    pos.set(n.id, { x: cx + 125 * Math.cos(a), y: cy + 115 * Math.sin(a) });
  });
  return (
    <Box>
      <Box component="svg" viewBox={`0 0 ${W} ${H}`} sx={{ width: '100%', height: 'auto' }} role="img" aria-label="Subgrafo de conexiones">
        {edges.map((e, i) => {
          const a = pos.get(e.from), b = pos.get(e.to);
          if (!a || !b) return null;
          return (
            <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={SOURCE_COLOR[e.source] ?? '#999'} strokeWidth="1.6" opacity="0.8">
              <title>{e.relation}</title>
            </line>
          );
        })}
        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          const num = numbers.get(n.id);
          const fill = n.kind === 'paper' ? (n.seed ? HORUS.green : HORUS.navy) : '#F2A65A';
          return (
            <g key={n.id}>
              <circle cx={p.x} cy={p.y} r={n.kind === 'paper' ? 13 : 8} fill={fill} stroke="#fff" strokeWidth="2">
                <title>{n.label}</title>
              </circle>
              {num && (
                <text x={p.x} y={p.y + 4} fontSize="11" textAnchor="middle" fill="#fff" fontWeight="700">
                  {num}
                </text>
              )}
              {n.kind !== 'paper' && (
                <text x={p.x} y={p.y - 11} fontSize="9" textAnchor="middle" fill="#7a4a12">
                  {n.label.length > 26 ? `${n.label.slice(0, 25)}…` : n.label}
                </text>
              )}
            </g>
          );
        })}
      </Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <span style={{ color: HORUS.green }}>● semilla</span>
        <span style={{ color: HORUS.navy }}>● paper</span>
        <span style={{ color: '#D9822B' }}>● concepto (graphify)</span>
        <span style={{ color: '#4A8FE0' }}>— similitud</span>
        <span style={{ color: '#8E6CC9' }}>— coautoría</span>
      </Typography>
    </Box>
  );
}
