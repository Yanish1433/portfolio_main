// Asks the computer for a move without ever stalling a frame: a Web Worker when there is one, otherwise the same search as a
// generator run in slices of at most SLICE_MS between frames (ai.ts chooseMoveSliced).
import { chooseMoveSliced, type Level } from "./ai";
import type { AiReply, AiRequest } from "./ai.worker";
import type { Move, State } from "./rules";

export const SLICE_MS = 8;

let worker: Worker | null = null;
let workerFailed = false;
let nextId = 1;
const waiting = new Map<number, (m: Move | null) => void>();

function getWorker(): Worker | null {
  if (worker || workerFailed || typeof Worker === "undefined") return worker;
  try {
    const w = new Worker(new URL("./ai.worker.ts", import.meta.url));
    w.onmessage = (e: MessageEvent<AiReply>) => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.(e.data.move);
    };
    w.onerror = () => {
      // the worker could not load or crashed: every pending ask falls back to the sliced search
      workerFailed = true;
      worker?.terminate();
      worker = null;
      const pending = [...waiting.entries()];
      waiting.clear();
      for (const [, cb] of pending) cb(null);
    };
    worker = w;
  } catch {
    workerFailed = true;
  }
  return worker;
}

/** Run a generator search in <= SLICE_MS chunks, one chunk per animation frame (a timer when the tab is hidden). */
function sliced(s: State, level: Level | "hint", cb: (m: Move | null) => void): () => void {
  let alive = true;
  const gen = chooseMoveSliced(s, level === "hint" ? "medium" : level, level === "hint" ? { rng: () => 0 } : {});
  const step = () => {
    if (!alive) return;
    const t0 = performance.now();
    for (;;) {
      const r = gen.next();
      if (r.done) {
        cb(r.value);
        return;
      }
      if (performance.now() - t0 >= SLICE_MS) break;
    }
    if (typeof requestAnimationFrame === "function" && !document.hidden) requestAnimationFrame(step);
    else setTimeout(step, 16);
  };
  step();
  return () => {
    alive = false;
  };
}

/** Ask for the computer's move (or a hint for the side to move). Returns a cancel function; a cancelled ask never calls back. */
export function askMove(s: State, level: Level | "hint", cb: (m: Move | null) => void): () => void {
  const w = getWorker();
  if (!w) return sliced(s, level, cb);
  const id = nextId++;
  let cancelled = false;
  let stopSliced: (() => void) | null = null;
  waiting.set(id, (m) => {
    if (cancelled) return;
    if (m === null && workerFailed) stopSliced = sliced(s, level, cb); // the worker died: redo it sliced
    else cb(m);
  });
  const { seen, ...plain } = s;
  void seen;
  const req: AiRequest = { id, state: plain, level };
  try {
    w.postMessage(req);
  } catch {
    waiting.delete(id);
    return sliced(s, level, cb);
  }
  return () => {
    cancelled = true;
    waiting.delete(id);
    stopSliced?.();
  };
}
