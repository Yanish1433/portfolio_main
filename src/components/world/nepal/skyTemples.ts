// Seven different Nepali temples, one on each floating rock. Pure geometry (three.js only, deterministic, no
// Math.random), authored in a "temple unit" space (plinth half-width 0.7, so every temple fits a circle of
// radius 1 around its origin, y = 0 is the grass) and then scaled onto the rock's grass disc in rock units.
// Vertex colours carry the look: brick, dark carved wood, tiled roofs, stone, gilt, with the ambient occlusion
// baked in (darker low on walls, under eaves). The body mesh has `aGilt` (gilt gets a little metal and catches
// the night light); the glow mesh holds the doorways, windows and butter-lamp flames (`aLit` > 0: lit at night).
// Both are ONE merged geometry each, and every vertex has `aRock` (which rock it belongs to).
import * as THREE from "three";
import { FLOAT_ROCKS, FLOAT_TREE } from "./islandGeo";

const TAU = Math.PI * 2;
type V = [number, number, number];
const C = (h: string) => new THREE.Color(h);
const shade = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const BRICK = C("#8e3b28");
const BRICK2 = C("#7a3223");
const WOOD = C("#3b2315");
const WOOD_LT = C("#5e3c22");
const STONE = [C("#a39b8c"), C("#8f887a")];
const STONE_LT = C("#c9c0aa");
const WHITE = C("#e9e2d1");
const TERRA = C("#b04e2c");
const TERRA2 = C("#98412a");
const COPPER = C("#c58a3e");
const GOLD = C("#f0c040");
const DARK = C("#100a06");
const CLAY = C("#7b4b30");
const FLAME_DAY = C("#cfa650");
const FLAGS = [C("#2a5ea8"), C("#f0ece0"), C("#c0332a"), C("#3a8a4a"), C("#e6b52e")];

function faceNormal(a: V, b: V, c: V): V {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const l = Math.hypot(x, y, z);
  return l < 1e-12 ? [0, 0, 0] : [x / l, y / l, z / l];
}

/** Everything one temple adds: body triangles (non-indexed, flat or smooth normals) and glow triangles. */
export class TempleBuilder {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  g: number[] = [];
  gp: number[] = [];
  gc: number[] = [];
  gl: number[] = [];
  gs: number[] = [];

  get tris() {
    return this.p.length / 9;
  }
  get glowTris() {
    return this.gp.length / 9;
  }

