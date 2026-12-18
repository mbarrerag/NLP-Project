// LLM de Google AI Studio (Gemini) en streaming. LLM_PROVIDER=mock responde sin llamar a nadie (pruebas).

// Gemini bloqueó la pregunta o la respuesta por sus filtros de seguridad.
export class SafetyBlock extends Error {
  constructor() {
    super('safety');
  }
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

// Tokens que reporta Gemini (usageMetadata). Se llena al terminar el stream; sirve para comparar el gasto de RAG y KAG.
export type TokenUsage = { prompt?: number; output?: number; thoughts?: number; total?: number };

export async function* streamAnswer(system: string, messages: ChatMessage[], usage?: TokenUsage): AsyncGenerator<string> {
  if ((process.env.LLM_PROVIDER ?? 'gemini') === 'mock') {
    yield* mockAnswer(messages.at(-1)?.content ?? '');
    return;
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Falta GEMINI_API_KEY (Google AI Studio)');
  const model = process.env.LLM_MODEL ?? 'gemini-3.5-flash-lite';
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
        // Filtros de seguridad de Gemini en nivel medio (guardrail adicional a las reglas del prompt).
        safetySettings: [
          'HARM_CATEGORY_HARASSMENT',
          'HARM_CATEGORY_HATE_SPEECH',
          'HARM_CATEGORY_SEXUALLY_EXPLICIT',
          'HARM_CATEGORY_DANGEROUS_CONTENT',
        ].map((category) => ({ category, threshold: 'BLOCK_MEDIUM_AND_ABOVE' })),
      }),
    },
  );
  if (!res.ok || !res.body) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(res.status === 429 ? 'Se agotó el cupo del modelo; intenta en un minuto.' : `Gemini respondió ${res.status}: ${detail}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      try {
        const json = JSON.parse(line.slice(5));
        const u = json.usageMetadata;
        if (u && usage) {
          usage.prompt = u.promptTokenCount ?? usage.prompt;
          usage.output = u.candidatesTokenCount ?? usage.output;
          usage.thoughts = u.thoughtsTokenCount ?? usage.thoughts;
          usage.total = u.totalTokenCount ?? usage.total;
        }
        if (json.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(json.candidates?.[0]?.finishReason)) {
          throw new SafetyBlock();
        }
        for (const part of json.candidates?.[0]?.content?.parts ?? []) {
          if (part.text && !part.thought) yield part.text;
        }
      } catch (err) {
        if (err instanceof SafetyBlock) throw err;
        // línea parcial o de control: se ignora
      }
    }
  }
}

async function* mockAnswer(prompt: string): AsyncGenerator<string> {
  const cited = [...prompt.matchAll(/^\[(\d+)\] (.+)$/gm)].slice(0, 3);
  const text = cited.length
    ? `Respuesta de prueba (LLM_PROVIDER=mock). Los papers más relacionados son: ${cited
        .map(([, n, title]) => `${title.split(' | ')[0]} [${n}]`)
        .join('; ')}.`
    : 'Respuesta de prueba (LLM_PROVIDER=mock): no encontré evidencia suficiente.';
  for (const word of text.split(/(?<= )/)) {
    yield word;
    await new Promise((r) => setTimeout(r, 15));
  }
}
