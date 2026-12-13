// Mini-demo del asistente HORUS con Playwright.
// En vivo (ventana visible, lento):   node demo.mjs
// Grabación sin ventana:              HEADLESS=1 node demo.mjs
// Otra pregunta o modo:               node demo.mjs "tu pregunta" rag
import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const URL = process.env.HORUS_URL ?? 'https://horus-asistente.vercel.app';
const PREGUNTA = process.argv[2] ?? '¿Qué trabajos de la Facultad usan algoritmos genéticos y cómo se conectan entre sí?';
const MODO = (process.argv[3] ?? 'kag').toLowerCase();
const HEADLESS = process.env.HEADLESS === '1';
const OUT = join(here, 'salida');
mkdirSync(OUT, { recursive: true });

function codigo() {
  if (process.env.ACCESS_CODE) return process.env.ACCESS_CODE;
  const env = readFileSync(join(here, '../repo/web/.env.development.local'), 'utf8');
  const m = env.match(/^ACCESS_CODE=["']?([^"'\n]+)/m);
  if (!m) throw new Error('Falta ACCESS_CODE');
  return m[1].trim();
}

const browser = await chromium.launch({ headless: HEADLESS, slowMo: HEADLESS ? 0 : 120 });
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 2,
  locale: 'es-CO',
  recordVideo: HEADLESS ? { dir: OUT, size: { width: 1600, height: 900 } } : undefined,
});
const page = await context.newPage();

// 1. Entrar con el código compartido
// (si el sitio no tiene ACCESS_CODE configurado, entra directo)
await page.goto(`${URL}/asistente`);
if (page.url().includes('/acceso')) {
  await page.getByLabel('Código de acceso').fill(codigo());
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL('**/asistente', { timeout: 30000 });
}
await page.waitForTimeout(800);

// 2. Elegir el modo y escribir la pregunta
await page.locator(`button[value="${MODO === 'rag' ? 'rag' : 'kag'}"]`).click();
const caja = page.getByPlaceholder(/Escribe tu pregunta/);
await caja.click();
await caja.pressSequentially(PREGUNTA, { delay: HEADLESS ? 25 : 45 });
await page.screenshot({ path: join(OUT, '1-pregunta.png') });
await caja.press('Enter');

// 3. Esperar la respuesta (la caja se vuelve a habilitar al terminar)
await page.waitForTimeout(1500);
await page.screenshot({ path: join(OUT, '2-buscando.png') });
// La caja no se deshabilita: esperamos a que desaparezca el indicador "Buscando…"
await page.waitForFunction(() => !/Buscando/.test(document.body.innerText), null, { timeout: 120000 });
await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
// …y a que el texto deje de crecer (streaming) durante 3 s
{ let prev = -1, quietos = 0;
  for (let i = 0; i < 120 && quietos < 6; i++) {
    const n = await page.evaluate(() => document.body.innerText.length);
    quietos = n === prev ? quietos + 1 : 0; prev = n;
    await page.waitForTimeout(500);
  } }
await page.waitForTimeout(1200);
await page.screenshot({ path: join(OUT, '3-respuesta.png') });
await page.screenshot({ path: join(OUT, '4-respuesta-completa.png'), fullPage: true });

// Guardar el texto de la respuesta y de las fuentes
const { writeFileSync } = await import('node:fs');
const texto = await page.evaluate(() => {
  const r = [...document.querySelectorAll('div')].filter(d => d.innerText?.startsWith('Explorar conexiones · KAG') || d.innerText?.startsWith('Buscar en papers · RAG'));
  const resp = r.length ? r[r.length - 1].innerText : '';
  const h = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(x => /^Fuentes/.test(x.innerText));
  const fuentes = h ? h.closest('.MuiPaper-root, section, div')?.innerText : '';
  return `RESPUESTA\n${resp}\n\nFUENTES\n${fuentes}`;
});
writeFileSync(join(OUT, 'respuesta.txt'), texto);

// 4. Bajar a las fuentes y al grafo
// (la página no se desplaza: cada panel tiene su propio scroll)
await page.mouse.move(560, 500);            // panel del chat
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 250); await page.waitForTimeout(400); }
await page.waitForTimeout(800);
await page.screenshot({ path: join(OUT, '5-conexiones.png') });
await page.mouse.move(1150, 620);           // panel de fuentes
for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 250); await page.waitForTimeout(400); }
await page.waitForTimeout(800);
await page.screenshot({ path: join(OUT, '6-fuentes.png') });

if (!HEADLESS) await page.waitForTimeout(8000);
await context.close();
await browser.close();
console.log('Listo: capturas en', OUT);
