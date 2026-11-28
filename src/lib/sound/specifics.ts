// step29d: small helpers the feature components call (pottery, prayer wheels). Pure maths is exported for tests; everything
// else is a thin wrapper over play() / loop() / setLoopLevel(), so a locked or muted page costs almost nothing.
import { loop, nowAudio, play } from "./index";
import { setLoopLevel } from "./loopctl";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

// ---- pottery -------------------------------------------------------------------------------------------------------
/** Wheel speed -> hum pitch position 0..1 (omega eases up to omegaMax; reduced motion tops out lower, so it hums lower). */
export const humRate = (omega: number, omegaMax: number) => clamp01(omega / omegaMax);
/** Hum loudness: silent when the wheel is still. */
export const humLevel = (omega: number, omegaMax: number) => (omega < 0.02 ? 0 : 0.25 + 0.55 * humRate(omega, omegaMax));
/** Clay squish loudness from the drag speed in px/s. */
export const squishLevel = (pxPerS: number) => clamp01(pxPerS / 900) * 0.8;

let tickRev = 0; // wooden-wheel ticks: one per revolution
let hum: ((f?: number) => void) | null = null;
let squish: ((f?: number) => void) | null = null;
let acc = 0;
let dragMax = 0;

/** Call every frame while the pottery game runs; sets the two live beds at <= 10 Hz. `drag` = pointer movement this frame (px). */
export function potteryFrame(omega: number, omegaMax: number, drag: number, dt: number) {
  acc += dt;
  tickRev += (omega * dt) / (Math.PI * 2);
  if (tickRev >= 1) {
    tickRev = 0;
    if (omega > 0.3) play("pot.tick", { vol: 0.5 + 0.5 * humRate(omega, omegaMax) });
  }
  dragMax = Math.max(dragMax, dt > 0 ? drag / dt : 0);
  if (acc < 0.1) return;
  acc = 0;
  if (!hum) {
    hum = loop("pot.hum", { fadeIn: 0.4 });
    squish = loop("pot.squish", { fadeIn: 0.2 });
  }
  setLoopLevel("pot.hum", humLevel(omega, omegaMax), humRate(omega, omegaMax));
  setLoopLevel("pot.squish", omega > 0.5 ? squishLevel(dragMax) : 0, clamp01(dragMax / 900));
  dragMax = 0;
}
export function potteryLeave() {
  hum?.(0.5);
  squish?.(0.3);
  hum = squish = null;
  acc = 0;
}
const at = (s: number) => {
  const n = nowAudio();
  return n < 0 ? undefined : n + s;
};
const later = (id: string, s: number, vol = 1) => {
  const t = at(s);
  if (t !== undefined) play(id, { at: t, vol });
};
export function potteryFire() {
  play("pot.spindown");
  play("pot.roar");
  [0.5, 0.9, 1.15, 1.6].forEach((s, i) => later("crackle", s, 1 + (i % 2) * 0.3));
}
export function potteryStamp() {
  play("pot.thock");
  later("pot.tink", 0.45);
}
export const potteryResult = (master: boolean) => play(master ? "fanfare" : "pot.bell");
/** The pot arcs to the shelf: a whoosh now, the clink (with a small bounce) as it lands. */
export function potteryPlace(flightSecs: number) {
  play("whoosh.up", { vol: 0.8 });
  later("pot.clink", flightSecs);
}

// ---- prayer wheels -------------------------------------------------------------------------------------------------
/** Whole revolutions a wheel's (unwrapped, decreasing) yaw has made: the ting fires when this changes. */
export const revOf = (yaw: number) => Math.floor(-yaw / (Math.PI * 2)) + 0;
/** How many revolution boundaries were crossed between two yaws (0 normally, 1 on a ting). */
export const revCrossed = (prev: number, now: number) => Math.abs(revOf(now) - revOf(prev));

let whirr: ((f?: number) => void) | null = null;
let creakRev = 0;
let creakAt = 0;
/** `speed` = nearest wheel's |yaw change| in rad/s (0 = still). Set at <= 10 Hz by the caller. */
export function wheelWhirr(speed: number) {
  const k = clamp01(speed / 12);
  if (k < 0.01) {
    creakAt = performance.now();
    if (whirr) setLoopLevel("wheel.whirr", 0, 0);
    return;
  }
  const t = performance.now();
  creakRev += (speed * Math.min(0.25, (t - creakAt) / 1000)) / (Math.PI * 2); // revolutions since the last call
  creakAt = t;
  if (creakRev >= 1) {
    creakRev = 0;
    play("wheel.creak", { vol: 0.5 + 0.5 * k });
  }
  whirr ??= loop("wheel.whirr", { fadeIn: 0.2 });
  setLoopLevel("wheel.whirr", 0.1 + 0.5 * k, k);
}
export function wheelsLeave() {
  whirr?.(0.4);
  whirr = null;
}
