import { test } from "node:test";
import assert from "node:assert/strict";
import { cooldownOk, distanceGain, panFor, voiceSlot } from "./spatial";
import { createModeStore, MODE_GAIN } from "./mode";
import { REGISTRY, SOUNDS } from "./registry";
import { BUILDERS, LOOPS } from "./synth";
import { _resetGate, armGate, getCtx, withEngine } from "./gate";

test("distanceGain is monotonic and clamped", () => {
  let prev = 2;
  for (let d = -5; d <= 40; d += 0.5) {
    const g = distanceGain(d, 3, 26);
    assert.ok(g >= 0 && g <= 1);
    assert.ok(g <= prev + 1e-12);
    prev = g;
  }
  assert.equal(distanceGain(0, 3, 26), 1);
  assert.equal(distanceGain(3, 3, 26), 1);
  assert.equal(distanceGain(26, 3, 26), 0);
  assert.equal(distanceGain(100, 3, 26), 0);
});

test("panFor: right is +1, left is -1, ahead is 0, follows yaw", () => {
  assert.ok(Math.abs(panFor(5, 0, 0) - 1) < 1e-9);
  assert.ok(Math.abs(panFor(-5, 0, 0) + 1) < 1e-9);
  assert.ok(Math.abs(panFor(0, -5, 0)) < 1e-9);
  assert.equal(panFor(0, 0, 1), 0);
  // turned 90deg to the left (yaw +90deg looks along -X): what was on the right is now behind, ahead (-X) is centre
  assert.ok(Math.abs(panFor(-5, 0, Math.PI / 2)) < 1e-9);
});

test("cooldownOk", () => {
  assert.equal(cooldownOk(undefined, 0, 80), true);
  assert.equal(cooldownOk(100, 150, 80), false);
  assert.equal(cooldownOk(100, 180, 80), true);
});

test("voice cap: free, evict lowest tier then oldest, drop when new is lower", () => {
  const vs = [
    { tier: 2, start: 1 },
    { tier: 1, start: 5 },
    { tier: 1, start: 3 },
    { tier: 3, start: 0 },
  ];
  assert.equal(voiceSlot(vs, 5, 0), "free");
  assert.equal(voiceSlot(vs, 4, 1), 2); // tier 1, oldest (start 3)
  assert.equal(voiceSlot(vs, 4, 3), 2);
  assert.equal(voiceSlot(vs, 4, 0), "drop"); // lower than the weakest voice
  assert.equal(voiceSlot([{ tier: 2, start: 9 }, { tier: 2, start: 4 }], 2, 2), 1); // equal tier: oldest goes
});

test("registry: unique ids, every one-shot has a builder, every loop has a loop builder, files have a synth fallback", () => {
  const ids = SOUNDS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SOUNDS) {
    assert.ok(s.gain > 0 && s.gain <= 0.5, `${s.id} gain`);
    if (s.kind === "synth") assert.equal(typeof BUILDERS[s.id], "function", `${s.id} builder`);
    else assert.equal(typeof LOOPS[s.id], "function", `${s.id} loop builder`);
    if (s.files) assert.equal(typeof BUILDERS[s.id], "function", `${s.id} fallback`);
  }
  for (const id of Object.keys(BUILDERS)) assert.ok(REGISTRY[id], `builder ${id} is registered`);
  for (const id of ["paper.flip", "paper.open", "book.open", "book.close", "ui.click", "coin", "ui.tick", "ui.pop", "bed.wind"]) assert.ok(REGISTRY[id], id);
});

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

test("mode cycles on > quiet > off > on and persists", () => {
  const st = memory();
  const a = createModeStore({ storage: () => st, reduced: () => false });
  assert.equal(a.get(), "on");
  assert.equal(a.cycle(), "quiet");
  assert.equal(st.m.get("sound"), "quiet");
  assert.equal(a.cycle(), "off");
  assert.equal(a.cycle(), "on");
  a.set("off");
  const b = createModeStore({ storage: () => st, reduced: () => false });
  assert.equal(b.get(), "off");
  assert.equal(MODE_GAIN.quiet, 0.35);
  let calls = 0;
  b.subscribe(() => calls++);
  b.cycle();
  assert.equal(calls, 1);
});

test("reduced motion with no saved choice defaults to quiet; a saved choice wins; broken storage still works", () => {
  assert.equal(createModeStore({ storage: () => memory(), reduced: () => true }).get(), "quiet");
  const st = memory();
  st.setItem("sound", "on");
  assert.equal(createModeStore({ storage: () => st, reduced: () => true }).get(), "on");
  st.setItem("sound", "junk");
  assert.equal(createModeStore({ storage: () => st, reduced: () => false }).get(), "on");
  const bad = createModeStore({
    storage: () => {
      throw new Error("blocked");
    },
    reduced: () => false,
  });
  assert.equal(bad.get(), "on");
  assert.equal(bad.cycle(), "quiet");
});

// ---- the gate, with a mocked window + AudioContext
type Listener = (e: unknown) => void;
function mockWindow() {
  const ls = new Map<string, Set<Listener>>();
  const log: string[] = [];
  class Ctx {
    state = "suspended";
    destination = {};
    constructor() {
      log.push("new");
    }
    resume() {
      log.push("resume");
      return Promise.resolve();
    }
    createBuffer() {
      return {};
    }
    createBufferSource() {
      return { connect() {}, start: () => log.push("silent-start") } as unknown;
    }
  }
  const win = {
    AudioContext: Ctx,
    location: { search: "" },
    addEventListener: (t: string, f: Listener) => (ls.get(t) ?? ls.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => ls.get(t)?.delete(f),
  };
  const fire = (t: string) => [...(ls.get(t) ?? [])].forEach((f) => f({}));
  return { win, fire, log, ls };
}

test("play() before unlock is a safe no-op and queues nothing", () => {
  _resetGate();
  let ran = 0;
  withEngine(() => ran++);
  assert.equal(ran, 0);
  assert.equal(getCtx(), null);
});

test("gate creates and resumes the context in the same tick as the gesture, then loads the engine", async () => {
  _resetGate();
  const m = mockWindow();
  (globalThis as unknown as { window: unknown }).window = m.win;
  let attached: unknown = null;
  let confirm: unknown = null;
  armGate(async () => ({ attach: (c: unknown, k: unknown) => ((attached = c), (confirm = k)) }) as never);
  assert.equal(getCtx(), null, "nothing is created before a gesture");
  m.fire("pointerdown");
  // synchronous: no await has happened yet
  assert.deepEqual(m.log, ["new", "resume", "silent-start"]);
  assert.ok(getCtx());
  assert.equal(m.ls.get("pointerdown")?.size, 0, "listeners are one-shot");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(attached, getCtx());
  assert.equal(confirm, true);
  delete (globalThis as unknown as { window?: unknown }).window;
  _resetGate();
});
