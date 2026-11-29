// Synth recipes: pure builders that schedule nodes into `out` and return the sound's length in seconds. Nothing runs at import.
import { registerCtl } from "./loopctl";
import { MUHALI_NOTES, MUHALI_SA } from "./danceScore";

export interface Rig {
  ctx: BaseAudioContext;
  out: AudioNode;
  /** start time on the context clock */
  t: number;
  rate: number;
  white: AudioBuffer;
  pink: AudioBuffer;
}
export type Builder = (r: Rig) => number;
/** A loop builder starts its sources into `out` and returns a function that stops them. */
export type LoopBuilder = (r: Rig) => () => void;

const MIN = 0.0001;
const jit = (s = 0.12) => 1 + (Math.random() * 2 - 1) * s;

/** Noise buffers, rendered once. */
export function makeNoise(ctx: BaseAudioContext): { white: AudioBuffer; pink: AudioBuffer } {
  const n = Math.floor(ctx.sampleRate * 3);
  const white = ctx.createBuffer(1, n, ctx.sampleRate);
  const pink = ctx.createBuffer(1, n, ctx.sampleRate);
  const w = white.getChannelData(0);
  const p = pink.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 2 - 1;
    w[i] = x;
    b0 = 0.99886 * b0 + x * 0.0555179;
    b1 = 0.99332 * b1 + x * 0.0750759;
    b2 = 0.969 * b2 + x * 0.153852;
    b3 = 0.8665 * b3 + x * 0.3104856;
    b4 = 0.55 * b4 + x * 0.5329522;
    b5 = -0.7616 * b5 - x * 0.016898;
    p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
    b6 = x * 0.115926;
  }
  return { white, pink };
}

function env(r: Rig, out: AudioNode, t: number, peak: number, atk: number, dec: number) {
  const g = r.ctx.createGain();
  g.gain.setValueAtTime(MIN, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, MIN * 2), t + atk);
  g.gain.exponentialRampToValueAtTime(MIN, t + atk + dec);
  g.connect(out);
  return g;
}
function filt(r: Rig, type: BiquadFilterType, f: number, q: number, out: AudioNode) {
  const b = r.ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(out);
  return b;
}
function tone(r: Rig, type: OscillatorType, f: number, t: number, dur: number, out: AudioNode, f2?: number) {
  const o = r.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  o.connect(out);
  o.start(t);
  o.stop(t + dur + 0.03);
}
function noise(r: Rig, buf: AudioBuffer, t: number, dur: number, out: AudioNode) {
  const s = r.ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.connect(out);
  s.start(t, Math.random() * (buf.duration - 1));
  s.stop(t + dur + 0.03);
  return s;
}
/** A short band-passed noise burst (the grain of paper). */
function burst(r: Rig, t: number, f: number, q: number, peak: number, dur: number, out: AudioNode = r.out) {
  const g = env(r, out, t, peak, 0.004, dur);
  noise(r, r.white, t, dur + 0.01, filt(r, "bandpass", f * r.rate, q, g));
}
/** Noise through a band-pass whose centre sweeps f1 -> f2 (whoosh, scroll). */
function sweep(r: Rig, t: number, f1: number, f2: number, dur: number, peak: number, out: AudioNode = r.out) {
  const g = env(r, out, t, peak, dur * 0.35, dur * 0.65);
  const bp = filt(r, "bandpass", f1, 1.1, g);
  bp.frequency.setValueAtTime(f1, t);
  bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
  noise(r, r.white, t, dur, bp);
}

const RAT = [1, 2, 2.76, 5.4, 8.9];
const AMP = [1, 0.6, 0.4, 0.2, 0.1];
const TAU = [2.5, 1.8, 1.2, 0.6, 0.3];
/** Inharmonic additive bell. `scale` stretches the decay. Returns the length. */
function bell(r: Rig, f0: number, scale: number, peak: number, out: AudioNode = r.out, t = r.t) {
  RAT.forEach((k, i) => {
    const tau = TAU[i] * scale;
    const g = r.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak * AMP[i], t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.004, tau);
    g.connect(out);
    tone(r, "sine", f0 * k * r.rate, t, tau * 4, g);
  });
  burst(r, t, 3000, 1, peak * 0.4, 0.01, out);
  return TAU[0] * scale * 3;
}

const flip: Builder = (r) => {
  burst(r, r.t, 4200 * jit(), 0.8, 0.9, 0.05);
  burst(r, r.t + 0.055, 3600 * jit(), 0.8, 0.55, 0.09);
  return 0.18;
};
const turn: Builder = (r) => {
  burst(r, r.t, 3400 * jit(), 0.7, 0.9, 0.06);
  burst(r, r.t + 0.07, 4200 * jit(), 0.7, 0.7, 0.07);
  burst(r, r.t + 0.14, 3000 * jit(), 0.7, 0.45, 0.12);
  return 0.3;
};
const thud = (r: Rig, peak: number) => {
  tone(r, "sine", 130 * r.rate, r.t, 0.12, env(r, r.out, r.t, peak, 0.004, 0.12), 55);
  burst(r, r.t, 300, 0.8, peak * 0.7, 0.08);
};

