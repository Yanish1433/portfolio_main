// step41: the recruiter day/night switch: default night, remembered per device, blocked storage is fine, never the town's clock key.
import assert from "node:assert/strict";
import { test } from "node:test";
import { RECRUITER_THEME_KEY, RECRUITER_THEME_SCRIPT, parseRecruiterTheme, readSavedTheme, saveTheme } from "./recruiterTheme";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const blocked = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

test("recruiter theme: night by default, day only when saved as day", () => {
  assert.equal(parseRecruiterTheme(null), "night");
  assert.equal(parseRecruiterTheme("garbage"), "night");
  assert.equal(parseRecruiterTheme("day"), "day");
  assert.equal(readSavedTheme(mem()), "night");
  assert.equal(readSavedTheme(null), "night");
});

test("recruiter theme: persists in its own key, never world-time", () => {
  const s = mem();
  saveTheme(s, "day");
  assert.equal(readSavedTheme(s), "day");
  assert.deepEqual([...s.m.keys()], [RECRUITER_THEME_KEY]);
  saveTheme(s, "night");
  assert.equal(readSavedTheme(s), "night");
});

test("recruiter theme: blocked storage never throws and falls back to night", () => {
  assert.equal(readSavedTheme(blocked), "night");
  assert.doesNotThrow(() => saveTheme(blocked, "day"));
});

test("recruiter theme: the pre-paint script defaults to night, reads only its own key, keeps data-cover, is not the clock", () => {
  assert.ok(RECRUITER_THEME_SCRIPT.includes(RECRUITER_THEME_KEY));
  assert.ok(!RECRUITER_THEME_SCRIPT.includes("world-time") && !RECRUITER_THEME_SCRIPT.includes("world-flow"));
  assert.ok(RECRUITER_THEME_SCRIPT.includes("book-cover") && RECRUITER_THEME_SCRIPT.includes("d.dataset.cover=cv"));
  assert.ok(RECRUITER_THEME_SCRIPT.includes('var t="night"'));
  assert.ok(!RECRUITER_THEME_SCRIPT.includes("</script"));
});
