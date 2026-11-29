// Landing "What's inside" clips (step40): public/landing/peek/{lakhey,pottery,baghchal,sky}.webm + .jpg poster.
//   1. start the app (next dev / next start) e.g. on 3181, and hold the RAM lock yourself (this script takes none)
//   2. node scripts/capture-peek.mjs --base http://localhost:3181 [--only lakhey] [--sheet <dir>]
// How: Playwright recordVideo at 640x400 on /town?flyin=0&debug&time=HH:MM with the HTML overlays hidden (the canvas stays),
// drives the town through its ?debug hooks (__world, __bagh) and real keys, then ffmpeg re-encodes the good seconds to
// VP9 (-crf 40, 24 fps, no audio, <= 250 KB) and the poster to a <= 40 KB jpg. --sheet writes a contact sheet to eyeball it.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, existsSync, statSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const BASE = arg("base", "http://localhost:3181").replace(/\/$/, "");
const OUT = path.resolve(arg("out", "public/landing/peek"));
const ONLY = arg("only", "");
const SHEET = arg("sheet", "");
const W = 640;
const H = 400;
const HIDE = `*:not(canvas):not(:has(canvas)) { visibility: hidden !important; }
canvas { visibility: visible !important; }
nextjs-portal, [data-hud], [data-minimap], .ph-minimap { display: none !important; }`;

function loadDeps() {
  const roots = [process.cwd()];
  const npx = path.join(homedir(), "AppData/Local/npm-cache/_npx");
  if (existsSync(npx)) for (const d of readdirSync(npx).map((n) => path.join(npx, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)) roots.push(d);
  for (const r of roots) {
    try {
      const req = createRequire(path.join(r, "noop.js"));
      return { chromium: req("playwright").chromium, sharp: createRequire(path.join(process.cwd(), "noop.js"))("sharp") };
    } catch {
      /* next folder */
    }
  }
  throw new Error("playwright not found");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const press = (page, k, ms = 60) => page.keyboard.down(k).then(() => sleep(ms)).then(() => page.keyboard.up(k));

/** The avatar dances on spawn and the games close while it does: stop it (G toggles) before opening one. */
const calm = async (page) => {
  if (await page.evaluate(() => window.__bagh?.diag().dance === true)) {
    await press(page, "g");
    await sleep(1500);
  }
};

/** Each clip: the time of day, then `act(page)` runs AFTER the town is ready and is the performance (>= `len` seconds). */
const CLIPS = {
  lakhey: {
    time: "17:40",
    len: 3.8,
    async act(page) {
      // the avatar already dances on spawn; G again would stop it, so only press G when no dance is running
      const dancing = await page.evaluate(() => window.__bagh?.diag().dance === true);
      if (!dancing) await press(page, "g");
      await sleep(5400);
    },
  },
  pottery: {
    time: "11:00",
    len: 3.8,
    async act(page, mark) {
      await calm(page);
      await page.evaluate(() => window.__world.place(12.2, 5.5));
      await sleep(900);
      console.log("pottery pos", JSON.stringify(await page.evaluate(() => window.__world.pos())));
      await page.evaluate(() => {
        window.__store.getState().setActiveZone("pottery");
        window.__store.getState().setPanelOpen(true);
      });
      await sleep(1200);
      console.log("pottery dbg", JSON.stringify(await page.evaluate(() => ({ z: window.__store.getState().activeZone, open: window.__store.getState().panelOpen, btns: [...document.querySelectorAll("button")].map((b) => (b.textContent ?? "").trim()).filter((x) => /pot|clay|make|wheel|fire|shape/i.test(x)), ph: document.querySelector("[data-hud]")?.outerHTML.slice(0, 80) }))));
      await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /make a pot|start|begin|throw/i.test(b.textContent ?? ""))?.click());
      await page.evaluate(() => window.__world.cam({ pos: [15.5, 2.4, 7.3], look: [14.0, 1.1, 4.6] }));
      await sleep(1500);
      mark();
      for (let i = 0; i < 12; i++) {
        await press(page, i % 3 === 2 ? "ArrowUp" : "ArrowRight", 40);
        await sleep(200);
      }
      await sleep(500);
    },
  },
  baghchal: {
    time: "14:00",
    crop: "crop=448:280:192:80", // the board is small in the game's own camera: crop in on it
    len: 3.8,
    async act(page, mark) {
      await calm(page);
      await page.evaluate(() => window.__world.place(-11.2, 3.4));
      await sleep(900);
      console.log("bagh pos", JSON.stringify(await page.evaluate(() => window.__world.pos())));
      await page.evaluate(() => {
        window.__bagh.bagh.open();
        window.__bagh.bagh.start("goat", "easy");
      });
      await page.evaluate(() => window.__world.place(-9.6, 5.6)); // the avatar steps out of the shot
      await sleep(1800);
      mark();
      console.log("bagh dbg", JSON.stringify(await page.evaluate(() => ({ ph: window.__bagh.store.getState().phase, d: window.__bagh.diag(), v: window.__bagh.visible() }))));
      for (const p of [12, 7, 17, 13]) {
        const pt = await page.evaluate((q) => window.__bagh.screen(q), p);
        await page.mouse.click(pt.x, pt.y);
        await sleep(750);
        console.log("click", p, JSON.stringify(pt), await page.evaluate(() => window.__bagh.store.getState().game.ply));
      }
    },
  },
  sky: {
    time: "16:30",
    len: 3.8,
    async act(page) {
      // a slow dolly toward the pagoda rock (the rocks bob, so the look point is a little right of the rock's nominal spot)
      await page.evaluate(() => {
        const t0 = performance.now();
        const lerp = (a, b, k) => a + (b - a) * k;
        window.__skyTimer = setInterval(() => {
          const k = Math.min(1, (performance.now() - t0) / 4600);
          window.__world.cam({ pos: [lerp(-22, -35, k), lerp(11, 8.4, k), lerp(-2, -12, k)], look: [-38, 6.3, -23] });
        }, 16);
      });
      await sleep(5400);
    },
  },
};

