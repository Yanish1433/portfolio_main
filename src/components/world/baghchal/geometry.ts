// Geometry of the board and its pieces. Every piece is ONE merged, vertex-coloured BufferGeometry (so a whole side is one instanced draw).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PLINTH, PLINTH_TOP, SLAB, TOP } from "./spot";

type Part = { geo: THREE.BufferGeometry; color: string; at?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] };

const tmp = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const c = new THREE.Color();

/** Bake each part's transform and colour into one geometry (position, normal, uv, color). */
function bake(parts: Part[]): THREE.BufferGeometry {
  const out = parts.map((p) => {
    const g = p.geo.index ? p.geo.clone() : p.geo.clone();
    e.set(...(p.rot ?? [0, 0, 0]));
    q.setFromEuler(e);
    tmp.compose(new THREE.Vector3(...(p.at ?? [0, 0, 0])), q, new THREE.Vector3(...(p.scale ?? [1, 1, 1])));
    g.applyMatrix4(tmp);
    c.set(p.color);
    const n = g.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  });
  const merged = mergeGeometries(out, false);
  out.forEach((g) => g.dispose());
  if (!merged) throw new Error("bagh-chal: geometry merge failed");
  merged.computeBoundingSphere();
  return merged;
}

const sphere = (r: number, seg = 14) => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4));
const cyl = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const lathe = (pts: [number, number][], seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// ---- the board: a low brick plinth and the carved slab. The slab's top face uses the whole texture, every other face a plain patch ----

export function buildBoardGeometry(): THREE.BufferGeometry {
  const patch = (g: THREE.BoxGeometry, keepTop: boolean) => {
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    // BoxGeometry: 6 faces x 4 vertices, order +x -x +y -y +z -z. Everything but the slab's top face samples a plain bit of the stone
    for (let f = 0; f < 6; f++) {
      if (keepTop && f === 2) continue;
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, 0.012 + uv.getX(i) * 0.03, 0.012 + uv.getY(i) * 0.03);
      }
    }
  };
  const plinth = box(PLINTH, PLINTH_TOP, PLINTH);
  patch(plinth, false);
  const slab = box(SLAB, TOP - PLINTH_TOP, SLAB);
  patch(slab, true);
  return bake([
    { geo: plinth, color: "#9a6a52", at: [0, PLINTH_TOP / 2, 0] },
    { geo: slab, color: "#ffffff", at: [0, PLINTH_TOP + (TOP - PLINTH_TOP) / 2, 0] },
  ]);
}

// ---- a brass tiger: a round base, a ruffed neck and a head with muzzle, brow, ears, eyes and stripes (faces +z) ----

const BRASS = "#e0b04a";
const BRASS_DARK = "#8a5f1a";
const BRASS_LIGHT = "#f2cf78";
const DARK = "#2a1a08";
const STRIPE = "#3d2706";
const FANG = "#f4ecd0";

export function buildTigerGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // pedestal
    { geo: lathe([[0.0001, 0], [0.16, 0], [0.172, 0.014], [0.172, 0.034], [0.15, 0.05], [0.11, 0.062], [0.088, 0.074], [0.0001, 0.074]], 28), color: BRASS_DARK },
    // chest and neck
    { geo: lathe([[0.0001, 0.07], [0.082, 0.07], [0.092, 0.12], [0.1, 0.17], [0.0001, 0.18]], 20), color: BRASS },
    // the ruff round the shoulders
    { geo: lathe([[0.1, 0.1], [0.135, 0.128], [0.13, 0.17], [0.11, 0.2]], 22), color: BRASS_LIGHT },
    // head and jaw
    { geo: sphere(0.118, 18), color: BRASS, at: [0, 0.262, 0], scale: [1.08, 0.92, 0.98] },
    { geo: sphere(0.052, 12), color: BRASS, at: [0, 0.2, 0.082] },
    // muzzle and nose
    { geo: sphere(0.064, 14), color: BRASS_LIGHT, at: [0, 0.232, 0.098], scale: [1.1, 0.78, 1] },
    { geo: sphere(0.02, 8), color: DARK, at: [0, 0.248, 0.152], scale: [1.3, 0.85, 0.9] },
    // brow ridges and eyes
    { geo: sphere(0.03, 8), color: BRASS_DARK, at: [-0.055, 0.292, 0.088], scale: [1.6, 0.6, 0.9], rot: [0, 0, 0.35] },
    { geo: sphere(0.03, 8), color: BRASS_DARK, at: [0.055, 0.292, 0.088], scale: [1.6, 0.6, 0.9], rot: [0, 0, -0.35] },
    { geo: sphere(0.016, 7), color: DARK, at: [-0.054, 0.272, 0.104], scale: [1.4, 0.8, 1] },
    { geo: sphere(0.016, 7), color: DARK, at: [0.054, 0.272, 0.104], scale: [1.4, 0.8, 1] },
    // rounded ears
    { geo: sphere(0.042, 10), color: BRASS, at: [-0.088, 0.36, -0.005], scale: [1, 1, 0.55] },
    { geo: sphere(0.042, 10), color: BRASS, at: [0.088, 0.36, -0.005], scale: [1, 1, 0.55] },
    { geo: sphere(0.026, 8), color: DARK, at: [-0.088, 0.358, 0.012], scale: [1, 1, 0.4] },
    { geo: sphere(0.026, 8), color: DARK, at: [0.088, 0.358, 0.012], scale: [1, 1, 0.4] },
    // forehead stripes (bold, dark)
    { geo: box(0.016, 0.062, 0.014), color: STRIPE, at: [0, 0.336, 0.07], rot: [-0.5, 0, 0] },
    { geo: box(0.014, 0.05, 0.014), color: STRIPE, at: [-0.034, 0.33, 0.072], rot: [-0.5, 0, 0.4] },
    { geo: box(0.014, 0.05, 0.014), color: STRIPE, at: [0.034, 0.33, 0.072], rot: [-0.5, 0, -0.4] },
    { geo: box(0.012, 0.04, 0.014), color: STRIPE, at: [-0.066, 0.318, 0.06], rot: [-0.45, 0, 0.75] },
    { geo: box(0.012, 0.04, 0.014), color: STRIPE, at: [0.066, 0.318, 0.06], rot: [-0.45, 0, -0.75] },
    // cheek stripes and fur tufts
    { geo: box(0.058, 0.012, 0.014), color: STRIPE, at: [-0.108, 0.24, 0.058], rot: [0, 0.6, 0.2] },
    { geo: box(0.058, 0.012, 0.014), color: STRIPE, at: [0.108, 0.24, 0.058], rot: [0, -0.6, -0.2] },
    { geo: box(0.05, 0.012, 0.014), color: STRIPE, at: [-0.11, 0.21, 0.046], rot: [0, 0.7, -0.15] },
    { geo: box(0.05, 0.012, 0.014), color: STRIPE, at: [0.11, 0.21, 0.046], rot: [0, -0.7, 0.15] },
    { geo: cone(0.028, 0.07, 6), color: BRASS_LIGHT, at: [-0.122, 0.2, 0.05], rot: [0, 0, 1.9] },
    { geo: cone(0.028, 0.07, 6), color: BRASS_LIGHT, at: [0.122, 0.2, 0.05], rot: [0, 0, -1.9] },
    // mouth line, nose bridge and two small fangs
    { geo: box(0.075, 0.007, 0.012), color: DARK, at: [0, 0.206, 0.152] },
    { geo: box(0.012, 0.05, 0.012), color: BRASS_DARK, at: [0, 0.272, 0.128], rot: [-0.9, 0, 0] },
    { geo: cone(0.007, 0.022, 5), color: FANG, at: [-0.02, 0.196, 0.15], rot: [Math.PI, 0, 0] },
    { geo: cone(0.007, 0.022, 5), color: FANG, at: [0.02, 0.196, 0.15], rot: [Math.PI, 0, 0] },
  ];
  return bake(parts);
}