export const BUILDERS: Record<string, Builder> = {
  "ui.click": (r) => {
    tone(r, "sine", 1800 * jit(0.04) * r.rate, r.t, 0.012, env(r, r.out, r.t, 1, 0.002, 0.012));
    burst(r, r.t, 5000, 1, 0.4, 0.004);
    return 0.05;
  },
  "ui.hover": (r) => {
    tone(r, "sine", 1200 * r.rate, r.t, 0.012, env(r, r.out, r.t, 0.4, 0.002, 0.012));
    return 0.05;
  },
  "ui.tick": (r) => {
    burst(r, r.t, 3000, 2, 0.9, 0.02);
    tone(r, "triangle", 2200 * r.rate, r.t, 0.008, env(r, r.out, r.t, 0.4, 0.002, 0.008));
    return 0.06;
  },
  "ui.pop": (r) => {
    tone(r, "sine", 380 * r.rate, r.t, 0.08, env(r, r.out, r.t, 1, 0.004, 0.08), 820 * r.rate);
    return 0.12;
  },
  "ui.bloop": (r) => {
    tone(r, "sine", 560 * r.rate, r.t, 0.13, env(r, r.out, r.t, 1, 0.006, 0.13), 300 * r.rate);
    return 0.2;
  },
  "ui.toast": (r) => {
    tone(r, "sine", 880 * r.rate, r.t, 0.09, env(r, r.out, r.t, 0.8, 0.005, 0.09));
    tone(r, "sine", 1320 * r.rate, r.t + 0.05, 0.08, env(r, r.out, r.t + 0.05, 0.5, 0.005, 0.08));
    return 0.2;
  },
  "ui.ting": (r) => bell(r, 1568, 0.3, 0.8),
  "ui.chime": (r) => {
    bell(r, 988, 0.3, 0.7);
    return 0.09 + bell(r, 1480, 0.35, 0.8, r.out, r.t + 0.09);
  },
  "paper.flip": flip,
  "paper.turn": turn,
  "paper.open": (r) => {
    sweep(r, r.t, 1500, 4500, 0.32, 0.8);
    burst(r, r.t + 0.2, 3500, 0.8, 0.4, 0.1);
    return 0.45;
  },
  "paper.close": (r) => {
    sweep(r, r.t, 4500, 1500, 0.28, 0.8);
    return 0.4;
  },
  "book.open": (r) => {
    thud(r, 0.9);
    sweep(r, r.t + 0.04, 900, 3600, 0.36, 0.7);
    return 0.5;
  },
  "book.close": (r) => {
    sweep(r, r.t, 3000, 1200, 0.14, 0.5);
    thud(r, 1);
    return 0.3;
  },
  stamp: (r) => {
    tone(r, "sine", 160 * r.rate, r.t, 0.09, env(r, r.out, r.t, 1, 0.003, 0.09), 60);
    noise(r, r.white, r.t, 0.15, env(r, filt(r, "lowpass", 1000, 0.7, r.out), r.t, 0.8, 0.003, 0.15));
    return 0.25;
  },
  coin: (r) => {
    tone(r, "sine", 1318 * r.rate, r.t, 0.5, env(r, r.out, r.t, 0.8, 0.003, 0.5));
    tone(r, "sine", 1976 * r.rate, r.t + 0.06, 0.5, env(r, r.out, r.t + 0.06, 0.8, 0.003, 0.5));
    return 0.7;
  },
  "whoosh.up": (r) => (sweep(r, r.t, 400, 1800, 0.3, 0.9), 0.4),
  "whoosh.down": (r) => (sweep(r, r.t, 1800, 400, 0.3, 0.9), 0.4),
  "scroll.unroll": (r) => {
    sweep(r, r.t, 800, 3000, 0.35, 0.8);
    for (let i = 0; i < 6; i++) burst(r, r.t + 0.04 + i * 0.05, 3500 * jit(), 2, 0.3, 0.012);
    return 0.45;
  },
  "scroll.roll": (r) => {
    sweep(r, r.t, 3000, 800, 0.35, 0.8);
    for (let i = 0; i < 6; i++) burst(r, r.t + 0.04 + i * 0.05, 2500 * jit(), 2, 0.3, 0.012);
    return 0.45;
  },
  bell: (r) => bell(r, 220, 1, 0.8),
  "bell.tiny": (r) => bell(r, 1320 * jit(0.05), 0.4, 0.8),
  // a temple bell far away: darker and slower
  "bell.far": (r) => bell(r, 330, 1.6, 0.9, filt(r, "lowpass", 1600, 0.7, r.out)),
};

export const LOOPS: Record<string, LoopBuilder> = {
  // soft wind: pink noise, low-passed, with a slow LFO on the cutoff
  "bed.wind": (r) => {
    const src = r.ctx.createBufferSource();
    src.buffer = r.pink;
    src.loop = true;
    const lp = filt(r, "lowpass", 500, 0.7, r.out);
    const lfo = r.ctx.createOscillator();
    const depth = r.ctx.createGain();
    lfo.frequency.value = 0.12;
    depth.gain.value = 200;
    lfo.connect(depth).connect(lp.frequency);
    src.connect(lp);
    src.start(r.t, Math.random() * 2);
    lfo.start(r.t);
    return () => {
      try {
        src.stop();
        lfo.stop();
      } catch {
        /* already stopped */
      }
    };
  },
};

