"use client";

// The mini-map: a hand-painted island (drawn once to two canvases, day + night, crossfaded by --glow) in a carved-wood
// ring with a gold mandala, a brass dharma-wheel compass that turns with the camera, brass coin icons for the places,
// a red Lakhey arrow for you, and an unrolling scroll for the big map. The art is never redrawn per frame: a 100 ms tick
// moves the arrow, turns the compass and eases --glow straight on DOM nodes (no React renders).
import { useTouchOnly } from "@/lib/device/touch";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isTypingTarget, useWorld } from "@/store/world";
import { avatarMotion, camRig, playerPos } from "../input";
import { FLY_IN_SECS, pickZone, type Ring } from "../cameraRig";
import { zones } from "../zones";
import { WORKSHOP_CAM_RING } from "../halls/workshopLayout";
import { themeState } from "../nepal/themeState";
import { usePassport } from "../passport/store";
import { GLYPH } from "./glyphs";
import { boundsFor, labelVisible, placeNames, shortLabel } from "./mapLabels";
import { ZONE_TARGETS } from "./mapData";
import { play } from "@/lib/sound";
import { goToSection } from "./goTo";
import { arrowDegrees, compassDegrees, hitZone, mapHidden, worldToMap } from "./mapMath";
import { paintMap } from "./paint";
import "./minimap.css";

const TICK_MS = 100; // ~10 fps
const PHONE = "(max-width: 640px)";
const subPhone = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePhone = () => useSyncExternalStore(subPhone, () => window.matchMedia(PHONE).matches, () => false);
const useNight = () => useSyncExternalStore(useWorld.subscribe, () => useWorld.getState().theme === "night", () => false);

const CAPTION = "Tap a place to walk there";
const RINGS: Ring[] = [...zones.map((z) => ({ id: z.id, x: z.ring[0], z: z.ring[1] })), ...(WORKSHOP_CAM_RING ? [WORKSHOP_CAM_RING] : [])];
const TARGETS = ZONE_TARGETS.map((t) => ({ id: t.id, x: t.x, y: t.y, text: shortLabel(t.name) }));
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Icon({ id, px }: { id: string; px: number }) {
  return (
    <svg viewBox="-6 -6 12 12" width={px} height={px} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={GLYPH[id] ?? GLYPH.about} />
    </svg>
  );
}

/** Gold mandala ring: 8 petals around the painted plate. */
function Mandala() {
  return (
    <svg viewBox="0 0 200 200" className="s28-mandala" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="84.5" fill="none" stroke="#e0b13a" strokeWidth="1.6" />
      <circle cx="100" cy="100" r="95" fill="none" stroke="#e0b13a" strokeWidth="1" opacity="0.8" />
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="100" cy="8" rx="4.2" ry="7" transform={`rotate(${i * 45} 100 100)`} fill="#e0b13a" stroke="#6b4a12" strokeWidth="0.8" />
      ))}
    </svg>
  );
}

/** Brass dharma wheel with a red N; the tick turns it with the camera. */
function Compass({ r }: { r: React.RefObject<SVGSVGElement | null> }) {
  return (
    <svg ref={r} viewBox="-20 -20 40 40" className="s28-compass s28-compass-ring" aria-hidden="true" focusable="false">
      <circle r="16" fill="#e0b13a" stroke="#6b4a12" strokeWidth="1.6" />
      <circle r="11.5" fill="#f3d77b" stroke="#6b4a12" strokeWidth="1" />
      {Array.from({ length: 8 }, (_, i) => (
        <line key={i} x1="0" y1="-11" x2="0" y2="11" stroke="#6b4a12" strokeWidth="1.4" transform={`rotate(${i * 22.5})`} />
      ))}
      <circle r="3" fill="#a67a1c" stroke="#6b4a12" strokeWidth="1" />
      <path d="M0 -19 L3.6 -13.5 L-3.6 -13.5 Z" fill="#d12a1a" stroke="#fff" strokeWidth="0.8" />
    </svg>
  );
}

/** Prayer flags (blue, white, red, green, yellow) on a sagging string. */
function Flags() {
  const cols = ["#2f6fd1", "#fbf3df", "#d12a1a", "#3a9a4a", "#e9b62e"];
  return (
    <svg className="s28-flags" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 1 Q100 7 200 1" fill="none" stroke="#3e2416" strokeWidth="0.8" />
      {Array.from({ length: 20 }, (_, i) => {
        const x = 5 + i * 9.5;
        const y = 1.2 + 3 * (1 - ((x - 100) / 100) ** 2);
        return <rect key={i} x={x} y={y} width="6.5" height="5" fill={cols[i % 5]} stroke="#3e2416" strokeWidth="0.3" />;
      })}
    </svg>
  );
}

