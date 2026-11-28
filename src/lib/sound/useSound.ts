"use client";

import { useEffect } from "react";
import { armGate, withEngine } from "./gate";
import { loop, play, setMode, cycleMode } from "./index";
import { useSoundMode } from "./mode";

/** Mode + actions for components. Arms the first-gesture gate. */
export function useSound() {
  const mode = useSoundMode();
  useEffect(() => {
    armGate();
  }, []);
  return { mode, play, loop, setMode, cycle: cycleMode };
}

/** A quiet looping bed while the component is mounted (starts after the first gesture). */
export function useSoundBed(id: string, vol: number) {
  useEffect(() => {
    armGate();
    const stop = loop(id, { fadeIn: 3, vol });
    return () => stop(1.5);
  }, [id, vol]);
}

/** A rare distant bell: one timeout chain (40-70 s), paused while the tab is hidden, cleared on unmount. */
export function useSoundBellChain(id: string, vol: number) {
  useEffect(() => {
    let t = 0;
    const next = () => {
      t = window.setTimeout(() => {
        if (!document.hidden) play(id, { vol });
        next();
      }, 40000 + Math.random() * 30000);
    };
    next();
    return () => window.clearTimeout(t);
  }, [id, vol]);
}

/** Town only: subscribe the engine to the world store (info panel, toasts) once sound is unlocked. */
export function useWorldSounds() {
  useEffect(() => {
    withEngine((e) => void e.wireStore());
  }, []);
}
