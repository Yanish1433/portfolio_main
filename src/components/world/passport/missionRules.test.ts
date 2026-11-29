// step41: the passport mission: when the card shows (running / done / returning / blocked / busy), the new-stamp shake trigger, the idle nudge, the tracker count.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MISSION_DONE_KEY, MISSION_KEY, type StorageLike } from "../onboarding/rules";
import { PLACE_IDS } from "./logic";
import { dots, idleShakeDue, isNewStamp, shouldShowComplete, shouldShowMission, TOTAL, type MissionState } from "./missionRules";

const free: MissionState = {
  loaded: true, hasCharacter: true, pickerOpen: false, cinema: null, cameraMode: "follow", baghOpen: false, dancing: false,
  shownThisSession: false, onboardingActive: false, panelOpen: false,
};
const mem = (init: Record<string, string> = {}): StorageLike => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const blocked: StorageLike = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

test("mission card: waits while the welcome is running, shows after it (first visit)", () => {
  assert.equal(shouldShowMission({ ...free, onboardingActive: true }, mem(), false), false);
  assert.equal(shouldShowMission(free, mem(), false), true); // the welcome ended (or was skipped)
});

test("mission card: a returning visitor (welcome flag set, no tour) gets it after load", () => {
  assert.equal(shouldShowMission(free, mem({ "onboarded-v1": "1" }), false), true);
  assert.equal(shouldShowMission({ ...free, loaded: false }, mem({ "onboarded-v1": "1" }), false), false);
});

test("mission card: once per device (flag), once per session when storage is blocked", () => {
  assert.equal(shouldShowMission(free, mem({ [MISSION_KEY]: "1" }), false), false);
  assert.equal(shouldShowMission(free, blocked, false), true);
  assert.equal(shouldShowMission(free, blocked, true), false);
});

test("mission card: never in the picker, cinema, Bagh-Chal, the dance, eagle view or over a panel", () => {
  for (const busy of [{ pickerOpen: true }, { cinema: { id: "x" } }, { baghOpen: true }, { dancing: true }, { cameraMode: "eagle" }, { hasCharacter: false }, { panelOpen: true }])
    assert.equal(shouldShowMission({ ...free, ...busy }, mem(), false), false, JSON.stringify(busy));
});

test("shake trigger: only a NEW stamp (last.n grew), never the count at load", () => {
  assert.equal(isNewStamp(0, 0), false); // load() sets stamps but not `last`
  assert.equal(isNewStamp(0, 1), true);
  assert.equal(isNewStamp(3, 4), true);
  assert.equal(isNewStamp(4, 4), false);
});

test("idle nudge: only at 0 stamps and only when nothing else is open", () => {
  assert.equal(idleShakeDue(0, free, false), true);
  assert.equal(idleShakeDue(1, free, false), false);
  assert.equal(idleShakeDue(0, free, true), false); // a mission card is open
  assert.equal(idleShakeDue(0, { ...free, panelOpen: true }, false), false); // passport / info / tour open
  assert.equal(idleShakeDue(0, { ...free, onboardingActive: true }, false), false);
  assert.equal(idleShakeDue(0, { ...free, cinema: {} }, false), false);
});

test("tracker count: dots follow the passport count (8 places)", () => {
  assert.equal(TOTAL, 8);
  assert.equal(TOTAL, PLACE_IDS.length);
  assert.equal(dots(0), "○○○○○○○○");
  assert.equal(dots(2), "●●○○○○○○");
  assert.equal(dots(8), "●●●●●●●●");
  assert.equal(dots(11), "●●●●●●●●"); // never more than 8
});

test("mission complete: shows once, only with all 8 stamps", () => {
  const some = Object.fromEntries(PLACE_IDS.slice(0, 7).map((id) => [id, "2026-01-01"]));
  const all = Object.fromEntries(PLACE_IDS.map((id) => [id, "2026-01-01"]));
  assert.equal(shouldShowComplete(some, mem(), false), false);
  assert.equal(shouldShowComplete(all, mem(), false), true);
  assert.equal(shouldShowComplete(all, mem({ [MISSION_DONE_KEY]: "1" }), false), false);
  assert.equal(shouldShowComplete(all, blocked, true), false);
});
