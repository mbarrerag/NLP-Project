'use client';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { GEdge, GNode } from '@/components/MiniGraph';

export type Mode = 'rag' | 'kag';
export type Source = {
  n: number;
  paper_id: string;
  title: string;
  year: number | null;
  document_type: string;
  journal: string | null;
  doi: string | null;
  authors: string[];
  abstract: string;
  similarity?: number;
  ppr?: number;
  score?: number;
  seed?: boolean;
};
export type Turn = {
  question: string;
  mode: Mode;
  answer: string;
  sources: Source[];
  connections?: string[];
  graph?: { nodes: GNode[]; edges: GEdge[] };
  status: 'buscando' | 'escribiendo' | 'listo' | 'error';
  error?: string;
  invalid?: number[];
  ms?: number;
};

type ChatState = {
  mode: Mode;
  setMode: (m: Mode) => void;
  turns: Turn[];
  busy: boolean;
  ask: (question: string, mode?: Mode) => void;
  reset: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
};

const Ctx = createContext<ChatState | null>(null);

export function useChat() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useChat fuera de ChatProvider');
  return c;
}

// La conversación vive aquí (no en cada página) para que el panel flotante y la vista
// completa del asistente compartan el mismo hilo.
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>('rag');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const turnsRef = useRef<Turn[]>([]);
  turnsRef.current = turns;
  const busy = turns.some((t) => t.status === 'buscando' || t.status === 'escribiendo');
  const busyRef = useRef(false);
  busyRef.current = busy;

  const ask = useCallback(
    async (question: string, askMode?: Mode) => {
      const q = question.trim();
      if (!q || busyRef.current) return;
      busyRef.current = true;
      const m = askMode ?? mode;
      if (askMode) setMode(askMode);
      const prev = turnsRef.current;
      const history = prev
        .filter((t) => t.status === 'listo')
        .slice(-3)
        .flatMap((t) => [
          { role: 'user' as const, content: t.question },
          { role: 'assistant' as const, content: t.answer },
        ]);
      const idx = prev.length;
      const update = (patch: Partial<Turn> | ((t: Turn) => Partial<Turn>)) =>
        setTurns((all) => all.map((t, i) => (i === idx ? { ...t, ...(typeof patch === 'function' ? patch(t) : patch) } : t)));
      setTurns((all) => [...all, { question: q, mode: m, answer: '', sources: [], status: 'buscando' }]);
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question: q, mode: m, history }),
        });
        if (!res.ok || !res.body) throw new Error(res.status === 401 ? 'Acceso vencido: recarga la página.' : `Error ${res.status}`);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line);
            if (ev.type === 'sources') update({ sources: ev.sources, connections: ev.connections, graph: ev.graph, status: 'escribiendo' });
            else if (ev.type === 'token') update((t) => ({ answer: t.answer + ev.text }));
            else if (ev.type === 'replace') update({ answer: ev.text, sources: [], graph: undefined, connections: undefined });
            else if (ev.type === 'done') update({ status: 'listo', invalid: ev.invalid, ms: ev.total_ms });
            else if (ev.type === 'error') update({ status: 'error', error: ev.message });
          }
        }
        update((t) => (t.status === 'escribiendo' ? { status: 'listo' } : {}));
      } catch (err) {
        update({ status: 'error', error: err instanceof Error ? err.message : String(err) });
      }
    },
    [mode],
  );

  const reset = useCallback(() => {
    if (!busyRef.current) setTurns([]);
  }, []);

  const value = useMemo(
    () => ({ mode, setMode, turns, busy, ask, reset, drawerOpen, setDrawerOpen }),
    [mode, turns, busy, ask, reset, drawerOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