/** One painted round map. `interactive` = coins that walk you there; otherwise it is only a picture (the phone mini-map is one button). */
function MapView({ big, interactive = true }: { big: boolean; interactive?: boolean }) {
  const plate = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const dayC = useRef<HTMLCanvasElement>(null);
  const nightC = useRef<HTMLCanvasElement>(null);
  const you = useRef<HTMLDivElement>(null);
  const youArrow = useRef<SVGSVGElement>(null);
  const compass = useRef<SVGSVGElement>(null);
  const coins = useRef<Record<string, HTMLButtonElement | null>>({});
  const [size, setSize] = useState(big ? 300 : 150);
  const [hot, setHot] = useState<string | null>(null);
  const [dpr, setDpr] = useState(1);
  const isNight = useNight();
  const guide = useWorld((s) => s.guide);
  const stamped = usePassport((s) => Object.keys(s.stamps).sort().join(","));
  const done = useMemo(() => new Set(stamped.split(",")), [stamped]);

  useEffect(() => {
    const el = plate.current;
    if (!el) return;
    const measure = () => {
      setSize((p) => (Math.abs(p - el.clientWidth) < 1 ? p : el.clientWidth));
      setDpr(Math.min(window.devicePixelRatio || 1, 2));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  // paint both layers once per size x pixel ratio (never per frame)
  useEffect(() => {
    if (!dayC.current || !nightC.current || size < 8) return;
    paintMap(dayC.current, size, dpr, false, { route: big });
    paintMap(nightC.current, size, dpr, true, { route: big });
  }, [size, dpr, big]);

  const labels = useMemo(() => (big ? placeNames(TARGETS, size, 16, boundsFor(size, 0)) : []), [size, big]);

  useEffect(() => {
    let last = "";
    let glow = -1;
    let zone: string | null = null;
    const tick = () => {
      if (document.hidden || !you.current || !youArrow.current) return;
      const g = themeState.t;
      if (Math.abs(g - glow) > 0.01) {
        glow = g;
        root.current?.style.setProperty("--glow", g.toFixed(2));
      }
      const [x, y] = worldToMap(playerPos.x, playerPos.z);
      zone = pickZone(playerPos.x, playerPos.z, RINGS, zone); // the same pick the camera uses (read-only)
      const yaw = compassDegrees(camRig.pos.x, camRig.pos.z, camRig.look.x, camRig.look.z).toFixed(0);
      const t = `${x.toFixed(1)} ${y.toFixed(1)} ${arrowDegrees(avatarMotion.heading).toFixed(0)} ${zone} ${yaw}`;
      if (t === last) return;
      last = t;
      you.current.style.left = `${((x / 200) * 100).toFixed(2)}%`;
      you.current.style.top = `${((y / 200) * 100).toFixed(2)}%`;
      youArrow.current.style.transform = `rotate(${arrowDegrees(avatarMotion.heading).toFixed(0)}deg)`;
      if (compass.current) compass.current.style.transform = `rotate(${yaw}deg)`;
      for (const tg of ZONE_TARGETS) {
        const el = coins.current[tg.id];
        if (el) el.dataset.here = String((tg.section.zone ?? tg.section.id) === zone);
      }
    };
    tick();
    const id = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const mapPoint = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 200, ((e.clientY - r.top) / r.height) * 200] as const;
  };
  const dest = guide ? ZONE_TARGETS.find((t) => t.id === guide.id) : undefined;
  const dot = big ? 14 : 10;
  const pct = (v: number) => `${(v / 200) * 100}%`;

  return (
    <div ref={root} className="s28-map" data-big={big} data-night={isNight} data-testid={big ? "big-map" : "mini-map"}>
      <div className="s28-wood" />
      <div className="s28-glowring" />
      <div
        ref={plate}
        className="s28-plate"
        onClick={
          interactive
            ? (e) => {
                const [px, py] = mapPoint(e);
                const h = hitZone(px, py, ZONE_TARGETS, 14);
                if (h) goToSection(h.section);
              }
            : undefined
        }
      >
        <div className="s28-art">
          <canvas ref={dayC} />
          <canvas ref={nightC} className="night" />
        </div>
        <div ref={you} className="s28-you" style={{ left: "50%", top: "50%" }} data-testid="you-are-here">
          <svg ref={youArrow} viewBox="-12 -12 24 24" width={dot * 2.2} height={dot * 2.2} aria-hidden="true" focusable="false">
            <path d="M0 -11 L7 8 L0 4 L-7 8 Z" fill="#d12a1a" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
            <circle r="3.4" fill="#d12a1a" stroke="#fff" strokeWidth="1.4" />
          </svg>
        </div>
        {interactive &&
          ZONE_TARGETS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                coins.current[t.id] = el;
              }}
              type="button"
              aria-label={`Go to ${t.name}`}
              data-show={labelVisible({ big, near: false, hover: hot === t.id })}
              onMouseEnter={() => setHot(t.id)}
              onMouseLeave={() => setHot(null)}
              onClick={(e) => {
                e.stopPropagation();
                goToSection(t.section);
              }}
              className="s28-coin"
              style={{ left: pct(t.x), top: pct(t.y) }}
            >
              <Icon id={t.id} px={big ? 20 : 12} />
              {t.section.zone && done.has(t.section.zone) && (
                <span className="s28-tick" aria-label="visited">
                  ✓
                </span>
              )}
              <span className="s28-name">{shortLabel(t.name)}</span>
            </button>
          ))}
        {labels.some((l) => l.leader) && (
          <svg className="s28-leaders" width={size} height={size} aria-hidden="true" focusable="false">
            {labels.map((l) => l.leader && <line key={l.id} x1={l.leader[0]} y1={l.leader[1]} x2={l.leader[2]} y2={l.leader[3]} />)}
          </svg>
        )}
        {labels.map((l) => (
          <span key={l.id} className="s28-label" style={{ left: l.x, top: l.y, width: l.w, height: l.h }}>
            {l.text}
          </span>
        ))}
        <div className="s28-pin" style={{ left: dest ? pct(dest.x) : 0, top: dest ? pct(dest.y) : 0, display: dest ? "block" : "none" }} data-testid="destination-pin">
          <svg viewBox="0 0 24 32" width={big ? 28 : 18} height={big ? 37 : 24} aria-hidden="true" focusable="false">
            <path d="M12 31 C12 31 2 18 2 11 a10 10 0 0 1 20 0 C22 18 12 31 12 31 Z" fill="#1f6fd1" stroke="#fff" strokeWidth="2" />
            <circle cx="12" cy="11" r="4" fill="#fff" />
          </svg>
        </div>
      </div>
      <Mandala />
      <Compass r={compass} />
      <span className="sr-only" role="status">
        {dest ? `Walking to ${dest.name}` : ""}
      </span>
    </div>
  );
}

