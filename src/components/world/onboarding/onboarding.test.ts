import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURES, STEPS, TUTORIAL_STEPS } from "./steps";
import { ONBOARD_KEY, RECRUITER_KEY, bubbleRect, deskRects, flagSet, holeRect, hudRects, placeCard, recruiterHintsDue, ringMode, shouldStart, visibleRows, writeFlag, type StartState, type StorageLike } from "./rules";
import { findOverlaps, phoneRects } from "../touchControls";

const ready: StartState = { loaded: true, hasCharacter: true, pickerOpen: false, cinema: null, cameraMode: "follow", baghOpen: false, dancing: false, shownThisSession: false };
const mem = (init: Record<string, string> = {}): StorageLike => {
  const m = { ...init };
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) };
};
const blocked: StorageLike = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};

describe("shouldStart", () => {
  it("starts on a first visit", () => assert.equal(shouldStart(ready, mem()), true));
  it("not once the flag is set", () => assert.equal(shouldStart(ready, mem({ [ONBOARD_KEY]: "1" })), false));
  it("blocked storage: shows once per session", () => {
    assert.equal(shouldStart(ready, blocked), true);
    assert.equal(shouldStart({ ...ready, shownThisSession: true }, blocked), false);
    assert.equal(writeFlag(blocked, ONBOARD_KEY), false);
  });
  const busy: [string, Partial<StartState>][] = [
    ["loading", { loaded: false }],
    ["no character", { hasCharacter: false }],
    ["picker", { pickerOpen: true }],
    ["cinema", { cinema: "p1" }],
    ["eagle", { cameraMode: "eagle" }],
    ["bagh-chal", { baghOpen: true }],
    ["dance", { dancing: true }],
  ];
  for (const [name, o] of busy) it(`waits while ${name}`, () => assert.equal(shouldStart({ ...ready, ...o }, mem()), false));
  it("writeFlag stores it", () => {
    const s = mem();
    assert.equal(writeFlag(s, ONBOARD_KEY), true);
    assert.equal(flagSet(s, ONBOARD_KEY), true);
  });
});

describe("steps", () => {
  it("heading + 4 numbered steps + the end card, each with desktop AND phone copy and a target list", () => {
    assert.equal(STEPS.length, 6);
    assert.equal(TUTORIAL_STEPS, 4);
    assert.equal(STEPS[0].id, "intro");
    assert.equal(STEPS[STEPS.length - 1].id, "ready");
    for (const s of STEPS) {
      assert.ok(s.desktop.length > 10 && s.phone.length > 10, s.id);
      assert.ok(Array.isArray(s.target.desktop) && Array.isArray(s.target.phone), s.id);
    }
  });
  it("walk and look need the whole canvas: no scrim; the button steps have a scrim and a target", () => {
    for (const id of ["walk", "look"]) assert.equal(STEPS.find((s) => s.id === id)?.scrim, undefined);
    for (const id of ["intro", "goto", "passport"]) {
      const s = STEPS.find((x) => x.id === id)!;
      assert.ok(s.scrim && s.target.desktop.length > 0 && s.target.phone.length > 0, id);
    }
  });
  it("the passport step states the real stamp count; the intro points at Help", () => {
    assert.match(STEPS.find((s) => s.id === "passport")!.desktop, /Collect 8 stamps/);
    assert.deepEqual(STEPS[0].target.desktop, ['[data-tour="help"]']);
  });
  it("reads fine with sound off (no listen) and never promises free stamps", () => assert.doesNotMatch(STEPS.map((s) => s.desktop + s.phone).join(" "), /listen|free stamp/i));
  it("flags are bumped to v2", () => {
    assert.equal(ONBOARD_KEY, "onboarded-v2");
    assert.equal(RECRUITER_KEY, "onboarded-recruiter-v2");
  });
});

