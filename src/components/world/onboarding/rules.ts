// step39: pure rules for the guided welcome (no React, no three): when it may start, where it sits on phones, storage flags.
import { PHONE_MAX_W, TAP_MIN, type Rect } from "../touchControls";

export const ONBOARD_KEY = "onboarded-v1";
export const RECRUITER_KEY = "onboarded-recruiter-v1";
/** Quiet time (ms) after everything else has settled (spawn dance, loading) before the welcome shows. */
export const START_DELAY_MS = 1500;

export type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;

/** Blocked or missing storage reads as "not set" (the welcome then shows once per session, see `shownThisSession`). */
export function flagSet(storage: StorageLike, key: string): boolean {
  try {
    return !!storage?.getItem(key);
  } catch {
    return false;
  }
}

/** True when the flag was stored; false when storage is blocked. */
export function writeFlag(storage: StorageLike, key: string): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
}

export interface StartState {
  loaded: boolean;
  hasCharacter: boolean;
  pickerOpen: boolean;
  /** Project video open (any truthy value). */
  cinema: unknown;
  cameraMode: string;
  baghOpen: boolean;
  dancing: boolean;
  /** Blocked storage: the welcome already ran in this page session. */
  shownThisSession: boolean;
}

/** May the welcome be shown right now? Also used to pause and resume it. */
export function shouldStart(s: StartState, storage: StorageLike): boolean {
  if (flagSet(storage, ONBOARD_KEY) || s.shownThisSession) return false;
  return blockedReason(s) === null;
}

/** Why the world is busy (null = free). */
export function blockedReason(s: StartState): string | null {
  if (!s.loaded) return "loading";
  if (!s.hasCharacter) return "no-character";
  if (s.pickerOpen) return "picker";
  if (s.cinema) return "cinema";
  if (s.cameraMode !== "follow") return "camera";
  if (s.baghOpen) return "bagh-chal";
  if (s.dancing) return "dance";
  return null;
}

export const isPhoneLayout = (vw: number, vh: number, coarse: boolean) => vw <= PHONE_MAX_W || (coarse && vh <= 500);

/**
 * The welcome card on a phone, in the free band between the menu / minimap strip and the joystick. Portrait: under the top strip;
 * landscape: beside the menu button, above the joystick hint. Tests check it against phoneRects().
 */
export function bubbleRect(vw: number, vh: number): Rect {
  const m = 12;
  if (vh <= 500) {
    const x = 124; // right of the menu button and the joystick hint
    const rightEdge = vw - m - 76 - 8;
    return { id: "onboarding", x, y: m, w: Math.max(200, Math.min(340, rightEdge - x)), h: 112 };
  }
  const y = 12 + 96 + 6 + TAP_MIN + 8; // under the minimap
  return { id: "onboarding", x: m, y, w: vw - 2 * m, h: 150 };
}

/** The ring pulses, unless the visitor asked for reduced motion (then a static outline). */
export const ringMode = (reducedMotion: boolean): "pulse" | "static" => (reducedMotion ? "static" : "pulse");

export const nextStep = (i: number, total: number) => Math.min(i + 1, total - 1);

/** Recruiter book: 3 one-time hints. */
export const RECRUITER_HINTS = 3;
export const recruiterHintsDue = (storage: StorageLike) => !flagSet(storage, RECRUITER_KEY);