// ---------------------------------------------------------------- step29c: footsteps, motifs, town ambience
const stepBase = (r: Rig, surface: "brick" | "stone" | "grass" | "wet") => {
  const t = r.t;
  const j = jit(0.1);
  if (surface === "brick") {
    // tappy: short noise through LP 900 + a 2 kHz click
    noise(r, r.white, t, 0.04, env(r, filt(r, "lowpass", 900 * j, 0.7, r.out), t, 0.9, 0.002, 0.035));
    tone(r, "sine", 2000 * j * r.rate, t, 0.012, env(r, r.out, t, 0.35, 0.001, 0.012));
  } else if (surface === "stone") {
    // hollow: a resonance around 600 Hz
    noise(r, r.white, t, 0.05, env(r, filt(r, "bandpass", 600 * j, 3, r.out), t, 1.2, 0.002, 0.045));
    tone(r, "sine", 180 * r.rate, t, 0.05, env(r, r.out, t, 0.3, 0.002, 0.05), 110);
  } else {
    // grass / earth (and the body of a wet step): soft, dark
    noise(r, r.white, t, 0.06, env(r, filt(r, "lowpass", 420 * j, 0.5, r.out), t, 1, 0.006, 0.06));
  }
  if (surface === "wet") {
    burst(r, t + 0.01, 2600 * j, 0.9, 0.5, 0.08);
    burst(r, t + 0.045, 3400 * j, 0.9, 0.3, 0.05);
    return 0.22;
  }
  return 0.14;
};
const ring = (r: Rig, f: number, scale: number, peak: number, at = 0, out: AudioNode = r.out) => bell(r, f, scale, peak, out, r.t + at);

const MOTIFS: Record<string, Builder> = {
  "step.brick": (r) => stepBase(r, "brick"),
  "step.stone": (r) => stepBase(r, "stone"),
  "step.grass": (r) => stepBase(r, "grass"),
  "step.wet": (r) => stepBase(r, "wet"),
  thup: (r) => {
    tone(r, "sine", 120 * r.rate, r.t, 0.08, env(r, r.out, r.t, 1, 0.004, 0.08), 70);
    burst(r, r.t, 400, 0.8, 0.4, 0.05);
    return 0.14;
  },
  riffle: (r) => {
    for (let i = 0; i < 7; i++) burst(r, r.t + i * 0.035, (3600 + i * 120) * jit(0.1), 0.8, 0.7 - i * 0.05, 0.03);
    burst(r, r.t, 300, 0.8, 0.3, 0.07);
    return 0.4;
  },
  creak: (r) => {
    // a wooden door: a slow saw glide through a narrow band-pass
    const t = r.t;
    const bp = filt(r, "bandpass", 420, 6, env(r, r.out, t, 0.5, 0.08, 0.5));
    const o = r.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(95 * r.rate, t);
    o.frequency.linearRampToValueAtTime(140 * r.rate, t + 0.3);
    o.frequency.linearRampToValueAtTime(105 * r.rate, t + 0.6);
    o.connect(bp);
    o.start(t);
    o.stop(t + 0.65);
    return 0.7;
  },
  "bell.hand": (r) => {
    ring(r, 660, 0.45, 0.8);
    return 0.12 + ring(r, 660, 0.45, 0.6, 0.12);
  },
  chalk: (r) => {
    for (let i = 0; i < 3; i++) sweep(r, r.t + i * 0.09, 2200 * jit(0.1), 4200, 0.07, 0.5);
    return 0.4;
  },
  shimmer: (r) => {
    [523, 659, 784, 1047].forEach((f, i) => ring(r, f * 0.5, 0.35, 0.45, i * 0.05));
    return 1.2;
  },
  tinkle: (r) => {
    [1568, 2093, 1760, 2349, 1976].forEach((f, i) => ring(r, f * 0.5 * jit(0.03), 0.25, 0.5, i * 0.07));
    return 0.8;
  },
  knock: (r) => {
    [0, 0.13].forEach((a) => {
      tone(r, "sine", 190 * r.rate, r.t + a, 0.06, env(r, r.out, r.t + a, 1, 0.002, 0.07), 120);
      burst(r, r.t + a, 700, 1.2, 0.5, 0.03);
    });
    return 0.3;
  },
  crackle: (r) => {
    noise(r, r.white, r.t, 1.6, env(r, filt(r, "lowpass", 300, 0.7, r.out), r.t, 0.25, 0.1, 1.5));
    for (let i = 0; i < 9; i++) burst(r, r.t + Math.random() * 1.8, 2500 * jit(0.4), 1.5, 0.35 * Math.random() + 0.1, 0.006);
    return 2;
  },
  clank: (r) => {
    // a metal flap: a square thunk through a band-pass, two bright partials and a hard click
    tone(r, "square", 330 * r.rate, r.t, 0.05, env(r, filt(r, "bandpass", 1500, 2, r.out), r.t, 0.6, 0.001, 0.12));
    tone(r, "sine", 1180 * r.rate, r.t, 0.3, env(r, r.out, r.t, 0.5, 0.001, 0.25));
    tone(r, "sine", 1790 * r.rate, r.t, 0.2, env(r, r.out, r.t, 0.3, 0.001, 0.15));
    burst(r, r.t, 4000, 1, 0.6, 0.01);
    return 0.4;
  },
  slide: (r) => (sweep(r, r.t + 0.12, 1200, 3800, 0.14, 0.6), 0.35),
  blip: (r) => {
    tone(r, "sine", 520 * r.rate, r.t, 0.05, env(r, r.out, r.t, 0.8, 0.003, 0.06));
    tone(r, "sine", 780 * r.rate, r.t + 0.06, 0.07, env(r, r.out, r.t + 0.06, 0.8, 0.003, 0.08));
    return 0.2;
  },
  flutter: (r) => {
    for (let i = 0; i < 7; i++) burst(r, r.t + i * 0.045 + Math.random() * 0.02, 1800 * jit(0.2), 0.7, 0.8 - i * 0.07, 0.035);
    return 0.5;
  },
  coo: (r) => {
    const t = r.t;
    const g = env(r, r.out, t, 1, 0.05, 0.3);
    const o = r.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(300 * r.rate, t);
    o.frequency.exponentialRampToValueAtTime(230 * r.rate, t + 0.35);
    const vib = r.ctx.createOscillator();
    const vd = r.ctx.createGain();
    vib.frequency.value = 6;
    vd.gain.value = 8;
    vib.connect(vd).connect(o.frequency);
    o.connect(g);
    o.start(t);
    vib.start(t);
    o.stop(t + 0.45);
    vib.stop(t + 0.45);
    return 0.5;
  },
  "bell.wind": (r) => bell(r, (1500 + Math.random() * 900) * r.rate, 0.3, 0.8),
  flap: (r) => {
    for (let i = 0; i < 4; i++) burst(r, r.t + i * 0.06, 900 * jit(0.3), 1, 0.7 - i * 0.12, 0.04);
    return 0.35;
  },
  owl: (r) => {
    [0, 0.45].forEach((a, i) => tone(r, "sine", (i ? 380 : 420) * r.rate, r.t + a, 0.3, env(r, r.out, r.t + a, 0.9, 0.06, 0.28), i ? 340 : 380));
    return 0.9;
  },
};
Object.assign(BUILDERS, MOTIFS);

