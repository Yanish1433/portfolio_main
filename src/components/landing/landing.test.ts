// step40: the landing hero (time -> picture), the "What's inside" peek data, and the asset size budget.
import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { HERO_PRELOAD_SCRIPT, HERO_TODS, heroFile, heroForMinutes } from "./heroImages";
import { PEEKS } from "./peekData";
import { RECRUITER_HREF, WORLD_HREF } from "./routes";

const PUBLIC = path.resolve(process.cwd(), "public");
const onDisk = (url: string) => path.join(PUBLIC, url.replace(/^\//, ""));
const kb = (url: string) => statSync(onDisk(url)).size / 1024;
const at = (h: number, m = 0) => h * 60 + m;

test("hero: the clock picks the time-of-day picture (same bands as the page's CSS)", () => {
  assert.equal(heroForMinutes(at(5, 29)).tod, "night");
  assert.equal(heroForMinutes(at(5, 30)).tod, "morning");
  assert.equal(heroForMinutes(at(9, 59)).tod, "morning");
  assert.equal(heroForMinutes(at(10)).tod, "day");
  assert.equal(heroForMinutes(at(16, 29)).tod, "day");
  assert.equal(heroForMinutes(at(16, 30)).tod, "evening");
  assert.equal(heroForMinutes(at(19, 14)).tod, "evening");
  assert.equal(heroForMinutes(at(19, 15)).tod, "night");
  assert.equal(heroForMinutes(at(0)).tod, "night");
  assert.equal(heroForMinutes(at(24) + at(12)).tod, "day"); // wraps past midnight
});

test("hero: every band has a wide and a tall picture in AVIF and WebP, and they exist", () => {
  assert.deepEqual([...HERO_TODS], ["morning", "day", "evening", "night"]);
  for (const tod of HERO_TODS) {
    const h = heroForMinutes({ morning: at(7), day: at(12), evening: at(18), night: at(22) }[tod]);
    assert.equal(h.tod, tod);
    assert.equal(h.wide.avif, `/landing/hero/${tod}-wide.avif`);
    assert.equal(h.tall.webp, `/landing/hero/${tod}-tall.webp`);
    for (const f of [h.wide.avif, h.wide.webp, h.tall.avif, h.tall.webp]) assert.ok(existsSync(onDisk(f)), `${f} is missing`);
  }
});

test("hero: the preload script names the same files as heroFile()", () => {
  assert.ok(HERO_PRELOAD_SCRIPT.includes('"/landing/hero/"+t+"-"+o[1]+".avif"'));
  assert.equal(heroFile("night", "wide").avif, "/landing/hero/night-wide.avif");
  assert.ok(!HERO_PRELOAD_SCRIPT.includes("</script"));
});

test("peek: four tiles, each with a caption, a clip, a poster and a link that exists", () => {
  assert.deepEqual(PEEKS.map((p) => p.caption), ["Dance with Lakhey", "Throw a pot", "Beat the tigers", "Explore sky temples"]);
  assert.equal(new Set(PEEKS.map((p) => p.id)).size, PEEKS.length);
  for (const p of PEEKS) {
    assert.ok(p.clip.endsWith(".webm") && existsSync(onDisk(p.clip)), `${p.clip} is missing`);
    assert.ok(p.poster.endsWith(".jpg") && existsSync(onDisk(p.poster)), `${p.poster} is missing`);
    assert.equal(p.href, WORLD_HREF);
    assert.ok(existsSync(path.resolve(process.cwd(), "src/app", p.href.replace(/^\//, ""), "page.tsx")), `no route for ${p.href}`);
  }
  assert.ok(existsSync(path.resolve(process.cwd(), "src/app", RECRUITER_HREF.replace(/^\//, ""), "page.tsx")));
});

test("budget: public/landing stays small (clips <= 250 KB, posters <= 40 KB, one hero <= 600 KB with its twin)", () => {
  const files = (dir: string) => readdirSync(path.join(PUBLIC, "landing", dir)).map((n) => `/landing/${dir}/${n}`);
  for (const f of files("peek")) {
    const limit = f.endsWith(".webm") ? 250 : f.endsWith(".jpg") ? 40 : 0;
    assert.ok(limit > 0, `unexpected file ${f}`);
    assert.ok(kb(f) <= limit, `${f} is ${kb(f).toFixed(0)} KB (limit ${limit})`);
  }
  for (const f of files("hero")) {
    assert.ok(/\.(avif|webp)$/.test(f), `unexpected file ${f}`);
    assert.ok(kb(f) <= (f.endsWith(".avif") ? 160 : 260), `${f} is ${kb(f).toFixed(0)} KB`);
  }
  // what a visitor downloads for the hero: ONE band, the wide OR the tall crop, AVIF where supported (WebP worst case)
  for (const tod of HERO_TODS) assert.ok(kb(heroFile(tod, "wide").webp) <= 260);
});