function Legend() {
  const dot = { display: "inline-block", borderRadius: "50%" } as const;
  return (
    <ul className="s28-legend">
      <li>
        <span aria-hidden="true" style={{ ...dot, width: 12, height: 12, background: "#d12a1a", border: "1.5px solid #fff" }} /> You
      </li>
      <li>
        <span aria-hidden="true" style={{ ...dot, width: 14, height: 14, background: "radial-gradient(circle at 35% 30%, #fff1b0, #e0b13a 50%, #a67a1c)", border: "1px solid #6b4a12" }} /> A place
      </li>
      <li>
        <span aria-hidden="true" style={{ ...dot, width: 14, height: 14, background: "#2f9c78", color: "#fff", font: "700 9px/14px system-ui", textAlign: "center" }}>
          ✓
        </span>{" "}
        Stamped in your passport
      </li>
      <li>
        <span aria-hidden="true" style={{ display: "inline-block", width: 18, borderTop: "3px dotted #d12a1a" }} /> Your route
      </li>
      <li>
        <span aria-hidden="true" style={{ display: "inline-block", width: 18, borderTop: "3px dotted #9a3a24" }} /> Brick lane
      </li>
    </ul>
  );
}

/** The big map: the paper unrolls from the top rod (~0.6 s; instant with reduced motion) and rolls back up on close. */
function BigMap({ onClose }: { onClose: () => void }) {
  const touch = useTouchOnly();
  const box = useRef<HTMLDivElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [ready, setReady] = useState(false);
  const isNight = useNight();
  // measure the open height once (no animation yet), then start the unroll
  useLayoutEffect(() => {
    if (roll.current) roll.current.style.setProperty("--s28-h", `${roll.current.offsetHeight}px`);
    setReady(true);
  }, []);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>(".s28-x")?.focus();
    return () => back?.focus?.();
  }, []);
  useEffect(() => play("scroll.unroll"), []);
  const shut = () => {
    play("scroll.roll");
    if (reduced()) onClose();
    else setClosing(true);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      shut();
    } else if (e.key === "Tab" && box.current) {
      const items = [...box.current.querySelectorAll<HTMLElement>("button")];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  return (
    <div className="s28-back" onClick={shut}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Map of the town" onKeyDown={onKey} onClick={(e) => e.stopPropagation()} className="s28-scroll" data-testid="big-scroll">
        <button type="button" onClick={shut} aria-label={touch ? "Close the map" : "Close the map (Esc)"} title={touch ? "Close" : "Close (Esc)"} className="s28-x">
          ✕
        </button>
        <div className="s28-rod" />
        <div ref={roll} className="s28-unroll" data-ready={ready} data-closing={closing} onAnimationEnd={() => closing && onClose()}>
          <div className="s28-paper" data-night={isNight}>
            <div className="s28-paper-in">
              <h2 className="s28-title">Yanish&apos;s Town</h2>
              <div className="s28-big">
                <MapView big />
              </div>
              <Legend />
              <p className="s28-legend" style={{ marginTop: 4 }}>
                {CAPTION} · <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">M or Esc to close</span><span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">tap ✕ to close</span>
              </p>
              <Flags />
            </div>
          </div>
        </div>
        <div className="s28-rod" />
      </div>
    </div>
  );
}

