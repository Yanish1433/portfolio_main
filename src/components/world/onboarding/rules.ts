// step39: pure rules for the guided welcome (no React, no three): when it may start, where it sits on phones, storage flags.
import { isLiteGl } from "../recovery";
import { PHONE_MAX_W, TAP_MIN, phoneRects, type Rect } from "../touchControls";

export const ONBOARD_KEY = "onboarded-v2"; // step42: bumped so returning visitors see the new short tutorial once
/** step41: the passport mission card has been shown / the completion card has been shown (once per device each). */
export const MISSION_KEY = "mission-v1";
export const MISSION_DONE_KEY = "mission-done-v1";
export const RECRUITER_KEY = "onboarded-recruiter-v2";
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

// ---- step42: card placement (pure) ---------------------------------------------------------------

export type Side = "below" | "above" | "right" | "left" | "free";
export interface Placed {
  x: number;
  y: number;
  side: Side;
}
/** Gap between a target and its card: room for the ring (5 px) and the bouncing arrow. */
export const CARD_GAP = 34;
export const CARD_MARGIN = 12;

const area = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Where to put a coach card of `card` size. With a target: below, above, right, left of it (CARD_GAP away, centred on it, clamped
 * inside the viewport with a 12 px margin). Without one: spots down the middle of the screen. Picks the first candidate that
 * overlaps nothing in `avoid` (nor the target); otherwise the one with the least overlap.
 */
export function placeCard(target: Rect | null, card: { w: number; h: number }, vw: number, vh: number, avoid: Rect[], margin = CARD_MARGIN, gap = CARD_GAP): Placed {
  const w = Math.min(card.w, vw - 2 * margin);
  const h = Math.min(card.h, vh - 2 * margin);
  const cx = (x: number) => Math.min(Math.max(x, margin), vw - margin - w);
  const cy = (y: number) => Math.min(Math.max(y, margin), vh - margin - h);
  const cands: Placed[] = [];
  if (target) {
    const mx = target.x + target.w / 2 - w / 2;
    const my = target.y + target.h / 2 - h / 2;
    // each side first as-is, then slid further away in 12 px steps (so a full-width phone card can clear a neighbouring HUD piece)
    for (const sideName of ["below", "above", "right", "left"] as const)
      for (let d = 0; d <= 120; d += 12) {
        if (sideName === "below") cands.push({ x: cx(mx), y: cy(target.y + target.h + gap + d), side: sideName });
        else if (sideName === "above") cands.push({ x: cx(mx), y: cy(target.y - gap - h - d), side: sideName });
        else if (sideName === "right") cands.push({ x: cx(target.x + target.w + gap + d), y: cy(my), side: sideName });
        else cands.push({ x: cx(target.x - gap - w - d), y: cy(my), side: sideName });
      }
  } else {
    const mid = (vw - w) / 2;
    for (const f of [0.55, 0.42, 0.3, 0.2, 0.68, 0.1]) for (const x of [mid, margin, vw - margin - w]) cands.push({ x: cx(x), y: cy(vh * f - h / 2), side: "free" });
  }
  let best = cands[0];
  let bestScore = Infinity;
  for (const c of cands) {
    const r: Rect = { id: "card", x: c.x, y: c.y, w, h };
    let score = avoid.reduce((n, a) => n + area(r, a), 0);
    if (target) score += 20 * area(r, target);
    if (score < bestScore) {
      best = c;
      bestScore = score;
      if (score === 0) break;
    }
  }
  return best;
}

/** The desktop town HUD (> 1100 px wide) from the same fixed CSS the Overlay uses. Below that the pills collapse: phoneRects() applies. */
export function deskRects(vw: number, vh: number): Rect[] {
  return [
    { id: "left-pills", x: 16, y: 16, w: 420, h: 40 },
    { id: "help-btn", x: 16, y: 68, w: 44, h: 44 },
    { id: "right-pills", x: Math.max(0, vw - 16 - 560), y: 16, w: 560, h: 40 },
    { id: "minimap", x: vw - 16 - 180, y: 68, w: 180, h: 262 },
    { id: "passport-btn", x: vw - 16 - 190, y: 340, w: 190, h: 44 },
    { id: "dock", x: 0, y: vh - 96, w: vw, h: 96 },
  ];
}

/** step47: the ⚡ Light mode chip: under the ❓ on desktop, right of it on phones (LiteChip.tsx has the same CSS). */
export const liteChipRect = (phone: boolean): Rect => (phone ? { id: "lite-chip", x: 124, y: 12, w: 120, h: 44 } : { id: "lite-chip", x: 16, y: 120, w: 120, h: 44 });

/** Which fixed-UI model applies (the pills collapse behind ⋯ up to 1100 px, like phone.css), with the Help button. */
export function hudRects(vw: number, vh: number): Rect[] {
  const help: Rect = { id: "help-btn", x: 68, y: 12, w: 44, h: 44 }; // right of the ⋯ button
  const phone = vw <= 1100 || vh <= 500;
  const chip = isLiteGl() ? [liteChipRect(phone)] : []; // step47: the ⚡ Light mode chip exists only while the town runs lite
  return phone ? [...phoneRects(vw, vh), help, ...chip] : [...deskRects(vw, vh), ...chip];
}

/** The cut-out in the scrim: the target plus a little padding. */
export const holeRect = (r: Rect, pad = 8): Rect => ({ id: "hole", x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad });

/** Help-panel rows: only those whose target exists on this device (rows that need none are always kept). */
export const visibleRows = <T extends { id: string; needsTarget?: boolean }>(rows: T[], has: (id: string) => boolean): T[] => rows.filter((r) => !r.needsTarget || has(r.id));

/** Recruiter book: 3 one-time hints. */
export const RECRUITER_HINTS = 3;
export const recruiterHintsDue = (storage: StorageLike) => !flagSet(storage, RECRUITER_KEY);