  private push(a: V, b: V, c: V, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, na: V, nb: V, nc: V, gilt: number) {
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...nb, ...nc);
    this.c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    this.g.push(gilt, gilt, gilt);
  }
  /** A flat triangle. With `hint`, the winding/normal is flipped to point away from that point. */
  tri(a: V, b: V, c: V, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, hint?: V, gilt = 0) {
    let n = faceNormal(a, b, c);
    if (n[0] === 0 && n[1] === 0 && n[2] === 0) return;
    if (hint) {
      const m: V = [(a[0] + b[0] + c[0]) / 3 - hint[0], (a[1] + b[1] + c[1]) / 3 - hint[1], (a[2] + b[2] + c[2]) / 3 - hint[2]];
      if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) {
        n = [-n[0], -n[1], -n[2]];
        this.push(a, c, b, ca, cc, cb, n, n, n, gilt);
        return;
      }
    }
    this.push(a, b, c, ca, cb, cc, n, n, n, gilt);
  }
  quad(a: V, b: V, c: V, d: V, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, cd: THREE.Color, hint?: V, gilt = 0) {
    this.tri(a, b, c, ca, cb, cc, hint, gilt);
    this.tri(a, c, d, ca, cc, cd, hint, gilt);
  }
  /** A smooth triangle; the winding is flipped if it disagrees with the given normals. */
  triN(a: V, b: V, c: V, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, na: V, nb: V, nc: V, gilt = 0) {
    const f = faceNormal(a, b, c);
    if (f[0] === 0 && f[1] === 0 && f[2] === 0) return;
    if (f[0] * (na[0] + nb[0] + nc[0]) + f[1] * (na[1] + nb[1] + nc[1]) + f[2] * (na[2] + nb[2] + nc[2]) < 0) this.push(a, c, b, ca, cc, cb, na, nc, nb, gilt);
    else this.push(a, b, c, ca, cb, cc, na, nb, nc, gilt);
  }

  /** A glowing quad: `day` is what you see in daylight (a dark doorway, a pale flame), `lit` the night brightness (0 = never glows). */
  glowQuad(a: V, b: V, c: V, d: V, day: THREE.Color, lit: number) {
    const seed = hash(a[0] * 7.1 + a[2] * 3.3, a[1] * 5.7);
    for (const t of [a, b, c, a, c, d]) {
      this.gp.push(...t);
      this.gc.push(day.r, day.g, day.b);
      this.gl.push(lit);
      this.gs.push(seed);
    }
  }

  // --- primitives ---------------------------------------------------------------------------------------

  /** Axis-aligned box without a bottom; the colour darkens toward the foot (baked AO). */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: THREE.Color, ao = 0.62, gilt = 0) {
    const h: V = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const lo = shade(col, ao);
    const sides: [number, number, number, number][] = [
      [x0, z0, x1, z0],
      [x1, z0, x1, z1],
      [x1, z1, x0, z1],
      [x0, z1, x0, z0],
    ];
    for (const [ax, az, bx, bz] of sides) this.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], lo, lo, col, col, h, gilt);
    const top = shade(col, 1.07);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], top, top, top, top, h, gilt);
  }

  /** A tapered n-gon column (r0 at the foot, r1 at the top) with a top cap. */
  prism(cx: number, y0: number, cz: number, sides: number, r0: number, r1: number, h: number, rot: number, col: THREE.Color, ao = 0.66, gilt = 0) {
    const hint: V = [cx, y0 + h / 2, cz];
    const lo = shade(col, ao);
    const ring = (r: number, y: number, k: number): V => [cx + Math.sin(rot + (k / sides) * TAU) * r, y, cz + Math.cos(rot + (k / sides) * TAU) * r];
    const top = shade(col, 1.07);
    for (let k = 0; k < sides; k++) {
      this.quad(ring(r0, y0, k), ring(r0, y0, k + 1), ring(r1, y0 + h, k + 1), ring(r1, y0 + h, k), lo, lo, col, col, hint, gilt);
      if (r1 > 0.0005) this.tri([cx, y0 + h, cz], ring(r1, y0 + h, k), ring(r1, y0 + h, k + 1), top, top, top, hint, gilt);
    }
  }

  /** A smooth surface of revolution through (radius, height) points. */
  lathe(cx: number, y0: number, cz: number, pts: [number, number][], sides: number, col: THREE.Color, gilt = 0, ao = 0.7) {
    const seg = pts.slice(1).map(([r, y], i) => {
      const dr = r - pts[i][0], dy = y - pts[i][1];
      const l = Math.hypot(dr, dy) || 1;
      return [dy / l, -dr / l] as [number, number];
    });
    const nAt = (i: number): [number, number] => {
      const a = seg[Math.max(0, i - 1)], b = seg[Math.min(seg.length - 1, i)];
      const r = a[0] + b[0], y = a[1] + b[1];
      const l = Math.hypot(r, y) || 1;
      return [r / l, y / l];
    };
    const colAt = (i: number) => shade(col, ao + (1 - ao) * Math.min(1, (i / Math.max(1, pts.length - 1)) * 3));
    const P = (i: number, k: number): V => {
      const th = (k / sides) * TAU;
      return [cx + Math.sin(th) * pts[i][0], y0 + pts[i][1], cz + Math.cos(th) * pts[i][0]];
    };
    const N = (i: number, k: number): V => {
      const th = (k / sides) * TAU;
      const [nr, ny] = nAt(i);
      return [Math.sin(th) * nr, ny, Math.cos(th) * nr];
    };
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 0; k < sides; k++) {
        this.triN(P(i, k), P(i, k + 1), P(i + 1, k + 1), colAt(i), colAt(i), colAt(i + 1), N(i, k), N(i, k + 1), N(i + 1, k + 1), gilt);
        this.triN(P(i, k), P(i + 1, k + 1), P(i + 1, k), colAt(i), colAt(i + 1), colAt(i + 1), N(i, k), N(i + 1, k + 1), N(i + 1, k), gilt);
      }
    }
  }

  /** A thin square beam from a to b (a carved strut, a pillar, a jamb). */
  strut(a: V, b: V, w: number, col: THREE.Color, gilt = 0) {
    const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(...d) || 1;
    const dn: V = [d[0] / L, d[1] / L, d[2] / L];
    const up: V = Math.abs(dn[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (u: V, v: V): V => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nrm = (u: V, k: number): V => {
      const l = Math.hypot(...u) || 1;
      return [(u[0] / l) * k, (u[1] / l) * k, (u[2] / l) * k];
    };
    const p1 = nrm(cross(dn, up), w);
    const p2 = nrm(cross(dn, p1), w);
    const off: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    const pt = (o: V, k: number): V => [o[0] + p1[0] * off[k][0] + p2[0] * off[k][1], o[1] + p1[1] * off[k][0] + p2[1] * off[k][1], o[2] + p1[2] * off[k][0] + p2[2] * off[k][1]];
    const hint: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const lo = shade(col, 0.8);
    for (let k = 0; k < 4; k++) this.quad(pt(a, k), pt(a, (k + 1) % 4), pt(b, (k + 1) % 4), pt(b, k), lo, lo, col, col, hint, gilt);
  }

  /**
   * A pagoda roof: four curved slopes with eaves that turn up at the corners, a soffit under the overhang, a fascia board
   * and (optionally) corner bells. `ex/ez` = eave half-sizes, `tx/tz` = half-sizes at the top, `wx/wz` = the wall below.
   */
  roof(o: { cx?: number; cy: number; cz?: number; ex: number; ez?: number; tx: number; tz?: number; wx: number; wz?: number; h: number; lift: number; tile: THREE.Color; fascia?: THREE.Color; gilt?: number; bells?: boolean; N?: number }) {
    const cx = o.cx ?? 0, cz = o.cz ?? 0, cy = o.cy, h = o.h, lift = o.lift, N = o.N ?? 4;
    const ez = o.ez ?? o.ex, tz = o.tz ?? o.tx, wz = o.wz ?? o.wx, g = o.gilt ?? 0;
    const S = [0, 0.42, 0.76, 1];
    const shd = [0.7, 0.92, 1.02, 1.1];
    const corners: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    const ringAt = (hx: number, hz: number, yOf: (t: number) => number): V[] => {
      const pts: V[] = [];
      for (let i = 0; i < 4; i++) {
        const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
        for (let k = 0; k < N; k++) {
          const t = k / N;
          pts.push([cx + (ax + (bx - ax) * t) * hx, yOf(t), cz + (az + (bz - az) * t) * hz]);
        }
      }
      return pts;
    };
    const rings = S.map((s) => ringAt(o.ex + (o.tx - o.ex) * s, ez + (tz - ez) * s, (t) => cy + h * Math.pow(s, 1.7) + lift * (1 - s) * (1 - s) * Math.pow(Math.abs(1 - 2 * t), 3)));
    const M = 4 * N;
    const hintUp: V = [cx, cy - 0.3, cz];
    for (let j = 0; j < S.length - 1; j++) {
      for (let i = 0; i < M; i++) {
        const jit = 1 - 0.07 * (i % 2) - 0.04 * hash(i, j);
        const ca = shade(o.tile, shd[j] * jit), cb = shade(o.tile, shd[j + 1] * jit);
        this.quad(rings[j][i], rings[j][(i + 1) % M], rings[j + 1][(i + 1) % M], rings[j + 1][i], ca, ca, cb, cb, hintUp, g);
      }
    }
    const topC = shade(o.tile, 1.1);
    for (let i = 0; i < M; i++) this.tri([cx, cy + h + 0.005, cz], rings[3][i], rings[3][(i + 1) % M], topC, topC, topC, hintUp, g);
    // soffit (under the overhang, deep in shadow) and fascia board
    const inner = ringAt(o.wx, wz, () => cy);
    const soffit = shade(WOOD, 0.75);
    const fas = o.fascia ?? WOOD;
    const fasLo = shade(fas, 0.7);
    for (let i = 0; i < M; i++) {
      const a = rings[0][i], b = rings[0][(i + 1) % M];
      this.quad(a, b, inner[(i + 1) % M], inner[i], soffit, soffit, soffit, soffit, [cx, cy + 1, cz]);
      const dn = (p: V): V => [p[0], p[1] - 0.05, p[2]];
      this.quad(a, b, dn(b), dn(a), fas, fas, fasLo, fasLo, [cx, a[1], cz], o.fascia ? g : 0);
    }
    if (o.bells) {
      for (let i = 0; i < 4; i++) {
        const p = rings[0][i * N];
        this.box(p[0] - 0.014, p[1] - 0.1, p[2] - 0.014, p[0] + 0.014, p[1] - 0.05, p[2] + 0.014, GOLD, 0.7, 1);
      }
    }
  }

  /** Carved wooden struts bracing a square roof's eave: two per side, plus one on each corner. */
  struts(cy: number, wx: number, ex: number) {
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const nx = Math.sin(ang), nz = Math.cos(ang), tx = Math.cos(ang), tz = -Math.sin(ang);
      const at = (n: number, t: number, y: number): V => [nx * n + tx * t, y, nz * n + tz * t];
      for (const u of [-0.5, 0.5]) this.strut(at(wx, u * wx * 1.3, cy - 0.12), at(ex * 0.86, u * ex * 1.1, cy - 0.005), 0.014, i % 2 ? WOOD_LT : WOOD);
      this.strut(at(wx, wx, cy - 0.1), at(ex * 0.82, ex * 0.82, cy - 0.01), 0.016, WOOD_LT);
    }
  }

  /** A doorway or window in the face of a wall at distance `half` from the middle, facing `ang` (0 = +z): dark wooden frame + glow. */
  faceOpen(half: number, ang: number, y: number, w: number, h: number, lit: number, frame = WOOD, shift = 0) {
    const f: V = [Math.sin(ang), 0, Math.cos(ang)];
    const r: V = [Math.cos(ang), 0, -Math.sin(ang)];
    const at = (du: number, dy: number, df: number): V => [f[0] * (half + df) + r[0] * (du + shift), y + dy, f[2] * (half + df) + r[2] * (du + shift)];
    const hw = w / 2;
    this.glowQuad(at(-hw, 0, 0.012), at(hw, 0, 0.012), at(hw, h, 0.012), at(-hw, h, 0.012), DARK, lit);
    const t = Math.max(0.008, w * 0.08);
    this.strut(at(-hw - t, -0.01, 0.014), at(-hw - t, h + t, 0.014), t, frame);
    this.strut(at(hw + t, -0.01, 0.014), at(hw + t, h + t, 0.014), t, frame);
    this.strut(at(-hw - 2 * t, h + t, 0.016), at(hw + 2 * t, h + t, 0.016), t * 1.1, frame);
  }

  /** A butter lamp / diya: clay cup and two crossed glow quads for the flame. */
  lamp(x: number, y: number, z: number, lit = 2.2) {
    this.box(x - 0.022, y, z - 0.022, x + 0.022, y + 0.026, z + 0.022, CLAY, 0.6);
    const q = (dx: number, dz: number) => this.glowQuad([x - dx * 0.017, y + 0.028, z - dz * 0.017], [x + dx * 0.017, y + 0.028, z + dz * 0.017], [x + dx * 0.009, y + 0.075, z + dz * 0.009], [x - dx * 0.009, y + 0.075, z - dz * 0.009], FLAME_DAY, lit);
    q(1, 0);
    q(0, 1);
  }

  /** The gilded finial (gajur) of a Newari pagoda. */
  gajur(x: number, y: number, z: number, s: number) {
    const pts: [number, number][] = [[0.04, 0], [0.07, 0.03], [0.078, 0.07], [0.05, 0.11], [0.022, 0.13], [0.05, 0.16], [0.0, 0.22]];
    this.lathe(x, y, z, pts.map(([r, h]) => [r * s, h * s]), 8, GOLD, 1, 0.8);
    this.prism(x, y + 0.2 * s, z, 5, 0.012 * s, 0.002, 0.13 * s, 0, GOLD, 0.9, 1);
  }

  /** Stacked stone steps, returns the top. */
  plinth(halves: number[], hs: number) {
    let y = -0.06;
    halves.forEach((h, i) => {
      this.box(-h, y, -h, h, i === 0 ? hs : y + hs, h, STONE[i % 2], 0.6);
      y = i === 0 ? hs : y + hs;
    });
    return y;
  }
}

