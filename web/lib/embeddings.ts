// Embedding de la pregunta con el mismo modelo abierto que el corpus (BAAI/bge-m3, 1024 dimensiones).
// EMBEDDINGS_PROVIDER: 'cloudflare' (Workers AI, gratis), 'huggingface' (Inference Providers, de pago)
// o 'fake' (bolsa de palabras con hashing; igual a fake_embed de pipeline/common.py, solo para pruebas).

export const EMBED_DIM = 1024;

function normalize(v: number[]): number[] {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}

function fnv1a(token: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(token)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function fakeEmbed(text: string): number[] {
  const v = new Array(EMBED_DIM).fill(0);
  const clean = text.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase();
  for (const tok of clean.match(/[a-z0-9]+/g) ?? []) {
    if (tok.length < 3) continue;
    const h = fnv1a(tok);
    v[h % EMBED_DIM] += h >>> 31 === 0 ? 1 : -1;
  }
  return normalize(v);
}

async function cloudflare(text: string): Promise<number[]> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error('Faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN');
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/baai/bge-m3`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: [text], truncate_inputs: true }),
  });
  if (!res.ok) throw new Error(`Cloudflare respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const data = json.result?.data ?? json.result?.response;
  return normalize(data[0]);
}

async function huggingface(text: string): Promise<number[]> {
  const token = process.env.HF_TOKEN;
  if (!token) throw new Error('Falta HF_TOKEN');
  const res = await fetch(
    'https://router.huggingface.co/hf-inference/models/BAAI/bge-m3/pipeline/feature-extraction',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs: text }),
    },
  );
  if (!res.ok) throw new Error(`Hugging Face respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return normalize(Array.isArray(data[0]) ? data[0] : data);
}

export async function embedQuery(text: string): Promise<number[]> {
  const provider = process.env.EMBEDDINGS_PROVIDER ?? 'cloudflare';
  if (provider === 'fake') return fakeEmbed(text);
  if (provider === 'huggingface') return huggingface(text);
  return cloudflare(text);
}
