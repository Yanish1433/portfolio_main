// Encode the CC0 source clips into public/audio/*.m4a (mono, 44.1 kHz, AAC 64k, trimmed, ~-18 LUFS, peak <= -3 dB).
// usage: node scripts/prep-audio.mjs <raw-dir> <out-dir>   (raw-dir holds the unzipped downloads; sources are only ever read by ffmpeg)
import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

const [raw, out] = process.argv.slice(2);
if (!raw || !out) throw new Error("usage: prep-audio.mjs <raw-dir> <out-dir>");
// [output name, source (relative to raw-dir), max seconds]
const FOOT = "foot1/Fantozzi-footsteps/ogg/Fantozzi-";
const MAP = [
  ["paper-flip-1", "flips1/book_flip.1.ogg", 0.6],
  ["paper-flip-2", "flips1/book_flip.4.ogg", 0.6],
  ["paper-flip-3", "flips1/book_flip.7.ogg", 0.6],
  ["paper-turn-1", "flips2/BookFlip2.wav", 0.8],
  ["paper-turn-2", "flips2/BookFlip5.wav", 0.8],
  ["paper-turn-3", "flips2/BookFlip9.wav", 0.8],
  ["paper-open-1", "rpg80/book_01.ogg", 0.8],
  ["paper-open-2", "rpg80/book_02.ogg", 0.8],
  ["paper-close-1", "rpg80/book_03.ogg", 0.8],
  ["paper-close-2", "rpg80/book_04.ogg", 0.8],
  ["step-stone-1", FOOT + "StoneL1.ogg", 0.4],
  ["step-stone-2", FOOT + "StoneR1.ogg", 0.4],
  ["step-stone-3", FOOT + "StoneL2.ogg", 0.4],
  ["step-stone-4", FOOT + "StoneR2.ogg", 0.4],
  ["step-brick-1", FOOT + "StoneL3.ogg", 0.4],
  ["step-brick-2", FOOT + "StoneR3.ogg", 0.4],
  ["step-grass-1", FOOT + "SandL1.ogg", 0.4],
  ["step-grass-2", FOOT + "SandR1.ogg", 0.4],
  ["step-grass-3", FOOT + "SandL2.ogg", 0.4],
  ["step-grass-4", FOOT + "SandR2.ogg", 0.4],
  ["wheel-creak-1", "rpg80/wood_04.ogg", 0.5],
  ["wheel-creak-2", "rpg80/wood_05.ogg", 0.4],
  ["pot-tick-1", "rpg80/item_wood_02.ogg", 0.25],
  ["pot-tick-2", "rpg80/item_wood_03.ogg", 0.25],
];
mkdirSync(out, { recursive: true });
let total = 0;
for (const [name, src, max] of MAP) {
  const dst = path.join(out, `${name}.m4a`);
  const af = [
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.01",
    `atrim=0:${max}`,
    `afade=t=out:st=${Math.max(0.05, max - 0.08)}:d=0.08`,
    "loudnorm=I=-18:TP=-3:LRA=7",
    "alimiter=limit=0.7",
  ].join(",");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", path.join(raw, src), "-af", af, "-ac", "1", "-ar", "44100", "-c:a", "aac", "-b:a", "64k", dst]);
  const kb = statSync(dst).size / 1024;
  total += kb;
  console.log(name, kb.toFixed(1), "KB");
}
console.log("total", total.toFixed(0), "KB");
