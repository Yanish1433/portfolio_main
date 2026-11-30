// step47: graphics-loss recovery rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dprRange } from "./touchControls";
import { HEALTHY_MS, LITE_KEY, LOSS_KEY, POS_KEY, clearLite, clearLossCount, glSettings, isTownLoss, lossAction, nearestWalkable, readLite, registerLoss, savePos, takePos, type Store } from "./recovery";
import { deskRects, hudRects, liteChipRect } from "./onboarding/rules";
import { findOverlaps } from "./touchControls";

const mem = (): Store & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const blockedStore: Store = {
  getItem: () => { throw new Error("blocked"); },
  setItem: () => { throw new Error("blocked"); },
  removeItem: () => { throw new Error("blocked"); },
};

test("loss count -> action: lite reload, lite reload, then the final note", () => {
  assert.deepEqual([1, 2, 3, 4].map(lossAction), ["reload-lite", "reload-lite", "final", "final"]);
  const s = mem();
  assert.deepEqual([1, 2, 3].map(() => registerLoss(s).action), ["reload-lite", "reload-lite", "final"]);
  assert.equal(s.m.get(LITE_KEY), "1");
  assert.equal(s.m.get(LOSS_KEY), "3");
});

test("a healthy minute clears the count but never the lite flag; Full quality clears both", () => {
  const s = mem();
  registerLoss(s);
  clearLossCount(s);
  assert.equal(s.m.has(LOSS_KEY), false);
  assert.equal(s.m.get(LITE_KEY), "1");
  assert.equal(HEALTHY_MS, 60000);
  clearLite(s);
  assert.equal(s.m.size, 0);
});

test("lite flag: session flag or ?perf=lite; blocked or missing storage = not lite, no crash", () => {
  const s = mem();
  assert.equal(readLite(s, ""), false);
  assert.equal(readLite(s, "?perf=lite"), true);
  assert.equal(readLite(s, "?perf=low"), false);
  s.setItem(LITE_KEY, "1");
  assert.equal(readLite(s, ""), true);
  assert.equal(readLite(blockedStore, ""), false);
  assert.equal(readLite(null, ""), false);
  assert.equal(readLite(blockedStore, "?perf=lite"), true);
});

test("blocked storage: final note straight away (no reload loop), nothing throws", () => {
  assert.equal(registerLoss(blockedStore).action, "final");
  assert.equal(registerLoss(null).action, "final");
  savePos(blockedStore, 1, 2);
  assert.equal(takePos(blockedStore), null);
  clearLite(blockedStore);
  clearLossCount(blockedStore);
});

test("position: saved once, read once, then gone; junk is ignored", () => {
  const s = mem();
  savePos(s, 3.456, -7.2);
  assert.deepEqual(takePos(s), [3.46, -7.2]);
  assert.equal(s.m.has(POS_KEY), false);
  assert.equal(takePos(s), null);
  s.setItem(POS_KEY, "nope");
  assert.equal(takePos(s), null);
  savePos(s, NaN, 1);
  assert.equal(s.m.has(POS_KEY), false);
});

test("a restored point is clamped to walkable ground", () => {
  const wall = (x: number) => x > 5;
  assert.deepEqual(nearestWalkable(1, 1, wall), [1, 1]);
  const p = nearestWalkable(6, 0, wall)!;
  assert.ok(p[0] <= 5 && Math.hypot(p[0] - 6, p[1]) < 2.5);
  assert.equal(nearestWalkable(0, 0, () => true), null);
});

test("leaving /town is not a crash", () => {
  assert.equal(isTownLoss(true, "/town"), true);
  assert.equal(isTownLoss(true, "/town/x"), true);
  assert.equal(isTownLoss(false, "/town"), false);
  assert.equal(isTownLoss(true, "/recruiter"), false);
});

test("glSettings: lite = dpr 1, no bloom, no shadows, no MSAA, default power, posters, lite props, no adaptive", () => {
  const l = glSettings(true, false, 2);
  assert.deepEqual(l, { dpr: { min: 1, max: 1 }, bloom: false, shadows: false, antialias: false, powerPreference: "default", liveVideo: false, propsLite: true, hiShadow: false, adaptive: false });
});

test("glSettings: a healthy desktop and a phone keep today's settings", () => {
  const d = glSettings(false, false, 2);
  assert.deepEqual([d.dpr, d.bloom, d.shadows, d.antialias, d.powerPreference, d.liveVideo, d.propsLite, d.hiShadow, d.adaptive], [dprRange(false, 2), true, true, false, "high-performance", true, false, true, true]);
  const p = glSettings(false, true, 3);
  assert.deepEqual([p.dpr, p.bloom, p.shadows, p.antialias, p.liveVideo, p.propsLite, p.hiShadow], [dprRange(true, 3), false, true, true, false, true, false]);
});

test("the ⚡ chip rect avoids the HUD on desktop and phones", () => {
  assert.deepEqual(findOverlaps([...deskRects(1440, 900), liteChipRect(false)]), []);
  const phone = hudRects(390, 844);
  assert.deepEqual(findOverlaps([...phone, liteChipRect(true)]).filter(([a, b]) => a === "lite-chip" || b === "lite-chip"), []);
});
