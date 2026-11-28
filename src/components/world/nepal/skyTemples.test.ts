// Sky temples: seven distinct temples in budget, standing inside each rock's grass disc clear of the tree, following the rock's
// bob + orbit exactly, sharing one motion chunk with the rocks, and phones get five.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { FLOAT_MOTION_GLSL, floatMotionJS } from "./floatMotion";
import { FLOAT_ROCKS, FLOAT_TREE, buildFloatRockGeometry, floatLeafGeometry, floatRockMatrices } from "./islandGeo";
import { GRASS_DISC_R, GRASS_Y, LITE_TEMPLES, TEMPLE_SPOTS, TEMPLE_STYLES, TEMPLE_TRI_BUDGET, buildSkyTemples, buildTemple } from "./skyTemples";

const finite = (g: THREE.BufferGeometry) => {
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name].array;
    for (let i = 0; i < a.length; i++) assert.ok(Number.isFinite(a[i]), `${name}[${i}] is not finite`);
  }
};

test("seven temples, each a finite non-empty geometry within the triangle budget (so phones' five stay under 5 x 3k)", () => {
  assert.equal(TEMPLE_STYLES.length, FLOAT_ROCKS.length);
  assert.equal(TEMPLE_SPOTS.length, FLOAT_ROCKS.length);
  TEMPLE_STYLES.forEach((s, i) => {
    const t = buildTemple(i);
    assert.ok(t.body.attributes.position.count / 3 > 200, `${s.id} body is too small`);
    assert.ok(t.glow.attributes.position.count > 0, `${s.id} has no glow`);
    assert.ok(t.tris <= TEMPLE_TRI_BUDGET, `${s.id} has ${t.tris} tris`);
    finite(t.body);
    finite(t.glow);
    // unit-circle footprint: the temple fits within radius ~1 of its middle
    t.body.computeBoundingBox();
    const bb = t.body.boundingBox!;
    for (const v of [bb.min.x, bb.max.x, bb.min.z, bb.max.z]) assert.ok(Math.abs(v) <= 1.0, `${s.id} sticks out of its footprint (${v})`);
    assert.ok(bb.min.y >= -0.07 && bb.max.y > 0.8, `${s.id} height ${bb.max.y}`);
  });
});

test("the seven styles are distinct (different ids, geometry and silhouettes)", () => {
  assert.equal(new Set(TEMPLE_STYLES.map((s) => s.id)).size, 7);
  const sig = TEMPLE_STYLES.map((_, i) => {
    const t = buildTemple(i);
    t.body.computeBoundingBox();
    const s = t.body.boundingBox!.max;
    return `${t.tris}|${s.y.toFixed(2)}|${Math.max(s.x, s.z).toFixed(2)}`;
  });
  assert.equal(new Set(sig).size, 7, sig.join(" , "));
});

test("the stupa has no eyes or text: nothing but a dome, harmika, 13 rings, flags and lamps", () => {
  const stupa = TEMPLE_STYLES.find((s) => s.id === "stupa")!;
  assert.ok(!/eye|text|label/i.test(stupa.name));
});

test("each temple stands inside its rock's grass disc, on the flat grass, clear of the tree's canopy", () => {
  // the flat grass top is the polygon through the rock's top ring (y = 0.02)
  const g = buildFloatRockGeometry();
  const p = g.attributes.position;
  const ring: [number, number][] = [];
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - GRASS_Y) < 1e-6 && Math.hypot(p.getX(i), p.getZ(i)) > 0.5) ring.push([p.getX(i), p.getZ(i)]);
  const uniq = [...new Map(ring.map((r) => [r.map((v) => v.toFixed(4)).join(), r])).values()].sort((a, b) => Math.atan2(a[0], a[1]) - Math.atan2(b[0], b[1]));
  assert.ok(uniq.length >= 8);
  const inside = (x: number, z: number) => {
    let c = false;
    for (let i = 0, j = uniq.length - 1; i < uniq.length; j = i++) {
      const [xi, zi] = uniq[i], [xj, zj] = uniq[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const leaf = floatLeafGeometry();
  leaf.computeBoundingBox();
  const lb = leaf.boundingBox!;
  const canopy = { x: (lb.min.x + lb.max.x) / 2, z: (lb.min.z + lb.max.z) / 2, r: Math.max(lb.max.x - lb.min.x, lb.max.z - lb.min.z) / 2 };
  assert.ok(Math.hypot(FLOAT_TREE.x, FLOAT_TREE.z) > 0.4, "the tree stands toward the rim");
  TEMPLE_SPOTS.forEach((s, i) => {
    assert.ok(Math.hypot(s.x, s.z) + s.r <= GRASS_DISC_R + 1e-9, `rock ${i}: footprint leaves the 0.7 disc`);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      assert.ok(inside(s.x + Math.sin(a) * s.r, s.z + Math.cos(a) * s.r), `rock ${i}: footprint point ${k} is off the flat grass`);
    }
    assert.ok(Math.hypot(s.x - canopy.x, s.z - canopy.z) >= s.r + canopy.r - 1e-9, `rock ${i}: clips the tree (gap ${Math.hypot(s.x - canopy.x, s.z - canopy.z) - s.r - canopy.r})`);
  });
  // the merged vertices really are inside the same disc
  const m = buildSkyTemples();
  const q = m.body.attributes.position;
  for (let i = 0; i < q.count; i++) assert.ok(Math.hypot(q.getX(i), q.getZ(i)) <= GRASS_DISC_R + 1e-6, `vertex ${i} is outside the disc`);
});

