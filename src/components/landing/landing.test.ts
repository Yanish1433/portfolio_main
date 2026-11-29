// step40: the landing hero (time -> picture), the "What's inside" peek data, and the asset size budget.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { heroFile } from "./heroImages";
import { PEEKS } from "./peekData";
import { RECRUITER_HREF, WORLD_HREF } from "./routes";

const PUBLIC = path.resolve(process.cwd(), "public");
const onDisk = (url: string) => path.join(PUBLIC, url.replace(/^\//, ""));
const kb = (url: string) => statSync(onDisk(url)).size / 1024;
const read = (f: string) => readFileSync(path.resolve(process.cwd(), f), "utf8");

test("hero: night is the only picture, wide and tall, AVIF and WebP, and they exist", () => {
  for (const crop of ["wide", "tall"] as const) {
    const h = heroFile(crop);
    assert.equal(h.avif, `/landing/hero/night-${crop}.avif`);
    for (const f of [h.avif, h.webp]) assert.ok(existsSync(onDisk(f)), `${f} is missing`);
  }
  assert.deepEqual(readdirSync(path.join(PUBLIC, "landing", "hero")).sort(), ["night-tall.avif", "night-tall.webp", "night-wide.avif", "night-wide.webp"]);
});

test("landing: always night (static night attributes, no clock script, no time pill, night preloads only)", () => {
  const page = read("src/app/page.tsx");
  assert.ok(page.includes('data-theme="night"') && page.includes('data-tod="night"'));
  assert.ok(!page.includes("TIME_SCRIPT") && !page.includes("TimePill") && !page.includes("HERO_PRELOAD_SCRIPT"));
  assert.ok(page.includes('rel="preload"') && page.includes('heroFile("wide")') && page.includes('heroFile("tall")'));
  const css = read("src/components/landing/landing.module.css");
  assert.ok(!/data-tod="(morning|day|evening)"/.test(css) && !css.includes("picFrom"));
  assert.ok(page.includes('data-hud="top-bar"') && page.includes("SoundToggle"));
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
  // what a visitor downloads for the hero: the night picture, the wide OR the tall crop, AVIF where supported (WebP worst case)
  assert.ok(kb(heroFile("wide").webp) <= 260);
});

// ---- step43: two different doors, the scroll cue, the projects section
import { profile } from "../../content/profile";
import { landingProjects } from "./projectsData";

test("doors: two different names and hrefs, the routes stay WORLD_HREF / RECRUITER_HREF", () => {
  const doors = read("src/components/landing/Doors.tsx");
  assert.ok(doors.includes("href={WORLD_HREF}") && doors.includes("href={RECRUITER_HREF}"));
  assert.ok(doors.includes('aria-label="Enter the 3D town. Walk in and explore."') && doors.includes('aria-label="Read my profile in 1 minute"'));
  assert.notEqual(WORLD_HREF, RECRUITER_HREF);
  assert.ok(doors.includes("Short on time?") && doors.includes("Walk in and explore"));
});

test("scroll cue: points at #inside and that id exists on the peek section", () => {
  assert.ok(read("src/components/landing/ScrollCue.tsx").includes('href="#inside"'));
  assert.ok(read("src/components/landing/Peek.tsx").includes('id="inside"'));
  assert.ok(read("src/app/page.tsx").includes("<ScrollCue />") && read("src/app/page.tsx").includes("<Projects />"));
});

test("projects: every card has a name and a line from the content, no empty links, disclaimers shown, posters exist", () => {
  const list = landingProjects();
  assert.equal(list.length, profile.projects.length + (profile.workshop?.length ?? 0));
  for (const p of list) {
    assert.ok(p.name && p.line, p.id);
    for (const u of [p.liveUrl, p.repoUrl]) assert.ok(u === null || /^https?:\/\//.test(u), `${p.id} link`);
    if (p.codeOnly) assert.ok(p.liveUrl === null && p.poster === null && p.repoUrl, `${p.id} code-only`);
    if (p.poster) assert.ok(existsSync(onDisk(p.poster)), `${p.poster} missing`);
  }
  for (const src of profile.projects) {
    if (src.disclaimer) assert.equal(list.find((p) => p.id === src.id)?.disclaimer, src.disclaimer);
  }
  assert.ok(read("src/components/landing/Projects.tsx").includes("p.disclaimer &&"));
  assert.ok(!read("src/app/page.tsx").includes("proofProjects"));
});
