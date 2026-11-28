// Bonus stamps (step36, Bagh-Chal). Kept apart from the 8 place stamps on purpose: parseStamps drops every id that is not a place, so
// the passport's 8/8 count, its "all 8" fanfare and every old save stay exactly as they were. Own key, own pure parse / serialize.
export const BONUS_KEY = "passport:bonus:v1";
export const BONUS_IDS = ["bagh-raja", "goat-guardian", "master"] as const;
export type BonusId = (typeof BONUS_IDS)[number];
export type Bonus = Partial<Record<BonusId, string>>;

export const BONUS_INFO: Record<BonusId, { name: string; icon: string; stars: string; hint: string; ink: string }> = {
  "bagh-raja": { name: "Bagh Raja", icon: "🐅", stars: "★", hint: "Win Bagh-Chal as the tigers", ink: "#a8501a" },
  "goat-guardian": { name: "Goat Guardian", icon: "🐐", stars: "★", hint: "Win Bagh-Chal as the goats", ink: "#2f7a52" },
  master: { name: "Master", icon: "👑", stars: "★★", hint: "Win with both sides", ink: "#8a6a10" },
};

export const isBonus = (id: string): id is BonusId => (BONUS_IDS as readonly string[]).includes(id);
export const serializeBonus = (b: Bonus) => JSON.stringify({ v: 1, bonus: b });

/** Corrupt or wrong-version data gives nothing; unknown ids and bad dates are dropped. The Master stamp can not exist without both wins. */
export function parseBonus(raw: string | null): Bonus {
  if (!raw) return {};
  try {
    const d = JSON.parse(raw) as { v?: unknown; bonus?: unknown };
    if (!d || d.v !== 1 || !d.bonus || typeof d.bonus !== "object" || Array.isArray(d.bonus)) return {};
    const out: Bonus = {};
    for (const [k, v] of Object.entries(d.bonus as Record<string, unknown>)) if (isBonus(k) && typeof v === "string" && !Number.isNaN(Date.parse(v))) out[k] = v;
    if (out.master && !(out["bagh-raja"] && out["goat-guardian"])) delete out.master;
    return out;
  } catch {
    return {};
  }
}

/** A win as `side` ("T" tigers = Bagh Raja, "G" goats = Goat Guardian). `fresh` = the stamps this win earned (empty on a repeat). */
export function recordWin(b: Bonus, side: "T" | "G", now: Date = new Date()): { bonus: Bonus; fresh: BonusId[] } {
  const at = now.toISOString();
  const next: Bonus = { ...b };
  const fresh: BonusId[] = [];
  const id: BonusId = side === "T" ? "bagh-raja" : "goat-guardian";
  if (!next[id]) {
    next[id] = at;
    fresh.push(id);
  }
  if (!next.master && next["bagh-raja"] && next["goat-guardian"]) {
    next.master = at;
    fresh.push("master");
  }
  return { bonus: next, fresh };
}

export const bonusCount = (b: Bonus) => BONUS_IDS.filter((id) => b[id]).length;
