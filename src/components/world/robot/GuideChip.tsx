"use client";

import { chipClass } from "@/components/book";
import { useTouchOnly } from "@/lib/device/touch";
import { useRobot } from "./robotStore";
import { openGuideNow } from "./actions";
import { useBagh } from "../baghchal/store";
import { useOnboarding } from "../onboarding/store";

/** The small default state of the robot guide: one tap opens the guide. A dot pulses when it has a tip. */
export default function GuideChip({ className = "" }: { className?: string }) {
  const hasTip = useRobot((s) => !!s.pendingTip);
  const baghOpen = useBagh((s) => s.phase !== "off"); // captain: no guide chip over the Bagh-Chal board
  const welcome = useOnboarding((s) => s.showing); // step39: not while the welcome card is open
  const touch = useTouchOnly();
  if (baghOpen || welcome) return null;
  return (
    <button
      type="button"
      data-robot-guide
      aria-label={touch ? "Tap me for a guide" : "Click me for a guide (H)"}
      onClick={() => openGuideNow()}
      className={chipClass(`pointer-events-auto relative cursor-pointer !min-h-0 !max-h-10 !px-3 !py-1 text-[13px] leading-tight ${className}`)}
      style={{ fontFamily: "Mukta, system-ui, sans-serif" }}
    >
      <span aria-hidden="true">🤖 </span>
      <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">Click me for a guide</span>
      <span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">Tap me for a guide</span>
      {hasTip && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-[#e8a33d] shadow-[0_0_6px_#ffae42]"
        />
      )}
    </button>
  );
}