// ---- loops. Event beds schedule their own random events with a timer (cleared on stop); spatial beds expose a live level + lowpass.
type Stops = (() => void)[];
const stopAll = (s: Stops) => () => {
  s.forEach((f) => {
    try {
      f();
    } catch {
      /* already stopped */
    }
  });
};
function bufSrc(r: Rig, buf: AudioBuffer, dst: AudioNode, s: Stops) {
  const src = r.ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.connect(dst);
  src.start(r.t, Math.random() * 2);
  s.push(() => src.stop());
}
function osc(r: Rig, type: OscillatorType, f: number, dst: AudioNode, s: Stops) {
  const o = r.ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.connect(dst);
  o.start(r.t);
  s.push(() => o.stop());
  return o;
}
/** A slow LFO added onto an AudioParam (the param's own value is the centre). */
function lfo(r: Rig, f: number, depth: number, param: AudioParam, s: Stops) {
  const g = r.ctx.createGain();
  g.gain.value = depth;
  g.connect(param);
  osc(r, "sine", f, g, s);
}
/** Random events every min..max ms while the tab is visible. */
function every(s: Stops, min: number, max: number, fn: () => void) {
  let h = 0;
  const next = () => {
    h = window.setTimeout(() => {
      if (!document.hidden) fn();
      next();
    }, min + Math.random() * (max - min));
  };
  next();
  s.push(() => window.clearTimeout(h));
}
function panned(r: Rig, dst: AudioNode): AudioNode {
  if (typeof r.ctx.createStereoPanner !== "function") return dst;
  const p = r.ctx.createStereoPanner();
  p.pan.value = Math.random() * 1.6 - 0.8;
  p.connect(dst);
  return p;
}
function chirps(r: Rig, dst: AudioNode) {
  const t0 = r.ctx.currentTime + 0.02;
  const out = panned(r, dst);
  const base = 2200 + Math.random() * 1800;
  const n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const t = t0 + i * (0.1 + Math.random() * 0.08);
    const dur = 0.06 + Math.random() * 0.1;
    const o = r.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * (Math.random() < 0.5 ? 1.35 : 0.78), t + dur);
    const fm = r.ctx.createOscillator();
    const fd = r.ctx.createGain();
    fm.frequency.value = 6 + Math.random() * 6;
    fd.gain.value = 140;
    fm.connect(fd).connect(o.frequency);
    o.connect(env(r, out, t, 0.9, 0.012, dur));
    o.start(t);
    fm.start(t);
    o.stop(t + dur + 0.05);
    fm.stop(t + dur + 0.05);
  }
}
function cricket(r: Rig, dst: AudioNode, s: Stops, vol: number) {
  const gate = r.ctx.createGain();
  gate.gain.value = 0;
  gate.connect(panned(r, dst));
  const lvl = r.ctx.createGain();
  lvl.gain.value = vol;
  lvl.connect(gate);
  osc(r, "sine", 4300 + Math.random() * 600, lvl, s);
  every(s, 250, 1400, () => {
    const t = r.ctx.currentTime + 0.01;
    for (let i = 0; i < 3; i++) {
      gate.gain.setValueAtTime(1, t + i * 0.05);
      gate.gain.setValueAtTime(0, t + i * 0.05 + 0.028);
    }
  });
}
function croak(r: Rig, dst: AudioNode) {
  const t = r.ctx.currentTime + 0.02;
  const out = panned(r, dst);
  const n = 2 + Math.floor(Math.random() * 2);
  const f = 180 + Math.random() * 80;
  for (let i = 0; i < n; i++) {
    const a = t + i * 0.16;
    const o = r.ctx.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(f, a);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, a + 0.12);
    o.connect(filt(r, "lowpass", 520, 1.2, env(r, out, a, 0.8, 0.02, 0.1)));
    o.start(a);
    o.stop(a + 0.16);
  }
}

