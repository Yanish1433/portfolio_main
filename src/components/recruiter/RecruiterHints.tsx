"use client";

// step42: three one-time arrow guides for the recruiter book (book paper + gold ink): the page-turn corner, the ribbons, Contact.
// No focus, no key handlers: the book's own ← / → keys keep working. Flag: onboarded-recruiter-v2.
import { useEffect, useRef, useState } from "react";
import { play } from "@/lib/sound";
import { Coach } from "@/components/world/onboarding/Coach";
import { RECRUITER_HINTS, RECRUITER_KEY, recruiterHintsDue, writeFlag, type StorageLike } from "@/components/world/onboarding/rules";

const store = (): StorageLike => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const FOLIO = '[data-tour="folio"]';
const AVOID = ["[data-robot-wrap]", 'nav[aria-label="Chapters"]', '[data-hud]:not([data-hud="onboarding"])'];

interface Hint {
  title: string;
  text: string;
  targets: string[];
}

export const HINTS: Hint[] = [
  { title: "Turn the page", text: "Turn the page here, or swipe / press ← →.", targets: ['[data-corner="next"]', FOLIO] },
  { title: "Chapters", text: "Jump to any chapter.", targets: ['nav[aria-label="Chapters"]', FOLIO] },
  { title: "Contact", text: "Contact is here.", targets: ['a[href="#contact"]', FOLIO] },
];
export const HINT_TEXT = HINTS.map((h) => h.text);

/** `active`: the cover is gone. `idx`: the current page (any turn advances step 1). `onContact`: jump to the Contact page. */
export function RecruiterHints({ active, idx, onContact }: { active: boolean; idx: number; onContact: () => void }) {
  const [i, setI] = useState(0);
  const [done, setDone] = useState(() => (typeof window === "undefined" ? true : !recruiterHintsDue(store())));
  const idx0 = useRef(idx);

  // step 1 moves on when the page really turns (corner, swipe, ← →, a ribbon: all count)
  useEffect(() => {
    if (!active || done || i !== 0 || idx === idx0.current) return;
    const t = window.setTimeout(() => setI(1), 500);
    return () => window.clearTimeout(t);
  }, [active, done, i, idx]);

  if (!active || done) return null;
  const finish = () => {
    writeFlag(store(), RECRUITER_KEY);
    setDone(true);
  };
  const next = () => {
    play("paper.turn");
    setI((n) => Math.min(n + 1, RECRUITER_HINTS - 1));
  };
  const last = i === RECRUITER_HINTS - 1;
  const h = HINTS[i];
  return (
    <Coach
      key={i}
      variant="paper"
      label="Quick guide"
      title={h.title}
      text={h.text}
      progress={`${i + 1}/${RECRUITER_HINTS}`}
      targets={h.targets}
      avoid={AVOID}
      onPress={i === 1 ? next : undefined}
      buttons={
        last
          ? [
              { label: "Done", onClick: finish },
              {
                label: "Go to Contact",
                primary: true,
                onClick: () => {
                  onContact();
                  finish();
                },
              },
            ]
          : [
              { label: "Skip", onClick: finish },
              { label: "Next ▶", primary: true, onClick: next },
            ]
      }
    />
  );
}
