import test from "node:test";
import assert from "node:assert/strict";
import { forceVisible, newPrograms } from "./compileLog";

test("newPrograms returns only unseen keys, in order", () => {
  assert.deepEqual(newPrograms(new Set(["a", "b"]), ["b", "c", "a", "d"]), ["c", "d"]);
  assert.deepEqual(newPrograms(new Set(), []), []);
});

test("forceVisible shows during fn and restores after, even on throw", () => {
  const o = { visible: false, frustumCulled: true, traverse(f: (x: unknown) => void) { f(o); } };
  const m = { visible: false };
  let seen: boolean[] = [];
  forceVisible([o as never], [m], () => {
    seen = [o.visible, m.visible, o.frustumCulled];
  });
  assert.deepEqual(seen, [true, true, false]);
  assert.deepEqual([o.visible, m.visible, o.frustumCulled], [false, false, true]);
  assert.throws(() =>
    forceVisible([o as never], [m], () => {
      throw new Error("x");
    }),
  );
  assert.equal(o.visible, false);
});
