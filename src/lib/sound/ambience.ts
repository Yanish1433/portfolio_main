// The town soundscape (step29c): time-of-day beds, spatial spots (waterfalls, pond, bells, pigeons, flags, market), "near the bell the
// bell rings", zone-enter motifs, footsteps, rain. Nothing runs by itself: Player calls tick() ~10x/s, ThemeDriver setTod(), WeatherLayer
// setRain(), Pigeons noteTakeOff(). Everything is a no-op until the first tap (engine not ready).
// Spot ids carry their kind: "waterfall:0", "pond", "bell:3", "flag:plaza", "market". Pure helpers are exported for tests.
import type { Tod } from "@/lib/time/clock";
import { PAGODA } from "@/components/world/zones";
import { engineIfReady } from "./gate";
import { listSpots, loop, play, setListener } from "./index";
import { setLoopLevel } from "./loopctl";
import { LOOP_CAP } from "./registry";
import { cooldownOk, distanceGain } from "./spatial";
import type { Spot } from "./spots";
import { surfaceAt } from "./surface";

// ---------------------------------------------------------------- pure helpers
export const CROSSFADE_S = 6;
export const BED_FOR: Record<Tod, string> = { morning: "bed.morning", day: "bed.day", evening: "bed.evening", night: "bed.night" };

/** Which bed to start / stop when the time of day becomes `tod` and `cur` is the bed id now playing (null = none). */
export function bedChange(cur: string | null, tod: Tod): { start: string; stop: string | null } | null {
  const want = BED_FOR[tod];
  return want === cur ? null : { start: want, stop: cur };
}

/** How many foot contacts (left at u = 0, right at u = 0.5) the gait phase passed going from prevU to u (both 0..1). 0 when idle or on a jump. */
export function stepEvents(prevU: number, u: number): number {
  let d = u - prevU;
  if (d < 0) d += 1;
  if (d <= 0 || d >= 0.5) return 0;
  return Math.floor((prevU + d) * 2) - Math.floor(prevU * 2);
}

export const kindOf = (id: string) => id.split(":")[0];
const dist = (s: Spot, x: number, z: number) => Math.hypot(s.x - x, s.z - z);

/** The n nearest spots (optionally of one kind) whose radius reaches (x, z), nearest first. */
export function nearestSpots(spots: readonly Spot[], x: number, z: number, n: number, kind?: string): Spot[] {
  return spots
    .filter((s) => (!kind || kindOf(s.id) === kind) && dist(s, x, z) <= s.radius)
    .sort((a, b) => dist(a, x, z) - dist(b, x, z))
    .slice(0, n);
}

/** Looping spatial beds: spot kind -> loop id and the distance (m) where it is at full level. */
export const SPATIAL: Record<string, { loop: string; ref: number }> = {
  waterfall: { loop: "amb.waterfall", ref: 4 },
  pond: { loop: "amb.pond", ref: 2 },
  market: { loop: "amb.market", ref: 3 },
};
export interface Candidate {
  loop: string;
  level: number;
}
/** One candidate per loop kind (its nearest spot), audible ones only, loudest first. */
export function loopCandidates(spots: readonly Spot[], x: number, z: number): Candidate[] {
  const best = new Map<string, number>();
  for (const s of spots) {
    const k = SPATIAL[kindOf(s.id)];
    if (!k) continue;
    const lv = distanceGain(dist(s, x, z), k.ref, s.radius);
    if (lv > (best.get(k.loop) ?? 0)) best.set(k.loop, lv);
  }
  return [...best]
    .map(([l, level]) => ({ loop: l, level }))
    .filter((c) => c.level > 0.01)
    .sort((a, b) => b.level - a.level);
}