// --- The seven temples -----------------------------------------------------------------------------------

/** 1 — Nyatapola style: five tiered roofs on a tall stepped plinth. */
function nyatapola(b: TempleBuilder) {
  let y = b.plinth([0.7, 0.62, 0.55, 0.48, 0.41], 0.07);
  for (let i = 0; i < 5; i++) {
    const wh = 0.26 - 0.04 * i;
    const hh = i === 0 ? 0.34 : 0.17;
    b.box(-wh, y, -wh, wh, y + hh, wh, i % 2 ? BRICK2 : BRICK, 0.55);
    if (i === 0) {
      b.faceOpen(wh, 0, y, 0.14, 0.24, 1.7);
      for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) b.faceOpen(wh, a, y + 0.1, 0.09, 0.12, 1.4);
    } else if (i < 4) {
      b.faceOpen(wh, 0, y + 0.04, 0.08, 0.08, 1.4);
      b.faceOpen(wh, Math.PI, y + 0.04, 0.08, 0.08, 1.4);
    }
    const cy = y + hh;
    const next = 0.26 - 0.04 * (i + 1);
    b.roof({ cy, ex: 0.6 - 0.075 * i, tx: i < 4 ? next + 0.01 : 0.05, wx: wh, h: 0.14, lift: 0.045, tile: i % 2 ? TERRA2 : TERRA });
    b.struts(cy, wh, 0.6 - 0.075 * i);
    y = cy + 0.14;
  }
  b.gajur(0, y, 0, 1.2);
}

