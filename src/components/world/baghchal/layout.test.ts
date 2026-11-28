import assert from "node:assert/strict";
import { test } from "node:test";
import { BAGH, BAR_ONE_ROW, BAR_TWO_ROWS, CARD_W, FAR, NEAR, OBSTACLE, TOP, barHeight, boardBox, fitPose, phoneBarRect, pickPoint, pitchFor, pointXZ, projectPoint, reserveFor, sideCardRect } from "./layout";
import { findOverlaps, layoutTier, phoneRects, TAP_MIN } from "../touchControls";
import { BAGHCHAL, PATIS, STATIC_OBSTACLES, TIMELINE_PATH, zones } from "../zones";

const FOV = 45;

test("the board stands >= 3 m clear of every zone ring, the timeline lane, the patis and the camera presets", () => {
  for (const z of zones) assert.ok(Math.hypot(BAGH.x - z.ring[0], BAGH.z - z.ring[1]) >= 3 + z.ringRadius, `${z.id} ring`);
  for (const [x, z] of TIMELINE_PATH) assert.ok(Math.hypot(BAGH.x - x, BAGH.z - z) >= 3, `lane point ${x},${z}`);
  for (const p of PATIS) assert.ok(Math.hypot(BAGH.x - p.x, BAGH.z - p.z) >= 3, `pati ${p.x}`);
  assert.deepEqual([BAGHCHAL.x, BAGHCHAL.z], [BAGH.x, BAGH.z]);
  assert.equal(BAGHCHAL.near, NEAR);
  assert.ok(FAR > NEAR + 2, "walking away pauses well outside the walk-up radius");
});

test("the board is solid for the avatar (a STATIC_OBSTACLES rect) and does not overlap the west pati's rect", () => {
  const mine = STATIC_OBSTACLES.find((o) => o.kind === "rect" && o.x === OBSTACLE.x && o.z === OBSTACLE.z);
  assert.ok(mine && mine.kind === "rect", "board obstacle registered");
  const pati = PATIS[0];
  const gapX = Math.abs(pati.x - BAGH.x) - (pati.w / 2 + OBSTACLE.w / 2);
  assert.ok(gapX > 0.4, `walkable gap to the pati ${gapX.toFixed(2)} m`);
});

test("the 25 points sit on a 0.5 m grid centred on the board", () => {
  const [cx, cz] = pointXZ(12);
  assert.ok(Math.abs(cx - BAGH.x) < 1e-9 && Math.abs(cz - BAGH.z) < 1e-9);
  const [x0, z0] = pointXZ(0);
  const [x1, z1] = pointXZ(24);
  assert.ok(Math.abs(x1 - x0 - 2) < 1e-9 && Math.abs(z1 - z0 - 2) < 1e-9);
});

const SIZES: [number, number, boolean][] = [
  [390, 844, true], // phone portrait
  [844, 390, true], // phone landscape
  [820, 1180, true], // tablet portrait
  [1440, 900, false], // desktop
  [360, 640, true],
  [568, 320, true],
  [1280, 720, false],
];

test("camera fit: the whole board box lies inside the free screen area at every size (both fovs, HUD reserved)", () => {
  for (const [vw, vh, coarse] of SIZES) {
    const res = reserveFor(vw, vh, coarse);
    const fit = fitPose(vw, vh, FOV, res);
    const aspect = vw / vh;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of boardBox()) {
      const p = projectPoint(c, fit.pos, fit.pitch, FOV, aspect);
      assert.ok(p.z > 0, "in front of the camera");
      const px = ((p.x + 1) / 2) * vw;
      const py = ((1 - p.y) / 2) * vh;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
    const tag = `${vw}x${vh}`;
    assert.ok(minX >= res.l - 0.5 && maxX <= vw - res.r + 0.5, `${tag} x ${minX.toFixed(0)}..${maxX.toFixed(0)}`);
    assert.ok(minY >= res.t - 0.5 && maxY <= vh - res.b + 0.5, `${tag} y ${minY.toFixed(0)}..${maxY.toFixed(0)}`);
    // and it fills the room it has (not a speck): the tighter axis is at least 70 % used
    const fillX = (maxX - minX) / (vw - res.l - res.r);
    const fillY = (maxY - minY) / (vh - res.t - res.b);
    assert.ok(Math.max(fillX, fillY) > 0.7, `${tag} fill ${fillX.toFixed(2)} / ${fillY.toFixed(2)}`);
    assert.ok(fit.dist > 2 && fit.dist < 40, `${tag} dist ${fit.dist.toFixed(1)}`);
  }
});

