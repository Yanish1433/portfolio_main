// The lazy engine chunk: one AudioContext (created by gate.ts inside the gesture), buses, voices, cooldowns, ducking.
// Graph: voice gain -> [stereo pan] -> fx|ambience bus -> master (mode gain) -> compressor -> destination.
import { rearm, counts } from "./gate";
import { bufferFor, pickVariant, preload } from "./files";
import { MODE_GAIN, modeStore } from "./mode";
import { LOOP_CAP, REGISTRY, VOICE_CAP, type SoundDef } from "./registry";
import { cooldownOk, distanceGain, panFor, voiceSlot } from "./spatial";
import { BUILDERS, LOOPS, makeDanceBus, makeNoise, type Rig } from "./synth";

export interface PlayOpts {
  /** world position (x, z) of the source: distance gain + stereo pan from the listener */
  pos?: { x: number; z: number };
  vol?: number;
  rate?: number;
  /** distance gain: full inside ref, silent beyond max (metres) */
  ref?: number;
  max?: number;
  /** start on the audio clock (ctx.currentTime seconds, see nowAudio()); skips the same-id cooldown. For pre-scheduled patterns. */
  at?: number;
}
export interface LoopOpts extends PlayOpts {
  fadeIn?: number;
}

interface Voice {
  id: string;
  tier: number;
  start: number;
  kill: () => void;
}

let ctx: AudioContext | null = null;
let master: GainNode;
let fx: GainNode;
let amb: GainNode;
let dance: GainNode | null = null; // the dance bus (fx + one shared convolver), built on the first dance sound
let white: AudioBuffer;
let pink: AudioBuffer;
let duckTimer = 0;
const voices: Voice[] = [];
let loopCount = 0;
const last = new Map<string, number>();
const listener = { x: 0, z: 0, yaw: 0 };
const lastFile = new Map<string, string>();

export function setListener(x: number, z: number, yaw: number) {
  listener.x = x;
  listener.z = z;
  listener.yaw = yaw;
}

const busFor = (c: AudioContext, b: SoundDef["bus"]): AudioNode => (b === "amb" ? amb : b === "dance" ? (dance ??= makeDanceBus(c, pink, fx)) : fx);

const rig = (c: AudioContext, out: AudioNode, t: number, rate: number): Rig => ({ ctx: c, out, t, rate, white, pink });

/** Voice gain (+ optional pan) in front of a bus. Returns null when the source is too far to hear. */
function chain(c: AudioContext, def: SoundDef, o: PlayOpts): { head: GainNode; level: number; end: () => void } | null {
  let level = def.gain * (o.vol ?? 1);
  let pan: number | null = null;
  if (o.pos) {
    level *= distanceGain(Math.hypot(o.pos.x - listener.x, o.pos.z - listener.z), o.ref ?? 3, o.max ?? 26);
    pan = panFor(o.pos.x - listener.x, o.pos.z - listener.z, listener.yaw);
  }
  if (level < 0.004) return null;
  const head = c.createGain();
  head.gain.value = level;
  const nodes: AudioNode[] = [head];
  if (pan !== null && typeof c.createStereoPanner === "function") {
    const p = c.createStereoPanner();
    p.pan.value = pan;
    head.connect(p);
    p.connect(busFor(c, def.bus));
    nodes.push(p);
  } else head.connect(busFor(c, def.bus));
  return {
    head,
    level,
    end: () => nodes.forEach((n) => n.disconnect()),
  };
}

const holds = new Map<string, number>();
const heldLevel = () => Math.min(1, ...holds.values());
function duck() {
  if (!ctx) return;
  const t = ctx.currentTime;
  amb.gain.cancelScheduledValues(t);
  amb.gain.setTargetAtTime(Math.min(0.5, heldLevel()), t, 0.05); // -6 dB
  window.clearTimeout(duckTimer);
  duckTimer = window.setTimeout(() => ctx && amb.gain.setTargetAtTime(heldLevel(), ctx.currentTime, 0.4), 1500);
}

/** Hold the ambience at `level` (0..1) until released with null (the dance, the project video). The T3 duck never lifts it. */
export function duckHold(key: string, level: number | null) {
  if (level === null) holds.delete(key);
  else holds.set(key, level);
  if (ctx) amb.gain.setTargetAtTime(heldLevel(), ctx.currentTime, 0.4);
}

