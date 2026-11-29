"use client";

import { useEffect, useRef } from "react";
import { PEEKS } from "./peekData";
import s from "./landing.module.css";

/** "What's inside": four muted loops that play only while in view (one at a time on phones); posters only under reduced motion / Save-Data. */
export function PeekStrip() {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    const vids = Array.from(ul.querySelectorAll("video"));
    // posters load lazily, just before a tile scrolls into view (they are not part of the first paint)
    const pio = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const v = e.target as HTMLVideoElement;
          if (e.isIntersecting && v.dataset.poster) {
            v.poster = v.dataset.poster;
            pio.unobserve(v);
          }
        }
      },
      { rootMargin: "300px" },
    );
    vids.forEach((v) => pio.observe(v));
    const still =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (still) return () => pio.disconnect();
    const phone = window.matchMedia("(max-width: 700px)");
    const ratio = new Map<HTMLVideoElement, number>();
    const settle = () => {
      let best: HTMLVideoElement | null = null;
      let bestR = 0.55;
      for (const v of vids) {
        const r = ratio.get(v) ?? 0;
        if (phone.matches && r > bestR) {
          best = v;
          bestR = r;
        }
      }
      for (const v of vids) {
        const r = ratio.get(v) ?? 0;
        const want = !document.hidden && (phone.matches ? v === best : r > 0.4);
        if (want) {
          if (!v.getAttribute("src")) v.src = v.dataset.src ?? "";
          void v.play().catch(() => {});
        } else v.pause();
      }
    };
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) ratio.set(e.target as HTMLVideoElement, e.isIntersecting ? e.intersectionRatio : 0);
        settle();
      },
      { threshold: [0, 0.4, 0.6, 0.8, 1] },
    );
    vids.forEach((v) => io.observe(v));
    document.addEventListener("visibilitychange", settle);
    phone.addEventListener("change", settle);
    return () => {
      io.disconnect();
      pio.disconnect();
      document.removeEventListener("visibilitychange", settle);
      phone.removeEventListener("change", settle);
      vids.forEach((v) => v.pause());
    };
  }, []);
  return (
    <section id="inside" className={s.peekSection} aria-labelledby="peek-h">
      <h2 id="peek-h" className={s.peekH}>
        What&rsquo;s inside
      </h2>
      <ul ref={list} className={s.peek}>
        {PEEKS.map((p) => (
          <li key={p.id}>
            <a href={p.href} className={s.tile} data-sound="off">
              <video data-src={p.clip} data-poster={p.poster} muted loop playsInline preload="none" tabIndex={-1} aria-hidden="true" width={640} height={400} />
              <span>{p.caption}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
