"use client";

// step42: the town tutorial: a heading card that points at ❓ Help, then 4 coach marks, then an end card.
// Runs once (flag onboarded-v2); pauses (never ends) while the world is busy; replay from the Help panel or by typing "help".
import { useCallback, useEffect, useRef, useState } from "react";
import { useWorld } from "@/store/world";
import { play } from "@/lib/sound";
import { useBagh } from "../baghchal/store";
import { danceClock } from "../dance/danceWarm";
import { usePassport } from "../passport/store";
import { blockedReason, nextStep, ONBOARD_KEY, shouldStart, START_DELAY_MS, writeFlag, type StorageLike } from "./rules";
import { Coach, useView } from "./Coach";
import { REPLAY_EVENT, STEPS, TUTORIAL_STEPS } from "./steps";
import { useHelp, useOnboarding } from "./store";

export { useOnboarding };

let shownThisSession = false; // blocked storage: show only once per page session

const store = (): StorageLike => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const GLOW_MS = 5200;

export default function Onboarding() {
  const [step, setStep] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const view = useView();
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

  /** `celebrate`: the end card was finished, so ❓ Help glows softly for a few seconds. */
  const finish = useCallback((celebrate = false) => {
    writeFlag(store(), ONBOARD_KEY);
    shownThisSession = true;
    pending.current = false;
    replaying.current = false;
    setStep(null);
    setPaused(false);
    useOnboarding.setState({ active: false });
    if (celebrate) {
      useHelp.setState({ glow: true });
      window.setTimeout(() => useHelp.setState({ glow: false }), GLOW_MS);
    }
  }, []);

  // replay (Help panel, the word "help")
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
      // panels (info card, passport, Help), dance, eagle and the town tour all pause it; closing them brings the card back
      const busy = blockedReason(state) !== null || (!!w.info && !replaying.current) || usePassport.getState().open || useHelp.getState().open || w.tourActive;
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

  // steps that wait for the visitor to do the thing (walk, look); "press" steps are handled by the coach mark
  useEffect(() => {
    if (step === null || paused) return;
    const kind = STEPS[step].advanceOn;
    if (kind !== "walk" && kind !== "look") return;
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

  if (step === null || paused || !view) return null;
  const cur = STEPS[step];
  const last = step === STEPS.length - 1;
  const targets = view.coarse ? cur.target.phone : cur.target.desktop;
  const text = view.coarse ? cur.phone : cur.desktop;
  const buttons = last
    ? [{ label: "Start exploring", primary: true, onClick: () => finish(true) }]
    : [
        { label: "Skip", onClick: () => finish() },
        { label: step === 0 ? "Start ▶" : "Next ▶", primary: true, onClick: next },
      ];
  return (
    <Coach
      key={step}
      label="Quick tutorial"
      title={cur.title}
      text={text}
      progress={step > 0 && !last ? `${step}/${TUTORIAL_STEPS}` : undefined}
      targets={targets}
      scrim={cur.scrim}
      sparkle={last}
      buttons={buttons}
      onPress={cur.advanceOn === "press" ? next : undefined}
    />
  );
}
