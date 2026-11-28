// Sound mode store (on / quiet / off), saved in localStorage["sound"]. No audio code here, so the toggle stays tiny.
import { useSyncExternalStore } from "react";

export type SoundMode = "on" | "quiet" | "off";
export const MODE_KEY = "sound";
export const NEXT_MODE: Record<SoundMode, SoundMode> = { on: "quiet", quiet: "off", off: "on" };
export const MODE_GAIN: Record<SoundMode, number> = { on: 1, quiet: 0.35, off: 0 };

export const parseMode = (v: unknown): SoundMode | null => (v === "on" || v === "quiet" || v === "off" ? v : null);

type Store = Pick<Storage, "getItem" | "setItem">;
export interface ModeEnv {
  storage: () => Store | null;
  reduced: () => boolean;
}

export function createModeStore(env: ModeEnv) {
  let mode: SoundMode | null = null;
  const subs = new Set<() => void>();
  const get = (): SoundMode => {
    if (mode) return mode;
    let saved: SoundMode | null = null;
    try {
      saved = parseMode(env.storage()?.getItem(MODE_KEY));
    } catch {
      /* storage blocked */
    }
    mode = saved ?? (env.reduced() ? "quiet" : "on");
    return mode;
  };
  const set = (m: SoundMode) => {
    mode = m;
    try {
      env.storage()?.setItem(MODE_KEY, m);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    subs.forEach((f) => f());
  };
  const cycle = (): SoundMode => {
    const n = NEXT_MODE[get()];
    set(n);
    return n;
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    return () => void subs.delete(f);
  };
  return { get, set, cycle, subscribe };
}

export const modeStore = createModeStore({
  storage: () => (typeof window === "undefined" ? null : window.localStorage),
  reduced: () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
});

/** Current mode in React (server and first paint say "on"). */
export const useSoundMode = (): SoundMode => useSyncExternalStore(modeStore.subscribe, modeStore.get, () => "on");