export const RING_R = 3;
export const RING_COOLDOWN_MS = 8000;
/** Bell spots within RING_R of (x, z) that may ring now (8 s per bell). Marks them rung. */
export function bellsToRing(spots: readonly Spot[], x: number, z: number, now: number, last: Map<string, number>): Spot[] {
  const out: Spot[] = [];
  for (const s of spots) {
    if (kindOf(s.id) !== "bell" || dist(s, x, z) > RING_R || !cooldownOk(last.get(s.id), now, RING_COOLDOWN_MS)) continue;
    last.set(s.id, now);
    out.push(s);
  }
  return out;
}

/** What a zone plays when the avatar enters: [sound id, delay s, volume]. */
export const MOTIFS: Record<string, [string, number, number][]> = {
  plaza: [["bell", 0, 1]],
  "project-hall": [
    ["riffle", 0, 1],
    ["creak", 0.25, 1],
  ],
  education: [
    ["bell.hand", 0, 1],
    ["chalk", 0.4, 1],
  ],
  "skills-lab": [["shimmer", 0, 1]],
  timeline: [["tinkle", 0, 1]],
  about: [], // captain: the knock + crackle at the home was irritating — silent on enter
  mailbox: [
    ["clank", 0, 1],
    ["slide", 0.15, 1],
  ],
  kiosk: [["blip", 0, 1]],
  pottery: [], // step35: the wheel hum sounded like an engine; the pottery bed is the soft wooden wheel now
};
export const ZONE_COOLDOWN_MS = 8000;

// ---------------------------------------------------------------- runtime
type Stop = (fadeOut?: number) => void;
const ready = () => engineIfReady() !== null;

// Starting a loop builds a graph of nodes (a few ms, more for the cricket beds), so starts go through a queue: ONE per idle slot,
// never inside a frame. lazyLoop() returns its stop at once; the loop starts later, or never if stopped before its turn.
const startQ: (() => void)[] = [];
let pumping = false;
function pump() {
  if (pumping || !startQ.length) return;
  pumping = true;
  const run = () => {
    pumping = false;
    startQ.shift()?.();
    pump();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 400 });
  else window.setTimeout(run, 24);
}
/** Run `fn` in a later idle slot (one queued task per slot): keeps one-shot graph building out of the frame. */
const later = (fn: () => void) => {
  startQ.push(fn);
  pump();
};
function lazyLoop(id: string, opts: { fadeIn?: number }): Stop {
  let real: Stop | null = null;
  let cancelled = false;
  let fade: number | undefined;
  startQ.push(() => {
    if (cancelled) return;
    real = loop(id, opts);
  });
  pump();
  return (f) => {
    if (cancelled) return;
    cancelled = true;
    fade = f;
    real?.(fade);
  };
}
/** Longest a tick may run before it skips its optional work (the rest happens on the next tick). */
export const TICK_BUDGET_MS = 4;
const spatialStops = new Map<string, Stop>();
let windStop: Stop | null = null;
let windMade = false;
let bed: { id: string; stop: Stop } | null = null;
let fadingUntil = 0;
let rainStop: Stop | null = null;
let todTarget: Tod | null = null;
let todNow: Tod | null = null;
let rainTarget = 0;
let eveningAt = 0;
let owlAt = 0;
let tinkleAt = 0;
let flapAt = 0;
let cooAt = 0;
let lastBig = -1e9;
let lastFlutter = -1e9;
let takeoffs = 0;
let takeoffTimer = 0;
const bellLast = new Map<string, number>();
const zoneLast = new Map<string, number>();
const perf = { n: 0, ms: 0, max: 0 };
/** ?debug only: ticks over budget, with the section that was running. */
const slow: [number, string][] = [];
let phase = "";
let debugOn: boolean | null = null;
type PigeonSource = (x: number, z: number, r: number) => { x: number; z: number } | null;
let pigeons: PigeonSource | null = null;

export const setTod = (t: Tod) => void (todTarget = t);
export const setRain = (v: number) => void (rainTarget = v);
export const setPigeonSource = (fn: PigeonSource | null) => void (pigeons = fn);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function bigBell(now: number, vol: number, pos?: { x: number; z: number }) {
  if (now - lastBig < 3000) return;
  lastBig = now;
  later(() => play("bell", { vol, pos, ref: 4, max: 40 }));
}