/** 2 — Two-tier Newari pagoda: brick walls, carved wooden struts, gilded finial. */
function newariPagoda(b: TempleBuilder) {
  let y = b.plinth([0.7, 0.64, 0.58], 0.06);
  b.box(-0.42, y, -0.42, 0.42, y + 0.38, 0.42, BRICK, 0.5);
  // carved wooden front: lattice windows, a central door, four front posts
  b.faceOpen(0.42, 0, y, 0.17, 0.27, 1.8);
  for (const sx of [-1, 1]) b.faceOpen(0.42, 0, y + 0.1, 0.1, 0.13, 1.5, WOOD_LT, sx * 0.3);
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
    b.faceOpen(0.42, a, y + 0.1, 0.12, 0.14, 1.4, WOOD_LT);
  }
  for (const x of [-0.4, -0.2, 0.2, 0.4]) b.strut([x, y, 0.47], [x, y + 0.36, 0.47], 0.016, WOOD);
  for (const sx of [-1, 1]) b.box(sx * 0.5 - 0.06, -0.06, 0.52, sx * 0.5 + 0.06, y + 0.07, 0.64, STONE_LT, 0.6); // stone lions
  let cy = y + 0.38;
  b.roof({ cy, ex: 0.66, tx: 0.32, wx: 0.42, h: 0.16, lift: 0.06, tile: TERRA, bells: true });
  b.struts(cy, 0.42, 0.66);
  y = cy + 0.16;
  b.box(-0.3, y, -0.3, 0.3, y + 0.27, 0.3, BRICK2, 0.5);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    b.faceOpen(0.3, a, y + 0.06, 0.16, 0.14, 1.6, WOOD_LT);
    b.faceOpen(0.3, a, y + 0.06, 0.05, 0.14, 1.4, WOOD);
  }
  cy = y + 0.27;
  b.roof({ cy, ex: 0.5, tx: 0.06, wx: 0.3, h: 0.2, lift: 0.06, tile: TERRA2, fascia: shade(GOLD, 0.8), gilt: 1, bells: true });
  b.struts(cy, 0.3, 0.5);
  b.gajur(0, cy + 0.2, 0, 1.5);
}