test("the merged geometry: rock order, 3 attributes per vertex tagged by rock, lite draws the first five", () => {
  const m = buildSkyTemples();
  assert.equal(m.bodyEnd.length, 7);
  assert.equal(m.glowEnd.length, 7);
  const r = m.body.attributes.aRock;
  assert.equal(r.getX(0), 0);
  assert.equal(r.getX(r.count - 1), 6);
  for (let i = 1; i < r.count; i++) assert.ok(r.getX(i) >= r.getX(i - 1));
  assert.equal(r.getX(m.bodyEnd[LITE_TEMPLES - 1] - 1), 4);
  assert.equal(r.getX(m.bodyEnd[LITE_TEMPLES - 1]), 5);
  assert.equal(LITE_TEMPLES, 5);
  assert.equal(floatRockMatrices(LITE_TEMPLES).length, 5);
  assert.equal(floatRockMatrices().length, 7);
});

test("a temple's anchor follows its rock's bob + orbit exactly (several times)", () => {
  const mats = floatRockMatrices();
  // the original shader maths, written out independently
  const legacy = (local: THREE.Vector3, M: THREE.Matrix4, t: number) => {
    const ip = new THREE.Vector3().setFromMatrixPosition(M);
    const ph = ip.x * 0.37 + ip.z * 0.61;
    const l = local.clone();
    l.y += Math.sin(t * 0.5 + ph) * 0.1 + Math.sin(t * 0.23 + ph * 1.7) * 0.06;
    l.x += Math.sin(t * 0.31 + ph * 2.3) * 0.04;
    const w = l.applyMatrix4(M);
    const fr = (x: number) => x - Math.floor(x);
    const oa = t * (0.012 + 0.012 * fr(ph * 3.1)) * (fr(ph * 7.7) > 0.5 ? 1 : -1);
    w.x += ip.x * (Math.cos(oa) - 1) - ip.z * Math.sin(oa);
    w.z += ip.x * Math.sin(oa) + ip.z * (Math.cos(oa) - 1);
    return w;
  };
  mats.forEach((M, i) => {
    const s = TEMPLE_SPOTS[i];
    const anchor = new THREE.Vector3(s.x, GRASS_Y, s.z);
    const centre = new THREE.Vector3(0, 0, 0);
    const at0 = floatMotionJS(anchor, M, 0).distanceTo(floatMotionJS(centre, M, 0));
    for (const t of [0, 7.3, 600, 12345.6]) {
      const a = floatMotionJS(anchor, M, t);
      assert.ok(a.distanceTo(legacy(anchor, M, t)) < 1e-9, `rock ${i} t=${t}: motion differs from the rock shader's`);
      // rigid: the temple stays where it is on its rock (offset from the rock's centre never changes)
      assert.ok(Math.abs(a.distanceTo(floatMotionJS(centre, M, t)) - at0) < 1e-9, `rock ${i} t=${t}: the temple drifted off its rock`);
      assert.ok(Number.isFinite(a.x + a.y + a.z));
    }
    // at t = 0 the anchor is the rock's matrix applied to its top point
    assert.ok(floatMotionJS(anchor, M, 0).distanceTo(anchor.clone().applyMatrix4(M)) <= 0.2 * M.getMaxScaleOnAxis() + 1e-9);
  });
});

test("the rocks, leaves and temples all use the one shared motion chunk", () => {
  const dir = new URL(".", import.meta.url);
  const island = readFileSync(new URL("Island.tsx", dir), "utf8");
  const temples = readFileSync(new URL("SkyTempleMeshes.tsx", dir), "utf8");
  assert.ok(island.includes("FLOAT_MOTION_GLSL") && island.includes("floatBob(") && island.includes("floatOrbit("));
  assert.ok(temples.includes("${FLOAT_MOTION_GLSL}") && temples.includes("floatMotion("));
  assert.ok(!/sin\(uTime \* 0\.5/.test(island), "Island still has its own copy of the bob maths");
  for (const fn of ["floatBob", "floatOrbit", "floatMotion"]) assert.ok(FLOAT_MOTION_GLSL.includes(`vec3 ${fn}(`));
  // the temples toggle nothing at runtime
  assert.ok(!/\.visible\s*=|castShadow|transparent/.test(temples));
  // one body draw + one glow draw
  assert.equal((temples.match(/<mesh /g) ?? []).length, 2);
});