const { chromium, sharp } = loadDeps();
mkdirSync(OUT, { recursive: true });
const tmp = path.join(tmpdir(), `peek-${Date.now()}`);
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch({ headless: false, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", `--window-size=${W + 40},${H + 140}`] });
try {
  for (const [name, clip] of Object.entries(CLIPS)) {
    if (ONLY && ONLY !== name) continue;
    const ctx = await browser.newContext({ viewport: { width: clip.size?.[0] ?? W, height: clip.size?.[1] ?? H }, deviceScaleFactor: 1, recordVideo: { dir: tmp, size: { width: clip.size?.[0] ?? W, height: clip.size?.[1] ?? H } } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/town?flyin=0&debug&time=${clip.time}`, { waitUntil: "load", timeout: 180000 });
    await page.waitForFunction(() => window.__store?.getState?.().loaded === true && window.__world, null, { timeout: 180000 });
    await sleep(2500);
    await page.addStyleTag({ content: HIDE });
    await sleep(5000); // the clock eases to ?time=
    let actAt = Date.now();
    await clip.act(page, () => (actAt = Date.now())); // act() may call mark() once its setup (camera moves) is done: only what follows is kept
    const actLen = (Date.now() - actAt) / 1000;
    const video = page.video();
    await ctx.close();
    const raw = await video.path();
    if (SHEET) {
      mkdirSync(SHEET, { recursive: true });
      copyFileSync(raw, path.join(SHEET, `${name}-raw.webm`));
    }
    // the raw screencast's own clock runs differently from ours, so cut by distance from its END (the performance is the last seconds)
    const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).toString());
    const start = Math.max(0, dur - actLen + 0.2);
    const webm = path.join(OUT, `${name}.webm`);
    let crf = 38;
    for (;;) {
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", start.toFixed(2), "-t", String(clip.len), "-i", raw, "-an", ...(clip.crop ? ["-vf", `${clip.crop},scale=${W}:${H}`] : []), "-r", "24", "-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(crf), "-row-mt", "1", "-deadline", "good", "-cpu-used", "2", webm]);
      if (statSync(webm).size <= 240 * 1024 || crf >= 52) break;
      crf += 3;
    }
    const png = path.join(tmp, `${name}.png`);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", "2.0", "-i", webm, "-frames:v", "1", png]);
    let q = 78;
    let jpg;
    do {
      jpg = await sharp(png).jpeg({ quality: q, mozjpeg: true }).toBuffer();
      q -= 8;
    } while (jpg.length > 38 * 1024 && q > 20);
    writeFileSync(path.join(OUT, `${name}.jpg`), jpg);
    console.log(`${name}: ${(statSync(webm).size / 1024).toFixed(0)} KB webm (crf ${crf}), ${(jpg.length / 1024).toFixed(0)} KB jpg, offset ${start.toFixed(1)}s`);
    if (SHEET) {
      mkdirSync(SHEET, { recursive: true });
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", webm, "-vf", "fps=1,scale=320:-1,tile=4x1", "-frames:v", "1", path.join(SHEET, `${name}.png`)]);
    }
  }
} finally {
  await browser.close();
  try {
    rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the recording open; the OS temp folder is cleaned later */
  }
}