/** 3 — Shikhara (Krishna Mandir style): a stone curvilinear tower with four small corner pavilions. */
function shikhara(b: TempleBuilder) {
  let y = b.plinth([0.7, 0.62, 0.54], 0.07);
  b.box(-0.34, y, -0.34, 0.34, y + 0.22, 0.34, STONE_LT, 0.6);
  b.faceOpen(0.34, 0, y, 0.13, 0.17, 1.8, shade(STONE[1], 0.7));
  b.faceOpen(0.34, Math.PI, y + 0.04, 0.07, 0.1, 1.2, shade(STONE[1], 0.7));
  y += 0.22;
  const L = 12;
  for (let i = 0; i < L; i++) {
    const k = i / L;
    const half = 0.3 * (1 - 0.66 * Math.pow(k, 1.2));
    const col = i % 2 ? STONE[0] : STONE_LT;
    b.box(-half, y, -half, half, y + 0.075, half, col, 0.6);
    b.box(-half * 1.07, y + 0.075, -half * 1.07, half * 1.07, y + 0.1, half * 1.07, shade(col, 0.92), 0.8);
    y += 0.1;
  }
  b.prism(0, y, 0, 12, 0.14, 0.14, 0.04, 0, STONE[1]); // amalaka ring
  b.prism(0, y + 0.04, 0, 12, 0.15, 0.1, 0.05, 0, STONE_LT);
  b.lathe(0, y + 0.09, 0, [[0.05, 0], [0.08, 0.04], [0.08, 0.08], [0.04, 0.12], [0.02, 0.16], [0, 0.25]], 8, GOLD, 1, 0.8);
  b.strut([0, y + 0.3, 0], [0, y + 0.52, 0], 0.006, WOOD_LT);
  b.tri([0.005, y + 0.5, 0], [0.005, y + 0.4, 0], [0.16, y + 0.45, 0], C("#d4521e"), C("#d4521e"), C("#d4521e"), undefined, 0);
  b.tri([0.005, y + 0.5, 0], [0.16, y + 0.45, 0], [0.005, y + 0.4, 0], C("#d4521e"), C("#d4521e"), C("#d4521e"), undefined, 0);
  // four corner pavilions (chhatri)
  const py = 0.07 * 3;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 0.43, z = sz * 0.43;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.strut([x + dx * 0.062, py, z + dz * 0.062], [x + dx * 0.062, py + 0.15, z + dz * 0.062], 0.011, STONE_LT);
      b.box(x - 0.085, py + 0.15, z - 0.085, x + 0.085, py + 0.175, z + 0.085, STONE[1], 0.7);
      b.lathe(x, py + 0.175, z, [[0.085, 0], [0.08, 0.025], [0.06, 0.06], [0.03, 0.085], [0, 0.1]], 8, STONE_LT, 0, 0.8);
      b.prism(x, py + 0.27, z, 5, 0.01, 0.002, 0.05, 0, GOLD, 0.9, 1);
      b.glowQuad([x - 0.02, py + 0.02, z], [x + 0.02, py + 0.02, z], [x + 0.014, py + 0.07, z], [x - 0.014, py + 0.07, z], FLAME_DAY, 1.7);
    }
  }
}

