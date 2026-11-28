// The Lakhey dance's Newari baja: an original dhime / bhusya / tah pattern at the dance's 100 bpm, locked to danceClock.t
// (beat 0 = dance start) and scheduled sample-accurately on the audio clock, 0.5 s ahead, refilled at 4 Hz.
// Pure pattern (danceHits) + a scheduler with injected deps (createDanceScheduler, tested) + the live instance (danceSound).
import { danceClock } from "@/components/world/dance/danceWarm";
import { IMPACT_TIMES } from "@/components/world/dance/impactTimes";
import { engineIfReady } from "./gate";
import { loop, nowAudio, play } from "./index";

export const BPM = 100;
export const BEAT = 60 / BPM; // 0.6 s
export const STEP = BEAT / 4; // a 16th
export const DURATION = 15;
export const AHEAD = 0.5;
export const DRIFT = 0.03;
export const DANCE_IDS = ["dhime.bass", "dhime.tak", "bhusya", "tah"] as const;

export interface Hit {
  t: number; // dance-clock seconds
  id: (typeof DANCE_IDS)[number];
  vol: number;
}

/** What plays on one 16th (step 0..15 of a 4-beat bar), `lv` = how far into the dance (0..1): the band builds up. */
function stepHits(bar: number, s: number, lv: number): [Hit["id"], number][] {
  const out: [Hit["id"], number][] = [];
  const e = 0.6 + 0.4 * lv;
  if (s === 0 || s === 6 || s === 10 || (s === 3 && lv > 0.5) || (s === 8 && lv > 0.75)) out.push(["dhime.bass", e]);
  if (s === 4 || s === 12 || (s === 14 && lv > 0.3) || (s === 2 && lv > 0.6) || (s === 15 && lv > 0.85)) out.push(["dhime.tak", e * 0.9]);
  if (s % 2 === 0 && ((s % 4 === 2 && lv > 0.15) || lv > 0.5)) out.push(["tah", 0.5 + 0.4 * lv]);
  if (s === 0 && (bar === 0 || (bar % 2 === 0 && lv > 0.2))) out.push(["bhusya", 0.55 + 0.25 * lv]);
  return out;
}

/** Every hit with t0 <= t < t1 (dance seconds), in time order. The three pole bangs are big dhime + bhusya hits exactly on IMPACT_TIMES. */
export function danceHits(t0: number, t1: number): Hit[] {
  const out: Hit[] = [];
  const near = (t: number) => IMPACT_TIMES.some((m) => Math.abs(m - t) < STEP * 0.5);
  for (let n = Math.max(0, Math.ceil(t0 / STEP - 1e-9)); n * STEP < t1 - 1e-9; n++) {
    const t = n * STEP;
    if (t >= DURATION - 0.2 || near(t)) continue;
    for (const [id, vol] of stepHits(Math.floor(n / 16), n % 16, t / DURATION)) out.push({ t, id, vol });
  }
  for (const m of IMPACT_TIMES) {
    if (m < t0 || m >= t1) continue;
    out.push({ t: m, id: "dhime.bass", vol: 1 }, { t: m, id: "dhime.tak", vol: 0.9 }, { t: m, id: "bhusya", vol: 1 });
  }
  return out.sort((a, b) => a.t - b.t);
}

export interface DanceDeps {
  clock: { active: boolean; t: number };
  /** audio clock seconds, -1 while locked */
  now: () => number;
  hidden: () => boolean;
  play: (id: Hit["id"], o: { vol: number; at: number; t: number }) => void;
  /** natural: the dance finished (fade); otherwise cancelled (stop at once) */
  onStart: () => void;
  onEnd: (natural: boolean) => void;
}

export function createDanceScheduler(d: DanceDeps) {
  let running = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let offset: number | null = null;
  let upto = 0;
  let lastT = -1;
  let seen = false;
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
    upto = Math.max(upto, c.t - 0.05); // never schedule into the past
    const horizon = c.t + AHEAD;
    for (const h of danceHits(upto, horizon)) d.play(h.id, { vol: h.vol, at: offset + h.t, t: h.t });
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
  onEnd: (natural) => {
    drone?.(natural ? 1.2 : 0.15);
    drone = null;
    if (!natural) engineIfReady()?.killVoices(DANCE_IDS);
    engineIfReady()?.duckHold("dance", null);
  },
});
