"use client";

// step39: the town's "Quick welcome": six short steps in a guide card, with a pulsing ring on the thing it talks about.
// Runs once (flag onboarded-v1); pauses (never ends) while the world is busy; replay from "❓ Help" or by typing "help".
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorld } from "@/store/world";
import { play } from "@/lib/sound";
import { useBagh } from "../baghchal/store";
import { danceClock } from "../dance/danceWarm";
import { usePassport } from "../passport/store";
import { startQuickTour } from "../robot/actions";
import { bubbleRect, blockedReason, isPhoneLayout, nextStep, ONBOARD_KEY, ringMode, shouldStart, START_DELAY_MS, writeFlag, type StorageLike } from "./rules";
import { REPLAY_EVENT, STEPS } from "./steps";
import { useOnboarding } from "./store";
import s from "./onboarding.module.css";

export { useOnboarding };

let shownThisSession = false; // blocked storage: show only once per page session

const store = (): StorageLike => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const rectOk = (r: DOMRect) => r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;

/** Rects to ring: each selector's element; if it is hidden (phone ⋯ menu closed) point at the ⋯ button instead. */
function ringRects(selectors: string[]): DOMRect[] {
  const out: DOMRect[] = [];
  const seen = new Set<Element>();
  for (const sel of selectors) {
    let el = document.querySelector(sel);
    if (el && !rectOk(el.getBoundingClientRect())) el = el.closest(".ph-menu") ? document.querySelector('[data-hud="menu-button"]') : null;
    if (!el || seen.has(el)) continue;
    const r = el.getBoundingClientRect();
    if (!rectOk(r)) continue;
    seen.add(el);
    out.push(r);
  }
  return out;
}

function Rings({ selectors, reduced }: { selectors: string[]; reduced: boolean }) {
  const [rects, setRects] = useState<{ l: number; t: number; w: number; h: number }[]>([]);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const next = ringRects(selectors).map((r) => ({ l: r.left - 5, t: r.top - 5, w: r.width + 10, h: r.height + 10 }));
      setRects((p) => (p.length === next.length && p.every((q, i) => q.l === next[i].l && q.t === next[i].t && q.w === next[i].w && q.h === next[i].h) ? p : next));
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
  }, [selectors]);
  const mode = ringMode(reduced);
  return (
    <>
      {rects.map((r, i) => (
        <div key={i} aria-hidden="true" className={`${s.ring} ${mode === "pulse" ? s.pulse : s.static}`} style={{ left: r.l, top: r.t, width: r.w, height: r.h }} />
      ))}
    </>
  );
}

const btn = "pointer-events-auto min-h-[44px] rounded-full px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

