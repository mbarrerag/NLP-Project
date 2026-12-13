'use client';
import { Box, Chip, Typography } from '@mui/material';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { Fragment } from 'react';
import { HORUS } from '@/components/theme';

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
export default function Answer({ text, onCite, valid }: { text: string; onCite: (n: number) => void; valid: number }) {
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

