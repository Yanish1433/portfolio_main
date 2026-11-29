// step35: the recordings exist and fit the budget, nothing is harsh, no engine-like oscillators in the wheel / pottery beds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { REGISTRY, SOUNDS } from "./registry";
import { pickVariant } from "./files";

const AUDIO = path.resolve("public/audio");
const used = [...new Set(SOUNDS.flatMap((s) => s.files ?? []))];
const src = (f: string) =>
  readFileSync(path.resolve("src/lib/sound", f), "utf8");

test("every registry file exists in public/audio and is a small m4a", () => {
  assert.ok(used.length >= 20);
  let total = 0;
  for (const u of used) {
    assert.ok(u.startsWith("/audio/") && u.endsWith(".m4a"), u);
    const f = path.join(AUDIO, u.slice("/audio/".length));
    assert.ok(existsSync(f), `missing ${u}`);
    const size = statSync(f).size;
    assert.ok(size <= 40 * 1024, `${u} is ${size} bytes`);
    total += size;
  }
  assert.ok(total <= 400 * 1024, `total ${total}`);
});

test("every recording is listed in CREDITS.md with a source URL and CC0", () => {
  const credits = readFileSync(path.join(AUDIO, "CREDITS.md"), "utf8");
  for (const u of used)
    assert.ok(credits.includes(path.basename(u)), `${u} not credited`);
  assert.ok(
    credits.includes("CC0") &&
      credits.includes("https://opengameart.org/content/"),
  );
});

test("variants: 2-3 for paper, 4+ for steps; the same variant never plays twice in a row", () => {
  for (const id of [
    "paper.flip",
    "paper.turn",
    "paper.open",
    "paper.close",
    "book.open",
    "book.close",
  ])
    assert.ok((REGISTRY[id].files ?? []).length >= 2, id);
  for (const id of ["step.brick", "step.stone", "step.grass", "step.wet"])
    assert.ok((REGISTRY[id].files ?? []).length >= 4, id);
  for (const def of SOUNDS.filter((s) => s.files)) {
    let prev: string | undefined;
    for (let i = 0; i < 200; i++) {
      const f = pickVariant(def.files!, prev) as string;
      assert.notEqual(f, prev, def.id);
      prev = f;
    }
  }
  assert.equal(pickVariant([]), null);
  assert.equal(pickVariant(["a"], "a"), "a");
});

test("levels: one-shots <= 0.18 except the accents, loops <= 0.3, steps under the ambience", () => {
  const accents = new Set([
    "bell",
    "stamp",
    "fanfare",
    "dhime.bass",
    "dhime.tak",
    "dhime.roll", // step38: 0.3, a drum tap (accent)
    "bhusya",
  ]);
  for (const s of SOUNDS) {
    if (s.kind === "loop")
      assert.ok(
        s.gain <= 0.3 || s.id.startsWith("dance."),
        `${s.id} ${s.gain}`,
      );
    else if (!accents.has(s.id)) assert.ok(s.gain <= 0.18, `${s.id} ${s.gain}`);
    else assert.ok(s.gain <= REGISTRY.bell.gain + 0.11, s.id);
  }
  for (const id of ["step.brick", "step.stone", "step.grass", "step.wet"])
    assert.ok(REGISTRY[id].gain <= 0.12, id);
});

test("wheel and pottery beds have no engine oscillators and no wheel.hum", () => {
  const synth = src("synth.ts");
  const beds = synth.slice(
    synth.indexOf("// Wheel and pottery beds"),
    synth.indexOf("// ponga:"),
  );
  const fire = synth.slice(
    synth.indexOf('"pot.roar"'),
    synth.indexOf('"pot.thock"'),
  );
  const ting = synth.slice(
    synth.indexOf('"wheel.ting"'),
    synth.indexOf('"wheel.ring"'),
  );
  assert.ok(beds.length > 500 && fire.length > 100);
  for (const text of [beds, fire, ting])
    assert.ok(!/"sawtooth"|"square"|"triangle"/.test(text));
  assert.equal(REGISTRY["wheel.hum"], undefined);
  assert.ok(!/wheel\.hum/.test(synth));
});
