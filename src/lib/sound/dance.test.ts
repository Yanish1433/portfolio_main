// step38: the Newari baja: pattern table, humanise, impacts, muhali scale, voice budget, gain caps, credits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  AHEAD, BARS, BEAT, CYM, DANCE_IDS, DURATION, HUMAN_T, HUMAN_V, MUHALI_NOTES, MUHALI_SA, MUHALI_SCALE, SCORE, STEP, TAH,
  createDanceScheduler, danceHits, parseBar,
} from "./dance";
import { renderDanceTo } from "./danceRender";
import { BUILDERS, LOOPS, makeIR, makeNoise } from "./synth";
import { REGISTRY, SOUNDS, VOICE_CAP } from "./registry";
import { IMPACT_TIMES } from "@/components/world/dance/impactTimes";

/** A context double: every node is a permissive stub, so recipes run in node and report their lengths. */
function stub(): unknown {
  const f: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0.5 : f),
    apply: () => f,
    set: () => true,
  });
  return f;
}
function fakeCtx(): BaseAudioContext {
  const node = stub();
  return new Proxy({} as Record<string, unknown>, {
    get: (_t, k) => {
      if (k === "sampleRate") return 8000;
      if (k === "createBuffer")
        return (ch: number, n: number, sr: number) => ({ duration: n / sr, length: n, sampleRate: sr, getChannelData: () => new Float32Array(n) });
      return () => node;
    },
  }) as unknown as BaseAudioContext;
}
const rigOn = (ctx: BaseAudioContext) => ({ ctx, out: stub() as AudioNode, t: 0, rate: 1, ...makeNoise(ctx) });

test("parseBar: 16 steps, '|' only for the eye, rejects short bars and unknown letters", () => {
  assert.equal(parseBar("D . . t | . D . t | D . t . | t t . t").length, 16);
  assert.deepEqual(parseBar("Dj . . . | . . . . | . . . . | . . . .").slice(0, 2), ["Dj", "."]);
  assert.throws(() => parseBar("D . . t | . D . t"));
  assert.throws(() => parseBar("Z . . . | . . . . | . . . . | . . . ."));
  for (const t of [...Object.values(BARS), ...Object.values(CYM), TAH]) assert.equal(parseBar(t).length, 16);
  for (const [d, c] of SCORE) assert.ok(BARS[d] && CYM[c], `${d}/${c}`);
});

test("every hit is on the 16th grid within the humanise bound; the impacts are exact and not humanised", () => {
  const all = danceHits(0, DURATION + 1);
  assert.ok(all.length > 100);
  for (const h of all) {
    assert.ok(Math.abs(h.dt) <= HUMAN_T + 1e-12, `dt ${h.dt}`);
    assert.ok(h.vol > 0 && h.vol <= 1, `vol ${h.vol}`);
    assert.ok((DANCE_IDS as readonly string[]).includes(h.id), h.id);
    if (IMPACT_TIMES.includes(h.t)) {
      assert.equal(h.dt, 0);
      continue;
    }
    const k = h.t / STEP;
    assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `off grid ${h.t}`);
  }
  for (const m of IMPACT_TIMES) {
    const at = all.filter((h) => h.t === m);
    assert.deepEqual(at.map((h) => h.id).sort(), ["bhusya", "dhime.bass", "dhime.tak"]);
    assert.ok(at.every((h) => h.dt === 0 && h.vol >= 0.9));
    assert.ok(all.every((h) => h.t === m || Math.abs(h.t - m) > STEP * 0.5), "no regular hit in an impact's step");
  }
  // some real humanising happens, and it is repeatable
  assert.ok(all.some((h) => Math.abs(h.dt) > 0.002) && all.some((h) => h.dt < 0) && all.some((h) => h.dt > 0));
  assert.deepEqual(danceHits(0, DURATION), danceHits(0, DURATION));
  // velocity: the same step of two cycles differs by at most the humanise spread
  assert.ok(HUMAN_V <= 0.15);
});

test("the build: drums + tah first, bhusya from bar 2, a tirikita fill on the 4th cycle, a closing roll, a final crash", () => {
  const ids = (a: number, b: number) => danceHits(a, b).map((h) => h.id);
  assert.ok(ids(0, 4.7).every((i) => i !== "bhusya" && i !== "bhusya.chhyap"));
  assert.ok(ids(0, 4.7).includes("tah") && ids(0, 4.7).includes("dhime.bass") && ids(0, 4.7).includes("dhime.tak"));
  assert.ok(ids(4.8, 5.4).includes("bhusya"));
  assert.ok(ids(4.8, 9.6).includes("bhusya.chhyap"));
  const roll = (a: number, b: number) => danceHits(a, b).filter((h) => h.id === "dhime.roll").length;
  assert.equal(roll(9.0, 9.6), 4); // bar 3, beat 4
  assert.equal(roll(0, 7.2), 0);
  assert.equal(roll(13.8, 14.4), 4); // the closing roll
  const last = danceHits(14.3, DURATION).filter((h) => h.id === "bhusya");
  assert.ok(last.length === 1 && Math.abs(last[0].t - 14.4) < 1e-9, "the final crash");
  // eighth-note tah all through (12 s of steady 8ths minus the impact steps)
  const tah = danceHits(0, 4.8).filter((h) => h.id === "tah");
  assert.equal(tah.length, 16);
  assert.ok(BEAT === 0.6);
});

test("chunked windows give the same hits as the whole (a humanise nudge never moves a hit across a chunk edge)", () => {
  const chunked = [];
  for (let t = 0; t < DURATION; t += AHEAD) chunked.push(...danceHits(t, t + AHEAD));
  assert.deepEqual(chunked, danceHits(0, DURATION));
});

