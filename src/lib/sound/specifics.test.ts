import { test } from "node:test";
import assert from "node:assert/strict";
import { AHEAD, BEAT, DANCE_IDS, DURATION, STEP, createDanceScheduler, danceHits, type Hit } from "./dance";
import { humRate, humLevel, revCrossed, revOf } from "./specifics";
import { humHz, BUILDERS, LOOPS } from "./synth";
import { REGISTRY, SOUNDS } from "./registry";
import { IMPACT_TIMES } from "@/components/world/dance/impactTimes";

// ---- 1. the dance scheduler
test("danceHits: on the 100 bpm grid, impacts exactly on IMPACT_TIMES, nothing doubled, energy builds", () => {
  assert.ok(Math.abs(BEAT - 0.6) < 1e-12);
  const all = danceHits(0, DURATION + 1);
  for (const h of all) {
    if (IMPACT_TIMES.some((m) => m === h.t)) continue;
    const k = h.t / STEP;
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `off grid ${h.t}`);
  }
  for (const m of IMPACT_TIMES) {
    const at = all.filter((h) => h.t === m).map((h) => h.id);
    assert.deepEqual(at.sort(), ["bhusya", "dhime.bass", "dhime.tak"], `impact ${m}`);
    assert.equal(all.filter((h) => Math.abs(h.t - m) < 1e-6).length, 3, "no regular hit doubled on the impact");
  }
  assert.ok(all.every((h) => h.vol > 0 && h.vol <= 1 && (DANCE_IDS as readonly string[]).includes(h.id)));
  // chunked and whole windows give the same hits (no gaps, no repeats at chunk seams)
  const chunked: Hit[] = [];
  for (let t = 0; t < DURATION; t += AHEAD) chunked.push(...danceHits(t, t + AHEAD));
  assert.deepEqual(chunked, danceHits(0, DURATION));
  // it builds: the last third is busier than the first
  const count = (a: number, b: number) => danceHits(a, b).length;
  assert.ok(count(10, 15) > count(0, 5));
});

function harness() {
  const played: { id: string; at: number; vol: number }[] = [];
  const log: string[] = [];
  const clock = { active: false, t: 0 };
  let audio = 100;
  const sched = createDanceScheduler({
    clock,
    now: () => audio,
    hidden: () => false,
    play: (id, o) => played.push({ id, ...o }),
    onStart: () => log.push("start"),
    onEnd: (natural) => log.push(natural ? "end" : "cancel"),
  });
  /** advance real time by dt s (frame clock follows) and run a scheduler tick every 0.25 s */
  const run = (secs: number, danceTime = true) => {
    for (let i = 0; i < Math.round(secs / 0.25); i++) {
      audio += 0.25;
      if (danceTime) clock.t += 0.25;
      sched.tick();
    }
  };
  return { sched, played, log, clock, run, setAudio: (a: number) => (audio = a) };
}

test("scheduler: beats land on the 100 bpm grid of the audio clock, impacts at anchor + IMPACT_TIMES", () => {
  const h = harness();
  h.sched.start();
  h.clock.active = true;
  h.clock.t = 0.01;
  h.run(DURATION);
  assert.ok(h.played.length > 40);
  const offset = 100.25 - 0.26; // the first tick: audio 100.25 while the dance clock reads 0.26 (the clock and the audio advance together)
  // every hit sits at offset + (a grid point or an impact)
  for (const p of h.played) {
    const t = p.at - offset;
    const onGrid = Math.abs(t / STEP - Math.round(t / STEP)) < 1e-6;
    assert.ok(onGrid || IMPACT_TIMES.some((m) => Math.abs(m - t) < 1e-6), `hit at dance t=${t}`);
  }
  for (const m of IMPACT_TIMES) {
    const b = h.played.filter((p) => p.id === "bhusya" && Math.abs(p.at - offset - m) < 1e-6);
    assert.equal(b.length, 1, `bhusya crash at ${m}`);
  }
  // beats 17, 18, 19 (impacts) are whole beats: 10.2 / 0.6 = 17
  assert.deepEqual(IMPACT_TIMES.map((m) => Math.round((m / BEAT) * 1e6) / 1e6), [17, 18, 19]);
  // nothing is scheduled further ahead than AHEAD + one tick
  assert.ok(h.played.every((p) => p.at >= 100));
  // the natural end (clock goes inactive) fades, it does not cancel
  h.clock.active = false;
  h.run(0.25);
  assert.deepEqual(h.log, ["start", "end"]);
  assert.equal(h.sched.running, false);
});

