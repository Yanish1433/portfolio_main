"use client";

// step39: three one-time hints for the recruiter book, a small card in the book's colours. No focus, no key handlers:
// the book's own ← / → keys keep working. Flag: onboarded-recruiter-v1.
import { useState } from "react";
import { play } from "@/lib/sound";
import { RECRUITER_HINTS, RECRUITER_KEY, recruiterHintsDue, writeFlag, type StorageLike } from "@/components/world/onboarding/rules";

const store = (): StorageLike => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const HINT_TEXT = ["Swipe, tap a page corner, or use ← → to turn pages.", "Ribbons and Contents jump to a chapter.", "Contact is the last page."];

/** `active`: the cover is gone. `onContact`: jump to the Contact page (the same path as the Contact ribbon). */
export function RecruiterHints({ active, onContact }: { active: boolean; onContact: () => void }) {
  const [i, setI] = useState(0);
  const [done, setDone] = useState(() => (typeof window === "undefined" ? true : !recruiterHintsDue(store())));
  if (!active || done) return null;
  const finish = () => {
    writeFlag(store(), RECRUITER_KEY);
    setDone(true);
  };
  const last = i === RECRUITER_HINTS - 1;
  return (
    <div data-hud="recruiter-hint" role="status" className="pointer-events-auto fixed bottom-4 left-1/2 z-50 flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2 rounded-xl border-2 border-[#c9a227] bg-[#3e2416] p-3 text-[#fbe9b7] shadow-lg">
      <p className="text-sm leading-snug">
        {HINT_TEXT[i]}
        {last && (
          <>
            {" "}
            <button
              type="button"
              className="min-h-[44px] underline"
              onClick={() => {
                onContact();
                finish();
              }}
            >
              Go to Contact
            </button>
          </>
        )}
      </p>
      <div className="flex justify-end">
        <button
          type="button"
          className="min-h-[44px] rounded-full bg-[#c9a227] px-4 text-sm font-semibold text-[#3a2419] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          onClick={() => {
            if (last) finish();
            else {
              play("paper.turn");
              setI(i + 1);
            }
          }}
        >
          Got it ({i + 1}/{RECRUITER_HINTS})
        </button>
      </div>
    </div>
  );
}
