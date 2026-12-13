import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import type { Metadata } from 'next';
import { Ancizar_Sans, Ancizar_Serif } from 'next/font/google';
import Providers from '@/components/Providers';

export const metadata: Metadata = {
  title: 'HORUS · Prototipo de asistente de investigación',
  description: 'Prueba de concepto académica: búsqueda RAG y KAG sobre la producción de la Facultad de Ingeniería.',
  robots: { index: false, follow: false },
};

// Tipografías institucionales de la UNAL, servidas por Google Fonts (next/font las aloja junto al sitio).
const ancizarSans = Ancizar_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-ancizar-sans', display: 'swap' });
const ancizarSerif = Ancizar_Serif({ subsets: ['latin', 'latin-ext'], variable: '--font-ancizar-serif', display: 'swap' });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${ancizarSans.variable} ${ancizarSerif.variable}`}>
      <body>
        <AppRouterCacheProvider>
          <Providers>{children}</Providers>
        </AppRouterCacheProvider>
      </body>
    </html>
  );
}