function applyTod(now: number) {
  if (!todTarget) return;
  if (todTarget !== todNow) {
    const ch = bedChange(bed ? bed.id : null, todTarget);
    if (ch) {
      if (bed) {
        bed.stop(CROSSFADE_S);
        fadingUntil = now + CROSSFADE_S * 1000;
      }
      bed = { id: ch.start, stop: lazyLoop(ch.start, { fadeIn: CROSSFADE_S }) };
    }
    if (todTarget === "evening") eveningAt = now + (todNow ? 2000 : 4000);
    if (todTarget === "night") owlAt = now + 6000;
    todNow = todTarget;
  }
  if (todNow === "evening" && now >= eveningAt) {
    eveningAt = now + 45000;
    later(() => play("bell.far", { pos: { x: PAGODA.x, z: PAGODA.z }, ref: 8, max: 80 }));
  }
}

/** Run ~10x/s from the player's frame hook. */
export function tick(x: number, z: number, yaw: number, now: number = performance.now()): void {
  setListener(x, z, yaw);
  if (!ready()) return;
  const t0 = performance.now();
  if (debugOn === null) installDebug();
  if (!windMade) {
    windMade = true;
    windStop = lazyLoop("bed.wind", { fadeIn: 3 });
  }
  phase = "tod";
  applyTod(now);
  phase = "owl";
  if (todNow === "night" && now >= owlAt) {
    owlAt = now + rnd(35000, 45000);
    const a = Math.random() * 6.28;
    const pos = { x: x + Math.cos(a) * 14, z: z + Math.sin(a) * 14 };
    later(() => play("owl", { pos, ref: 8, max: 40 }));
  }

  phase = "rain";
  if (rainTarget > 0.02 && !rainStop) rainStop = lazyLoop("amb.rain", { fadeIn: 2 });
  else if (rainTarget < 0.01 && rainStop) {
    rainStop(3);
    rainStop = null;
  }
  if (rainStop) setLoopLevel("amb.rain", rainTarget);

  const spots = listSpots();
  phase = "spatial";

  // spatial beds: nearest first, within the loop cap (wind + beds + rain are counted first)
  const fixed = 1 + (bed ? 1 : 0) + (now < fadingUntil ? 1 : 0) + (rainStop ? 1 : 0);
  const room = Math.max(0, LOOP_CAP - fixed);
  const cands = loopCandidates(spots, x, z);
  const keep = new Set<string>();
  for (let i = 0; i < cands.length && keep.size < room; i++) keep.add(cands[i].loop);
  for (const c of cands) {
    if (!keep.has(c.loop)) continue;
    if (!spatialStops.has(c.loop)) spatialStops.set(c.loop, lazyLoop(c.loop, { fadeIn: 1.5 }));
    setLoopLevel(c.loop, c.level, Math.sqrt(c.level));
  }
  for (const [id, stop] of spatialStops) {
    if (keep.has(id)) continue;
    stop(1.5);
    spatialStops.delete(id);
  }

  // "near the bell, the bell rings" (the optional work below is skipped once the tick has used its budget)
  if (performance.now() - t0 > TICK_BUDGET_MS) return tickEnd(t0);
  phase = "bells";
  for (const b of bellsToRing(spots, x, z, now, bellLast)) {
    const pos = { x: b.x, z: b.z };
    if (b.id === "bell:main" || Math.hypot(b.x - PAGODA.x, b.z - PAGODA.z) < 7) bigBell(now, 0.6, pos);
    else later(() => play("bell.tiny", { pos, ref: 3, max: 16, vol: 1.2 }));
  }
  phase = "tinkle";
  // a random wind tinkle from the nearest temple bell within 6 m
  if (now >= tinkleAt) {
    tinkleAt = now + rnd(2500, 6500);
    const b = nearestSpots(spots, x, z, 1, "bell")[0];
    if (b && dist(b, x, z) < 6) {
      const pos = { x: b.x, z: b.z };
      later(() => play("bell.wind", { pos, ref: 1.5, max: 6, vol: 0.8 }));
    }
  }
  // prayer flags flap in the wind near the plaza
  if (now >= flapAt) {
    flapAt = now + rnd(3000, 7000);
    const f = nearestSpots(spots, x, z, 1, "flag")[0];
    if (f) {
      const pos = { x: f.x, z: f.z };
      later(() => play("flap", { pos, ref: 2, max: f.radius }));
    }
  }
  phase = "coo";
  // one soft coo every 10-20 s from the nearest perched pigeon within 8 m (no timer per bird)
  if (now >= cooAt) {
    cooAt = now + rnd(10000, 20000);
    const p = pigeons?.(x, z, 8);
    if (p) {
      const pos = { x: p.x, z: p.z };
      later(() => play("coo", { pos, ref: 1.5, max: 8 }));
    }
  }

  tickEnd(t0);
}

