// step46: one touch-only rule for WORDS, no key/mouse words in any touch copy, and the hint slot never meets a button or the minimap.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTouchOnly } from "@/lib/device/touch";
import { FEATURES, STEPS, featureName } from "./onboarding/steps";
import { GUIDE_COPY } from "./pottery/guideRules";
import { TIPS, TIPS_TOUCH, tipAt } from "./loading/progress";
import { zones as ZONES, zonePrompt } from "./zones";
import { hintRightPad, hintTop, HINT_TOP_FALLBACK } from "./hintSlot";
import { genericHintsAllowed } from "./hintStore";
import { potterySideCard } from "./pottery/sideCard";

const KEYWORDS = /click|\besc\b|wasd|shift|\bpress enter\b|or enter\b|scroll to zoom|mouse|\([A-Z]\)|\bpress [A-Z]\b|\bkeys?\b|arrows?\b/i;

describe("touch-only rule", () => {
  it("needs no hover and a coarse pointer", () => {
    assert.equal(isTouchOnly(false, true), true);
    assert.equal(isTouchOnly(true, true), false); // a touch laptop with a trackpad keeps laptop words
    assert.equal(isTouchOnly(true, false), false);
    assert.equal(isTouchOnly(false, false), false);
  });
});

describe("touch copy has no keyboard or mouse words", () => {
  it("tutorial steps", () => {
    for (const s of STEPS) assert.ok(!KEYWORDS.test(s.phone) && !KEYWORDS.test(s.title), `${s.id}: ${s.phone}`);
  });
  it("Help rows", () => {
    for (const f of FEATURES) {
      assert.ok(!KEYWORDS.test(f.phone), `${f.id}: ${f.phone}`);
      assert.ok(!KEYWORDS.test(featureName(f, true)), `${f.id}: ${featureName(f, true)}`);
    }
    assert.equal(featureName(FEATURES[0], false), "Dance with Lakhey (G)"); // desktop unchanged
  });
  it("pottery guide", () => {
    for (const [k, c] of Object.entries(GUIDE_COPY)) assert.ok(!KEYWORDS.test(c.phone), `${k}: ${c.phone}`);
  });
  it("loading tips", () => {
    assert.equal(TIPS.length, TIPS_TOUCH.length);
    for (const t of TIPS_TOUCH) assert.ok(!KEYWORDS.test(t), t);
    assert.ok(!KEYWORDS.test(TIPS[0]), "the server-rendered first tip works on every device");
    assert.equal(tipAt(1, true), TIPS_TOUCH[1]);
  });
  it("zone prompts", () => {
    for (const z of ZONES) {
      const p = zonePrompt(z.prompt, true);
      assert.ok(!KEYWORDS.test(p), p);
      assert.equal(zonePrompt(z.prompt, false), z.prompt);
    }
  });
});

describe("hint slot layout", () => {
  const sizes: [number, number][] = [[1080, 720], [1280, 720], [1440, 900], [768, 1024], [390, 844], [844, 390]];
  // the top-row buttons end at 56 on desktop (pills) or 60 (the ⋯ button); the minimap is 120 (<=640) or 180 wide on the right
  const rowBottom = (vw: number) => (vw <= 1100 ? 60 : 56);
  it("sits below the buttons", () => {
    for (const [vw] of sizes) assert.ok(hintTop([rowBottom(vw)]) > rowBottom(vw), String(vw));
    assert.equal(hintTop([]), HINT_TOP_FALLBACK);
    assert.equal(hintTop([40, 56, 12]), 64);
  });
  it("keeps clear of the minimap", () => {
    for (const [vw] of sizes) {
      const pad = hintRightPad(vw);
      const avail = vw - 16 - pad;
      const width = Math.min(544, avail);
      const right = 16 + (avail - width) / 2 + width;
      const minimapLeft = vw - 16 - (vw <= 640 ? 120 : 180);
      assert.ok(right <= minimapLeft - 8, `${vw}: hint ends ${right}, minimap starts ${minimapLeft}`);
      assert.ok(width >= 200, `${vw}: width ${width}`);
    }
  });
});

describe("hint slot below every top-centre bar", () => {
  it("the skill chips row (bottom ~120) pushes the slot under it", () => {
    assert.ok(hintTop([56, 118]) > 118);
    assert.equal(hintTop([56, 118]), 126);
    assert.ok(hintTop([60, 158]) > 158); // phone: chips at top-32
  });
  it("a zone hint silences the generic hints (max 2 pills)", () => {
    assert.equal(genericHintsAllowed(0), true);
    assert.equal(genericHintsAllowed(1), false);
  });
});

describe("pottery card side", () => {
  it("is on Lakhey's side for landscape screens that are not short phones", () => {
    assert.equal(potterySideCard(1440, 900), true);
    assert.equal(potterySideCard(1024, 768), true);
    assert.equal(potterySideCard(390, 844), false);
    assert.equal(potterySideCard(768, 1024), false);
    assert.equal(potterySideCard(844, 390), false);
  });
});
