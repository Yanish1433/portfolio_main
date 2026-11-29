// The Lakhey dance's Newari baja at 100 bpm, locked to danceClock.t (beat 0 = dance start) and scheduled sample-accurately on the
// audio clock, 0.5 s ahead, refilled at 4 Hz. The pattern table + the muhali phrase live in danceScore.ts (re-exported here);
// this file is the scheduler with injected deps (createDanceScheduler, tested) + the live instance (danceSound).
import { danceClock } from "@/components/world/dance/danceWarm";
import { engineIfReady } from "./gate";
import { loop, nowAudio, play } from "./index";
import { AHEAD, DANCE_IDS, DRIFT, danceHits, type Hit } from "./danceScore";

export * from "./danceScore";

export interface DanceDeps {
  clock: { active: boolean; t: number };
  /** audio clock seconds, -1 while locked */
  now: () => number;
  hidden: () => boolean;
  play: (id: Hit["id"], o: { vol: number; at: number; t: number }) => void;
  /** natural: the dance finished (fade); otherwise cancelled (stop at once) */
  onStart: () => void;
  /** the dance clock is anchored to the audio clock: `offset` = the audio time of dance second 0 (called once per run) */
  onAnchor?: (offset: number) => void;
  onEnd: (natural: boolean) => void;
}

export function createDanceScheduler(d: DanceDeps) {
  let running = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let offset: number | null = null;
  let upto = 0;
  let lastT = -1;
  let seen = false;
  let anchored = false;
  let startedAt = 0;
  const finish = (natural: boolean) => {
    if (!running) return;
    running = false;
    clearInterval(timer);
    d.onEnd(natural);
  };
  function tick() {
    if (!running) return;
    const c = d.clock;
    if (d.hidden()) {
      offset = null; // the context is suspended: re-anchor when we are back
      return;
    }
    if (!c.active) {
      if (seen) finish(true);
      else if (d.now() - startedAt > 2) finish(false); // the dance never really started
      return;
    }
    seen = true;
    if (c.t === lastT) return; // the clock did not move (paused / hitch): nothing new to schedule
    lastT = c.t;
    const off = d.now() - c.t;
    if (offset === null || Math.abs(off - offset) > DRIFT) offset = off;
    if (!anchored) {
      anchored = true;
      d.onAnchor?.(offset);
    }
    upto = Math.max(upto, c.t - 0.05); // never schedule into the past
    const horizon = c.t + AHEAD;
    for (const h of danceHits(upto, horizon)) d.play(h.id, { vol: h.vol, at: offset + h.t + h.dt, t: h.t });
    upto = Math.max(upto, horizon);
  }
  return {
    start() {
      const now = d.now();
      if (now < 0) return; // sound is not unlocked
      finish(false);
      running = true;
      offset = null;
      upto = 0;
      lastT = -1;
      seen = false;
      anchored = false;
      startedAt = now;
      d.onStart();
      timer = setInterval(tick, 250);
    },
    cancel: () => finish(false),
    tick,
    get running() {
      return running;
    },
  };
}

const DEBUG = typeof window !== "undefined" && /[?&]debug/.test(window.location.search);
if (DEBUG) (window as unknown as { __danceClock?: unknown }).__danceClock = danceClock;
let drone: ((fade?: number) => void) | null = null;
let muhali: ((fade?: number) => void) | null = null;
if (DEBUG)
  (window as unknown as { __renderBaja?: unknown }).__renderBaja = async () => (await import("./danceRender")).renderBajaPcm();

export const danceSound = createDanceScheduler({
  clock: danceClock,
  now: nowAudio,
  hidden: () => document.hidden,
  play: (id, o) => {
    play(id, { vol: o.vol, at: o.at });
    if (DEBUG) (((window as unknown as { __danceLog?: unknown[] }).__danceLog ??= []) as unknown[]).push({ id, t: o.t, at: o.at, clockT: danceClock.t, now: nowAudio(), vol: o.vol });
  },
  onStart: () => {
    engineIfReady()?.duckHold("dance", 0.5);
    drone = loop("dance.ponga", { fadeIn: 2 });
  },
  onAnchor: (offset) => {
    muhali = loop("dance.muhali", { fadeIn: 0.05, at: offset }); // its notes count from dance second 0
  },
  onEnd: (natural) => {
    drone?.(natural ? 1.2 : 0.15);
    drone = null;
    muhali?.(natural ? 0.6 : 0.15);
    muhali = null;
    if (!natural) engineIfReady()?.killVoices(DANCE_IDS);
    engineIfReady()?.duckHold("dance", null);
  },
});