/** Silence (fast fade) every running voice with one of these ids, including ones scheduled but not started yet. */
export function killVoices(ids: readonly string[]) {
  for (const v of voices.slice()) if (ids.includes(v.id)) v.kill();
}

export function play(id: string, o: PlayOpts = {}): boolean {
  const c = ctx;
  const def = REGISTRY[id];
  if (!c || !def || def.kind !== "synth" || modeStore.get() === "off" || document.hidden) return false;
  const now = performance.now();
  const key = def.group ?? def.id;
  const sched = o.at !== undefined;
  if (!sched && !cooldownOk(last.get(key), now, def.cooldownMs)) return false;
  const slot = voiceSlot(voices, VOICE_CAP, def.tier);
  if (slot === "drop") return false;
  const ch = chain(c, def, o);
  if (!ch) return false;
  if (typeof slot === "number") voices[slot].kill();
  last.set(key, now);
  counts[id] = (counts[id] ?? 0) + 1;

  const rate = o.rate ?? 1;
  const t = sched ? Math.max(o.at as number, c.currentTime) : c.currentTime + 0.005;
  let dur = 0.3;
  const file = pickFile(def);
  const buf = file ? bufferFor(file) : null;
  const src = `${id}#${buf ? "file" : "synth"}`;
  counts[src] = (counts[src] ?? 0) + 1; // ?debug: which ids played from a recording vs the synth
  if (buf) {
    const s = c.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate * (def.fileRate ?? 1) * (0.95 + Math.random() * 0.1); // +-5% pitch
    const vol = c.createGain();
    vol.gain.value = (def.fileGain ?? 1) * (0.9 + Math.random() * 0.2); // +-10% volume
    s.connect(vol).connect(ch.head);
    s.start(t);
    dur = buf.duration / s.playbackRate.value;
  } else {
    const build = BUILDERS[id];
    if (!build) return false;
    dur = build(rig(c, ch.head, t, rate));
  }
  if (def.tier === 3) duck();
  const v: Voice = {
    id,
    tier: def.tier,
    start: now,
    kill: () => {
      const i = voices.indexOf(v);
      if (i < 0) return;
      voices.splice(i, 1);
      ch.head.gain.setTargetAtTime(0, c.currentTime, 0.01);
      window.setTimeout(ch.end, 80);
    },
  };
  voices.push(v);
  window.setTimeout(() => {
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
    ch.end();
  }, (dur + 0.2 + (t - c.currentTime)) * 1000);
  return true;
}

function pickFile(def: SoundDef): string | null {
  const f = pickVariant((def.files ?? []).filter((u) => bufferFor(u)), lastFile.get(def.id));
  if (f) lastFile.set(def.id, f);
  return f;
}

/** Start a looping bed. Returns stop(fadeOut seconds). */
export function loop(id: string, o: LoopOpts = {}): (fadeOut?: number) => void {
  const c = ctx;
  const def = REGISTRY[id];
  const build = LOOPS[id];
  if (!c || !def || def.kind !== "loop" || !build || loopCount >= LOOP_CAP) return () => {};
  const ch = chain(c, def, o);
  if (!ch) return () => {};
  loopCount++;
  counts[id] = (counts[id] ?? 0) + 1; // ?debug: window.__sound.counts also counts loop starts
  const t = c.currentTime;
  ch.head.gain.setValueAtTime(0, t);
  ch.head.gain.linearRampToValueAtTime(ch.level, t + (o.fadeIn ?? 1));
  const stopSources = build(rig(c, ch.head, o.at ?? t, o.rate ?? 1)); // `at`: the audio time the loop's own score counts from
  let done = false;
  return (fadeOut = 1) => {
    if (done) return;
    done = true;
    loopCount--;
    const n = c.currentTime;
    ch.head.gain.cancelScheduledValues(n);
    ch.head.gain.setValueAtTime(ch.head.gain.value, n);
    ch.head.gain.linearRampToValueAtTime(0, n + fadeOut);
    window.setTimeout(() => {
      stopSources();
      ch.end();
    }, fadeOut * 1000 + 100);
  };
}

