// The Lakhey dance's Newari baja, as DATA: an original dhime taal written as a readable pattern table, parsed once at load,
// plus the muhali (shawm) phrase. Pure: no audio, no DOM. dance.ts schedules it, danceRender.ts renders it offline, the tests read it.
import { IMPACT_TIMES } from "@/components/world/dance/impactTimes";

export const BPM = 100;
export const BEAT = 60 / BPM; // 0.6 s
export const STEP = BEAT / 4; // a 16th
export const DURATION = 15;
export const AHEAD = 0.5;
export const DRIFT = 0.03;
/** Hit-ids the scheduler plays as one-shots (the muhali and the ponga are loops). */
export const DANCE_IDS = ["dhime.bass", "dhime.tak", "dhime.roll", "bhusya", "bhusya.chhyap", "tah"] as const;
export type DanceId = (typeof DANCE_IDS)[number];

/** Humanise: +-8 ms and +-15% velocity on the regular hits (never on the three impacts), seeded so every render is the same. */
export const HUMAN_T = 0.008;
export const HUMAN_V = 0.15;

export interface Hit {
  t: number; // dance-clock seconds on the 16th grid (or an exact IMPACT_TIME)
  id: DanceId;
  vol: number;
  /** humanise nudge in seconds, applied when the hit is played (the hit is picked by `t`, so a nudge never crosses a chunk edge) */
  dt: number;
}

// ---- the taal. One bar = 4 beats = 16 steps (16ths); 4 steps per beat; "|" only separates the beats for the eye.
//   D  dhin  the deep right head          t  ta   the sharp slap of the left head       R  "ti-ri" roll tap (tirikita = R R R R)
//   X  open bhusya crash                  x  half-open bhusya                           c  chhyap, the closed cymbal clap
//   j  tah / jhyali, the small cymbals    .  rest        (a step can hold several letters: "Dj")
export const BARS: Record<string, string> = {
  // the processional cycle: bass-slap interplay, slap rolls syncopated on beat 4
  A: "D . . t | . D . t | D . t . | t t . t",
  B: "D . t . | . D . t | D . . D | t . t t",
  // every 4th cycle: the tirikita roll fill on beat 4
  F: "D . . t | . D . t | D . t . | R R R R",
  // the bar of the three pole-bangs: only the first beat is drummed, the impacts (beats 17, 18, 19) are added by danceHits
  H: "D . . R | . . . . | . . . . | . . . .",
  // the closing roll
  C: "D t . t | . D . t | D . t . | R R R R",
  // the last bar: one big dhin
  E: "D . . . | . . . . | . . . . | . . . .",
};
export const CYM: Record<string, string> = {
  "-": ". . . . | . . . . | . . . . | . . . .",
  // open crash on the cycle start, then chhyap / half-open alternating on the off-beats
  O: "X . c . | . . x . | . . c . | . . x .",
  H: "X . . . | . . . . | . . . . | . . . .",
  E: "X . . . | . . . . | . . . . | . . . .",
};
export const TAH = "j . j . | j . j . | j . j . | j . j ."; // steady 8ths, ringing
/** bar number -> [drum cycle, cymbal cycle]. 0-5 s drums + tah; from bar 2 (4.8 s) the bhusya; bar 3 the fill; bar 4 the impacts; bar 5 the closing roll; bar 6 the last crash. */
export const SCORE: [string, string][] = [["A", "-"], ["B", "-"], ["A", "O"], ["F", "O"], ["H", "H"], ["C", "O"], ["E", "E"]];

const LETTER: Record<string, DanceId> = { D: "dhime.bass", t: "dhime.tak", R: "dhime.roll", X: "bhusya", x: "bhusya", c: "bhusya.chhyap", j: "tah" };

/** "D . . t | . D . t | ..." -> 16 steps of letters. Throws on anything but 16 steps of known letters (or dots). */
export function parseBar(src: string): string[] {
  const steps = src.replace(/\|/g, " ").trim().split(/\s+/);
  if (steps.length !== 16) throw new Error(`bar needs 16 steps, got ${steps.length}: ${src}`);
  for (const s of steps) if (s !== "." && !/^[DtRXxcj]+$/.test(s)) throw new Error(`bad step "${s}"`);
  return steps;
}
const parsed = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, parseBar(v)]));
const DRUM_BARS = parsed(BARS);
const CYM_BARS = parsed(CYM);
const TAH_BAR = parseBar(TAH);