export default function Onboarding() {
  const [step, setStep] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [view, setView] = useState<{ vw: number; vh: number; coarse: boolean; reduced: boolean } | null>(null);
  const pending = useRef(false); // the automatic first-visit start is still waiting
  const quietSince = useRef<number | null>(null);
  const replaying = useRef(false); // a visitor-asked replay is not held back by the spawn dance or an info card

  // first visit?
  useEffect(() => {
    if (shouldStart({ loaded: true, hasCharacter: true, pickerOpen: false, cinema: null, cameraMode: "follow", baghOpen: false, dancing: false, shownThisSession }, store())) {
      pending.current = true;
      useOnboarding.setState({ active: true });
    }
  }, []);

  useEffect(() => {
    const measure = () =>
      setView({ vw: window.innerWidth, vh: window.innerHeight, coarse: window.matchMedia("(pointer: coarse)").matches, reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const finish = useCallback(() => {
    writeFlag(store(), ONBOARD_KEY);
    shownThisSession = true;
    pending.current = false;
    replaying.current = false;
    setStep(null);
    setPaused(false);
    useOnboarding.setState({ active: false });
  }, []);

  // replay ("❓ Help", the word "help")
  useEffect(() => {
    const on = () => {
      pending.current = false;
      replaying.current = true;
      setPaused(false);
      setStep(0);
      useOnboarding.setState({ active: true });
    };
    window.addEventListener(REPLAY_EVENT, on);
    return () => window.removeEventListener(REPLAY_EVENT, on);
  }, []);

  // start when the world has been quiet for a moment; pause (not end) while it is busy
  useEffect(() => {
    const tick = () => {
      const w = useWorld.getState();
      const state = {
        loaded: w.loaded,
        hasCharacter: !!w.character,
        pickerOpen: w.pickerOpen,
        cinema: w.cinema,
        cameraMode: w.cameraMode,
        baghOpen: useBagh.getState().phase !== "off",
        dancing: danceClock.active && !replaying.current,
        shownThisSession,
      };
      const busy = blockedReason(state) !== null || (!!w.info && !replaying.current) || usePassport.getState().open || w.tourActive;
      const now = performance.now();
      if (busy) quietSince.current = null;
      else quietSince.current ??= now;
      const quiet = quietSince.current !== null ? now - quietSince.current : 0;
      if (pending.current && !busy && quiet >= START_DELAY_MS && shouldStart(state, store())) {
        pending.current = false;
        setStep(0);
      }
      setPaused((p) => busy || (p && quiet < 600));
    };
    const id = window.setInterval(tick, 300);
    return () => window.clearInterval(id);
  }, []);

  // steps that wait for the visitor to do the thing
  useEffect(() => {
    if (step === null || paused) return;
    const kind = STEPS[step].advanceOn;
    if (!kind) return;
    const w0 = useWorld.getState();
    const seq0 = w0.interruptSeq;
    const custom0 = w0.viewCustom;
    let t = 0;
    const unsub = useWorld.subscribe((w) => {
      const hit = kind === "walk" ? w.interruptSeq !== seq0 && !w.tourActive : w.viewCustom && !custom0;
      if (hit && !t) t = window.setTimeout(() => setStep((i) => (i === step ? nextStep(i, STEPS.length) : i)), 900);
    });
    return () => {
      unsub();
      window.clearTimeout(t);
    };
  }, [step, paused]);

  const next = useCallback(() => {
    play("paper.turn");
    setStep((i) => (i === null ? i : nextStep(i, STEPS.length)));
  }, []);

  useEffect(() => {
    if (step === null || paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, paused, finish]);

  const showing = step !== null && !paused && !!view;
  useEffect(() => {
    useOnboarding.setState({ showing });
    return () => useOnboarding.setState({ showing: false });
  }, [showing]);
  if (step === null || paused || !view) return null;
  const cur = STEPS[step];
  const phone = isPhoneLayout(view.vw, view.vh, view.coarse);
  const text = view.coarse ? cur.phone : cur.desktop;
  const last = step === STEPS.length - 1;
  const r = phone ? bubbleRect(view.vw, view.vh) : null;
  const style = r ? { left: r.x, top: r.y, width: r.w, maxHeight: r.h } : undefined;
  return (
    <>
      <Rings selectors={view.coarse ? cur.ring.phone : cur.ring.desktop} reduced={view.reduced} />
      <div
        data-hud="onboarding"
        role="region"
        aria-label="Quick welcome"
        style={style}
        className={`pointer-events-auto absolute z-30 flex flex-col gap-2 overflow-auto rounded-xl border-2 border-[#c9a227] bg-[#3e2416] p-3 text-[#fbe9b7] shadow-lg ${
          phone ? "" : "bottom-[92px] left-1/2 w-[min(380px,calc(100vw-2rem))] -translate-x-1/2"
        }`}
      >
        <p className="flex items-start gap-2 text-sm leading-snug" aria-live="polite">
          <span aria-hidden="true">🤖</span>
          <span>{text}</span>
        </p>
        <div className="flex items-center gap-2">
          <span className="mr-auto text-xs opacity-80">
            ({step + 1}/{STEPS.length})
          </span>
          {last ? (
            <>
              <button
                type="button"
                className={`${btn} bg-[#c9a227] text-[#3a2419]`}
                onClick={() => {
                  finish();
                  startQuickTour();
                }}
              >
                🧭 Quick tour
              </button>
              <button type="button" className={`${btn} border border-[#c9a227]`} onClick={finish}>
                Done
              </button>
            </>
          ) : (
            <>
              <button type="button" className={`${btn} border border-[#c9a227]`} onClick={finish}>
                Skip
              </button>
              <button type="button" className={`${btn} bg-[#c9a227] text-[#3a2419]`} onClick={next}>
                Next
              </button>
            </>
          )}
        </div>
      </div>
    </>
  );
}
