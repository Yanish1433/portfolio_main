// step45: the pottery close-up pose, the shaping guide's rules and the Help row.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CAM_FOV, DEG, POTTERY_CLOSE, ZONE_PRESETS, potteryClosePose, projectNdc } from "../cameraRig";
import { WHEEL } from "./layout";
import { H_MAX, R_MAX, newClay } from "./clayProfile";
import { DEBOUNCE_MS, GUIDE_KEY, GUIDE_STEPS, clearGuideFlag, finishGuide, guideDue, nextGuideStep, shapeOf, stepDone } from "./guideRules";
import { FEATURES } from "../onboarding/steps";

/** Rim points of a cylinder h x r standing on the wheel head (a pot, not the box corners). */
const rim = (h: number, r: number): [number, number, number][] => {
  const out: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) for (const y of [0, h]) out.push([WHEEL.x + r * Math.cos((i * Math.PI) / 8), WHEEL.headY + y, WHEEL.z + r * Math.sin((i * Math.PI) / 8)]);
  return out;
};

const SIZES: [number, number, number][] = [
  [1440, 900, 0],
  [390, 844, 330],
  [844, 390, 150],
  [768, 1024, 200],
];
const phoneOf = (w: number, h: number) => w <= 700 || h <= 500;

test("the close-up fits the clay box at every viewport and sits above the HUD on phones", () => {
  for (const [w, h, hud] of SIZES) {
    const o = { fovDeg: CAM_FOV, aspect: w / h, vh: h, hudPx: hud, phone: phoneOf(w, h) };
    const pose = potteryClosePose({ x: WHEEL.x, z: WHEEL.z, baseY: WHEEL.headY }, o);
    assert.ok(pose.dist >= POTTERY_CLOSE.minDist, `${w}x${h} dist`);
    let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity;
    for (const p of rim(H_MAX, R_MAX)) {
      const n = projectNdc(pose, p, CAM_FOV, w / h);
      top = Math.min(top, (1 - n.y) / 2 * h); bottom = Math.max(bottom, (1 - n.y) / 2 * h);
      left = Math.min(left, (n.x + 1) / 2 * w); right = Math.max(right, (n.x + 1) / 2 * w);
    }
    assert.ok(left >= 0 && right <= w, `${w}x${h} fits across (${left | 0}..${right | 0})`);
    assert.ok(top >= 0, `${w}x${h} top ${top | 0}`);
    assert.ok(bottom <= h - (phoneOf(w, h) ? hud : 0) + 2, `${w}x${h} clears the HUD (${bottom | 0} vs ${h - hud})`);
  }
});

test("desktop: a fresh lump fills about half the viewport height, the biggest pot still fits", () => {
  const pose = potteryClosePose({ x: WHEEL.x, z: WHEEL.z, baseY: WHEEL.headY }, { aspect: 1440 / 900, vh: 900, phone: false });
  const frac = (h: number, r: number) => {
    const ys = rim(h, r).map((p) => projectNdc(pose, p, CAM_FOV, 1.6).y);
    return (Math.max(...ys) - Math.min(...ys)) / 2;
  };
  const fresh = frac(0.5, 0.25); // a fresh lump
  assert.ok(fresh > 0.35 && fresh < 0.6, `fresh ${fresh}`);
  assert.ok(frac(H_MAX, R_MAX) < 1);
});

test("the close-up looks at the wheel from the corner's south-east side, closer than any zone preset can be", () => {
  const pose = potteryClosePose({ x: WHEEL.x, z: WHEEL.z, baseY: WHEEL.headY }, {});
  assert.ok(pose.pos[0] > WHEEL.x && pose.pos[2] > WHEEL.z);
  assert.ok(pose.dist < ZONE_PRESETS.pottery.dist);
  assert.ok(Math.abs(POTTERY_CLOSE.yaw - ZONE_PRESETS.pottery.yaw) < 1e-9);
  assert.ok(POTTERY_CLOSE.pitch > 25 * DEG);
  assert.ok(POTTERY_CLOSE.secs > 0.7 && POTTERY_CLOSE.secs < 0.9);
});

test("guide order and ending", () => {
  assert.deepEqual(GUIDE_STEPS, ["wider", "narrower", "taller", "fire"]);
  assert.equal(nextGuideStep(0), 1);
  assert.equal(nextGuideStep(2), 3);
  assert.equal(nextGuideStep(3), null);
  assert.ok(DEBOUNCE_MS >= 300);
});

test("guide advance rules read the clay deltas", () => {
  const c = newClay();
  const base = shapeOf(c);
  const wide = { ...c, r: c.r.map((r) => r * 1.09) };
  const slim = { ...c, r: c.r.map((r) => r * 0.91) };
  assert.ok(stepDone("wider", base, shapeOf(wide)));
  assert.ok(!stepDone("wider", base, shapeOf(slim)));
  assert.ok(!stepDone("wider", base, shapeOf({ ...c, r: c.r.map((r) => r * 1.05) })), "under 8 % does not count");
  assert.ok(stepDone("narrower", base, shapeOf(slim)));
  assert.ok(!stepDone("narrower", base, shapeOf(wide)));
  assert.ok(stepDone("taller", base, shapeOf({ ...c, h: c.h + 0.05 })));
  assert.ok(!stepDone("taller", base, shapeOf({ ...c, h: c.h + 0.03 })));
  assert.ok(!stepDone("fire", base, shapeOf(wide)), "fire is read from the phase, never the shape");
});

test("the flag: shown once, skip writes it, blocked storage = once per session, Help clears it", () => {
  const m: Record<string, string> = {};
  const st = { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) };
  assert.ok(guideDue(st, false));
  finishGuide(st);
  assert.equal(m[GUIDE_KEY], "1");
  assert.ok(!guideDue(st, false));
  const blocked = {
    getItem: () => {
      throw new Error("no");
    },
    setItem: () => {
      throw new Error("no");
    },
  };
  assert.ok(guideDue(blocked, false));
  finishGuide(blocked); // must not throw
  assert.ok(!guideDue(blocked), "the session flag stops it");
  clearGuideFlag(); // no window in node: must not throw
  assert.ok(guideDue(blocked), "cleared");
});

test("the Help panel has a Make a pot row that clears the guide flag", () => {
  const f = FEATURES.find((x) => x.id === "pottery");
  assert.ok(f && f.name === "Make a pot" && f.icon === "🏺" && f.desktop.includes("Make a pot"));
  assert.equal(typeof f?.onShow, "function");
});

test("the guide's room: a top card pushes the clay down, a side card slides it right", () => {
  const clay = { x: WHEEL.x, z: WHEEL.z, baseY: WHEEL.headY };
  const base = { fovDeg: CAM_FOV, aspect: 390 / 844, vh: 844, hudPx: 220, phone: true };
  const centre = (pose: ReturnType<typeof potteryClosePose>, a: number) => projectNdc(pose, [WHEEL.x, WHEEL.headY + 0.4, WHEEL.z], CAM_FOV, a);
  const plain = potteryClosePose(clay, base);
  const top = potteryClosePose(clay, { ...base, topExtraPx: 150 });
  assert.ok(centre(top, 390 / 844).y < centre(plain, 390 / 844).y, "clay sits lower on screen when a card is above it");
  const land = { fovDeg: CAM_FOV, aspect: 844 / 390, vh: 390, hudPx: 130, phone: true };
  const side = potteryClosePose(clay, { ...land, shiftXFrac: 0.28 });
  assert.ok(centre(side, 844 / 390).x > centre(potteryClosePose(clay, land), 844 / 390).x + 0.2, "clay slides right");
});
