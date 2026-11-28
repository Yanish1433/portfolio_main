import { test } from "node:test";
import assert from "node:assert/strict";
import { BED_FOR, MOTIFS, bedChange, bellsToRing, loopCandidates, nearestSpots, stepEvents } from "./ambience";
import { REGISTRY } from "./registry";
import { BUILDERS, LOOPS } from "./synth";
import { surfaceAt } from "./surface";
import { PAGODA, SPAWN, TIMELINE_PATH, zones } from "@/components/world/zones";
import { fallAnchors } from "@/components/world/nepal/islandGeo";
import { gaitCycleRate } from "@/components/world/characters";
import type { Spot } from "./spots";

const spot = (id: string, x: number, z: number, radius = 6): Spot => ({ id, x, z, radius });

test("surface lookup by position: brick lane, stone plaza + paths, grass elsewhere", () => {
  const mid = TIMELINE_PATH[1];
  assert.equal(surfaceAt(mid[0], mid[1]), "brick");
  assert.equal(surfaceAt(PAGODA.x + 2, PAGODA.z + 2), "stone");
  assert.equal(surfaceAt(SPAWN[0], SPAWN[1]), "stone"); // main axis
  assert.equal(surfaceAt(-20, 20), "grass");
  assert.equal(surfaceAt(24.5, 0), "grass"); // the rim
});

test("tod -> bed mapping and the cross-fade target", () => {
  assert.deepEqual(BED_FOR, { morning: "bed.morning", day: "bed.day", evening: "bed.evening", night: "bed.night" });
  assert.deepEqual(bedChange(null, "day"), { start: "bed.day", stop: null });
  assert.equal(bedChange("bed.day", "day"), null);
  assert.deepEqual(bedChange("bed.day", "evening"), { start: "bed.evening", stop: "bed.day" });
  for (const id of Object.values(BED_FOR)) assert.ok(REGISTRY[id]?.kind === "loop" && LOOPS[id], id);
});

test("spot nearest-N selection and the spatial loop candidates", () => {
  const spots = [spot("bell:0", 10, 0), spot("bell:1", 2, 0), spot("bell:2", 4, 0), spot("pond", 50, 0, 12), spot("flag:plaza", 1, 0)];
  assert.deepEqual(nearestSpots(spots, 0, 0, 2, "bell").map((s) => s.id), ["bell:1", "bell:2"]); // bell:0 is out of its 6 m
  assert.deepEqual(nearestSpots(spots, 0, 0, 5).map((s) => s.id), ["flag:plaza", "bell:1", "bell:2"]);
  const falls = fallAnchors().map((a, i) => spot(`waterfall:${i}`, a.x, a.z, 22));
  const near = falls[0];
  const c = loopCandidates([...falls, spot("pond", 100, 100, 12)], near.x - 1, near.z - 1);
  assert.equal(c.length, 1); // one candidate per kind, only audible ones
  assert.equal(c[0].loop, "amb.waterfall");
  assert.ok(c[0].level > 0.9);
  const both = loopCandidates([spot("pond", 3, 0, 12), spot("market", 10, 0, 14)], 0, 0);
  assert.deepEqual(both.map((x) => x.loop), ["amb.pond", "amb.market"]); // loudest first
});

test("bell proximity trigger rings once within 3 m, then waits 8 s per bell", () => {
  const spots = [spot("bell:0", 2, 0), spot("bell:1", 8, 0), spot("pond", 1, 0, 12)];
  const last = new Map<string, number>();
  assert.deepEqual(bellsToRing(spots, 0, 0, 1000, last).map((s) => s.id), ["bell:0"]);
  assert.equal(bellsToRing(spots, 0, 0, 5000, last).length, 0); // cooldown
  assert.deepEqual(bellsToRing(spots, 0, 0, 9001, last).map((s) => s.id), ["bell:0"]);
  assert.deepEqual(bellsToRing(spots, 6, 0, 9500, last).map((s) => s.id), ["bell:1"]); // another bell has its own cooldown
});

test("gait phase -> one step per foot contact, none when idle", () => {
  assert.equal(stepEvents(0.4, 0.55), 1); // right foot (0.5)
  assert.equal(stepEvents(0.9, 0.05), 1); // left foot (wraps through 0)
  assert.equal(stepEvents(0.1, 0.3), 0);
  assert.equal(stepEvents(0.3, 0.3), 0); // idle: the phase does not move
  assert.equal(stepEvents(0.45, 0.52), 1);
  assert.equal(stepEvents(0.52, 0.6), 0);
  // a full second of walking at 60 fps: 2 steps per cycle, never more than one per frame
  let u = 0;
  let steps = 0;
  const perM = gaitCycleRate(1, 1.22, 0);
  for (let i = 0; i < 600; i++) {
    const p = u;
    u = (u + 0.025 * perM) % 1;
    const n = stepEvents(p, u);
    assert.ok(n <= 1);
    steps += n;
  }
  assert.ok(Math.abs(steps - 2 * 600 * 0.025 * perM) <= 1.5);
});

test("every sound the town uses is registered and has a builder", () => {
  const ids = new Set<string>(["step.brick", "step.stone", "step.grass", "step.wet", "thup", "flutter", "coo", "bell.wind", "flap", "owl", "bell", "bell.far", "bell.tiny"]);
  for (const m of Object.values(MOTIFS)) m.forEach(([id]) => ids.add(id));
  for (const id of ids) {
    assert.ok(REGISTRY[id], `${id} registered`);
    assert.ok(BUILDERS[id], `${id} builder`);
    assert.ok(REGISTRY[id].gain <= 0.5, `${id} gain`);
  }
  for (const z of Object.keys(MOTIFS)) assert.ok(zones.some((q) => q.id === z), `${z} is a zone`);
});
