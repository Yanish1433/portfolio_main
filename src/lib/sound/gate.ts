// The eager part of the sound system (tiny, no deps). Safari only unlocks an AudioContext that is created AND resumed
// synchronously inside the gesture handler, so this runs first (capture phase) and only THEN loads the engine chunk.
import type * as Engine from "./engine";

type E = typeof Engine;
type Ctor = typeof AudioContext;
type Win = Window & typeof globalThis & { webkitAudioContext?: Ctor; __sound?: unknown };

let ctx: AudioContext | null = null;
let eng: E | null = null;
let loading = false;
let armed = false;
let load: () => Promise<E> = () => import("./engine");
const queue: [number, (e: E) => void][] = [];
const EVENTS = ["pointerdown", "keydown", "touchend"] as const;
/** play() calls per id (shown by ?debug as window.__sound.counts). */
export const counts: Record<string, number> = {};

export const getCtx = () => ctx;
export const engineIfReady = () => eng;

function unlock() {
  armed = false;
  EVENTS.forEach((ev) => window.removeEventListener(ev, unlock, true));
  try {
    let c = ctx;
    if (!c) {
      const w = window as Win;
      const C = w.AudioContext || w.webkitAudioContext; // no sampleRate: iOS wants its hardware rate
      if (!C) return;
      c = ctx = new C();
    }
    void c.resume();
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start(0);
  } catch {
    return;
  }
  if (eng || loading) return;
  loading = true;
  load()
    .then((m) => {
      eng = m;
      const fresh = queue.splice(0).filter(([t]) => performance.now() - t < 2000);
      m.attach(ctx as AudioContext, fresh.length === 0);
      fresh.forEach(([, f]) => f(m));
    })
    .catch(() => {
      loading = false;
    });
}

/** Wait for the first gesture (or the next one, after "interrupted"). Safe to call many times. */
export function armGate(loader?: () => Promise<E>) {
  if (typeof window === "undefined") return;
  if (loader) load = loader;
  if (/[?&]debug\b/.test(window.location.search)) (window as Win).__sound = { state: () => ctx?.state ?? "none", counts };
  rearm();
}
export function rearm() {
  if (armed || typeof window === "undefined") return;
  armed = true;
  EVENTS.forEach((ev) => window.addEventListener(ev, unlock, true));
}

/** Run `fn` with the engine: now if loaded, after it loads if a gesture already happened, never (no-op) before any gesture. */
export function withEngine(fn: (e: E) => void) {
  if (eng) fn(eng);
  else if (ctx && queue.length < 8) queue.push([performance.now(), fn]);
}

/** Test helper: forget everything. */
export function _resetGate() {
  ctx = null;
  eng = null;
  loading = false;
  armed = false;
  queue.length = 0;
}
