"use client";

// step42: one coach mark = (optional cut-out scrim) + gold ring + bouncing arrow + a card, placed by the pure placeCard().
// Used by the town tutorial, the Help panel's "Show me", and (paper variant) the recruiter book.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { phoneRects, type Rect } from "../touchControls";
import { holeRect, isPhoneLayout, placeCard, ringMode, type Side } from "./rules";
import { matchTouchOnly } from "@/lib/device/touch";
import { useOnboarding } from "./store";
import c from "./coach.module.css";

export interface View {
  vw: number;
  vh: number;
  coarse: boolean;
  /** touch-only (no hover): choose phone WORDS by this, never by width */
  touch: boolean;
  reduced: boolean;
}

export function useView(): View | null {
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const measure = () => setView({ vw: window.innerWidth, vh: window.innerHeight, coarse: window.matchMedia("(pointer: coarse)").matches, touch: matchTouchOnly(), reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return view;
}

const MENU_BTN = '[data-hud="menu-button"]';
const onScreen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
const toRect = (id: string, r: DOMRect): Rect => ({ id, x: r.left, y: r.top, w: r.width, h: r.height });

export interface Resolved {
  rect: Rect;
  /** The real button is folded into the phone ⋯ sheet, so the ring sits on the ⋯ button. */
  viaMenu: boolean;
}

/** The first selector whose element is on screen; else (hidden inside the ⋯ sheet) the ⋯ button; else null (never point at nothing). */
export function resolveTarget(selectors: string[]): Resolved | null {
  let folded = false;
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (onScreen(r)) return { rect: toRect("target", r), viaMenu: false };
    if (el.closest(".ph-menu")) folded = true;
  }
  if (folded) {
    const b = document.querySelector(MENU_BTN);
    if (b && onScreen(b.getBoundingClientRect())) return { rect: toRect("target", b.getBoundingClientRect()), viaMenu: true };
  }
  return null;
}

/** Does any of these selectors exist in the page right now (even folded into the ⋯ sheet)? */
export const targetExists = (selectors: string[]) => selectors.some((s) => !!document.querySelector(s));

/** Rects of the other fixed UI on screen right now (HUD pieces, the chat, the minimap…), plus the phone joystick hint. */
function liveAvoid(sels: string[], view: View, skip: Rect | null): Rect[] {
  const out: Rect[] = [];
  document.querySelectorAll(sels.join(",")).forEach((el) => {
    if (el.closest('[data-hud="onboarding"]')) return;
    const r = el.getBoundingClientRect();
    if (!onScreen(r) || getComputedStyle(el).visibility === "hidden") return;
    const rc = toRect("avoid", r);
    if (rc.w * rc.h > view.vw * view.vh * 0.45) return; // a full-screen wrapper is not a HUD piece
    if (skip && rc.x <= skip.x && rc.y <= skip.y && rc.x + rc.w >= skip.x + skip.w && rc.y + rc.h >= skip.y + skip.h && rc.w * rc.h < skip.w * skip.h * 1.6) return; // the target's own box
    out.push(rc);
  });
  if (isPhoneLayout(view.vw, view.vh, view.coarse)) out.push(...phoneRects(view.vw, view.vh).filter((r) => r.id === "joystick-hint"));
  return out;
}

export interface CoachButton {
  label: string;
  onClick: () => void;
  primary?: boolean;
}

export interface CoachProps {
  /** Selectors of the thing to ring; empty = a free card with no ring. */
  targets: string[];
  scrim?: boolean;
  variant?: "wood" | "paper";
  label: string;
  title?: string;
  text: string;
  /** "2/4" */
  progress?: string;
  sparkle?: boolean;
  /** An icon / animation shown above the title (the pottery guide's hand). */
  visual?: ReactNode;
  /** Card width override (px), e.g. a narrow card on a short landscape screen. */
  width?: number;
  buttons: CoachButton[];
  /** The visitor pressed the real target. */
  onPress?: () => void;
  /** Selectors of the fixed UI the card must not cover. */
  avoid?: string[];
}

const DEFAULT_AVOID = ['[data-hud]:not([data-hud="onboarding"])'];
const ARROW: Record<Exclude<Side, "free">, string> = { below: "▲", above: "▼", right: "◀", left: "▶" };

export function Coach({ targets, scrim, variant = "wood", label, title, text, progress, sparkle, visual, width, buttons, onPress, avoid = DEFAULT_AVOID }: CoachProps) {
  const view = useView();
  const card = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [lay, setLay] = useState<{ tgt: Resolved | null; avoid: Rect[] }>({ tgt: null, avoid: [] });
  const key = targets.join("|");
  const pressRef = useRef(onPress);
  useEffect(() => {
    pressRef.current = onPress;
  });

  useEffect(() => {
    if (!view) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const tgt = targets.length ? resolveTarget(targets) : null;
      const next = { tgt, avoid: liveAvoid(avoid, view, tgt?.rect ?? null) };
      setLay((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    queue();
    const poll = window.setInterval(queue, 400); // menus open and close, the minimap resizes
    window.addEventListener("resize", queue);
    window.visualViewport?.addEventListener("resize", queue);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearInterval(poll);
      window.removeEventListener("resize", queue);
      window.visualViewport?.removeEventListener("resize", queue);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, key, avoid.join("|")]);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const read = () => setSize((p) => (p.w === el.offsetWidth && p.h === el.offsetHeight ? p : { w: el.offsetWidth, h: el.offsetHeight }));
    read();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [view, text, title]);

  // the visitor pressed the real thing
  useEffect(() => {
    if (!targets.length) return;
    const sel = targets.join(",");
    const on = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.(sel) || (lay.tgt?.viaMenu && t?.closest?.(MENU_BTN))) pressRef.current?.();
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, [targets, lay.tgt?.viaMenu]);

  // the card is on screen: hide the "Click me for a guide" chip
  useEffect(() => {
    useOnboarding.setState({ showing: true });
    return () => useOnboarding.setState({ showing: false });
  }, []);

  if (!view) return null;
  const phone = isPhoneLayout(view.vw, view.vh, view.coarse);
  const w = width ? Math.min(width, view.vw - 24) : phone && view.vh > 500 ? view.vw - 24 : Math.min(380, view.vw - 24);
  const maxH = Math.round(view.vh * 0.6);
  const cw = size.w || w;
  const ch = Math.min(size.h || 160, maxH);
  const tgt = lay.tgt;
  const placed = placeCard(tgt?.rect ?? null, { w: cw, h: ch }, view.vw, view.vh, lay.avoid);
  const ring = tgt ? holeRect(tgt.rect, 5) : null;
  const mode = ringMode(view.reduced);
  const body = tgt?.viaMenu && !text.includes("⋯") ? `${text} It's inside the ⋯ menu.` : text;
  const side = placed.side;
  const hole = tgt && scrim ? holeRect(tgt.rect, 8) : null;
  const arrowStyle = (() => {
    if (!ring || side === "free") return null;
    const cx = ring.x + ring.w / 2;
    const cy = ring.y + ring.h / 2;
    if (side === "below") return { left: cx - 14, top: ring.y + ring.h + 2 };
    if (side === "above") return { left: cx - 14, top: ring.y - 2 - 26 };
    if (side === "right") return { left: ring.x + ring.w + 2, top: cy - 13 };
    return { left: ring.x - 2 - 26, top: cy - 13 };
  })();

  return (
    <>
      {hole && (
        <div aria-hidden="true" data-scrim="" className={c.scrimWrap}>
          <div className={c.scrim} style={{ left: 0, top: 0, width: "100%", height: Math.max(0, hole.y) }} />
          <div className={c.scrim} style={{ left: 0, top: hole.y + hole.h, width: "100%", bottom: 0 }} />
          <div className={c.scrim} style={{ left: 0, top: hole.y, width: Math.max(0, hole.x), height: hole.h }} />
          <div className={c.scrim} style={{ left: hole.x + hole.w, top: hole.y, right: 0, height: hole.h }} />
        </div>
      )}
      {ring && <div aria-hidden="true" data-ring="" className={`${c.ring} ${mode === "pulse" ? c.pulse : ""}`} style={{ left: ring.x, top: ring.y, width: ring.w, height: ring.h }} />}
      {arrowStyle && side !== "free" && (
        <div aria-hidden="true" data-arrow={side} className={`${c.arrow} ${mode === "pulse" ? c[`bounce_${side}`] : ""}`} style={arrowStyle}>
          {ARROW[side]}
        </div>
      )}
      <div
        ref={card}
        data-hud="onboarding"
        role="region"
        aria-label={label}
        style={{ left: placed.x, top: placed.y, width: w, maxHeight: maxH }}
        className={`${c.card} ${variant === "paper" ? c.paper : c.wood}`}
      >
        {sparkle && (
          <span aria-hidden="true" className={`${c.sparks} ${mode === "pulse" ? c.sparksOn : ""}`}>
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} style={{ ["--a" as string]: `${i * 36}deg`, animationDelay: `${(i % 5) * 60}ms` }}>
                ✨
              </i>
            ))}
          </span>
        )}
        {visual}
        {title && <p className={c.title}>{title}</p>}
        <p className={c.text} aria-live="polite">
          {body}
        </p>
        <div className={c.row}>
          {progress && <span className={c.progress}>({progress})</span>}
          {buttons.map((b) => (
            <button key={b.label} type="button" className={`${c.btn} ${b.primary ? c.primary : c.ghost}`} onClick={b.onClick}>
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