/** Base velocity of a letter at dance progress lv (0..1): the band builds up. */
function velocity(ch: string, s: number, lv: number): number {
  switch (ch) {
    case "D": return 0.62 + 0.38 * lv;
    case "t": return 0.55 + 0.35 * lv;
    case "R": return 0.5 + 0.3 * lv;
    case "X": return 0.6 + 0.3 * lv;
    case "x": return 0.4 + 0.15 * lv;
    case "c": return 0.5 + 0.25 * lv;
    default: return (0.4 + 0.35 * lv) * (s % 4 === 0 ? 1 : 0.8); // j: the on-beat ticks ring a little louder than the off-beat ones
  }
}

/** A 0..1 hash of (bar, step, k): the same hit always gets the same humanise, so renders and tests are repeatable. */
export function seeded(bar: number, step: number, k: number): number {
  let h = Math.imul(bar + 1, 73856093) ^ Math.imul(step + 1, 19349663) ^ Math.imul(k + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** What plays on one 16th (step 0..15 of a bar), humanised. */
function stepHits(bar: number, s: number, lv: number): Omit<Hit, "t">[] {
  const [dn, cn] = SCORE[Math.min(bar, SCORE.length - 1)];
  const out: Omit<Hit, "t">[] = [];
  let k = 0;
  for (const cell of [DRUM_BARS[dn][s], CYM_BARS[cn][s], TAH_BAR[s]])
    if (cell !== ".")
      for (const ch of cell) {
        k++;
        const vol = Math.min(1, velocity(ch, s, lv) * (1 + (seeded(bar, s, k + 20) * 2 - 1) * HUMAN_V));
        out.push({ id: LETTER[ch], vol, dt: (seeded(bar, s, k) * 2 - 1) * HUMAN_T });
      }
  return out;
}

/** Every hit with t0 <= t < t1 (dance seconds), in time order. The three pole bangs are big dhime + open crash exactly on IMPACT_TIMES (not humanised). */
export function danceHits(t0: number, t1: number): Hit[] {
  const out: Hit[] = [];
  const near = (t: number) => IMPACT_TIMES.some((m) => Math.abs(m - t) < STEP * 0.5);
  for (let n = Math.max(0, Math.ceil(t0 / STEP - 1e-9)); n * STEP < t1 - 1e-9; n++) {
    const t = n * STEP;
    if (t >= DURATION - 0.2 || near(t)) continue;
    for (const h of stepHits(Math.floor(n / 16), n % 16, t / DURATION)) out.push({ t, ...h });
  }
  for (const m of IMPACT_TIMES) {
    if (m < t0 || m >= t1) continue;
    out.push({ t: m, id: "dhime.bass", vol: 1, dt: 0 }, { t: m, id: "dhime.tak", vol: 0.9, dt: 0 }, { t: m, id: "bhusya", vol: 1, dt: 0 });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---- the muhali: a Bhairav-like mode (Sa, komal Re, Ga, Ma, Pa, komal Dha, Ni, Sa'), one rising phrase over the build
export const MUHALI_SCALE = [0, 1, 4, 5, 7, 8, 11, 12]; // semitones above Sa
export const MUHALI_SA = 311.13; // Eb4
/** [semitones above Sa, beats]; the phrase enters on beat 8 (4.8 s) and ends on the last beat (15 s). */
const PHRASE: [number, number][] = [
  // A: a settling question
  [0, 1.5], [1, 0.5], [4, 1], [5, 1], [4, 1], [1, 1], [0, 2],
  // B: climbing over the three impacts (beats 17-19)
  [4, 1], [5, 0.5], [7, 0.5], [8, 1], [7, 1], [5, 1], [8, 2],
  // C: up to the high Sa for the finish
  [11, 1], [12, 1],
];
export interface MuhaliNote {
  t: number; // dance seconds
  dur: number;
  semi: number;
}
export const MUHALI_NOTES: MuhaliNote[] = (() => {
  let beat = 8;
  return PHRASE.map(([semi, b]) => {
    const n = { t: beat * BEAT, dur: b * BEAT, semi };
    beat += b;
    return n;
  });
})();
