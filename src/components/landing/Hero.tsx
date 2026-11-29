"use client";

import { useEffect, useRef } from "react";
import { todAt } from "@/lib/time/clock";
import s from "./landing.module.css";

const FLAGS = Array.from({ length: 30 }, (_, i) => i);
const DUST = 36;

/** The living picture of the real town behind everything: photo (by time of day), drifting clouds, golden dust, diyo glows, prayer flags. */
export function Hero() {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);

  // Everything endless (push-in, clouds, flags, shimmer, dust) waits for load + idle, then data-live switches it on.
  useEffect(() => {
    const root = box.current?.closest<HTMLElement>("[data-time-root]");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    const go = () => {
      const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      const on = () => {
        root.dataset.live = "1";
        window.dispatchEvent(new Event("landing-live"));
      };
      if (idle) idle(on, { timeout: 3000 });
      else t = window.setTimeout(on, 1500);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      window.removeEventListener("load", go);
      window.clearTimeout(t);
      delete root.dataset.live;
    };
  }, []);

  // The clock flows on this page too: when the band changes, the picture just left fades out on top of the new one.
  useEffect(() => {
    const root = box.current?.closest<HTMLElement>("[data-time-root]");
    let last = root?.dataset.tod;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onTime = (e: Event) => {
      const next = todAt((e as CustomEvent<number>).detail);
      const f = from.current;
      if (f && last && next !== last && !reduced) {
        f.style.transition = "none";
        f.dataset.from = last;
        f.style.opacity = "1";
        void f.offsetWidth;
        f.style.transition = "opacity 1.2s ease";
        f.style.opacity = "0";
      }
      last = next;
    };
    window.addEventListener("world-time", onTime);
    return () => window.removeEventListener("world-time", onTime);
  }, []);

  // Parallax (<= 12 px, overlays only): mouse on desktop, device tilt on phones.
  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const apply = () => {
      raf = 0;
      el.style.setProperty("--px", x.toFixed(3));
      el.style.setProperty("--py", y.toFixed(3));
    };
    const set = (nx: number, ny: number) => {
      x = Math.max(-1, Math.min(1, nx));
      y = Math.max(-1, Math.min(1, ny));
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onMove = (e: PointerEvent) => set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma != null && e.beta != null) set(e.gamma / 30, (e.beta - 45) / 30);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("deviceorientation", onTilt, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("deviceorientation", onTilt);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Golden dust: <= 40 soft dots on one canvas; stops when the tab is hidden; none under reduced motion.
  useEffect(() => {
    const c = cv.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let w = 0;
    let h = 0;
    const size = () => {
      w = c.width = window.innerWidth;
      h = c.height = window.innerHeight;
    };
    size();
    const ps = Array.from({ length: DUST }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.2, v: 0.012 + Math.random() * 0.03, ph: Math.random() * 6.28, a: 0.25 + Math.random() * 0.5 }));
    let raf = 0;
    let t0 = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      ctx.clearRect(0, 0, w, h);
      for (const p of ps) {
        p.y -= p.v * dt;
        p.ph += dt;
        if (p.y < -0.02) {
          p.y = 1.02;
          p.x = Math.random();
        }
        const px = (p.x + Math.sin(p.ph * 0.7) * 0.012) * w;
        const tw = 0.6 + 0.4 * Math.sin(p.ph * 2);
        ctx.fillStyle = `rgba(255, 214, 120, ${(p.a * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, p.y * h, p.r, 0, 6.283);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && live) {
        t0 = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const root = c.closest<HTMLElement>("[data-time-root]");
    let live = !!root?.dataset.live;
    const onLive = () => {
      live = true;
      run();
    };
    if (!live) window.addEventListener("landing-live", onLive, { once: true });
    run();
    document.addEventListener("visibilitychange", run);
    window.addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("resize", size);
      window.removeEventListener("landing-live", onLive);
    };
  }, []);

  return (
    <>
      <div ref={box} className={s.hero} aria-hidden="true">
        <div className={s.stage}>
          <div className={s.pic} />
          <div ref={from} className={s.picFrom} />
        </div>
        <div className={s.clouds}>
          <i className={s.cloudA} />
          <i className={s.cloudB} />
        </div>
        <i className={s.diyo} />
        <canvas ref={cv} className={s.dust} />
        <div className={s.veil} />
      </div>
      <div className={s.flags} aria-hidden="true">
        <i className={s.string} />
        {FLAGS.map((i) => (
          <b key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
    </>
  );
}