/** 4 — Stupa: white dome, gilded harmika and a 13-ring spire, prayer flags (no eyes, no text). */
function stupa(b: TempleBuilder) {
  let y = b.plinth([0.7, 0.62, 0.54], 0.07);
  b.prism(0, y, 0, 16, 0.44, 0.42, 0.1, 0, WHITE, 0.6);
  y += 0.1;
  const dome: [number, number][] = [];
  for (let a = 0; a <= 90; a += 15) dome.push([0.4 * Math.cos((a * Math.PI) / 180), 0.36 * Math.sin((a * Math.PI) / 180)]);
  b.lathe(0, y, 0, dome, 16, WHITE, 0, 0.7);
  const top = y + 0.36;
  b.box(-0.09, top - 0.02, -0.09, 0.09, top + 0.1, 0.09, GOLD, 0.75, 1);
  for (let i = 0; i < 13; i++) {
    const r = 0.078 - i * 0.0042;
    b.prism(0, top + 0.1 + i * 0.028, 0, 10, r, r - 0.002, 0.028, 0.2 * i, i % 2 ? shade(GOLD, 0.9) : GOLD, 0.75, 1);
  }
  const t2 = top + 0.1 + 13 * 0.028;
  b.prism(0, t2, 0, 12, 0.06, 0.05, 0.012, 0, GOLD, 0.85, 1);
  b.lathe(0, t2 + 0.012, 0, [[0.03, 0], [0.04, 0.03], [0.02, 0.06], [0, 0.1]], 8, GOLD, 1, 0.85);
  // prayer flags, strung from the pinnacle to the plinth corners
  const T: V = [0, t2 + 0.03, 0];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const Q: V = [sx * 0.6, 0.2, sz * 0.6];
      for (let i = 0; i < 9; i++) {
        const t0 = 0.14 + i * 0.095, t1 = t0 + 0.07;
        const P = (t: number): V => [T[0] + (Q[0] - T[0]) * t, T[1] + (Q[1] - T[1]) * t - 0.07 * Math.sin(Math.PI * t), T[2] + (Q[2] - T[2]) * t];
        const a = P(t0), c = P(t1);
        const col = FLAGS[(i + (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)) % 5];
        b.quad(a, c, [c[0], c[1] - 0.06, c[2]], [a[0], a[1] - 0.06, a[2]], col, col, shade(col, 0.85), shade(col, 0.85));
      }
      b.lamp(sx * 0.58, 0.14, sz * 0.58, 2.2);
    }
  }
  b.lamp(0.2, 0.14, 0.58, 2.0);
  b.lamp(-0.2, 0.14, 0.58, 2.0);
}

/** 5 — Three-tier pagoda with copper-gilt roofs. */
function copperPagoda(b: TempleBuilder) {
  const y = b.plinth([0.7, 0.62], 0.08);
  b.box(-0.4, y, -0.4, 0.4, y + 0.3, 0.4, WHITE, 0.55);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.strut([sx * 0.4, y, sz * 0.4], [sx * 0.4, y + 0.3, sz * 0.4], 0.022, shade(BRICK, 0.8));
  b.faceOpen(0.4, 0, y, 0.15, 0.22, 1.8);
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) b.faceOpen(0.4, a, y + 0.08, 0.1, 0.12, 1.4);
  for (const sx of [-1, 1]) b.faceOpen(0.4, 0, y + 0.1, 0.09, 0.12, 1.4, WOOD, sx * 0.27);
  const tiers: [number, number, number, number][] = [
    [0.3, 0.66, 0.15, 0.22],
    [0.21, 0.5, 0.15, 0.18],
    [0.0, 0.36, 0.17, 0],
  ];
  let cy = y + 0.3;
  tiers.forEach(([wallN, e, h, wallH], i) => {
    const wx = i === 0 ? 0.4 : tiers[i - 1][0];
    b.roof({ cy, ex: e, tx: i < 2 ? tiers[i][0] + 0.01 : 0.05, wx, h, lift: 0.06, tile: COPPER, fascia: shade(GOLD, 0.75), gilt: 1, bells: true });
    b.struts(cy, wx, e);
    cy += h;
    if (wallH > 0) {
      b.box(-wallN, cy, -wallN, wallN, cy + wallH, wallN, WHITE, 0.55);
      for (let k = 0; k < 4; k++) b.faceOpen(wallN, (k * Math.PI) / 2, cy + 0.05, 0.1, 0.1, 1.5, shade(BRICK, 0.8));
      cy += wallH;
    }
  });
  b.gajur(0, cy, 0, 1.3);
}

