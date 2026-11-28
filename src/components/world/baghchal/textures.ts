// The carved stone of the board, made in code (no image file): one height field -> colour, normal and roughness maps.
// Canvas row 0 = north (v = 1 on the slab's top face), column 0 = west. The 5x5 lines are chiselled in as V grooves.
import * as THREE from "three";
import { EDGES, N } from "./rules";
import { SLAB, SPACING } from "./spot";

/** Pixel of point (row, col) on a size x size map. */
const at = (size: number, r: number, c: number): [number, number] => [size * (0.5 + ((c - (N - 1) / 2) * SPACING) / SLAB), size * (0.5 + ((r - (N - 1) / 2) * SPACING) / SLAB)];

/** Seeded hash noise, so the stone is the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Value noise on a grid of `cells` (smooth), tiled into `size`. */
function valueNoise(size: number, cells: number, seed: number): Float32Array {
  const r = rng(seed);
  const g = cells + 1;
  const lat = new Float32Array(g * g);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const sx = tx * tx * (3 - 2 * tx);
      const a = lat[y0 * g + x0];
      const b = lat[y0 * g + x0 + 1];
      const c = lat[(y0 + 1) * g + x0];
      const d = lat[(y0 + 1) * g + x0 + 1];
      out[y * size + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export interface StoneMaps {
  /** Height 0..1 (1 = the untouched surface) and groove depth 0..1, row-major. */
  height: Float32Array;
  groove: Float32Array;
  size: number;
}

/** The height field: grain + chiselled lines, point dimples, a frame groove, chips and two cracks. */
export function buildHeight(size: number): StoneMaps {
  const height = new Float32Array(size * size);
  const groove = new Float32Array(size * size);
  const n1 = valueNoise(size, 6, 11);
  const n2 = valueNoise(size, 24, 23);
  const n3 = valueNoise(size, 96, 37);
  for (let i = 0; i < height.length; i++) height[i] = 0.62 + n1[i] * 0.12 + n2[i] * 0.07 + n3[i] * 0.04;
  const px = size / SLAB; // pixels per metre

  // distance to a segment, carved as a V groove of half-width `w` px and depth `depth`
  const carve = (ax: number, ay: number, bx: number, by: number, w: number, depth: number) => {
    const minx = Math.max(0, Math.floor(Math.min(ax, bx) - w - 1));
    const maxx = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + w + 1));
    const miny = Math.max(0, Math.floor(Math.min(ay, by) - w - 1));
    const maxy = Math.min(size - 1, Math.ceil(Math.max(ay, by) + w + 1));
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    for (let y = miny; y <= maxy; y++)
      for (let x = minx; x <= maxx; x++) {
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2));
        const d = Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
        if (d >= w) continue;
        // a slightly wobbly chisel edge
        const wob = 1 + (n3[y * size + x] - 0.5) * 0.5;
        const g = (1 - d / (w * wob)) * depth;
        if (g > groove[y * size + x]) groove[y * size + x] = g;
      }
  };
  const lineW = 0.0085 * px;
  for (const [a, b] of EDGES) {
    const [ax, ay] = at(size, Math.floor(a / N), a % N);
    const [bx, by] = at(size, Math.floor(b / N), b % N);
    carve(ax, ay, bx, by, lineW, 1);
  }
  // a double frame groove round the lines
  const f0 = size * 0.045;
  for (const inset of [f0, f0 + size * 0.022]) {
    const lo = inset;
    const hi = size - inset;
    const w = lineW * (inset === f0 ? 0.9 : 0.6);
    carve(lo, lo, hi, lo, w, 0.7);
    carve(hi, lo, hi, hi, w, 0.7);
    carve(hi, hi, lo, hi, w, 0.7);
    carve(lo, hi, lo, lo, w, 0.7);
  }
  // the 25 points: small round dimples
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const [cx, cy] = at(size, r, c);
      const R = 0.028 * px;
      for (let y = Math.max(0, Math.floor(cy - R - 1)); y <= Math.min(size - 1, Math.ceil(cy + R + 1)); y++)
        for (let x = Math.max(0, Math.floor(cx - R - 1)); x <= Math.min(size - 1, Math.ceil(cx + R + 1)); x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d < R) groove[y * size + x] = Math.max(groove[y * size + x], 0.85 * (1 - (d / R) ** 2));
        }
    }
  // weathering: chips along the edges and a couple of cracks
  const r = rng(99);
  for (let k = 0; k < 14; k++) {
    const edge = Math.floor(r() * 4);
    const t = r();
    const cx = edge === 0 ? t * size : edge === 1 ? size : edge === 2 ? t * size : 0;
    const cy = edge === 0 ? 0 : edge === 1 ? t * size : edge === 2 ? size : t * size;
    const R = (0.015 + r() * 0.04) * px;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(size - 1, Math.ceil(cy + R)); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(size - 1, Math.ceil(cx + R)); x++) {
        const d = Math.hypot(x - cx, y - cy) / R;
        if (d < 1) groove[y * size + x] = Math.max(groove[y * size + x], 0.5 * (1 - d) * (0.7 + n3[y * size + x] * 0.6));
      }
  }
  for (const [x0, y0, x1, y1] of [
    [0.16, 0.0, 0.2, 0.09],
    [0.88, 1.0, 0.8, 0.9],
  ])
    carve(x0 * size, y0 * size, x1 * size, y1 * size, 0.0035 * px, 0.45);
  for (let i = 0; i < height.length; i++) height[i] = Math.max(0, height[i] - groove[i] * 0.55);
  return { height, groove, size };
}