/** Spatial bed scaffold: a live-level `trim` in front of `out` and a live low-pass `head` (`openHz` = [closed, open]). */
function spatial(id: string, r: Rig, openHz: [number, number], build: (head: BiquadFilterNode, s: Stops) => void): () => void {
  const s: Stops = [];
  const trim = r.ctx.createGain();
  trim.gain.value = 0;
  trim.connect(r.out);
  const lp = filt(r, "lowpass", openHz[0], 0.7, trim);
  build(lp, s);
  s.push(
    registerCtl(id, (level, open) => {
      const t = r.ctx.currentTime;
      trim.gain.setTargetAtTime(level, t, 0.2);
      lp.frequency.setTargetAtTime(openHz[0] + (openHz[1] - openHz[0]) * open, t, 0.2);
    }),
  );
  return stopAll(s);
}

const AMBIENT: Record<string, LoopBuilder> = {
  "bed.morning": (r) => {
    const s: Stops = [];
    every(s, 1800, 5500, () => chirps(r, r.out));
    return stopAll(s);
  },
  "bed.day": (r) => {
    const s: Stops = [];
    const breeze = r.ctx.createGain();
    breeze.gain.value = 0.66;
    breeze.connect(r.out);
    const lp = filt(r, "lowpass", 700, 0.7, breeze);
    bufSrc(r, r.pink, lp, s);
    lfo(r, 0.09, 250, lp.frequency, s);
    // insects: a narrow 5 kHz band with a slow swell
    const ins = r.ctx.createGain();
    ins.gain.value = 0.34;
    ins.connect(r.out);
    lfo(r, 0.15, 0.3, ins.gain, s);
    bufSrc(r, r.white, filt(r, "bandpass", 5000, 9, ins), s);
    return stopAll(s);
  },
  "bed.evening": (r) => {
    const s: Stops = [];
    for (let i = 0; i < 6; i++) cricket(r, r.out, s, 0.32);
    return stopAll(s);
  },
  "bed.night": (r) => {
    const s: Stops = [];
    for (let i = 0; i < 3; i++) cricket(r, r.out, s, 0.24);
    every(s, 1500, 4800, () => croak(r, r.out));
    return stopAll(s);
  },
  "amb.rain": (r) =>
    spatial("amb.rain", r, [9000, 9000], (head, s) => {
      bufSrc(r, r.white, filt(r, "highpass", 3500, 0.5, head), s);
    }),
  "amb.waterfall": (r) =>
    spatial("amb.waterfall", r, [450, 4200], (head, s) => {
      bufSrc(r, r.pink, filt(r, "highpass", 200, 0.5, head), s);
    }),
  "amb.pond": (r) =>
    spatial("amb.pond", r, [800, 1500], (head, s) => {
      lfo(r, 0.3, 250, head.frequency, s);
      lfo(r, 0.47, 180, head.frequency, s);
      bufSrc(r, r.pink, head, s);
      every(s, 700, 2600, () => {
        const t = r.ctx.currentTime + 0.01;
        const f = 1000 + Math.random() * 1000;
        const o = r.ctx.createOscillator();
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.04);
        o.connect(env(r, head, t, 0.5, 0.004, 0.05));
        o.start(t);
        o.stop(t + 0.08);
      });
    }),
  "amb.market": (r) =>
    spatial("amb.market", r, [900, 1800], (head, s) => {
      const bp = filt(r, "bandpass", 500, 0.6, head);
      lfo(r, 0.7, 120, bp.frequency, s);
      bufSrc(r, r.pink, bp, s);
      // wordless "market" blips: soft coin clinks and wooden taps (no voices)
      every(s, 300, 1300, () => {
        const t = r.ctx.currentTime + 0.01;
        tone(r, "triangle", 500 + Math.random() * 900, t, 0.03, env(r, head, t, 0.35, 0.003, 0.03));
      });
    }),
};
Object.assign(LOOPS, AMBIENT);

// ---- the Newari baja (step38): drum heads, cymbals, the dance bus
/** One drum head: sines at 1 / 1.59 / 2.14 x f0 (inharmonic, each with its own decay) dropping in pitch fast, then a filtered-noise slap. */
function membrane(r: Rig, f0: number, drop: number, dur: number, peak: number, slapHz: number, slap: number, slapDur: number, out: AudioNode = r.out, t = r.t) {
  [[1, 1, 1], [1.59, 0.32, 0.55], [2.14, 0.18, 0.35]].forEach(([k, a, dk]) => {
    const o = r.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f0 * k * drop, t);
    o.frequency.exponentialRampToValueAtTime(f0 * k, t + 0.035);
    o.frequency.exponentialRampToValueAtTime(f0 * k * 0.93, t + dur * dk);
    o.connect(env(r, out, t, peak * a, 0.002, dur * dk));
    o.start(t);
    o.stop(t + dur * dk + 0.03);
  });
  burst(r, t, slapHz, 1, slap * peak, slapDur, out);
}
/** A cymbal: detuned square partials through a high-pass (a high band-pass with the voice's own low-pass) + a noise tail. */
function cymbal(r: Rig, freqs: number[], hp: number, dec: number, peak: number, tail: number) {
  const g = env(r, filt(r, "highpass", hp, 0.7, r.out), r.t, peak, 0.003, dec);
  freqs.forEach((f) => tone(r, "square", f * jit(0.012), r.t, dec, g));
  burst(r, r.t, 7000, 0.6, peak * 0.7, tail);
}
/** A short room: decaying pink noise, 2 channels, generated once (<= 1.2 s). */
export function makeIR(ctx: BaseAudioContext, pink: AudioBuffer, secs = 1.1): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * Math.min(secs, 1.2));
  const ir = ctx.createBuffer(2, n, ctx.sampleRate);
  const src = pink.getChannelData(0);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    const o = c * Math.floor(src.length / 2);
    for (let i = 0; i < n; i++) d[i] = src[(o + i) % src.length] * Math.exp((-5.5 * i) / n) * Math.min(1, i / 300);
  }
  return ir;
}
/** The dance bus: dry + one shared convolver (wet 0.18) into `out`. */
export function makeDanceBus(ctx: BaseAudioContext, pink: AudioBuffer, out: AudioNode): GainNode {
  const bus = ctx.createGain();
  bus.connect(out);
  const cv = ctx.createConvolver();
  cv.buffer = makeIR(ctx, pink);
  const wet = ctx.createGain();
  wet.gain.value = 0.18;
  bus.connect(cv).connect(wet).connect(out);
  return bus;
}