/** 6 — Single-roof dewal with a bell. */
function dewal(b: TempleBuilder) {
  const y = b.plinth([0.7, 0.6, 0.5], 0.06);
  b.box(-0.3, y, -0.3, 0.3, y + 0.36, 0.3, BRICK, 0.5);
  b.faceOpen(0.3, 0, y, 0.16, 0.26, 1.8);
  for (const a of [Math.PI / 2, Math.PI, -Math.PI / 2]) b.faceOpen(0.3, a, y + 0.1, 0.07, 0.11, 1.3);
  const cy = y + 0.36;
  b.roof({ cy, ex: 0.62, tx: 0.05, wx: 0.3, h: 0.3, lift: 0.07, tile: TERRA2, bells: true, N: 5 });
  b.struts(cy, 0.3, 0.62);
  b.gajur(0, cy + 0.3, 0, 1.0);
  // the bell: two posts and a beam in front of the door
  b.strut([-0.15, y, 0.43], [-0.15, y + 0.4, 0.43], 0.02, WOOD);
  b.strut([0.15, y, 0.43], [0.15, y + 0.4, 0.43], 0.02, WOOD);
  b.strut([-0.18, y + 0.4, 0.43], [0.18, y + 0.4, 0.43], 0.022, WOOD_LT);
  b.lathe(0, y + 0.24, 0.43, [[0, 0.16], [0.02, 0.16], [0.035, 0.12], [0.05, 0.06], [0.07, 0.0]], 10, GOLD, 1, 0.7);
  b.lamp(-0.22, y, 0.4, 2.2);
  b.lamp(0.22, y, 0.4, 2.2);
}

/** 7 — An open pati/dabali pavilion on a platform, with butter lamps. */
function pati(b: TempleBuilder) {
  const y = b.plinth([0.7, 0.62], 0.08);
  const xs = [-0.46, -0.15, 0.15, 0.46];
  for (const z of [-0.3, 0.3]) {
    for (const x of xs) {
      b.strut([x, y, z], [x, y + 0.34, z], 0.026, WOOD);
      b.box(x - 0.045, y + 0.34, z - 0.045, x + 0.045, y + 0.37, z + 0.045, WOOD_LT, 0.8);
      b.strut([x, y + 0.24, z], [x * 1.18, y + 0.36, z * 1.45], 0.014, WOOD_LT);
    }
  }
  b.box(-0.52, y + 0.37, -0.35, 0.52, y + 0.4, 0.35, WOOD, 0.8);
  b.box(-0.09, y, -0.05, 0.09, y + 0.12, 0.05, STONE_LT, 0.6); // a little stone shrine inside
  b.glowQuad([-0.05, y + 0.12, 0.052], [0.05, y + 0.12, 0.052], [0.05, y + 0.06, 0.052], [-0.05, y + 0.06, 0.052], DARK, 1.6);
  b.lamp(0, y + 0.12, 0, 2.0);
  const cy = y + 0.4;
  b.roof({ cy, ex: 0.68, ez: 0.46, tx: 0.12, tz: 0.05, wx: 0.54, wz: 0.36, h: 0.24, lift: 0.07, tile: TERRA, N: 6, bells: true });
  // butter lamps along the front edge of the platform
  for (const x of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) b.lamp(x, y, 0.5, 2.2);
}

export const TEMPLE_STYLES: { id: string; name: string; build: (b: TempleBuilder) => void }[] = [
  { id: "nyatapola", name: "Five-tier Nyatapola style", build: nyatapola },
  { id: "newari-pagoda", name: "Two-tier Newari pagoda", build: newariPagoda },
  { id: "shikhara", name: "Shikhara with corner pavilions", build: shikhara },
  { id: "stupa", name: "Stupa with prayer flags", build: stupa },
  { id: "copper-pagoda", name: "Three-tier copper-gilt pagoda", build: copperPagoda },
  { id: "dewal", name: "Single-roof dewal with a bell", build: dewal },
  { id: "pati", name: "Open pati pavilion with butter lamps", build: pati },
];

/** Triangle budget per temple (phones show five of them: 5 × 3k). */
export const TEMPLE_TRI_BUDGET = 3000;
/** Phones / lite mode show only the first five rocks. */
export const LITE_TEMPLES = 5;

// --- Placement on the rocks ---------------------------------------------------------------------------

export interface TempleSpot {
  /** Centre of the footprint on the grass, rock units. */
  x: number;
  z: number;
  /** Footprint radius (rock units): the temple's unit circle is scaled by this. */
  r: number;
  /** Yaw in the rock's own frame: turns the door toward the town (the rock's own yaw is added by its matrix). */
  yaw: number;
}

