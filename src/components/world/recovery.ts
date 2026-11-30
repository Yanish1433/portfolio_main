// step47: recover from a lost WebGL context by reloading the town in "light mode" (no bloom, no shadows, dpr 1, posters).
// Pure rules + sessionStorage helpers (every storage call is guarded: blocked storage = not lite, no reload loop).
import { dprRange } from "./touchControls";

export const LITE_KEY = "gl-lite";
export const LOSS_KEY = "gl-loss-n";
export const POS_KEY = "gl-pos";
/** Automatic reloads allowed per session; the loss after them shows the final note. */
export const MAX_AUTO_RELOADS = 2;
/** A healthy minute clears the loss count (never the lite flag). */
export const HEALTHY_MS = 60000;

export type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** sessionStorage, or null when the browser blocks it. */
export function sessionStore(): Store | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.sessionStorage;
    s.getItem(LITE_KEY); // some browsers only throw on access
    return s;
  } catch {
    return null;
  }
}

/** True when the town should start lite: the session flag, or `?perf=lite`. */
export function readLite(store: Store | null, search: string): boolean {
  try {
    if (new URLSearchParams(search).getAll("perf").includes("lite")) return true;
    return store?.getItem(LITE_KEY) === "1";
  } catch {
    return false;
  }
}

/** The flag, read once when the module loads (the lite props paths in Town/Places/Avatar/... read it as a constant). */
export const isLiteGl = (): boolean => LITE;
const LITE = typeof window !== "undefined" && readLite(sessionStore(), window.location.search);

export type LossAction = "reload-lite" | "final";

/** What to do on the n-th context loss of this session (1-based): two automatic lite reloads, then the final note. */
export const lossAction = (n: number): LossAction => (n <= MAX_AUTO_RELOADS ? "reload-lite" : "final");

/** Not a crash when the canvas is already detached or the route has left /town (the renderer is disposed on purpose). */
export const isTownLoss = (connected: boolean, pathname: string): boolean => connected && pathname.startsWith("/town");

/** Bump the loss count and say what to do. Blocked storage: the count cannot persist, so never reload (no loop). */
export function registerLoss(store: Store | null): { n: number; action: LossAction; persisted: boolean } {
  if (!store) return { n: MAX_AUTO_RELOADS + 1, action: "final", persisted: false };
  try {
    const n = (Number(store.getItem(LOSS_KEY)) || 0) + 1;
    store.setItem(LOSS_KEY, String(n));
    const action = lossAction(n);
    store.setItem(LITE_KEY, "1"); // even the final note's "Try again" reloads lite
    return { n, action, persisted: true };
  } catch {
    return { n: MAX_AUTO_RELOADS + 1, action: "final", persisted: false };
  }
}

export function clearLossCount(store: Store | null) {
  try {
    store?.removeItem(LOSS_KEY);
  } catch {}
}

/** "Full quality" / a fresh start: forget lite and the count. */
export function clearLite(store: Store | null) {
  try {
    store?.removeItem(LITE_KEY);
    store?.removeItem(LOSS_KEY);
  } catch {}
}

export function savePos(store: Store | null, x: number, z: number) {
  try {
    if (Number.isFinite(x) && Number.isFinite(z)) store?.setItem(POS_KEY, JSON.stringify([+x.toFixed(2), +z.toFixed(2)]));
  } catch {}
}

/** Read the saved position once and delete it. */
export function takePos(store: Store | null): [number, number] | null {
  try {
    const raw = store?.getItem(POS_KEY);
    if (!raw) return null;
    store?.removeItem(POS_KEY);
    const v = JSON.parse(raw);
    return Array.isArray(v) && v.length === 2 && Number.isFinite(v[0]) && Number.isFinite(v[1]) ? [v[0], v[1]] : null;
  } catch {
    return null;
  }
}

/** The nearest walkable point to (x,z): the point itself, else the first free one on growing rings; null if none within `max`. */
export function nearestWalkable(x: number, z: number, blocked: (x: number, z: number) => boolean, max = 8, step = 0.5): [number, number] | null {
  if (!blocked(x, z)) return [x, z];
  for (let r = step; r <= max; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (!blocked(px, pz)) return [px, pz];
    }
  }
  return null;
}

// The position saved by the last session, read (and deleted from storage) once at load; Player applies it on the first spawn.
let resume: [number, number] | null = typeof window !== "undefined" ? takePos(sessionStore()) : null;
/** True when this load follows a context loss that saved a position (skip the fly-in and the spawn dance). */
export const isRecoveryLoad = resume !== null;
/** The saved position, once. */
export function takeResumePos(): [number, number] | null {
  const p = resume;
  resume = null;
  return p;
}

export interface GlSettings {
  dpr: { min: number; max: number };
  bloom: boolean;
  shadows: boolean;
  antialias: boolean;
  powerPreference: "default" | "high-performance";
  liveVideo: boolean;
  /** The `lite` prop for Island / SkyTemples / Props / Pottery / BaghChal / Weather. */
  propsLite: boolean;
  /** Big shadow map (ThemeDriver). */
  hiShadow: boolean;
  /** The adaptive PerformanceMonitor runs (never in lite: nothing may raise dpr or quality back). */
  adaptive: boolean;
}

/** Canvas + quality settings for the first render (shadows / gl are fixed at Canvas mount). */
export function glSettings(lite: boolean, coarse: boolean, deviceDpr: number): GlSettings {
  const bloom = !lite && !coarse;
  return {
    dpr: lite ? { min: 1, max: 1 } : dprRange(coarse, deviceDpr),
    bloom,
    shadows: !lite,
    antialias: !lite && !bloom,
    powerPreference: lite ? "default" : "high-performance",
    liveVideo: !lite && !coarse,
    propsLite: lite || coarse,
    hiShadow: !lite && !coarse,
    adaptive: !lite,
  };
}