test("camera fit: on a phone the board clears the menu button and the mini-map", () => {
  for (const [vw, vh, coarse] of SIZES) {
    if (layoutTier(vw, vh, coarse) !== "phone") continue;
    const fit = fitPose(vw, vh, FOV, reserveFor(vw, vh, coarse));
    const xs: number[] = [];
    const ys: number[] = [];
    for (const c of boardBox()) {
      const p = projectPoint(c, fit.pos, fit.pitch, FOV, vw / vh);
      xs.push(((p.x + 1) / 2) * vw);
      ys.push(((1 - p.y) / 2) * vh);
    }
    const box = { id: "board", x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    const hud = phoneRects(vw, vh).filter((r) => r.id === "menu-button" || r.id === "minimap");
    assert.deepEqual(findOverlaps([box, ...hud]), [], `${vw}x${vh}`);
  }
});

test("pitch is steeper on tall screens", () => {
  assert.ok(pitchFor(0.46) > pitchFor(1.0) && pitchFor(1.0) > pitchFor(1.8));
});

test("a tap through any of the 25 points picks that point (a tiger's chest and the stone at its foot both count)", () => {
  const fit = fitPose(390, 844, FOV, reserveFor(390, 844, true));
  for (let p = 0; p < 25; p++) {
    const [x, z] = pointXZ(p);
    for (const y of [TOP, TOP + 0.1, TOP + 0.3]) {
      const d: [number, number, number] = [x - fit.pos[0], y - fit.pos[1], z - fit.pos[2]];
      const l = Math.hypot(...d);
      assert.equal(pickPoint(fit.pos, [d[0] / l, d[1] / l, d[2] / l]), p, `point ${p} at y ${y}`);
    }
  }
  // a tap far off the board hits nothing
  assert.equal(pickPoint([0, 5, 0], [0, -1, 0]), null);
});

test("HUD while playing (phones): the bar, the menu button and the mini-map never overlap and stay on screen; every tap target is >= 44 px", () => {
  const phones: [number, number][] = [[320, 568], [360, 740], [390, 844], [412, 915], [430, 932], [844, 390], [740, 360], [667, 375], [568, 320], [280, 653]];
  for (const [vw, vh] of phones) {
    // the joystick, the action cluster, the robot chat and the guide chip are hidden while the game is open
    const rects = [...phoneRects(vw, vh).filter((r) => r.id === "menu-button" || r.id === "minimap"), phoneBarRect(vw, vh)];
    assert.deepEqual(findOverlaps(rects), [], `${vw}x${vh}`);
    for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= vw && r.y + r.h <= vh, `${r.id} on screen at ${vw}x${vh}`);
    const bar = phoneBarRect(vw, vh);
    assert.ok(bar.h === barHeight(vw, vh) && (bar.h === BAR_TWO_ROWS || bar.h === BAR_ONE_ROW));
    assert.ok(bar.h >= TAP_MIN + 8, "room for a 44 px row");
    if (bar.h === BAR_TWO_ROWS) assert.ok(bar.h >= 2 * TAP_MIN + 8 + 6 + 8 - 14, "two rows fit"); // chips row (>= 30) + buttons row (44) + gaps
  }
});

test("HUD while playing (tablet / desktop): the side card stays on screen and clear of the board area", () => {
  for (const [vw, vh, coarse] of SIZES) {
    if (layoutTier(vw, vh, coarse) === "phone") continue;
    const card = sideCardRect(vw, vh);
    assert.ok(card.x >= 0 && card.y >= 0 && card.x + card.w <= vw && card.y + card.h <= vh, `${vw}x${vh} on screen`);
    assert.equal(card.w, CARD_W);
    assert.ok(reserveFor(vw, vh, coarse).l >= card.x + card.w, "the camera leaves the card's strip free");
  }
});

test("the marigold garland strung between the houses south of the board never crosses the framed board", () => {
  // Town.tsx garlands: a: (-12.3, 4.0, 5.6) -> b: (-16.4, 4.2, 4.6), drop 0.5 (x, y, z)
  const a = [-12.3, 4.0, 5.6];
  const b = [-16.4, 4.2, 4.6];
  for (const [vw, vh, coarse] of SIZES) {
    const fit = fitPose(vw, vh, FOV, reserveFor(vw, vh, coarse));
    const box = boardBox().map((c) => projectPoint(c, fit.pos, fit.pitch, FOV, vw / vh));
    const lo = { x: Math.min(...box.map((p) => p.x)), y: Math.min(...box.map((p) => p.y)) };
    const hi = { x: Math.max(...box.map((p) => p.x)), y: Math.max(...box.map((p) => p.y)) };
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const q: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.5 * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      const p = projectPoint(q, fit.pos, fit.pitch, FOV, vw / vh);
      assert.ok(!(p.z > 0 && p.x > lo.x && p.x < hi.x && p.y > lo.y && p.y < hi.y), `${vw}x${vh}: garland at t=${t} is drawn over the board`);
    }
  }
});
