// THE one place sounds are added. Each id needs a synth builder in synth.ts (also the fallback when a file is not decoded yet).
export type Tier = 0 | 1 | 2 | 3; // T0 bed, T1 soft, T2 normal, T3 accent

export interface SoundDef {
  id: string;
  kind: "synth" | "loop";
  tier: Tier;
  /** Minimum ms between two starts of this id (or of its `group`). */
  cooldownMs: number;
  /** Base level (pre-bus); nothing above 0.5. */
  gain: number;
  bus: "fx" | "amb";
  /** Sounds of one group share a cooldown (e.g. paper.open + book.open never double up). */
  group?: string;
  /** Optional real recordings under /audio/ (random pick); the synth builder is the fallback. */
  files?: string[];
}

const d = (id: string, tier: Tier, gain: number, cooldownMs: number, more: Partial<SoundDef> = {}): SoundDef => ({ id, kind: "synth", tier, gain, cooldownMs, bus: "fx", ...more });

const loopDef = (id: string, gain: number): SoundDef => ({ id, kind: "loop", tier: 0, gain, cooldownMs: 0, bus: "amb" });

export const SOUNDS: SoundDef[] = [
  d("ui.click", 1, 0.18, 40),
  d("ui.hover", 0, 0.08, 120),
  d("ui.tick", 1, 0.14, 60),
  d("ui.pop", 1, 0.2, 80),
  d("ui.bloop", 1, 0.18, 80),
  d("ui.toast", 1, 0.16, 200),
  d("ui.ting", 2, 0.22, 300),
  d("ui.chime", 2, 0.25, 300),
  d("paper.flip", 1, 0.2, 80),
  d("paper.turn", 1, 0.2, 120),
  d("paper.open", 1, 0.22, 500, { group: "open" }),
  d("paper.close", 1, 0.2, 500, { group: "close" }),
  d("book.open", 2, 0.28, 500, { group: "open" }),
  d("book.close", 1, 0.24, 500, { group: "close" }),
  d("stamp", 2, 0.35, 120),
  d("coin", 2, 0.28, 200),
  d("whoosh.up", 1, 0.18, 150),
  d("whoosh.down", 1, 0.18, 150),
  d("scroll.unroll", 1, 0.2, 200),
  d("scroll.roll", 1, 0.2, 200),
  d("bell", 3, 0.35, 1000),
  d("bell.tiny", 2, 0.22, 150),
  d("bell.far", 1, 0.14, 5000),
  // ---- step29c: town ambience, footsteps, zone motifs
  d("step.brick", 1, 0.18, 50, { group: "step" }),
  d("step.stone", 1, 0.18, 50, { group: "step" }),
  d("step.grass", 1, 0.18, 50, { group: "step" }),
  d("step.wet", 1, 0.18, 50, { group: "step" }),
  d("thup", 1, 0.16, 120),
  d("riffle", 2, 0.22, 300),
  d("creak", 2, 0.16, 300),
  d("bell.hand", 2, 0.25, 300),
  d("chalk", 2, 0.12, 300),
  d("shimmer", 2, 0.2, 500),
  d("tinkle", 2, 0.2, 500),
  d("knock", 2, 0.25, 200),
  d("crackle", 1, 0.12, 500),
  d("clank", 2, 0.25, 200),
  d("slide", 1, 0.14, 200),
  d("blip", 2, 0.18, 200),
  d("wheel.hum", 1, 0.1, 1000),
  d("flutter", 0, 0.12, 700),
  d("coo", 0, 0.06, 500),
  d("bell.wind", 1, 0.1, 400),
  d("flap", 0, 0.06, 400),
  d("owl", 0, 0.05, 2000),
  { id: "bed.wind", kind: "loop", tier: 0, gain: 0.06, cooldownMs: 0, bus: "amb" },
  loopDef("bed.morning", 0.07),
  loopDef("bed.day", 0.075),
  loopDef("bed.evening", 0.05),
  loopDef("bed.night", 0.07),
  loopDef("amb.rain", 0.1),
  loopDef("amb.waterfall", 0.14),
  loopDef("amb.pond", 0.09),
  loopDef("amb.market", 0.05),
  // ---- step29d: Newari baja (dance), pottery, passport, wheels, robot, guestbook, lantern, eagle
  d("dhime.bass", 2, 0.45, 0),
  d("dhime.tak", 2, 0.4, 0),
  d("bhusya", 2, 0.3, 0),
  d("tah", 1, 0.2, 0),
  d("pot.spindown", 1, 0.2, 500),
  d("pot.roar", 2, 0.3, 1000),
  d("pot.thock", 2, 0.35, 300),
  d("pot.tink", 1, 0.2, 300),
  d("pot.bell", 3, 0.3, 500),
  d("pot.clink", 2, 0.25, 150),
  d("fanfare", 3, 0.3, 1500),
  d("wheel.ting", 1, 0.16, 120),
  d("wheel.ring", 0, 0.08, 4000),
  d("robot.boop", 0, 0.14, 300),
  d("pitter", 0, 0.1, 400),
  d("quill", 1, 0.16, 300),
  d("whoomph", 2, 0.3, 800),
  d("hawk", 1, 0.12, 2000),
  { id: "dance.ponga", kind: "loop", tier: 1, gain: 0.05, cooldownMs: 0, bus: "fx" },
  { id: "pot.hum", kind: "loop", tier: 0, gain: 0.5, cooldownMs: 0, bus: "fx" },
  { id: "pot.squish", kind: "loop", tier: 0, gain: 0.5, cooldownMs: 0, bus: "fx" },
  { id: "wheel.whirr", kind: "loop", tier: 0, gain: 0.5, cooldownMs: 0, bus: "fx" },
];

export const REGISTRY: Record<string, SoundDef> = Object.fromEntries(SOUNDS.map((s) => [s.id, s]));
export const VOICE_CAP = 24;
export const LOOP_CAP = 6;