/** Grass top of every floating rock (rock units); the temple's plinth sinks 2 cm into it. */
export const GRASS_Y = 0.02;
/** The flat part of the grass disc is at least this wide everywhere (the rock's top ring is 0.85..1.15 + jitter). */
export const GRASS_DISC_R = 0.7;

const SPOT_R = [0.44, 0.44, 0.44, 0.44, 0.44, 0.44, 0.44];
export const TEMPLE_SPOTS: TempleSpot[] = FLOAT_ROCKS.map(([x, , z, , yaw], i) => ({
  x: -0.25,
  z: 0.0,
  r: SPOT_R[i],
  // door (+z in temple space) faces the island's middle, seen from the rock
  yaw: Math.atan2(-x, -z) - yaw,
}));

/** A canopy circle of the rock's tree (rock units): where temples must not reach. */
export function treeCanopy() {
  return { x: FLOAT_TREE.x, z: FLOAT_TREE.z, r: 0.34 };
}

/** One temple, built on its own in temple units: [body geometry, glow geometry]. */
export function buildTemple(i: number): { body: THREE.BufferGeometry; glow: THREE.BufferGeometry; tris: number } {
  const b = new TempleBuilder();
  TEMPLE_STYLES[i].build(b);
  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
  body.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
  body.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
  body.setAttribute("aGilt", new THREE.Float32BufferAttribute(b.g, 1));
  const glow = new THREE.BufferGeometry();
  glow.setAttribute("position", new THREE.Float32BufferAttribute(b.gp, 3));
  glow.setAttribute("aCol", new THREE.Float32BufferAttribute(b.gc, 3));
  glow.setAttribute("aLit", new THREE.Float32BufferAttribute(b.gl, 1));
  glow.setAttribute("aSeed", new THREE.Float32BufferAttribute(b.gs, 1));
  return { body, glow, tris: b.tris + b.glowTris };
}

/**
 * Every temple merged into ONE body geometry and ONE glow geometry, in rock order, each vertex placed on its rock's grass
 * (rock units) and tagged with `aRock`. `bodyEnd[i]` / `glowEnd[i]` = vertex count up to and including rock i (for setDrawRange).
 */
export function buildSkyTemples() {
  const bodyEnd: number[] = [];
  const glowEnd: number[] = [];
  const P: number[] = [], N: number[] = [], Col: number[] = [], G: number[] = [], R: number[] = [];
  const GP: number[] = [], GC: number[] = [], GL: number[] = [], GS: number[] = [], GR: number[] = [];
  TEMPLE_STYLES.forEach((style, i) => {
    const b = new TempleBuilder();
    style.build(b);
    const s = TEMPLE_SPOTS[i];
    const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw);
    const place = (x: number, y: number, z: number): V => [s.x + (x * cy + z * sy) * s.r, GRASS_Y + y * s.r, s.z + (-x * sy + z * cy) * s.r];
    for (let k = 0; k < b.p.length; k += 3) {
      P.push(...place(b.p[k], b.p[k + 1], b.p[k + 2]));
      N.push(b.n[k] * cy + b.n[k + 2] * sy, b.n[k + 1], -b.n[k] * sy + b.n[k + 2] * cy);
      R.push(i);
    }
    Col.push(...b.c);
    G.push(...b.g);
    for (let k = 0; k < b.gp.length; k += 3) {
      GP.push(...place(b.gp[k], b.gp[k + 1], b.gp[k + 2]));
      GR.push(i);
    }
    GC.push(...b.gc);
    GL.push(...b.gl);
    GS.push(...b.gs);
    bodyEnd.push(P.length / 3);
    glowEnd.push(GP.length / 3);
  });
  const body = new THREE.BufferGeometry();
  body.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  body.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  body.setAttribute("color", new THREE.Float32BufferAttribute(Col, 3));
  body.setAttribute("aGilt", new THREE.Float32BufferAttribute(G, 1));
  body.setAttribute("aRock", new THREE.Float32BufferAttribute(R, 1));
  const glow = new THREE.BufferGeometry();
  glow.setAttribute("position", new THREE.Float32BufferAttribute(GP, 3));
  glow.setAttribute("aCol", new THREE.Float32BufferAttribute(GC, 3));
  glow.setAttribute("aLit", new THREE.Float32BufferAttribute(GL, 1));
  glow.setAttribute("aSeed", new THREE.Float32BufferAttribute(GS, 1));
  glow.setAttribute("aRock", new THREE.Float32BufferAttribute(GR, 1));
  body.computeBoundingSphere();
  glow.computeBoundingSphere();
  return { body, glow, bodyEnd, glowEnd };
}