// ---- step29d: Newari baja (dance), pottery, passport, wheels, robot, guestbook, lantern, eagle. All synth, 0 KB.
const BAJA: Record<string, Builder> = {
  // dhime: the big two-headed drum. "dhin" = the big right head (deep, a pitch drop), "ta" = the sharp ringing slap of the small left head.
  "dhime.bass": (r) => {
    membrane(r, 96 * jit(0.03), 1.45, 0.46, 1, 520, 0.4, 0.035);
    burst(r, r.t, 190, 7, 0.28, 0.08); // the body of the shell
    return 0.5;
  },
  "dhime.tak": (r) => {
    membrane(r, 330 * jit(0.04), 1.12, 0.17, 0.85, 3200 * jit(0.05), 0.8, 0.03);
    burst(r, r.t + 0.004, 1800, 10, 0.22, 0.13); // the ring of the rim
    return 0.2;
  },
  // "ti-ri" of the tirikita roll: a light bass tap, then a slap 70 ms later
  "dhime.roll": (r) => {
    membrane(r, 120 * jit(0.04), 1.25, 0.14, 0.8, 600, 0.15, 0.02);
    membrane(r, 340 * jit(0.04), 1.1, 0.1, 0.85, 3000, 0.6, 0.02, r.out, r.t + 0.07);
    return 0.22;
  },
  // bhusya: the big cymbal pair. Open = many detuned partials + a long noise tail; chhyap = the same clasped shut (short).
  bhusya: (r) => {
    cymbal(r, [2650, 3100, 3750, 4350, 5480, 6870, 8120], 2400, 1.2, 0.24, 1.15);
    return 1.4;
  },
  "bhusya.chhyap": (r) => {
    cymbal(r, [3100, 4350, 5480, 6870], 3000, 0.1, 0.55, 0.12);
    return 0.22;
  },
  // tah (jhyali): the small ringing cymbals
  tah: (r) => {
    const g = env(r, filt(r, "highpass", 3000, 0.7, r.out), r.t, 0.5, 0.002, 0.3);
    [4300, 5700, 7100].forEach((f) => tone(r, "sine", f * jit(0.02), r.t, 0.3, g));
    burst(r, r.t, 8000 * jit(0.04), 1.5, 0.5, 0.03);
    return 0.33;
  },
  // ---- pottery
  "pot.spindown": (r) => {
    tone(r, "sine", 150 * r.rate, r.t, 1.3, env(r, r.out, r.t, 0.8, 0.05, 1.25), 45);
    sweep(r, r.t, 700, 200, 1.3, 0.35);
    return 1.4;
  },
  // a gentle wood fire: a low soft whoosh under small random crackles (no roar, no tone)
  "pot.roar": (r) => {
    noise(r, r.pink, r.t, 2, env(r, filt(r, "lowpass", 380, 0.6, r.out), r.t, 0.6, 0.5, 1.45));
    for (let i = 0; i < 14; i++) burst(r, r.t + 0.1 + Math.random() * 1.7, 1400 * jit(0.5), 1.2, 0.18 + Math.random() * 0.25, 0.012 + Math.random() * 0.02);
    return 2.2;
  },
  // wheel axle creak / wooden wheel tick: synth fallbacks of the recordings in public/audio
  "wheel.creak": (r) => {
    const g = env(r, filt(r, "bandpass", 520, 6, r.out), r.t, 0.9, 0.06, 0.2);
    noise(r, r.pink, r.t, 0.3, g);
    return 0.4;
  },
  "pot.tick": (r) => {
    tone(r, "sine", 520 * r.rate * jit(0.05), r.t, 0.05, env(r, filt(r, "lowpass", 1400, 0.7, r.out), r.t, 0.8, 0.002, 0.05), 340);
    burst(r, r.t, 700, 1.5, 0.35, 0.025);
    return 0.12;
  },
  "pot.thock": (r) => {
    tone(r, "sine", 210 * r.rate, r.t, 0.1, env(r, r.out, r.t, 1, 0.002, 0.1), 90);
    burst(r, r.t, 900, 1, 0.6, 0.04);
    return 0.2;
  },
  "pot.tink": (r) => {
    [0, 0.17].forEach((a, i) => tone(r, "sine", (i ? 1900 : 2250) * r.rate * jit(0.02), r.t + a, 0.18, env(r, r.out, r.t + a, 0.6, 0.002, 0.18)));
    return 0.45;
  },
  "pot.bell": (r) => bell(r, 784 * r.rate, 0.55, 0.8),
  "pot.clink": (r) => {
    const ping = (a: number, f: number, p: number) => tone(r, "sine", f * r.rate, r.t + a, 0.2, env(r, r.out, r.t + a, p, 0.002, 0.2));
    ping(0, 2100, 0.8);
    ping(0.003, 3150, 0.4);
    ping(0.13, 2100, 0.35); // a small bounce
    ping(0.2, 2300, 0.2);
    return 0.5;
  },
  // ---- passport / wheels / robot / guestbook / lantern / eagle
  fanfare: (r) => {
    [784, 988, 1175, 1568].forEach((f, i) => bell(r, f * r.rate, 0.35, 0.75, r.out, r.t + i * 0.11));
    return 1.4;
  },
  "wheel.ting": (r) => bell(r, 1650 * jit(0.04) * r.rate, 0.55, 0.8, filt(r, "lowpass", 4200, 0.6, r.out)),
  "wheel.ring": (r) => bell(r, 1700 * r.rate, 0.2, 0.5),
  "robot.boop": (r) => {
    tone(r, "sine", 520 * r.rate, r.t, 0.07, env(r, r.out, r.t, 0.9, 0.004, 0.07), 740 * r.rate);
    tone(r, "sine", 880 * r.rate, r.t + 0.07, 0.08, env(r, r.out, r.t + 0.07, 0.7, 0.004, 0.08));
    return 0.2;
  },
  pitter: (r) => {
    for (let i = 0; i < 4; i++) burst(r, r.t + i * 0.09 + Math.random() * 0.02, 1500 * jit(0.2), 1, 0.5 - i * 0.08, 0.025);
    return 0.45;
  },
  quill: (r) => {
    for (let i = 0; i < 9; i++) burst(r, r.t + i * 0.055 + Math.random() * 0.03, 5200 * jit(0.25), 3, 0.35 + Math.random() * 0.2, 0.03);
    return 0.65;
  },
  whoomph: (r) => {
    noise(r, r.pink, r.t, 0.6, env(r, filt(r, "lowpass", 600, 0.8, r.out), r.t, 1, 0.12, 0.45));
    tone(r, "sine", 90 * r.rate, r.t, 0.5, env(r, r.out, r.t, 0.7, 0.08, 0.4), 60);
    bell(r, 659 * r.rate, 0.35, 0.5, r.out, r.t + 0.2);
    return 1.4;
  },
  // a hawk-like whistle: two falling notes with vibrato
  hawk: (r) => {
    [0, 0.42].forEach((a, i) => {
      const o = r.ctx.createOscillator();
      const v = r.ctx.createOscillator();
      const vd = r.ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime((i ? 2100 : 2500) * r.rate, r.t + a);
      o.frequency.exponentialRampToValueAtTime(1500 * r.rate, r.t + a + 0.38);
      v.frequency.value = 22;
      vd.gain.value = 40;
      v.connect(vd).connect(o.frequency);
      o.connect(env(r, r.out, r.t + a, 0.7, 0.05, 0.33));
      o.start(r.t + a);
      v.start(r.t + a);
      o.stop(r.t + a + 0.45);
      v.stop(r.t + a + 0.45);
    });
    return 0.9;
  },
};
Object.assign(BUILDERS, BAJA);

