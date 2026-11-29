// step45: the first-time shaping guide (pure rules: order, advance detection, the once-only flag).
import { flagSet, writeFlag, type StorageLike } from "../onboarding/rules";

export const GUIDE_KEY = "pottery-guide-v1";
export type GuideStep = "wider" | "narrower" | "taller" | "fire";
export const GUIDE_STEPS: GuideStep[] = ["wider", "narrower", "taller", "fire"];
/** How much the clay must change to count: mean radius +-8 %, height +0.05 m. */
export const RADIUS_DELTA = 0.08;
export const HEIGHT_DELTA = 0.05;
/** After a step advances, ignore changes for this long (ms) so one jitter can't skip two steps. */
export const DEBOUNCE_MS = 300;

export type Shape = { meanR: number; h: number };
export const shapeOf = (c: { r: number[]; h: number }): Shape => ({ meanR: c.r.reduce((a, b) => a + b, 0) / Math.max(1, c.r.length), h: c.h });

/** Has the visitor done what `step` asks, compared with the shape when the step began? ("fire" is detected from the phase, not the shape.) */
export function stepDone(step: GuideStep, base: Shape, now: Shape): boolean {
  if (step === "wider") return now.meanR >= base.meanR * (1 + RADIUS_DELTA);
  if (step === "narrower") return now.meanR <= base.meanR * (1 - RADIUS_DELTA);
  if (step === "taller") return now.h >= base.h + HEIGHT_DELTA;
  return false;
}

/** The step after `i` (null = the guide is over). */
export const nextGuideStep = (i: number): number | null => (i + 1 < GUIDE_STEPS.length ? i + 1 : null);

let sessionDone = false;
const store = (): StorageLike => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};
/** Blocked storage: shown once per page session. */
export const guideDue = (storage: StorageLike = store(), session = sessionDone) => !session && !flagSet(storage, GUIDE_KEY);
export function finishGuide(storage: StorageLike = store()): void {
  sessionDone = true;
  writeFlag(storage, GUIDE_KEY);
}
/** Help "Show me": the guide runs again the next time they make a pot. */
export function clearGuideFlag(): void {
  sessionDone = false;
  try {
    window.localStorage.removeItem(GUIDE_KEY);
  } catch {
    /* blocked storage: the session flag is cleared, that is enough */
  }
}

export const GUIDE_COPY: Record<GuideStep, { title: string; desktop: string; phone: string; hint?: string }> = {
  wider: { title: "Drag right: the pot gets wider", desktop: "Press the clay and drag to the right.", phone: "Swipe right across the clay.", hint: "Keys: ← → shape it" },
  narrower: { title: "Drag left: narrower", desktop: "Now drag to the left.", phone: "Now swipe left.", hint: "Keys: ← → shape it" },
  taller: { title: "Drag up: taller", desktop: "Drag upwards to stretch it.", phone: "Swipe up.", hint: "Keys: Shift+↑ / ↓ taller / shorter" },
  fire: { title: "Fire it!", desktop: "Press Fire (or Enter) to bake it and earn your stamp.", phone: "Tap Fire to bake it and earn your stamp." },
};
