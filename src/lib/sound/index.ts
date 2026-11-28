// Public sound API. Import from "@/lib/sound" only; this file is tiny and never pulls the engine in (it is a lazy chunk).
//
//   play(id, { pos?, vol?, rate?, ref?, max? })   one-shot. Safe no-op before the first user gesture, when muted, or for unknown ids.
//                                                 `pos` = {x, z} world position -> distance gain + stereo pan from the listener.
//   loop(id, { fadeIn?, vol?, pos? }) -> stop(fadeOut = 1)
//                                                 a looping bed. Call before unlock if you like: it starts once sound unlocks.
//   setListener(x, z, yaw)                        call ~10x/s from the player (yaw: three.js, forward = -Z at 0). Dropped until unlock.
//   registerSpot(id, {x, z}, radius) -> unregister   store a positional spot (29c's ambience layer reads listSpots()).
//   setMode("on" | "quiet" | "off") / getMode() / cycleMode()   the user's 🔊 / 🔉 / 🔇 choice (saved in localStorage["sound"]).
//   isUnlocked()                                  true once a gesture created the AudioContext.
//
// New sounds: add a def to registry.ts and a builder to synth.ts (BUILDERS for one-shots, LOOPS for beds). Nothing else.
// Ids today: ui.click ui.hover ui.tick ui.pop ui.bloop ui.toast ui.ting ui.chime paper.flip paper.turn paper.open paper.close
//            book.open book.close stamp coin whoosh.up whoosh.down scroll.unroll scroll.roll bell bell.tiny bell.far | loop: bed.wind
// Tiers: 0 bed, 1 soft, 2 normal, 3 accent (T3 ducks the ambience bus). Voice cap 24, same-id cooldowns, 6 loops max.
// Buttons/links already click and hover-blip by themselves (one delegated listener); put data-sound="off" on an element to opt out.
import { engineIfReady, getCtx, withEngine } from "./gate";
import { modeStore, type SoundMode } from "./mode";
import type { LoopOpts, PlayOpts } from "./engine";

export type { PlayOpts, LoopOpts, SoundMode };
export { registerSpot, listSpots } from "./spots";

export function play(id: string, o?: PlayOpts): void {
  withEngine((e) => void e.play(id, o));
}

export function loop(id: string, o?: LoopOpts): (fadeOut?: number) => void {
  let stop: ((f?: number) => void) | null = null;
  let cancelled = false;
  withEngine((e) => {
    if (!cancelled) stop = e.loop(id, o);
  });
  // before unlock nothing is queued: try again once sound is unlocked
  if (!getCtx()) {
    const retry = window.setInterval(() => {
      if (cancelled) return window.clearInterval(retry);
      if (!getCtx()) return;
      window.clearInterval(retry);
      withEngine((e) => {
        if (!cancelled && !stop) stop = e.loop(id, o);
      });
    }, 400);
  }
  return (fadeOut) => {
    cancelled = true;
    stop?.(fadeOut);
  };
}

/** Current audio-clock time (seconds) for PlayOpts.at, or -1 before sound is unlocked. */
export const nowAudio = (): number => getCtx()?.currentTime ?? -1;

export function setListener(x: number, z: number, yaw: number): void {
  engineIfReady()?.setListener(x, z, yaw);
}

export const getMode = (): SoundMode => modeStore.get();
export const setMode = (m: SoundMode): void => modeStore.set(m);
export const cycleMode = (): SoundMode => modeStore.cycle();
export const isUnlocked = (): boolean => getCtx() !== null;
