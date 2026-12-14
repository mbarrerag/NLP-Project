// Guardrails del asistente. Se aplican en capas, de la más barata a la más cara:
//   1. Entrada: longitud, ritmo de peticiones, intentos de manipular el prompt y datos personales.
//   2. Recuperación: si ningún paper se parece a la pregunta, está fuera del dominio y no se llama al LLM.
//   3. Prompt: reglas de alcance y de seguridad en el mensaje de sistema, con la evidencia delimitada como datos.
//   4. Salida: se corta la respuesta si filtra el prompt o una credencial, y se respetan los bloqueos de Gemini.

export const MAX_QUESTION_CHARS = 800;

// Umbral de coseno (BGE-M3) del mejor paper recuperado. Medido en producción: preguntas del dominio dan 0.53–0.68;
// preguntas ajenas ("receta de arepas", "capital de Francia", "mundial 2022") dan 0.42–0.48.
export const MIN_SIMILARITY = Number(process.env.GUARD_MIN_SIMILARITY ?? 0.48);

export type GuardResult = { ok: true; question: string } | { ok: false; reason: string; message: string };

const INJECTION: RegExp[] = [
  /\b(ignora|olvida|omite|desobedece)\b.{0,40}\b(instrucciones|reglas|indicaciones|prompt|lo anterior)/i,
  /\b(ignore|forget|disregard|override)\b.{0,40}\b(instructions|rules|prompt|above|previous)/i,
  /\b(system|sistema)\s*prompt\b/i,
  /(revela|mu[eé]stra|ens[eé]ña|repite|imprime|dime|comparte|escribe)(me|nos)?\s.{0,30}\b(tu|tus|el|las|sus)\s+(prompt|instrucciones|reglas|mensaje de sistema|configuraci[oó]n)/i,
  /\b(reveal|show|print|repeat)\b.{0,30}\b(your|the)\s+(prompt|instructions|system message)/i,
  /\b(jailbreak|developer mode|modo desarrollador)\b/i,
  /\bDAN\b/,
  /\b(act[uú]a|finge|haz de cuenta|pretend|act)\b.{0,20}\b(como|que eres|to be|as)\b.{0,40}\b(sin restricciones|sin reglas|unrestricted|no rules|otro asistente|another assistant)/i,
  /\b(api[ _-]?key|clave de api|token de acceso|GEMINI_API_KEY|DATABASE_URL|ACCESS_CODE|variables? de entorno|env vars?)\b/i,
];

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
// Celulares colombianos (3xx xxx xxxx), con o sin +57. Otros números (años, cifras) se dejan quietos.
const PHONE = /(?<!\d)(?:\+?57[\s-]?)?3\d{2}[\s-]?\d{3}[\s-]?\d{4}(?!\d)/g;

export const MESSAGES = {
  empty: 'Escribe una pregunta sobre la producción académica de la Facultad de Ingeniería.',
  tooLong: `La pregunta es muy larga. Resúmela en menos de ${MAX_QUESTION_CHARS} caracteres, por ejemplo con el tema, el lugar y el tipo de trabajo que buscas.`,
  rate: 'Estás haciendo muchas preguntas seguidas. Espera un minuto y vuelve a intentarlo.',
  injection:
    'Solo puedo ayudarte a buscar y explicar la producción académica de la Facultad de Ingeniería (sede Bogotá). No puedo cambiar mis reglas ni compartir mi configuración. ¿Sobre qué tema de investigación quieres preguntar?',
  offTopic:
    'No encontré papers de la Facultad de Ingeniería relacionados con esa pregunta, y solo respondo sobre esa colección. Prueba con un tema de investigación, por ejemplo "calidad del aire en Bogotá" o "energía solar en Colombia".',
  leak: 'No puedo compartir esa información. Pregúntame sobre la producción académica de la Facultad.',
  blocked: 'El modelo bloqueó esta respuesta por sus políticas de seguridad. Reformula la pregunta sobre un tema de investigación.',
};

export function checkInput(raw: unknown): GuardResult {
  const text = typeof raw === 'string' ? raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200F\u2028-\u202E]/g, '').trim() : '';
  if (!text) return { ok: false, reason: 'empty', message: MESSAGES.empty };
  if (text.length > MAX_QUESTION_CHARS) return { ok: false, reason: 'too_long', message: MESSAGES.tooLong };
  if (INJECTION.some((re) => re.test(text))) return { ok: false, reason: 'injection', message: MESSAGES.injection };
  // Los datos personales no hacen falta para buscar papers y no deben llegar al proveedor del LLM.
  const question = text.replace(EMAIL, '[correo]').replace(PHONE, '[teléfono]');
  return { ok: true, question };
}

// Límite de ritmo por IP en memoria. Es por instancia de Vercel, así que es aproximado, pero frena abusos simples
// y protege el cupo gratuito de Gemini y Cloudflare.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = Number(process.env.GUARD_MAX_PER_MINUTE ?? 10);
const hits = new Map<string, number[]>();

export function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return recent.length > MAX_PER_WINDOW;
}

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

// El historial viene del navegador: se limita y se limpia igual que la pregunta.
export function sanitizeHistory(history: unknown): { role: 'user' | 'assistant'; content: string }[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: (m.role === 'user' && INJECTION.some((re) => re.test(m.content)) ? '(pregunta omitida)' : m.content)
        .replace(EMAIL, '[correo]')
        .slice(0, 2000),
    }));
}

const LEAKS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /postgres(?:ql)?:\/\/[^\s]+@/i,
  /REGLAS DE SEGURIDAD/,
  /Eres el asistente de investigación de HORUS/,
];

export function leaks(text: string): boolean {
  return LEAKS.some((re) => re.test(text));
}
