"use client";
import { useEffect, useState } from "react";

/** The ONE rule for choosing words: a touch-only device (no hover, a coarse pointer). A touch laptop with a mouse keeps laptop copy. */
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";

/** Tailwind arbitrary variants for static spans (same rule, no JS, right on first paint). */
export const TOUCH_ONLY_VARIANT = "[@media(hover:none)_and_(pointer:coarse)]";

/** Pure: pass the two facts. Kept separate so it is easy to test. */
export const isTouchOnly = (hover: boolean, coarse: boolean) => !hover && coarse;

export function matchTouchOnly(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(TOUCH_ONLY_QUERY).matches;
}

/** Hook: false on the server and first render, then follows the media query. */
export function useTouchOnly(): boolean {
  const [v, setV] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(TOUCH_ONLY_QUERY);
    const on = () => setV(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return v;
}

/** Copy picker: `pick(touch, desktopText, touchText)`. */
export const pick = <T,>(touch: boolean, desktop: T, phone: T): T => (touch ? phone : desktop);