/** A live-controlled bed: `level` is its loudness, `open` (0..1) its pitch / brightness; both set ~10x/s (see loopctl.ts). */
function ctlLoop(id: string, r: Rig, build: (dst: AudioNode, s: Stops) => ((open: number) => void) | void): () => void {
  const s: Stops = [];
  const trim = r.ctx.createGain();
  trim.gain.value = 0;
  trim.connect(r.out);
  const tune = build(trim, s);
  s.push(
    registerCtl(id, (level, open) => {
      trim.gain.setTargetAtTime(level, r.ctx.currentTime, 0.08);
      tune?.(open);
    }),
  );
  return stopAll(s);
}

// Wheel and pottery beds are rolling rumbles of low band-passed noise (brown-ish), with a slow amplitude wobble at the rev
// rate. No oscillator carries the sound, so there is no steady tone ("engine" hum).
/** Soft rolling rumble into `dst`; returns the gain whose wobble rate / depth the caller sets. */
function rumble(r: Rig, dst: AudioNode, s: Stops, lowHz: number, bandHz: number) {
  const wob = r.ctx.createGain();
  wob.gain.value = 0.65;
  wob.connect(dst);
  const bp = filt(r, "bandpass", bandHz, 0.8, filt(r, "lowpass", lowHz, 0.5, wob));
  bufSrc(r, r.pink, bp, s);
  const depth = r.ctx.createGain();
  depth.gain.value = 0.3;
  depth.connect(wob.gain);
  const o = osc(r, "sine", 1, depth, s);
  return { bp, rate: (hz: number) => o.frequency.setTargetAtTime(hz, r.ctx.currentTime, 0.1) };
}

