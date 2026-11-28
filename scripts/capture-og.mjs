// Share image: node scripts/capture-og.mjs --base http://localhost:3172 [--time 18:05] [--pose x,y,z,lx,ly,lz] [--text 0|1]
// Far-angle town shot at 2400x1260 (flow paused, ?debug = clear weather, no HUD) -> public/og/town-share-v1.jpg 1200x630.
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://localhost:3172").replace(/\/$/, "");
const TIME = arg("time", "18:05");
const POSE = arg("pose", "") ? arg("pose").split(",").map(Number) : [0, 40, 56, 0, -5, 0];
const TEXT = arg("text", "1") === "1";
const OUT = path.resolve(arg("out", "public/og/town-share-v1.jpg"));
const HIDE = `*:not(canvas):not(:has(canvas)) { visibility: hidden !important; }
canvas { visibility: visible !important; }
nextjs-portal { display: none !important; }`;
const TAG = `<style>.ogx{visibility:visible !important;z-index:99999}@font-face{font-family:K;src:url(${BASE}/fonts/Kalam-Regular-latin.woff2)}</style>
<div class="ogx" style="position:fixed;left:0;right:0;bottom:0;height:300px;background:linear-gradient(to top,rgba(20,10,4,.55),transparent)"></div>
<div class="ogx" style="position:fixed;left:72px;bottom:52px;font:64px K,system-ui,sans-serif;color:#fff4e0;text-shadow:0 3px 14px rgba(0,0,0,.6)">Yanish Gurung · 3D portfolio</div>`;

const roots = [process.cwd()];
const npx = path.join(homedir(), "AppData/Local/npm-cache/_npx");
if (existsSync(npx)) for (const d of readdirSync(npx).map((n) => path.join(npx, n)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)) roots.push(d);
let chromium;
for (const r of roots) { try { chromium = createRequire(path.join(r, "noop.js"))("playwright").chromium; break; } catch {} }
if (!chromium) throw new Error("playwright not found");
const sharp = createRequire(path.join(process.cwd(), "noop.js"))("sharp");

let browser;
for (const headless of [false, true]) {
  browser = await chromium.launch({ headless, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--window-size=2400,1260"] });
  const p = await browser.newPage();
  const ok = await p.evaluate(() => !!document.createElement("canvas").getContext("webgl2")).catch(() => false);
  await p.close();
  if (ok) break;
  await browser.close(); browser = null;
}
if (!browser) throw new Error("BLOCKED: no WebGL2");
try {
  const ctx = await browser.newContext({ viewport: { width: 2400, height: 1260 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem("world-flow-paused", "1"); } catch {} });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/town?flyin=0&debug&time=${TIME}`, { waitUntil: "load", timeout: 180000 });
  await page.waitForFunction(() => window.__store?.getState?.().loaded === true && window.__world, null, { timeout: 180000 });
  await page.waitForTimeout(2000);
  await page.addStyleTag({ content: HIDE });
  // drop every element except the main canvas and its ancestors (labels, minimap, HUD)
  await page.evaluate(() => {
    const cv = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    const keep = new Set(); for (let n = cv; n; n = n.parentElement) keep.add(n);
    document.querySelectorAll("body *").forEach((el) => { if (!keep.has(el) && !el.closest("canvas") && ![...keep].some((k) => el.contains(k))) el.style.setProperty("display", "none", "important"); });
  });
  await page.evaluate(([p]) => window.__world.cam({ pos: p.slice(0, 3), look: p.slice(3) }), [POSE]);
  await page.waitForTimeout(8000);
  if (TEXT) await page.evaluate((h) => document.body.insertAdjacentHTML("beforeend", h), TAG);
  await page.waitForTimeout(800);
  const png = await page.screenshot({ type: "png" });
  mkdirSync(path.dirname(OUT), { recursive: true });
  let buf;
  for (const sub of ["4:4:4", "4:2:0"]) {
    for (let q = 82; q >= 60; q -= 6) {
      buf = await sharp(png).resize(1200, 630).jpeg({ quality: q, mozjpeg: true, chromaSubsampling: sub }).toBuffer();
      if (buf.length < 300 * 1024) break;
    }
    if (buf.length < 300 * 1024) { console.log("subsampling", sub); break; }
  }
  writeFileSync(OUT, buf);
  console.log(`${OUT} ${(buf.length / 1024).toFixed(1)} KB`);
} finally { await browser.close(); }