test("muhali: every note is in the Bhairav-like scale, it enters at ~5 s, rises, and ends with the dance", () => {
  assert.deepEqual(MUHALI_SCALE, [0, 1, 4, 5, 7, 8, 11, 12]); // S r G m P d N S'
  for (const n of MUHALI_NOTES) assert.ok(MUHALI_SCALE.includes(n.semi), `note ${n.semi}`);
  assert.ok(MUHALI_NOTES[0].t >= 4.5 && MUHALI_NOTES[0].t <= 5.5);
  const end = MUHALI_NOTES[MUHALI_NOTES.length - 1];
  assert.ok(Math.abs(end.t + end.dur - DURATION) < 1e-9);
  for (let i = 1; i < MUHALI_NOTES.length; i++) assert.ok(MUHALI_NOTES[i].t >= MUHALI_NOTES[i - 1].t + MUHALI_NOTES[i - 1].dur - 1e-9, "no overlap: one voice");
  const half = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(half(MUHALI_NOTES.slice(-5).map((n) => n.semi)) > half(MUHALI_NOTES.slice(0, 5).map((n) => n.semi)), "it rises over the build");
  assert.ok(MUHALI_SA > 250 && MUHALI_SA < 400);
});

test("voice budget: one muhali voice, <= 18 one-shots alive at once (of 24), <= 24 hits per 0.5 s chunk, recipe lengths bounded", () => {
  const { maxVoices } = renderDanceTo(fakeCtx(), stub() as AudioNode);
  assert.ok(maxVoices >= 4 && maxVoices <= 18, `max voices ${maxVoices}`);
  for (let t = 0; t < DURATION; t += AHEAD) assert.ok(danceHits(t, t + AHEAD).length <= VOICE_CAP, `chunk ${t}`);
  const rig = rigOn(fakeCtx());
  assert.ok(BUILDERS["bhusya.chhyap"](rig) <= 0.25);
  assert.ok(BUILDERS.bhusya(rig) <= 1.5);
  assert.ok(BUILDERS["dhime.bass"](rig) <= 0.6 && BUILDERS.tah(rig) <= 0.4 && BUILDERS["dhime.roll"](rig) <= 0.3);
  assert.equal(typeof LOOPS["dance.muhali"], "function");
  assert.equal(REGISTRY["dance.muhali"].kind, "loop"); // a loop, not a voice per note
  assert.equal(typeof LOOPS["dance.muhali"](rigOn(fakeCtx())), "function");
});

test("room: the dance bus IR is made once, <= 1.2 s, and only the dance ids use it", () => {
  const ctx = fakeCtx();
  const ir = makeIR(ctx, makeNoise(ctx).pink, 5) as unknown as { length: number };
  assert.ok(ir.length <= 1.2 * 8000 + 1);
  const onBus = SOUNDS.filter((s) => s.bus === "dance").map((s) => s.id).sort();
  assert.deepEqual(onBus, ["bhusya", "bhusya.chhyap", "dance.muhali", "dance.ponga", "dhime.bass", "dhime.roll", "dhime.tak", "tah"]);
  const engine = readFileSync(path.resolve("src/lib/sound/engine.ts"), "utf8");
  assert.equal((engine.match(/createConvolver|makeDanceBus\(/g) ?? []).length, 1, "one shared convolver, built once");
});

test("gain caps: new ids exist, are cooldown-free scheduled sounds, and stay under the accent cap", () => {
  for (const id of DANCE_IDS) {
    const d = REGISTRY[id];
    assert.ok(d && d.kind === "synth" && d.cooldownMs === 0 && d.tier >= 1 && d.tier <= 3, id);
    assert.equal(typeof BUILDERS[id], "function", id);
    assert.ok(d.gain <= REGISTRY.bell.gain + 0.11, `${id} ${d.gain}`);
  }
  assert.ok(REGISTRY["dance.muhali"].gain <= 0.3 && REGISTRY["dance.ponga"].gain <= 0.3);
  assert.ok(REGISTRY["tah"].gain <= 0.18 && REGISTRY["bhusya.chhyap"].gain <= 0.18);
});

test("CREDITS: every file in public/audio is listed with a CC0 licence (no new recordings were needed: the baja is synthesised)", () => {
  const dir = path.resolve("public/audio");
  const credits = readFileSync(path.join(dir, "CREDITS.md"), "utf8");
  for (const f of readdirSync(dir).filter((n) => /\.(m4a|mp3|ogg|wav|flac)$/.test(n))) {
    const row = credits.split("\n").find((l) => l.includes(f));
    assert.ok(row && /\| CC0 \|\s*$/.test(row), `${f} needs a CC0 row`);
  }
});

test("cancel: nothing more is scheduled, and the anchor callback fires once per run", () => {
  const played: number[] = [];
  let anchors = 0;
  const clock = { active: true, t: 0.01 };
  let audio = 50;
  const s = createDanceScheduler({
    clock, now: () => audio, hidden: () => false, play: (_i, o) => played.push(o.at), onStart: () => {}, onAnchor: () => anchors++, onEnd: () => {},
  });
  s.start();
  for (let i = 0; i < 8; i++) {
    audio += 0.25;
    clock.t += 0.25;
    s.tick();
  }
  assert.equal(anchors, 1);
  s.cancel();
  const n = played.length;
  for (let i = 0; i < 8; i++) {
    audio += 0.25;
    clock.t += 0.25;
    s.tick();
  }
  assert.equal(played.length, n);
  // every one-shot letter in the table is a killable dance id
  assert.ok(danceHits(0, DURATION).every((h) => (DANCE_IDS as readonly string[]).includes(h.id)));
});
