"use client";

import type { ReactNode } from "react";
import { useSoundBed } from "@/lib/sound/useSound";
import s from "./landing.module.css";

/** The greeting block (real text from the first byte; the reveal is pure CSS and off under reduced motion) plus the quiet wind bed. */
export function Greeting({ children }: { children: ReactNode }) {
  useSoundBed("bed.wind", 0.04);
  return <div className={s.greeting}>{children}</div>;
}
