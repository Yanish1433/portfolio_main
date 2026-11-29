import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STEPS } from "./steps";
import { ONBOARD_KEY, RECRUITER_KEY, bubbleRect, flagSet, recruiterHintsDue, ringMode, shouldStart, writeFlag, type StartState, type StorageLike } from "./rules";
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
  it("has 6 steps, each with desktop AND phone copy and ring lists", () => {
    assert.equal(STEPS.length, 6);
    for (const s of STEPS) {
      assert.ok(s.desktop.length > 10 && s.phone.length > 10, s.id);
      assert.ok(Array.isArray(s.ring.desktop) && Array.isArray(s.ring.phone), s.id);
    }
  });
  it("reads fine with sound off (no 'listen')", () => assert.doesNotMatch(STEPS.map((s) => s.desktop + s.phone).join(" "), /listen/i));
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
