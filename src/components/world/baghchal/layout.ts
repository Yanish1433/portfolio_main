// Where the Bagh-Chal board stands, the camera that frames it on any screen, and the HUD's declared rects (all pure).
import { BAGH, PIECE_H, PLINTH, TOP, pointXZ } from "./spot";
import { layoutTier, TAP_MIN, type LayoutTier, type Rect } from "../touchControls";

export * from "./spot";

// ---- camera fit ---------------------------------------------------------------------------------------------------------

export interface Reserve {
  l: number;
  r: number;
  t: number;
  b: number;
}
export interface FitPose {
  dist: number;
  pos: [number, number, number];
  look: [number, number, number];
  pitch: number;
}

const DEG = Math.PI / 180;
/** The 8 corners of the box the board and its pieces fill. */
export function boardBox(): [number, number, number][] {
  const h = PLINTH / 2;
  const out: [number, number, number][] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, PIECE_H + TOP]) out.push([BAGH.x + sx * h, y, BAGH.z + sz * h]);
  return out;
}

/** Pitch (down-angle, rad): steeper on tall portrait screens, a gentler 3/4 view when the screen is wide. */
export const pitchFor = (aspect: number) => (aspect < 0.8 ? 72 * DEG : aspect < 1.3 ? 62 * DEG : 54 * DEG);

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The camera basis for a view from the south (+z) at `pitch`, yaw 0. */
function basis(pitch: number): { f: V3; r: V3; u: V3 } {
  const s = Math.sin(pitch);
  const c = Math.cos(pitch);
  return { f: [0, -s, -c], r: [1, 0, 0], u: [0, c, -s] };
}

/**
 * Screen position (NDC, +x right, +y up) of a world point for a camera at `pos` with this basis; `z` is its depth (> 0 in front).
 */
export function projectPoint(q: V3, pos: V3, pitch: number, fovDeg: number, aspect: number): { x: number; y: number; z: number } {
  const { f, r, u } = basis(pitch);
  const v = sub(q, pos);
  const z = dot(v, f);
  const tv = Math.tan((fovDeg * DEG) / 2);
  return { x: dot(v, r) / (z * tv * aspect), y: dot(v, u) / (z * tv), z };
}

/**
 * Closest camera distance at which the whole board box sits inside the free part of the screen (the viewport minus the HUD
 * `reserve`, in px), looking down at `pitch` from the south. Uses BOTH field-of-view axes (hFov from the aspect), so it fits a
 * portrait phone, a landscape phone, a tablet and a desktop alike. Bisection on the distance: the box shrinks monotonically.
 */
export function fitPose(vw: number, vh: number, fovDeg: number, reserve: Reserve, margin = 0.94, pitch = pitchFor(vw / Math.max(1, vh))): FitPose {
  const aspect = vw / Math.max(1, vh);
  const x0 = reserve.l;
  const x1 = Math.max(x0 + 1, vw - reserve.r);
  const y0 = reserve.t;
  const y1 = Math.max(y0 + 1, vh - reserve.b);
  const cx = ((x0 + x1) / 2 / vw) * 2 - 1;
  const cy = 1 - ((y0 + y1) / 2 / vh) * 2;
  const hx = (x1 - x0) / vw;
  const hy = (y1 - y0) / vh;
  const tv = Math.tan((fovDeg * DEG) / 2);
  const th = tv * aspect;
  const { f, r, u } = basis(pitch);
  const C: V3 = [BAGH.x, TOP, BAGH.z];
  const box = boardBox();
  const poseAt = (d: number) => {
    const look: V3 = [C[0] - r[0] * cx * th * d - u[0] * cy * tv * d, C[1] - r[1] * cx * th * d - u[1] * cy * tv * d, C[2] - r[2] * cx * th * d - u[2] * cy * tv * d];
    const pos: V3 = [look[0] - f[0] * d, look[1] - f[1] * d, look[2] - f[2] * d];
    return { look, pos };
  };
  const fits = (d: number) => {
    const { pos } = poseAt(d);
    for (const q of box) {
      const p = projectPoint(q, pos, pitch, fovDeg, aspect);
      if (p.z <= 0.05 || Math.abs(p.x - cx) > hx * margin || Math.abs(p.y - cy) > hy * margin) return false;
    }
    return true;
  };
  let lo = 1;
  let hi = 90;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  const { pos, look } = poseAt(hi);
  return { dist: hi, pos, look, pitch };
}

// ---- HUD ----------------------------------------------------------------------------------------------------------------

/** Phone bottom bar heights (CSS px, without the safe-area inset the CSS adds): two rows, or one in wide landscape. */
export const BAR_TWO_ROWS = 112;
export const BAR_ONE_ROW = 56;
/** Tablet / desktop side card (CSS px). */
export const CARD_W = 272;
export const CARD_MARGIN = 16;

export const barHeight = (vw: number, vh: number) => (vh <= 500 && vw >= 760 ? BAR_ONE_ROW : BAR_TWO_ROWS);

/** What the camera must leave free while the game is open, by layout tier. */
export function reserveFor(vw: number, vh: number, coarse: boolean): Reserve {
  const tier: LayoutTier = layoutTier(vw, vh, coarse);
  if (tier === "phone") {
    const b = barHeight(vw, vh) + 8;
    // portrait: the menu button and the mini-map sit in the top corners (down to y ~ 158), so keep that strip free;
    // landscape: they sit in the left / right top corners, so keep those columns free instead
    return vh <= 500 ? { l: 68, r: 96, t: 8, b } : { l: 8, r: 8, t: 164, b };
  }
  return { l: CARD_W + 2 * CARD_MARGIN, r: 16, t: 56, b: 24 };
}

/** The HUD bar on a phone while the game is open (the joystick and action cluster are hidden then). */
export function phoneBarRect(vw: number, vh: number): Rect {
  const h = barHeight(vw, vh);
  return { id: "bagh-bar", x: 0, y: vh - h, w: vw, h };
}

/** The tablet / desktop card: left side, vertically centred. */
export function sideCardRect(vw: number, vh: number): Rect {
  const h = Math.min(420, vh - 160);
  return { id: "bagh-card", x: CARD_MARGIN, y: Math.round((vh - h) / 2), w: CARD_W, h };
}

export const BAR_BUTTON_MIN = TAP_MIN;

// ---- tapping ------------------------------------------------------------------------------------------------------------

/** Distance (m) from a point to a ray (origin o, unit direction d); points behind the origin are ignored. */
function rayDistance(o: V3, d: V3, c: V3): number {
  const v = sub(c, o);
  const t = dot(v, d);
  if (t <= 0) return Infinity;
  const px = v[0] - d[0] * t;
  const py = v[1] - d[1] * t;
  const pz = v[2] - d[2] * t;
  return Math.hypot(px, py, pz);
}

/**
 * Which of the 25 points did a ray (from a tap) pick? A generous hit area: the nearest point whose piece (chest height) or whose
 * spot on the stone lies within `radius` of the ray. A tap on a tall tiger and a tap on the dot at its foot both land on its point.
 */
export function pickPoint(origin: V3, dir: V3, radius = 0.28): number | null {
  let best: number | null = null;
  let bd = radius;
  for (let p = 0; p < 25; p++) {
    const [x, z] = pointXZ(p);
    const d = Math.min(rayDistance(origin, dir, [x, TOP, z]), rayDistance(origin, dir, [x, TOP + 0.17, z]));
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}
