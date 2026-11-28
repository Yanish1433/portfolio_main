// Piece motion curves and timings (pure). Positions are [x, y, z] in metres; t runs 0..1.
export type V3 = [number, number, number];

export const SLIDE_SECS = 0.34;
export const LEAP_SECS = 0.56;
export const DROP_SECS = 0.3;
export const TOPPLE_SECS = 0.46;
export const FADE_SECS = 0.26;
/** The computer "thinks" at least this long and at most this long (ms), counted from when its turn starts. */
export const THINK_MIN_MS = 400;
export const THINK_MAX_MS = 800;

export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A tiger sliding along a line. */
export const slidePos = (from: V3, to: V3, t: number): V3 => lerp3(from, to, smooth(t));

/** A tiger leaping: a parabola over the goat, `h` metres high at the middle. */
export function leapPos(from: V3, to: V3, t: number, h = 0.42): V3 {
  const k = clamp01(t);
  const p = lerp3(from, to, k);
  p[1] += 4 * h * k * (1 - k);
  return p;
}

/** A goat dropped in from `h` metres above its point: falls with a small settle bounce. */
export function dropPos(to: V3, t: number, h = 0.5): V3 {
  const k = clamp01(t);
  const y = k < 0.75 ? h * (1 - (k / 0.75) ** 2) : 0.03 * Math.sin(((k - 0.75) / 0.25) * Math.PI); // the fall, then a small settle
  return [to[0], to[1] + y, to[2]];
}

/** How far a captured goat has tipped over (0..~90 degrees, in radians) and its scale while it fades away. */
export const toppleAngle = (secs: number) => smooth(secs / (TOPPLE_SECS * 0.9)) * (Math.PI / 2) * 0.96;
export const fadeScale = (secsSinceTopple: number) => 1 - smooth((secsSinceTopple - TOPPLE_SECS) / FADE_SECS);

export interface Timing {
  /** When the moving piece lands (s). */
  move: number;
  /** When the whole move is over, the captured goat gone (s). */
  total: number;
}

/** Durations of a move's animation. Reduced motion: no leaps, a quick slide, the goat just disappears. */
export function timing(kind: "place" | "step" | "jump", reduced: boolean): Timing {
  if (reduced) return { move: kind === "place" ? 0.01 : 0.18, total: kind === "place" ? 0.05 : 0.22 };
  if (kind === "place") return { move: DROP_SECS, total: DROP_SECS + 0.05 };
  if (kind === "step") return { move: SLIDE_SECS, total: SLIDE_SECS + 0.05 };
  return { move: LEAP_SECS, total: LEAP_SECS + TOPPLE_SECS * 0.7 + FADE_SECS * 0.5 };
}

/** The wait before the computer plays, so a fast reply still feels like thinking: 400-800 ms in all, never shorter than what has passed. */
export function thinkWait(elapsedMs: number, rng: () => number = Math.random): number {
  const target = THINK_MIN_MS + rng() * (THINK_MAX_MS - THINK_MIN_MS);
  return Math.max(0, target - elapsedMs);
}