function tickEnd(t0: number) {
  const ms = performance.now() - t0;
  perf.n++;
  perf.ms += ms;
  if (ms > perf.max) perf.max = ms;
  if (debugOn && ms > TICK_BUDGET_MS && slow.length < 20) slow.push([+ms.toFixed(1), phase]);
}

/** Called on setActiveZone(id) when the avatar ENTERS a zone (not on leave). 8 s cooldown per zone. */
export function zoneEnter(id: string | null, now: number = performance.now()): void {
  if (!id || !MOTIFS[id] || !cooldownOk(zoneLast.get(id), now, ZONE_COOLDOWN_MS)) return;
  zoneLast.set(id, now);
  for (const [sound, delay, vol] of MOTIFS[id]) {
    if (sound === "bell") lastBig = now; // the plaza bell and the pagoda eave bells never double up
    if (delay <= 0) play(sound, { vol });
    else window.setTimeout(() => play(sound, { vol }), delay * 1000);
  }
}

/** A click-to-walk journey ended. */
export const arrive = () => play("thup");

/** One footstep. `run` 0..1 (walk .. run), `wet` = weather.wet. +-10% volume, +-6% pitch. */
export function footstep(x: number, z: number, run: number, wet: number): void {
  const id = wet > 0.5 ? "step.wet" : `step.${surfaceAt(x, z)}`;
  play(id, { vol: (1 + 0.45 * run) * (0.9 + Math.random() * 0.2), rate: 0.94 + Math.random() * 0.12 });
}

/** A pigeon took off at (x, z): one flutter per 0.8 s for the whole flock, louder when more birds go at once. */
export function noteTakeOff(x: number, z: number): void {
  takeoffs++;
  if (takeoffTimer) return;
  takeoffTimer = window.setTimeout(() => {
    takeoffTimer = 0;
    const n = takeoffs;
    takeoffs = 0;
    const now = performance.now();
    if (now - lastFlutter < 800) return;
    lastFlutter = now;
    play("flutter", { pos: { x, z }, ref: 3, max: 18, vol: Math.min(1, 0.45 + 0.12 * n) });
  }, 120);
}

function installDebug() {
  debugOn = /[?&]debug\b/.test(window.location.search);
  if (!debugOn) return;
  (window as unknown as { __soundAmb?: unknown }).__soundAmb = {
    loops: () => ({ wind: !!windStop, bed: bed?.id ?? null, rain: !!rainStop, spatial: [...spatialStops.keys()] }),
    perf: () => ({ ticks: perf.n, avgMs: perf.n ? perf.ms / perf.n : 0, maxMs: perf.max, slow }),
    tod: () => todNow,
  };
}

/** Test helper: forget all state. */
export function _resetAmbience() {
  spatialStops.clear();
  windStop = null;
  windMade = false;
  startQ.length = 0;
  bed = null;
  rainStop = null;
  todTarget = todNow = null;
  rainTarget = 0;
  bellLast.clear();
  zoneLast.clear();
}
