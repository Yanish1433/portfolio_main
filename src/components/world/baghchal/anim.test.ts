import assert from "node:assert/strict";
import { test } from "node:test";
import { DROP_SECS, LEAP_SECS, THINK_MAX_MS, THINK_MIN_MS, dropPos, fadeScale, leapPos, slidePos, thinkWait, timing, toppleAngle, TOPPLE_SECS, type V3 } from "./anim";

const A: V3 = [0, 0.22, 0];
const B: V3 = [1, 0.22, 0];

test("slide and leap start on the from point and end on the to point; the leap arcs over the middle", () => {
  assert.deepEqual(slidePos(A, B, 0), A);
  assert.deepEqual(slidePos(A, B, 1), B);
  assert.deepEqual(leapPos(A, B, 0), A);
  assert.deepEqual(leapPos(A, B, 1), B);
  assert.ok(leapPos(A, B, 0.5)[1] > A[1] + 0.3);
  assert.ok(slidePos(A, B, 0.5)[1] === A[1], "a slide stays on the board");
});

test("a dropped goat starts above its point, lands on it and only settles by a few mm", () => {
  assert.ok(dropPos(A, 0)[1] > A[1] + 0.4);
  assert.ok(Math.abs(dropPos(A, 1)[1] - A[1]) < 1e-9);
  for (let t = 0; t <= 1; t += 0.05) assert.ok(dropPos(A, t)[1] >= A[1] - 1e-9);
});

test("a captured goat tips over, then shrinks away", () => {
  assert.equal(toppleAngle(0), 0);
  assert.ok(toppleAngle(TOPPLE_SECS) > 1.3);
  assert.equal(fadeScale(0), 1);
  assert.equal(fadeScale(TOPPLE_SECS), 1);
  assert.ok(fadeScale(TOPPLE_SECS + 1) === 0);
});

test("reduced motion: no leap time, the capture is quick", () => {
  assert.ok(timing("jump", true).total < 0.3);
  assert.ok(timing("jump", false).total > LEAP_SECS);
  assert.ok(timing("place", false).move === DROP_SECS);
});

test("the computer's think delay lands in 400-800 ms and never waits when it already took long", () => {
  for (const r of [0, 0.5, 0.999]) {
    const w = thinkWait(0, () => r);
    assert.ok(w >= THINK_MIN_MS && w <= THINK_MAX_MS, String(w));
  }
  assert.equal(thinkWait(900, () => 0.5), 0);
  assert.ok(thinkWait(300, () => 0) === THINK_MIN_MS - 300);
});
