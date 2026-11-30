"use client";

// Mounted once in the Overlay's bottom dock: the "Play Bagh-Chal" button when standing at the board, and (lazy, on first use) the game's HUD.
import { lazy, Suspense, useEffect } from "react";
import { btnClass } from "@/components/book";
import { isTypingTarget } from "@/store/world";
import { bagh, inProgress, useBagh } from "./store";

const BaghChalHud = lazy(() => import("./BaghChalHud"));

export default function BaghChalHudHost() {
  const phase = useBagh((s) => s.phase);
  const near = useBagh((s) => s.near);
  const resume = useBagh(inProgress);

  // walking up: fetch the HUD and the game's chunks now, so pressing Play does not hitch on a first load
  useEffect(() => {
    if (!near) return;
    void import("./BaghChalHud");
    void import("./BaghChalGame");
  }, [near]);

  // E opens it too, like the other places
  useEffect(() => {
    if (!near) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyE" || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTypingTarget(e)) return;
      if (useBagh.getState().phase !== "off") return;
      e.preventDefault();
      bagh.open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [near]);

  return (
    <>
      {phase === "off" && near && (
        <button type="button" data-hud="bagh-prompt" className={btnClass(true, "pointer-events-auto min-h-[44px] !px-4 text-sm")} onClick={() => bagh.open()}>
          {resume ? "▶ Resume Bagh-Chal" : "▶ Play Bagh-Chal"} <span className="hidden opacity-70 sm:inline [@media(hover:none)_and_(pointer:coarse)]:!hidden">(E)</span>
        </button>
      )}
      {phase !== "off" && (
        <Suspense fallback={null}>
          <BaghChalHud />
        </Suspense>
      )}
    </>
  );
}
