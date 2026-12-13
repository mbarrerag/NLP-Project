'use client';
import { createTheme } from '@mui/material/styles';

// Colores tomados de horus.unal.edu.co (vista Productos)
export const HORUS = {
  green: '#91B23B',
  navy: '#15223B',
  navyDeep: '#0E1A2E',
  page: '#DDDDDD',
  ink: '#212B36',
  black: '#1A1A1A',
};

export const SERIF = 'var(--font-ancizar-serif), "Ancizar Serif", Georgia, serif';

export const theme = createTheme({
  palette: {
    primary: { main: HORUS.green, contrastText: '#fff' },
    secondary: { main: HORUS.navy },
    background: { default: HORUS.page, paper: '#fff' },
    text: { primary: HORUS.ink },
  },
  typography: {
    fontFamily: 'var(--font-ancizar-sans), "Ancizar Sans", Tahoma, Geneva, sans-serif',
    h1: { fontFamily: SERIF },
    h2: { fontFamily: SERIF },
    h3: { fontFamily: SERIF },
    h4: { fontFamily: SERIF },
    h5: { fontFamily: SERIF },
    h6: { fontWeight: 700, fontSize: '0.95rem' },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiPaper: { styleOverrides: { root: { boxShadow: '0 1px 3px rgba(0,0,0,.12)' } } },
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiLink: { defaultProps: { color: '#1F4E8C' } },
  },
});

export const TYPE_LABELS: Record<string, string> = {
  JOURNAL_ARTICLE: 'Artículo de revista',
  MASTER_THESIS: 'Tesis Maestría',
  CONFERENCE_PRESENTATION: 'Ponencias en eventos especializados',
  BOOK_CHAPTER: 'Capítulo de libro',
  PROJECT: 'Proyecto',
  CONFERENCE_PAPER: 'Artículo de conferencia',
  BOOK: 'Libro',
  DOCTORAL_THESIS: 'Tesis Doctorado',
  LITERATURE_REVIEW: 'Revisión de literatura',
  SPECIALIZATION_THESIS: 'Tesis Especialización',
  EDITORIAL: 'Editorial',
  TESIS_PREGRADO: 'Tesis Pregrado',
  ERRATA: 'Errata',
};

export const typeLabel = (t: string) =>
  TYPE_LABELS[t] ?? t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ');
