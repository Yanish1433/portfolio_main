"use client";

// step41: the passport mission. The intro card (once per device), the "Mission complete" card (once), and the shake hook the
// tracker buttons use. The count is read from the passport store; nothing is stored twice.
import { useEffect, useRef, useState } from "react";
import { useWorld } from "@/store/world";
import { useBagh } from "../baghchal/store";
import { danceClock } from "../dance/danceWarm";
import { bubbleRect, isPhoneLayout, MISSION_DONE_KEY, MISSION_KEY, flagSet, START_DELAY_MS, writeFlag, type StorageLike } from "../onboarding/rules";
import { useOnboarding } from "../onboarding/store";
import { allCollected, countStamps } from "./logic";
import { IDLE_SHAKE_MS, SHAKE_MS, TOTAL, dots, idleShakeDue, isNewStamp, shouldShowComplete, shouldShowMission, type MissionState } from "./missionRules";
import { useMission } from "./missionStore";
import { usePassport } from "./store";
import s from "./passport.module.css";

const store = (): StorageLike => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

let introShown = false; // blocked storage: once per page session
let doneShown = false;

function snapshot(): MissionState {
  const w = useWorld.getState();
  return {
    loaded: w.loaded,
    hasCharacter: !!w.character,
    pickerOpen: w.pickerOpen,
    cinema: w.cinema,
    cameraMode: w.cameraMode,
    baghOpen: useBagh.getState().phase !== "off",
    dancing: danceClock.active,
    shownThisSession: false,
    onboardingActive: useOnboarding.getState().active,
    panelOpen: !!w.info || usePassport.getState().open || w.tourActive,
  };
}

/** True for SHAKE_MS after each new stamp, and (while 0 stamps) every ~45 s when idle. */
export function useAttention(): boolean {
  const [on, setOn] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const seen = useRef(usePassport.getState().last?.n ?? 0);
  useEffect(() => {
    const fire = () => {
      window.clearTimeout(timer.current);
      setOn(true);
      timer.current = window.setTimeout(() => setOn(false), SHAKE_MS);
    };
    const unsub = usePassport.subscribe((p) => {
      const n = p.last?.n ?? 0;
      if (isNewStamp(seen.current, n)) fire();
      seen.current = n;
    });
    const id = window.setInterval(() => {
      if (idleShakeDue(countStamps(usePassport.getState().stamps), snapshot(), useMission.getState().card !== "none")) fire();
    }, IDLE_SHAKE_MS);
    return () => {
      unsub();
      window.clearInterval(id);
      window.clearTimeout(timer.current);
    };
  }, []);
  return on;
}

/** Tracker label: "Mission 2/8" (the dots come from mission.dots). */
export const trackerText = (n: number) => `Mission ${n}/${TOTAL}`;
export const trackerDots = dots;

function useCardRect() {
  const [r, setR] = useState<React.CSSProperties | undefined>(undefined);
  useEffect(() => {
    const m = () => {
      const phone = isPhoneLayout(window.innerWidth, window.innerHeight, window.matchMedia("(pointer: coarse)").matches);
      if (!phone) return setR(undefined);
      const b = bubbleRect(window.innerWidth, window.innerHeight);
      setR({ left: b.x, top: window.innerHeight > 500 ? b.y + 10 : b.y, width: b.w, transform: "none" }); // portrait: clear of the minimap expand button
    };
    m();
    window.addEventListener("resize", m);
    return () => window.removeEventListener("resize", m);
  }, []);
  return r;
}

export default function Mission() {
  const card = useMission((m) => m.card);
  const stamps = usePassport((p) => p.stamps);
  const rect = useCardRect();
  const quiet = useRef<number | null>(null);
  const lastSeen = useRef(usePassport.getState().last?.n ?? 0);
  const n = countStamps(stamps);

  // has the mission been introduced on this device? (the tracker look follows it)
  useEffect(() => {
    if (flagSet(store(), MISSION_KEY)) useMission.setState({ started: true });
  }, []);

  // show the intro once the welcome is over and the world has been quiet for a moment
  useEffect(() => {
    const id = window.setInterval(() => {
      if (useMission.getState().card !== "none") return;
      const st = snapshot();
      const busy = !st.loaded || !st.hasCharacter || st.pickerOpen || !!st.cinema || st.cameraMode !== "follow" || st.baghOpen || st.dancing || st.onboardingActive || st.panelOpen;
      const now = performance.now();
      if (busy) quiet.current = null;
      else quiet.current ??= now;
      if (quiet.current !== null && now - quiet.current >= START_DELAY_MS && shouldShowMission(st, store(), introShown)) {
        introShown = true;
        writeFlag(store(), MISSION_KEY);
        useMission.setState({ started: true, card: "intro" });
      }
    }, 300);
    return () => window.clearInterval(id);
  }, []);

  // all 8 stamps: the completion card, once (the fanfare already plays in Passport)
  useEffect(() => {
    return usePassport.subscribe((p) => {
      const ln = p.last?.n ?? 0;
      if (!isNewStamp(lastSeen.current, ln)) return;
      lastSeen.current = ln;
      if (allCollected(p.stamps) && shouldShowComplete(p.stamps, store(), doneShown)) {
        doneShown = true;
        writeFlag(store(), MISSION_DONE_KEY);
        window.setTimeout(() => useMission.setState({ card: "done" }), 1400);
      }
    });
  }, []);

  useEffect(() => {
    if (card === "none") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useMission.setState({ card: "none" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card]);

  if (card === "none") return null;
  const close = () => useMission.setState({ card: "none" });
  const done = card === "done";
  return (
    <div className={s.mission} style={rect} role="dialog" aria-label={done ? "Mission complete" : "Mission"} data-hud="mission">
      <p className={s.missionTag}>{done ? "🎉 Mission complete!" : "🎯 MISSION"}</p>
      {done ? (
        <p className={s.missionLine}>You collected all {TOTAL} stamps. Bhaktapur Explorer!</p>
      ) : (
        <>
          <p className={s.missionLine}>Collect all {TOTAL} stamps in your Passport</p>
          <p className={s.missionSub}>Visit every place in the town.</p>
        </>
      )}
      <p className={s.missionDots} aria-label={`${done ? TOTAL : n} of ${TOTAL} stamps`}>
        <span aria-hidden="true">{dots(done ? TOTAL : n)}</span> <b>{done ? TOTAL : n} / {TOTAL}</b>
      </p>
      <button type="button" className={s.missionBtn} onClick={close} autoFocus>
        {done ? "Nice!" : "Start the mission"}
      </button>
    </div>
  );
}