const to8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

function makeTexture(size: number, data: Uint8ClampedArray, srgb: boolean): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export interface BoardTextures {
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
  dispose: () => void;
}

/** Colour, tangent-space normal and roughness maps from the height field. `size` 1024 (desktop) or 512 (phones). */
export function buildBoardTextures(size: number, anisotropy = 4): BoardTextures | null {
  if (typeof document === "undefined") return null;
  const { height, groove } = buildHeight(size);
  const warm = valueNoise(size, 8, 5);
  const speck = valueNoise(size, 160, 71);
  const col = new Uint8ClampedArray(size * size * 4);
  const nor = new Uint8ClampedArray(size * size * 4);
  const rgh = new Uint8ClampedArray(size * size * 4);
  const strength = size / 96; // normal strength grows with the map's resolution so the carving reads at both sizes
  const h = (x: number, y: number) => height[Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const o = i * 4;
      const nx = -(h(x + 1, y) - h(x - 1, y)) * strength;
      const ny = (h(x, y + 1) - h(x, y - 1)) * strength;
      const il = 1 / Math.hypot(nx, ny, 1);
      nor[o] = to8((nx * il) * 0.5 + 0.5);
      nor[o + 1] = to8((ny * il) * 0.5 + 0.5);
      nor[o + 2] = to8(il * 0.5 + 0.5);
      nor[o + 3] = 255;
      // sandstone / granite: warm grey, mottled, darker and a touch greener in the grooves (damp, moss)
      const g = groove[i];
      const mott = 0.78 + warm[i] * 0.22 + (speck[i] - 0.5) * 0.12;
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / size;
      const worn = 1 - (1 - smoothstep(0.0, 0.05, edge)) * 0.18; // a darker, chipped rim
      const k = mott * worn * (1 - g * 0.5);
      col[o] = to8(0.56 * k * (1 - g * 0.12));
      col[o + 1] = to8(0.54 * k * (1 + g * 0.04));
      col[o + 2] = to8(0.49 * k * (1 - g * 0.2));
      col[o + 3] = 255;
      // roughness (green channel): rough stone, polished by hands in the middle, roughest in the grooves
      const cx = x / size - 0.5;
      const cy = y / size - 0.5;
      const hands = 1 - smoothstep(0.1, 0.42, Math.hypot(cx, cy));
      const rv = 0.86 + (speck[i] - 0.5) * 0.18 - hands * 0.14 + g * 0.1;
      rgh[o] = 0;
      rgh[o + 1] = to8(rv);
      rgh[o + 2] = 0;
      rgh[o + 3] = 255;
    }
  const map = makeTexture(size, col, true);
  const normal = makeTexture(size, nor, false);
  const rough = makeTexture(size, rgh, false);
  if (!map || !normal || !rough) return null;
  for (const t of [map, normal, rough]) t.anisotropy = anisotropy;
  return {
    map,
    normal,
    rough,
    dispose: () => {
      map.dispose();
      normal.dispose();
      rough.dispose();
    },
  };
}