export default function MiniMap() {
  const touch = useTouchOnly();
  const loaded = useWorld((s) => s.loaded);
  const character = useWorld((s) => !!s.character);
  const pickerOpen = useWorld((s) => s.pickerOpen);
  const cinema = useWorld((s) => !!s.cinema);
  const cameraMode = useWorld((s) => s.cameraMode);
  const bookOpen = useWorld((s) => !!s.info);
  const big = useWorld((s) => s.minimapBig);
  const setBig = useWorld((s) => s.setMinimapBig);
  const phone = usePhone();
  const [intro, setIntro] = useState(true);

  // the first-visit fly-in has no store flag: wait it out (plus a beat) after the world loads
  useEffect(() => {
    if (!loaded) return;
    const t = window.setTimeout(() => setIntro(false), (FLY_IN_SECS + 0.6) * 1000);
    return () => window.clearTimeout(t);
  }, [loaded]);

  const hidden = mapHidden({ loaded, character, pickerOpen, cinema, cameraMode, intro, phone, bookOpen });

  const close = useCallback(() => setBig(false), [setBig]);
  useEffect(() => {
    if (hidden && big) close();
  }, [hidden, big, close]);

  // M opens / closes the big map (ignored while typing, in the hidden states, or with a modifier)
  useEffect(() => {
    if (hidden) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyM" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e)) return;
      const w = useWorld.getState();
      w.setMinimapBig(!w.minimapBig);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden]);

  if (hidden) return null;
  return (
    <>
      <div className="ph-minimap pointer-events-auto absolute right-4 top-[96px] z-20 w-[120px] min-[641px]:top-[68px] min-[641px]:w-[180px]" data-minimap data-hud="minimap">
        {phone ? (
          // 96 px is too small for 44 px coins: the whole mini-map is one button that opens the big map
          <button type="button" onClick={() => setBig(true)} aria-label="Open big map" className="block w-full rounded-full p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <MapView big={false} interactive={false} />
          </button>
        ) : (
          <MapView big={false} />
        )}
        <Flags />
        <p className="ph-map-caption mt-1 text-center text-[13px] font-semibold leading-tight text-[#fbe9b7] [text-shadow:0_1px_2px_#000]" style={{ fontFamily: "Kalam, system-ui, cursive" }}>
          {CAPTION}
        </p>
        <button
          type="button"
          onClick={() => setBig(true)}
          data-tour="map"
          aria-label={touch ? "Open big map" : "Open big map (M)"}
          className="ph-map-btn mt-1.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border-2 border-[#c9a227] bg-[#3e2416] px-2 text-[12px] font-semibold text-[#fbe9b7] focus:outline-none focus-visible:ring-2 focus-visible:ring-white min-[641px]:min-h-9"
        >
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />
          </svg>
          <span className="ph-map-btn-label">Open big map</span>
        </button>
      </div>
      {big && <BigMap onClose={close} />}
    </>
  );
}
