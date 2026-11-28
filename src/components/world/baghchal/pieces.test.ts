import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { buildDotGeometry, buildDustGeometry, buildGoatGeometry, buildTigerGeometry } from "./geometry";
import { MAX_DOTS, MAX_DUST, Pieces, type Cue } from "./pieces";
import { applyMove, fromString, newGame, pt } from "./rules";
import { TOP, pointXZ } from "./spot";

const mat = new THREE.MeshBasicMaterial();
const makeRig = () => ({
  tigers: new THREE.InstancedMesh(buildTigerGeometry(), mat, 4),
  goats: new THREE.InstancedMesh(buildGoatGeometry(), mat, 20),
  dots: new THREE.InstancedMesh(buildDotGeometry(), mat, MAX_DOTS),
  dust: new THREE.InstancedMesh(buildDustGeometry(), mat, MAX_DUST),
});
const posOf = (m: THREE.InstancedMesh, i: number) => {
  const mm = new THREE.Matrix4();
  m.getMatrixAt(i, mm);
  return new THREE.Vector3().setFromMatrixPosition(mm);
};
const scaleOf = (m: THREE.InstancedMesh, i: number) => {
  const mm = new THREE.Matrix4();
  m.getMatrixAt(i, mm);
  return new THREE.Vector3().setFromMatrixScale(mm).x;
};
const run = (p: Pieces, secs: number) => {
  for (let t = 0; t < secs; t += 1 / 60) p.update(1 / 60);
};

test("geometry: each piece is one merged, vertex-coloured geometry with a sane size", () => {
  for (const [g, hMin, hMax] of [[buildTigerGeometry(), 0.3, 0.46], [buildGoatGeometry(), 0.2, 0.32]] as const) {
    assert.ok(g.getAttribute("color") && g.getAttribute("normal") && g.getAttribute("uv"));
    g.computeBoundingBox();
    const h = g.boundingBox!.max.y - g.boundingBox!.min.y;
    assert.ok(h > hMin && h < hMax, `height ${h}`);
    assert.ok(g.boundingBox!.min.y >= -1e-6, "stands on y = 0");
    assert.ok(g.getAttribute("position").count < 6000, "light enough for a phone");
  }
});

test("reset puts the 4 tigers on the corners (idle display) and hides the goats, dots and dust", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  p.reset(newGame());
  for (const [i, corner] of [pt(0, 0), pt(0, 4), pt(4, 0), pt(4, 4)].entries()) {
    const [x, z] = pointXZ(corner);
    const v = posOf(rig.tigers, i);
    assert.ok(Math.abs(v.x - x) < 1e-4 && Math.abs(v.z - z) < 1e-4 && Math.abs(v.y - TOP) < 1e-4);
  }
  assert.equal(rig.goats.visible, false);
  assert.equal(rig.dots.visible, false);
  assert.equal(rig.dust.visible, false);
});

test("a goat drops onto its point and the stone click cue fires when it lands", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  p.reset(newGame());
  const cues: Cue[] = [];
  p.onCue = (c) => cues.push(c);
  p.apply({ kind: "place", to: pt(2, 2) });
  assert.equal(rig.goats.visible, true);
  assert.equal(rig.goats.count, 1);
  p.update(0.05);
  assert.ok(posOf(rig.goats, 0).y > TOP + 0.2, "still in the air");
  run(p, 0.6);
  const [x, z] = pointXZ(pt(2, 2));
  const v = posOf(rig.goats, 0);
  assert.ok(Math.abs(v.x - x) < 1e-4 && Math.abs(v.z - z) < 1e-4 && Math.abs(v.y - TOP) < 1e-3);
  assert.deepEqual(cues, ["place"]);
});

test("a tiger jump: the tiger arcs to the far point, the goat tips and disappears, with a dust puff and a drum cue", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  let s = newGame();
  s = applyMove(s, { kind: "place", to: pt(0, 1) });
  p.reset(s);
  const cues: Cue[] = [];
  p.onCue = (c) => cues.push(c);
  const total = p.apply({ kind: "jump", from: pt(0, 0), over: pt(0, 1), to: pt(0, 2) });
  assert.ok(total > 0.5);
  let peak = 0;
  let puffed = false;
  for (let t = 0; t < total + 0.3; t += 1 / 60) {
    p.update(1 / 60);
    peak = Math.max(peak, posOf(rig.tigers, 0).y);
    if (rig.dust.visible && rig.dust.count > 0) puffed = true;
  }
  assert.ok(peak > TOP + 0.3, "the tiger leapt");
  const [x, z] = pointXZ(pt(0, 2));
  const v = posOf(rig.tigers, 0);
  assert.ok(Math.abs(v.x - x) < 1e-4 && Math.abs(v.z - z) < 1e-4 && Math.abs(v.y - TOP) < 1e-4);
  assert.ok(scaleOf(rig.goats, 0) < 1e-3, "the eaten goat has faded away (scaled to nothing, no opacity change)");
  assert.ok(puffed, "dust puff");
  assert.deepEqual(cues.sort(), ["capture", "land", "slide"].sort());
  run(p, 2);
  assert.equal(p.animating, false);
  assert.equal(rig.dust.visible, false);
});

test("reduced motion: no leap, no dust, the goat just goes", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  p.reduced = true;
  p.reset(applyMove(newGame(), { kind: "place", to: pt(0, 1) }));
  const total = p.apply({ kind: "jump", from: pt(0, 0), over: pt(0, 1), to: pt(0, 2) });
  assert.ok(total < 0.3);
  let peak = 0;
  let puffed = false;
  for (let t = 0; t < 0.6; t += 1 / 60) {
    p.update(1 / 60);
    peak = Math.max(peak, posOf(rig.tigers, 0).y);
    puffed ||= rig.dust.visible;
  }
  assert.ok(peak < TOP + 0.02);
  assert.equal(puffed, false);
  assert.ok(scaleOf(rig.goats, 0) < 1e-3);
});

test("marks: green steps, red captures and a gold selection become instanced dots; none = hidden", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  p.reset(newGame());
  p.setMarks([{ point: pt(0, 1), kind: "step" }, { point: pt(0, 2), kind: "jump" }], pt(0, 0), null, null);
  assert.equal(rig.dots.count, 3);
  assert.equal(rig.dots.visible, true);
  const c = new THREE.Color();
  rig.dots.getColorAt(2, c);
  assert.ok(c.r > c.g, "the capture dot is red");
  p.setMarks([], null, null, null);
  assert.equal(rig.dots.visible, false);
  const many = Array.from({ length: 25 }, (_, i) => ({ point: i, kind: "place" as const }));
  p.setMarks(many, null, { kind: "place", to: 3 }, { kind: "place", to: 4 });
  assert.ok(rig.dots.count <= MAX_DOTS);
});

test("a saved mid-game position comes back with every goat in place", () => {
  const rig = makeRig();
  const p = new Pieces(rig);
  const s = fromString("T...T\n.G.G.\n..G..\n.G.G.\nT...T", "T", 10, 2);
  p.reset(s);
  assert.equal(rig.goats.count, 5);
  assert.equal(p.nextGoat, 5);
  p.apply({ kind: "place", to: pt(2, 0) });
  assert.equal(rig.goats.count, 6);
});