// ---- a small carved goat on a flat foot (faces +z) ----

const WOOD = "#c18f5a";
const WOOD_LIGHT = "#d8aa74";
const HOOF = "#4a2f1c";

export function buildGoatGeometry(): THREE.BufferGeometry {
  const legs: Part[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      legs.push({ geo: cyl(0.0125, 0.0105, 0.075, 7), color: WOOD, at: [sx * 0.036, 0.0675, sz * 0.058] });
      legs.push({ geo: cyl(0.0135, 0.0135, 0.016, 7), color: HOOF, at: [sx * 0.036, 0.03, sz * 0.058] });
    }
  const parts: Part[] = [
    // a thin round foot so it never tips
    { geo: lathe([[0.0001, 0], [0.095, 0], [0.1, 0.008], [0.09, 0.016], [0.0001, 0.016]], 20), color: HOOF },
    ...legs,
    // body, rump and neck
    { geo: sphere(0.08, 14), color: WOOD, at: [0, 0.135, 0], scale: [0.82, 0.78, 1.32] },
    { geo: sphere(0.05, 10), color: WOOD_LIGHT, at: [0, 0.14, 0.085], scale: [0.95, 1, 0.9] },
    { geo: cyl(0.02, 0.03, 0.09, 8), color: WOOD, at: [0, 0.188, 0.105], rot: [0.7, 0, 0] },
    // head, muzzle, beard
    { geo: sphere(0.034, 12), color: WOOD_LIGHT, at: [0, 0.232, 0.135], scale: [0.9, 1, 1.25] },
    { geo: sphere(0.02, 8), color: WOOD, at: [0, 0.22, 0.17], scale: [0.95, 0.85, 1.1] },
    { geo: cone(0.011, 0.04, 6), color: HOOF, at: [0, 0.192, 0.158], rot: [Math.PI, 0, 0] },
    // horns swept back, ears
    { geo: cone(0.0105, 0.07, 6), color: HOOF, at: [-0.017, 0.268, 0.122], rot: [-0.95, 0, -0.18] },
    { geo: cone(0.0105, 0.07, 6), color: HOOF, at: [0.017, 0.268, 0.122], rot: [-0.95, 0, 0.18] },
    { geo: sphere(0.016, 6), color: WOOD, at: [-0.036, 0.236, 0.126], scale: [1.3, 0.55, 0.9] },
    { geo: sphere(0.016, 6), color: WOOD, at: [0.036, 0.236, 0.126], scale: [1.3, 0.55, 0.9] },
    // short tail
    { geo: cone(0.013, 0.045, 6), color: WOOD, at: [0, 0.165, -0.11], rot: [-1.0, 0, 0] },
  ];
  return bake(parts);
}

/** A flat disc that faces up, for the glowing target dots, the selection ring and the hint. */
export function buildDotGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.1, 28);
  g.rotateX(-Math.PI / 2);
  return g;
}

/** A small low-poly blob for the dust puffs. */
export const buildDustGeometry = (): THREE.BufferGeometry => new THREE.IcosahedronGeometry(0.05, 1);
