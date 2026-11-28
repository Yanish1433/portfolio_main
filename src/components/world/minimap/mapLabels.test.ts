import { test } from "node:test";
import assert from "node:assert/strict";
import { boundsFor, CHIP_BG, chipSize, contrast, LABEL_INK, placeLabels, shortLabel } from "./mapLabels";
import { ZONE_TARGETS } from "./mapData";

const anchors = ZONE_TARGETS.map((t) => ({ id: t.id, x: t.x, y: t.y, text: shortLabel(t.name) }));

for (const [size, font, spill] of [[180, 12, 40], [120, 12, 100], [420, 14, 0]] as const) {
  test(`labels at ${size}px do not overlap and stay in bounds`, () => {
    const b = boundsFor(size, spill);
    const out = placeLabels(anchors, size, font, b);
    assert.equal(out.length, anchors.length);
    for (const o of out) {
      assert.ok(o.x >= b.x && o.y >= b.y && o.x + o.w <= b.x + b.w && o.y + o.h <= b.y + b.h, `${o.id} out of bounds`);
    }
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const c = out[j];
        const hit = a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h;
        assert.ok(!hit, `${a.id} overlaps ${c.id}`);
      }
  });
}

test("label text is at least 4.5:1 against the chip paper", () => {
  assert.ok(contrast(LABEL_INK, CHIP_BG) >= 4.5);
  assert.ok(contrast("#fbe9b7", "#3e2416") >= 4.5); // caption / button
});

test("short labels drop the bracket and chips grow with the text", () => {
  assert.equal(shortLabel("About (Ghar)"), "About");
  assert.ok(chipSize("Education", 12).w > chipSize("Skills", 12).w);
});

import { labelVisible } from "./mapLabels";
test("labelVisible: big always, mini only near / hover / focus", () => {
  assert.equal(labelVisible({ big: true, near: false, hover: false }), true);
  assert.equal(labelVisible({ big: false, near: false, hover: false }), false);
  assert.equal(labelVisible({ big: false, near: true, hover: false }), true);
  assert.equal(labelVisible({ big: false, near: false, hover: true }), true);
  assert.equal(labelVisible({ big: false, near: false, hover: false, focus: true }), true);
});

import { COIN_R, distToBox, placeNames } from "./mapLabels";
for (const size of [300, 360, 420]) {
  test(`big map at ${size}px: one coin per zone, every name within 28px of ITS coin, no name overlaps a coin or another name`, () => {
    const out = placeNames(anchors, size, 16, boundsFor(size, 0));
    assert.equal(out.length, ZONE_TARGETS.length);
    assert.equal(new Set(out.map((o) => o.id)).size, ZONE_TARGETS.length);
    for (const o of out) {
      const t = ZONE_TARGETS.find((z) => z.id === o.id)!;
      const cx = (t.x / 200) * size;
      const cy = (t.y / 200) * size;
      assert.ok(distToBox(cx, cy, o) <= 28, `${o.id} is ${distToBox(cx, cy, o).toFixed(1)}px from its coin`);
      for (const z of ZONE_TARGETS) {
        const zx = (z.x / 200) * size;
        const zy = (z.y / 200) * size;
        assert.ok(distToBox(zx, zy, o) >= COIN_R - 1, `${o.id} covers coin ${z.id}`);
      }
    }
  });
}

import { GLYPH } from "./glyphs";
test("every zone has its own coin icon", () => {
  const paths = ZONE_TARGETS.map((t) => GLYPH[t.id]);
  assert.ok(paths.every(Boolean));
  assert.equal(new Set(paths).size, ZONE_TARGETS.length);
});
