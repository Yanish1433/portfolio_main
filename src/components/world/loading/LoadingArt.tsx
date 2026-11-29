import type { CSSProperties } from "react";
import s from "./loading.module.css";
import type { Tod } from "@/lib/time/clock";
import { litDots, stepAt, WELCOME } from "./progress";

/** The loading screen: pure black, a gold diyo in the centre with a ring of 8 dots (one per passport place)
 *  that light up with the real progress, the step line, a thin gold bar with a moving shine and the %.
 *  `pct` null = unknown (static route fallback). `tip`/`tod` are kept for API compat. */
export function LoadingArt({ pct = null, fading = false }: { pct?: number | null; tip?: string; fading?: boolean; tod?: Tod }) {
  const lit = litDots(pct);
  const done = pct !== null && pct >= 100;
  return (
    <div className={`${s.card} ${fading ? s.fade : ""} ${done ? s.done : ""}`} role="status" aria-live="polite">
      <div className={s.lamp} aria-hidden="true">
        <div className={s.ring}>
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className={`${s.dot} ${i < lit ? s.on : ""}`} style={{ "--i": i } as CSSProperties} />
          ))}
        </div>
        <div className={s.glow} />
        <div className={s.flame} />
        <div className={s.bowl} />
      </div>
      <p className={s.title}>{done ? WELCOME : "Building Yanish's portfolio…"}</p>
      <p className={s.step}>{done ? " " : stepAt(pct)}</p>
      <div
        className={`${s.track} ${pct === null ? s.indet : ""}`}
        role="progressbar"
        aria-label="Loading the town"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
      >
        <div className={s.fill} style={pct === null ? undefined : ({ "--pct": `${pct}%` } as CSSProperties)} />
      </div>
      <p className={s.pct}>{pct === null ? " " : `${pct}%`}</p>
    </div>
  );
}