describe("help rows", () => {
  it("every row has desktop + phone copy; rows with no target button still explain", () => {
    for (const f of FEATURES) assert.ok(f.desktop.length > 8 && f.phone.length > 8 && f.name && f.icon, f.id);
    assert.deepEqual(FEATURES.find((f) => f.id === "bagh")!.target, []);
  });
  it("hides rows whose target does not exist (notes when the guestbook is off)", () => {
    const ids = (has: (id: string) => boolean) => visibleRows(FEATURES, has).map((f) => f.id);
    assert.ok(!ids(() => false).includes("notes"));
    assert.ok(ids(() => true).includes("notes"));
    assert.ok(ids(() => false).includes("bagh"));
    assert.ok(ids(() => false).includes("dance"));
  });
});

describe("motion", () => {
  it("reduced motion = static ring", () => {
    assert.equal(ringMode(true), "static");
    assert.equal(ringMode(false), "pulse");
  });
});

describe("phone bubble", () => {
  const sizes: [number, number][] = [
    [390, 844],
    [360, 640],
    [412, 915],
    [844, 390],
    [740, 360],
  ];
  for (const [w, h] of sizes)
    it(`never covers the controls at ${w}x${h}`, () => {
      const r = bubbleRect(w, h);
      assert.ok(r.x >= 0 && r.x + r.w <= w && r.y + r.h <= h);
      const hits = findOverlaps([...phoneRects(w, h), r]).filter(([a, b]) => a === "onboarding" || b === "onboarding");
      assert.deepEqual(hits, []);
    });
});

describe("recruiter hints", () => {
  it("due until the flag is set; blocked storage still shows", () => {
    assert.equal(recruiterHintsDue(mem()), true);
    assert.equal(recruiterHintsDue(mem({ [RECRUITER_KEY]: "1" })), false);
    assert.equal(recruiterHintsDue(blocked), true);
  });
});

describe("placeCard (step42)", () => {
  const sizes: [number, number][] = [
    [1440, 900],
    [1280, 720],
    [390, 844],
    [360, 740],
    [844, 390],
    [768, 1024],
  ];
  const card = (vw: number) => ({ w: vw <= 480 ? vw - 24 : 380, h: 150 });
  for (const [vw, vh] of sizes) {
    const hud = hudRects(vw, vh);
    it(`free card clears every HUD rect and stays 12 px inside at ${vw}x${vh}`, () => {
      const c = card(vw);
      const p = placeCard(null, c, vw, vh, hud);
      const r = { id: "card", x: p.x, y: p.y, w: Math.min(c.w, vw - 24), h: c.h };
      assert.ok(r.x >= 12 && r.y >= 12 && r.x + r.w <= vw - 12 && r.y + r.h <= vh - 12);
      assert.deepEqual(findOverlaps([...hud, r]).filter(([a, b]) => a === "card" || b === "card"), []);
    });
    for (const t of hud.filter((h) => ["help-btn", "passport-btn", "actions", "menu-button", "minimap", "left-pills"].includes(h.id))) {
      it(`card for ${t.id} covers neither it nor another HUD piece at ${vw}x${vh}`, () => {
        const c = card(vw);
        const p = placeCard(t, c, vw, vh, hud.filter((h) => h.id !== t.id));
        const r = { id: "card", x: p.x, y: p.y, w: Math.min(c.w, vw - 24), h: c.h };
        assert.ok(r.x >= 12 && r.y >= 12 && r.x + r.w <= vw - 12 && r.y + r.h <= vh - 12, "inside the viewport");
        const hits = findOverlaps([...hud, r]).filter(([a, b]) => a === "card" || b === "card");
        assert.deepEqual(hits, []);
      });
    }
  }
  it("prefers below, then above, and picks a free side when blocked", () => {
    const t = { id: "t", x: 500, y: 300, w: 40, h: 40 };
    assert.equal(placeCard(t, { w: 200, h: 100 }, 1000, 800, []).side, "below");
    assert.equal(placeCard(t, { w: 200, h: 100 }, 1000, 800, [{ id: "b", x: 0, y: 345, w: 1000, h: 455 }]).side, "above");
  });
  it("the scrim hole is the target rect plus padding", () => {
    const h = holeRect({ id: "t", x: 100, y: 50, w: 44, h: 44 }, 8);
    assert.deepEqual([h.x, h.y, h.w, h.h], [92, 42, 60, 60]);
  });
  it("the desktop model has the Help button and no overlaps", () => assert.deepEqual(findOverlaps(deskRects(1440, 900)), []));
});
