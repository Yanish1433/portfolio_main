"use client";

// step45: the first-time shaping guide. One coach card (the town's dark-wood look) with an animated hand: wider, narrower, taller, fire.
// It never covers the clay (the clay's screen box is an `avoid` rect) and replaces the HUD's own instruction lines while it shows.
import { useEffect, useRef, useState } from "react";
import { Coach, useView } from "../onboarding/Coach";
import { potteryCam } from "./potteryCam";
import { DEBOUNCE_MS, GUIDE_COPY, GUIDE_STEPS, finishGuide, guideDue, nextGuideStep, shapeOf, stepDone, type Shape } from "./guideRules";
import { potteryCtl, usePottery, usePotteryGuide } from "./potteryStore";
import g from "./guide.module.css";

const CLAY_MARK = "pottery-clay";

function Hand({ step, reduced }: { step: (typeof GUIDE_STEPS)[number]; reduced: boolean }) {
  const dir = step === "wider" ? g.right : step === "narrower" ? g.left : step === "taller" ? g.up : g.fire;
  const glyph = step === "wider" ? "👆" : step === "narrower" ? "👆" : step === "taller" ? "👆" : "🔥";
  const arrow = step === "wider" ? "→" : step === "narrower" ? "←" : step === "taller" ? "↑" : "";
  return (
    <span className={g.hand} aria-hidden="true">
      {!reduced && step !== "fire" && <i className={`${g.trail} ${step === "taller" ? g.trailUp : ""}`} />}
      <span className={`${g.finger} ${reduced ? "" : dir}`}>{glyph}</span>
      {arrow && <span style={{ marginLeft: 6, color: "#f3c64a", fontSize: 22 }}>{arrow}</span>}
    </span>
  );
}

export default function PotteryGuide() {
  const phase = usePottery((s) => s.phase);
  const view = useView();
  const [due, setDue] = useState<boolean | null>(null);
  const [i, setI] = useState(0);
  const [clay, setClay] = useState<typeof potteryCam.rect>(null);
  const base = useRef<Shape | null>(null);
  const lockUntil = useRef(0);

  useEffect(() => setDue(guideDue()), []);
  const live = due === true && phase === "shape";
  useEffect(() => {
    if (!live) return;
    usePotteryGuide.setState({ showing: true });
    return () => usePotteryGuide.setState({ showing: false });
  }, [live]);

  // tell the camera where the card sits, so it frames the clay in the space the card leaves
  const phoneish = !!view && (view.coarse || view.vw <= 700 || view.vh <= 500);
  const place = !live || !view || !phoneish ? null : view.vh <= 500 ? "side" : "top";
  useEffect(() => {
    potteryCam.guide = place;
    return () => {
      potteryCam.guide = null;
    };
  }, [place]);

  // advance when the visitor really does the gesture (the shape is read from the game, not React state)
  useEffect(() => {
    if (!live) return;
    base.current = null;
    lockUntil.current = performance.now() + DEBOUNCE_MS;
    const id = window.setInterval(() => {
      setClay((p) => {
        const r = potteryCam.rect;
        return !r || (p && Math.abs(p.x - r.x) + Math.abs(p.y - r.y) + Math.abs(p.w - r.w) + Math.abs(p.h - r.h) < 2) ? p : r;
      });
      const c = potteryCtl.shape?.();
      if (!c) return;
      const now = shapeOf(c);
      if (!base.current) base.current = now;
      if (performance.now() < lockUntil.current) return;
      if (stepDone(GUIDE_STEPS[i], base.current, now)) {
        const n = nextGuideStep(i);
        if (n === null) return;
        setI(n);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [live, i]);
  useEffect(() => {
    base.current = null;
    lockUntil.current = performance.now() + DEBOUNCE_MS;
  }, [i]);

  // firing (or the result) ends the guide for good
  useEffect(() => {
    if (due === true && (phase === "firing" || phase === "result")) {
      finishGuide();
      setDue(false);
    }
  }, [phase, due]);

  if (!live || !view) return null;
  const step = GUIDE_STEPS[i];
  const copy = GUIDE_COPY[step];
  const short = view.vh <= 500;
  const phone = view.touch; // step46: words follow the device (touch-only), not the width
  const text = phone ? copy.phone : copy.desktop;
  const skip = () => {
    finishGuide();
    setDue(false);
  };
  return (
    <>
      {clay && <div aria-hidden="true" data-hud={CLAY_MARK} style={{ position: "fixed", left: clay.x, top: clay.y, width: clay.w, height: clay.h, pointerEvents: "none", opacity: 0 }} />}
      <Coach
        label="Pottery guide"
        title={copy.title}
        visual={short ? undefined : <Hand step={step} reduced={view.reduced} />}
        width={short ? 300 : undefined}
        text={!phone && copy.hint ? `${text}  (${copy.hint})` : text}
        progress={`${i + 1}/${GUIDE_STEPS.length}`}
        targets={step === "fire" ? ['[data-tour="pot-fire"]'] : []}
        avoid={['[data-hud]:not([data-hud="onboarding"])']}
        buttons={[{ label: "Skip", onClick: skip }]}
      />
    </>
  );
}
