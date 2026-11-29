// step41: the passport "mission" (collect all 8 stamps). Pure rules, no React: when the intro card may show, when to shake, when it is done.
import { MISSION_DONE_KEY, MISSION_KEY, blockedReason, flagSet, type StartState, type StorageLike } from "../onboarding/rules";
import { PLACE_IDS, countStamps, type Stamps } from "./logic";

export const IDLE_SHAKE_MS = 45_000;
export const SHAKE_MS = 600;
export const TOTAL = PLACE_IDS.length;

export interface MissionState extends StartState {
  /** The step39 welcome is due or running. */
  onboardingActive: boolean;
  /** Info card, passport sheet or the town tour is open. */
  panelOpen: boolean;
}

/** May the intro card show right now? Once per device (flag) and once per session when storage is blocked. */
export function shouldShowMission(s: MissionState, storage: StorageLike, shownThisSession: boolean): boolean {
  if (flagSet(storage, MISSION_KEY) || shownThisSession) return false;
  if (s.onboardingActive || s.panelOpen) return false;
  return blockedReason(s) === null;
}

/** The completion card shows once (flag) when the last stamp lands. */
export function shouldShowComplete(stamps: Stamps, storage: StorageLike, shownThisSession: boolean): boolean {
  return countStamps(stamps) >= TOTAL && !flagSet(storage, MISSION_DONE_KEY) && !shownThisSession;
}

/** A shake/toast is due only for a NEW stamp: `last.n` grew. Loading saved stamps never sets `last`, so no shake at load. */
export const isNewStamp = (prevN: number, nextN: number) => nextN > prevN;

/** The gentle nudge: only while nothing is collected, and only when the visitor is idle (no panel, card, tour or special view). */
export function idleShakeDue(count: number, s: MissionState, cardOpen: boolean): boolean {
  return count === 0 && !cardOpen && !s.panelOpen && !s.onboardingActive && blockedReason(s) === null;
}

/** "●●○○○○○○" for the tracker. */
export const dots = (count: number) => "●".repeat(Math.min(count, TOTAL)) + "○".repeat(Math.max(TOTAL - count, 0));
