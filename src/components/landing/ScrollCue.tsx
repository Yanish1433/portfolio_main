"use client";

import { useEffect, useState } from "react";
import s from "./landing.module.css";

/** "Scroll to see what's inside": an in-flow link to #inside, hidden once the visitor has scrolled (one passive listener). */
export function ScrollCue() {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const on = () => setGone(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <a href="#inside" className={s.cue} data-gone={gone ? "true" : undefined} aria-hidden={gone ? "true" : undefined} tabIndex={gone ? -1 : undefined}>
      <span>Scroll to see what&rsquo;s inside</span>
      <svg className={s.cueArrow} viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </a>
  );
}