function resumeNow() {
  const c = ctx;
  if (!c || document.hidden) return;
  // "interrupted" (calls, Siri) or a failed unlock: wait for the next gesture and resume inside it
  c.resume().then(() => c.state !== "running" && rearm(), rearm);
}

// ---- delegated button sounds: one listener, no per-component edits. data-sound="off" opts an element (and its children) out.
const HOVER_Q = "(hover: hover) and (pointer: fine)";
const INTERACTIVE = "button,[role=button],[role=tab],a[href],summary";
let lastHover: Element | null = null;
function interactive(e: Event): Element | null {
  const el = (e.target as Element | null)?.closest?.(INTERACTIVE) ?? null;
  if (!el || el.closest('[data-sound="off"]') || (el as HTMLButtonElement).disabled) return null;
  return el;
}

let wired = false;
let storeWired = false;

/** Subscribe to the world store once (info panel open/close, toasts). Called from the town's toggle; safe to repeat. */
export async function wireStore() {
  if (storeWired) return;
  storeWired = true;
  const { useWorld } = await import("@/store/world");
  let prev = useWorld.getState();
  useWorld.subscribe((s) => {
    if (s.info && !prev.info) play("paper.open");
    else if (!s.info && prev.info) play("paper.close");
    if (s.toast && s.toast !== prev.toast) play("ui.toast");
    if (s.cinema && !prev.cinema) play("whoosh.up");
    else if (!s.cinema && prev.cinema) play("whoosh.down");
    if (!!s.cinema !== !!prev.cinema) duckHold("cinema", s.cinema ? 0.5 : null);
    if (s.cameraMode === "eagle" && prev.cameraMode !== "eagle") {
      play("whoosh.up");
      play("hawk", { at: (ctx?.currentTime ?? 0) + 0.25 });
    } else if (s.cameraMode !== "eagle" && prev.cameraMode === "eagle" && s.cameraMode !== "cinema") play("whoosh.down");
    if (s.eagleSpin && !prev.eagleSpin) play("whoosh.up", { vol: 0.7, rate: 1.3 });
    prev = s;
  });
}

/** Called once by gate.ts, inside the load that follows the first gesture. `confirm`: play the tiny "ting". */
export function attach(c: AudioContext, confirm: boolean) {
  if (ctx) return;
  ctx = c;
  master = c.createGain();
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  fx = c.createGain();
  fx.gain.value = 0.8;
  amb = c.createGain();
  amb.gain.value = 1;
  const ambTrim = c.createGain();
  ambTrim.gain.value = 0.5;
  amb.connect(ambTrim).connect(master);
  const fxLp = c.createBiquadFilter(); // takes the edge off anything sharp
  fxLp.type = "lowpass";
  fxLp.frequency.value = 9000;
  fxLp.Q.value = 0.5;
  fx.connect(fxLp).connect(master);
  master.connect(comp).connect(c.destination);
  ({ white, pink } = makeNoise(c));

  const applyMode = () => master.gain.setTargetAtTime(MODE_GAIN[modeStore.get()], c.currentTime, 0.05);
  master.gain.value = MODE_GAIN[modeStore.get()];
  modeStore.subscribe(applyMode);

  if (!wired) {
    wired = true;
    document.addEventListener("pointerdown", (e) => interactive(e) && play("ui.click"), true);
    const mq = window.matchMedia(HOVER_Q);
    document.addEventListener(
      "pointerover",
      (e) => {
        if (!mq.matches) return;
        const el = interactive(e);
        if (el && el !== lastHover) play("ui.hover");
        lastHover = el;
      },
      true,
    );
    document.addEventListener("visibilitychange", () => (document.hidden ? void c.suspend() : resumeNow()));
    window.addEventListener("focus", resumeNow);
  }
  const files = Object.values(REGISTRY).flatMap((d) => d.files ?? []);
  if (files.length) preload(c, files);
  c.resume().then(() => c.state !== "running" && rearm(), rearm);
  void wireStore(); // the town's toggle mounts before the first gesture (when withEngine is a no-op), so wire here too
  if (confirm) play("ui.ting");
}

export const listenerPos = () => ({ ...listener });