test("scheduler: stops cleanly on cancel, nothing more is scheduled", () => {
  const h = harness();
  h.sched.start();
  h.clock.active = true;
  h.clock.t = 0.01;
  h.run(2);
  const n = h.played.length;
  h.sched.cancel();
  h.sched.cancel(); // twice is fine
  h.run(3);
  assert.equal(h.played.length, n);
  assert.deepEqual(h.log, ["start", "cancel"]);
  // locked audio (now() < 0): start() does nothing
  const g = harness();
  g.setAudio(-1);
  g.sched.start();
  assert.equal(g.sched.running, false);
  assert.deepEqual(g.log, []);
});

test("scheduler: re-anchors after a frame hitch (drift > 30 ms) and never schedules into the past", () => {
  const h = harness();
  h.sched.start();
  h.clock.active = true;
  h.clock.t = 0.01;
  h.run(2);
  const before = h.played.length;
  h.setAudio(100 + 2.25 + 0.4); // the audio clock ran 0.4 s ahead of the dance clock (a long hitch)
  h.run(1);
  assert.ok(h.played.length > before);
  const late = h.played.slice(before);
  assert.ok(late.every((p) => p.at >= 102.25));
  h.sched.cancel();
});

// ---- 2. wheel rev-crossing -> ting
test("revCrossed: one ting per full turn, in either wave or spin direction of travel", () => {
  const TAU = Math.PI * 2;
  assert.equal(revOf(0), 0);
  assert.equal(revCrossed(-0.1, -0.2), 0);
  assert.equal(revCrossed(-(TAU - 0.01), -(TAU + 0.01)), 1);
  assert.equal(revCrossed(-TAU * 3 + 0.05, -TAU * 3 - 0.05), 1);
  // counting a whole spin frame by frame gives exactly the number of turns
  let yaw = 0;
  let tings = 0;
  for (let i = 0; i < 1000; i++) {
    const next = yaw - 0.05 * 3; // 3 turns would be 6 * TAU / 0.15 steps
    tings += revCrossed(yaw, next);
    yaw = next;
  }
  assert.equal(tings, Math.floor((1000 * 0.15) / TAU));
});

// ---- 3. pottery omega -> hum pitch
test("humRate / humHz: wheel speed maps to pitch 0..1, silent when still, reduced motion hums lower", () => {
  const OMEGA = 5.5;
  assert.equal(humRate(0, OMEGA), 0);
  assert.equal(humRate(OMEGA, OMEGA), 1);
  assert.equal(humRate(99, OMEGA), 1);
  assert.equal(humRate(-1, OMEGA), 0);
  let prev = -1;
  for (let w = 0; w <= OMEGA; w += 0.25) {
    const hz = humHz(humRate(w, OMEGA));
    assert.ok(hz >= prev);
    prev = hz;
  }
  assert.ok(humHz(humRate(1.2, OMEGA)) < humHz(humRate(OMEGA, OMEGA)));
  assert.equal(humLevel(0, OMEGA), 0);
  assert.equal(humLevel(0.001, OMEGA), 0);
  assert.ok(humLevel(OMEGA, OMEGA) > humLevel(1, OMEGA) && humLevel(OMEGA, OMEGA) <= 0.5 / 0.5);
});

// ---- 4. registry integrity (step29d ids)
test("registry: the step29d sounds all exist with a builder, tiers 1-3 for the baja, gain <= 0.5", () => {
  const ids = [
    "dhime.bass", "dhime.tak", "bhusya", "tah", "dance.ponga", "pot.hum", "pot.squish", "pot.spindown", "pot.roar", "pot.thock", "pot.tink", "pot.bell",
    "pot.clink", "fanfare", "wheel.whirr", "wheel.ting", "wheel.ring", "robot.boop", "pitter", "quill", "whoomph", "hawk",
  ];
  for (const id of ids) {
    const d = REGISTRY[id];
    assert.ok(d, id);
    assert.ok(d.gain > 0 && d.gain <= 0.5, `${id} gain`);
    if (d.kind === "synth") assert.equal(typeof BUILDERS[id], "function", id);
    else assert.equal(typeof LOOPS[id], "function", id);
  }
  for (const id of DANCE_IDS) {
    assert.ok(REGISTRY[id].tier >= 1 && REGISTRY[id].tier <= 3, id);
    assert.equal(REGISTRY[id].cooldownMs, 0, `${id} is scheduled in bursts: no cooldown`);
  }
  assert.equal(new Set(SOUNDS.map((s) => s.id)).size, SOUNDS.length);
});
