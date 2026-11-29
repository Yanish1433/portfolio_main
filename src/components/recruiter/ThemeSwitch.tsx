"use client";

import { useEffect, useRef, useState } from "react";
import { pillClass } from "@/components/book";
import { applyRecruiterTheme, readSavedTheme, saveTheme, type RecruiterTheme } from "./recruiterTheme";

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** The recruiter page's only time control: 🌙 Night / ☀ Day. Default Night, remembered on this device. */
export function ThemeSwitch() {
  const [theme, setTheme] = useState<RecruiterTheme>("night");
  const ref = useRef<HTMLButtonElement>(null);
  const host = () => ref.current?.closest<HTMLElement>("[data-time-root]") ?? null;

  useEffect(() => {
    const t = readSavedTheme(store());
    setTheme(t);
    applyRecruiterTheme(host(), t);
  }, []);

  const toggle = () => {
    const next: RecruiterTheme = theme === "night" ? "day" : "night";
    setTheme(next);
    applyRecruiterTheme(host(), next);
    saveTheme(store(), next);
  };
  const night = theme === "night";
  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-pressed={night}
      aria-label={night ? "Night view on. Switch to day" : "Day view on. Switch to night"}
      title={night ? "Switch to day" : "Switch to night"}
      className={pillClass("h-11 min-w-11 gap-1.5 sm:h-10")}
    >
      <span aria-hidden="true">{night ? "🌙" : "☀"}</span>
      <span>{night ? "Night" : "Day"}</span>
    </button>
  );
}
