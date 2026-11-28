import { test } from "node:test";
import assert from "node:assert/strict";
import { springStep, type Spring } from "./hairSway";

function run(dt: number, seconds: number, target = 0): Spring {
  const s: Spring = { x: 1, v: 0 };
  for (let t = 0; t < seconds; t += dt) springStep(s, target, dt);
  return s;
}

test("spring decays to rest at 30 and 144 fps", () => {
  for (const dt of [1 / 30, 1 / 144]) {
    const s = run(dt, 6);
    assert.ok(Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.05, `dt ${dt}: ${s.x} ${s.v}`);
  }
});

test("spring never blows up, even on a long frame", () => {
  const s: Spring = { x: 1, v: 0 };
  for (let i = 0; i < 400; i++) springStep(s, 0, 0.25);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x) < 1.5);
});

test("spring is a no-op (no NaN) at dt = 0 or a bad dt", () => {
  const s: Spring = { x: 0.4, v: 2 };
  springStep(s, 1, 0);
  springStep(s, 1, NaN);
  springStep(s, 1, -1);
  assert.deepEqual(s, { x: 0.4, v: 2 });
});

test("spring follows a held target", () => {
  assert.ok(Math.abs(run(1 / 60, 8, 0.3).x - 0.3) < 0.01);
});