const SPECIFIC_LOOPS: Record<string, LoopBuilder> = {
  "pot.hum": (r) =>
    ctlLoop("pot.hum", r, (dst, s) => {
      const m = rumble(r, dst, s, 320, 140);
      return (k) => {
        m.bp.frequency.setTargetAtTime(110 + 70 * k, r.ctx.currentTime, 0.1);
        m.rate(0.6 + 2.2 * k);
      };
    }),
  "pot.squish": (r) =>
    ctlLoop("pot.squish", r, (dst, s) => {
      const bp = filt(r, "bandpass", 380, 1.0, filt(r, "lowpass", 900, 0.5, dst));
      bufSrc(r, r.pink, bp, s);
      lfo(r, 6, 90, bp.frequency, s);
      return (k) => bp.frequency.setTargetAtTime(300 + 260 * k, r.ctx.currentTime, 0.1);
    }),
  "wheel.whirr": (r) =>
    ctlLoop("wheel.whirr", r, (dst, s) => {
      const m = rumble(r, dst, s, 420, 190);
      return (k) => {
        m.bp.frequency.setTargetAtTime(150 + 130 * k, r.ctx.currentTime, 0.1);
        m.rate(0.4 + 1.9 * k);
      };
    }),
  // ponga: a low brassy horn drone: a bright swell that opens up under the climax (10-12 s) and settles
  "dance.ponga": (r) => {
    const s: Stops = [];
    const swell = r.ctx.createGain();
    swell.gain.setValueAtTime(0.35, r.t);
    swell.gain.linearRampToValueAtTime(1, r.t + 10.5);
    swell.gain.linearRampToValueAtTime(0.7, r.t + 14);
    const lp = filt(r, "lowpass", 300, 1.4, r.out);
    lp.frequency.setValueAtTime(300, r.t);
    lp.frequency.linearRampToValueAtTime(700, r.t + 10.5);
    swell.connect(lp);
    [98, 98.8, 147, 196.6].forEach((f) => osc(r, "sawtooth", f * r.rate, swell, s));
    lfo(r, 0.2, 0.12, swell.gain, s);
    return stopAll(s);
  },
  // muhali: the Newari shawm, ONE legato voice: two detuned saws -> three formant band-passes (700 / 1200 / 2600 Hz) + vibrato +
  // breath noise. Its notes (a Bhairav-like phrase, danceScore.ts) are scheduled from r.t = dance second 0.
  "dance.muhali": (r) => {
    const s: Stops = [];
    const amp = r.ctx.createGain();
    amp.gain.setValueAtTime(0, r.t);
    amp.connect(r.out);
    const src = r.ctx.createGain();
    src.gain.value = 0.5;
    [[700, 5, 1], [1200, 6, 0.7], [2600, 8, 0.4]].forEach(([f, q, g]) => {
      const v = r.ctx.createGain();
      v.gain.value = g * 4;
      v.connect(amp);
      src.connect(filt(r, "bandpass", f, q, v));
    });
    const first = MUHALI_SA * Math.pow(2, MUHALI_NOTES[0].semi / 12) * r.rate;
    const oscs = [1, 1.004].map((k) => {
      const o = osc(r, "sawtooth", first * k, src, s);
      lfo(r, 5.4, 3.5, o.frequency, s);
      return o;
    });
    const bg = r.ctx.createGain();
    bg.gain.value = 0.1;
    bg.connect(amp);
    const breath = filt(r, "bandpass", 2400, 0.7, bg);
    bufSrc(r, r.pink, breath, s);
    MUHALI_NOTES.forEach((n, i) => {
      const t = r.t + n.t;
      const f = MUHALI_SA * Math.pow(2, n.semi / 12) * r.rate;
      oscs.forEach((o, k) => o.frequency.setTargetAtTime(f * (k ? 1.004 : 1), t, 0.025));
      const lv = 0.7 + 0.3 * Math.min(1, (n.t - 4.8) / 8);
      amp.gain.setTargetAtTime(lv, t, 0.04);
      const next = MUHALI_NOTES[i + 1];
      const end = t + n.dur;
      if (!next || next.t - (n.t + n.dur) > 0.05) amp.gain.setTargetAtTime(0, end - 0.03, 0.06); // a rest / the end: breathe out
      else amp.gain.setTargetAtTime(lv * 0.72, end - 0.07, 0.02); // legato: a small dip, the next note re-attacks
    });
    return stopAll(s);
  },
};
Object.assign(LOOPS, SPECIFIC_LOOPS);

// ---- step36 Bagh-Chal: stone, wood and a soft drum (no animal sounds, no voices)
const BAGH_SOUNDS: Record<string, Builder> = {
  "bc.place": (r) => {
    tone(r, "sine", 920 * jit(0.05) * r.rate, r.t, 0.05, env(r, r.out, r.t, 0.8, 0.002, 0.05), 620);
    burst(r, r.t, 2300 * jit(0.1), 1.2, 0.55, 0.02);
    burst(r, r.t + 0.03, 1500, 1, 0.2, 0.03); // the small second tick of the stone settling
    return 0.14;
  },
  "bc.slide": (r) => {
    sweep(r, r.t, 900, 380, 0.22, 0.45, filt(r, "lowpass", 1400, 0.6, r.out));
    tone(r, "sine", 190 * r.rate, r.t + 0.2, 0.06, env(r, r.out, r.t + 0.2, 0.5, 0.004, 0.06), 140);
    return 0.34;
  },
  "bc.drum": (r) => {
    tone(r, "sine", 118 * r.rate, r.t, 0.34, env(r, r.out, r.t, 0.9, 0.006, 0.34), 52);
    burst(r, r.t, 260, 0.8, 0.3, 0.05, filt(r, "lowpass", 600, 0.5, r.out));
    return 0.45;
  },
  "bc.win": (r) => {
    bell(r, 659 * r.rate, 0.4, 0.8);
    bell(r, 988 * r.rate, 0.3, 0.55, r.out, r.t + 0.16);
    return 1.8;
  },
  "bc.lose": (r) => {
    tone(r, "sine", 392 * r.rate, r.t, 0.4, env(r, r.out, r.t, 0.7, 0.02, 0.4));
    tone(r, "sine", 330 * r.rate, r.t + 0.26, 0.55, env(r, r.out, r.t + 0.26, 0.6, 0.03, 0.55));
    return 0.95;
  },
};
Object.assign(BUILDERS, BAGH_SOUNDS);
