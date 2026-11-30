"use client";

import { useTouchOnly } from "@/lib/device/touch";
import TimeDial from "./time/TimeDial";
import { useEffect, useMemo, useRef, useState } from "react";
import { worldControl } from "./input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useProgress } from "@react-three/drei";
import { profile } from "@/content/profile";
import { ABOUT_INFO, CONTACT_INFO, isTypingTarget, useWorld } from "@/store/world";
import { AboutLogic, GharHint } from "./about/AboutLogic";
import { ContactLogic } from "./ContactLogic";
import { ctaState } from "./about/aboutView";
import { runAction } from "./robot/actions";
import { eduLine, NEXT_MILESTONE_TEXT } from "@/lib/robot/journey";
import { JOURNEY } from "./journey";
import { zoneById, zonePrompt } from "./zones";
import { LABELS } from "./nepal/labels";
import { NAVIGATE_EVENT } from "./nepal/navigate";
import type { CharacterId } from "./characters";
import CharacterInit from "./CharacterInit";
import RobotChat, { Toast } from "./robot/RobotChat";
import Joystick from "./Joystick";
import InfoPanel from "./halls/InfoPanel";
import CinemaMode from "./halls/CinemaMode";
import { DALAN } from "./halls/layout";
import { HALL } from "./halls/content";
import { courseInfo, defaultInfo, projectInfo, visitByVisitor } from "./halls/visit";
import { EASELS, SCROLL } from "./halls/layout";
import type { InfoRef } from "@/store/world";
import GuideMenu from "./guide/GuideMenu";
import GuestbookButton from "./guestbook/GuestbookUi";
import MiniMap from "./minimap/MiniMap";
import { btnClass, cardClass, pillClass, rowClass } from "@/components/book";
import PotteryHudHost from "./pottery/PotteryHudHost";
import BaghChalHudHost from "./baghchal/BaghChalHudHost";
import { useBagh } from "./baghchal/store";
import Passport, { PassportButton, PassportPhoneButton } from "./passport/Passport";
import Mission from "./passport/Mission";
import { SoundToggle } from "@/lib/sound/SoundToggle";
import "./phone.css";
import { hintRightPad, hintTop, hintWrapClass } from "./hintSlot";
import { genericHintsAllowed, useHintStore, useZoneHint } from "./hintStore";

/** "Label (K)" on a keyboard device, plain "Label" on a touch-only one. */
const keyed = (label: string, key: string, touch: boolean) => (touch ? label : `${label} (${key})`);
import Onboarding from "./onboarding/Onboarding";
import { useOnboarding } from "./onboarding/store";
import HelpPanel, { HelpButton } from "./onboarding/Help";
import { WheelCard, SkillFilterBar, WheelHint } from "./wheels/WheelUi";

const RECRUITER_HREF = "/recruiter";

/**
 * Card content, all sourced from src/content/profile.ts. In the Project Hall and the pathshala
 * each line is a button that walks to that stand / plaque / easel / book and opens its panel.
 */
function zoneContent(id: string): { blurb: string; lines: string[]; ids?: string[]; refs?: (InfoRef | null)[] } {
  switch (id) {
    case "plaza":
      return { blurb: profile.tagline, lines: [profile.name + " · " + profile.title, profile.location] };
    case "project-hall":
      return {
        blurb: `${HALL.projects.length} ${HALL.projects.length === 1 ? "project stands" : "projects stand"} along the dalan. Walk up to one, or pick it here.`,
        lines: HALL.projects.map((p) => `${p.name}: ${p.tagline}`),
        ids: HALL.projects.map((p) => p.id),
        refs: HALL.projects.map((p) => projectInfo(p.id)),
      };
    case "education":
      return {
        blurb: `Where I studied and keep learning. Walk up to the scroll${HALL.certificates.length ? ", a certificate" : ""}${HALL.courses.length ? " or the bookshelf" : ""}, and tap a row for details.`,
        lines: [
          ...HALL.education.map((e) => eduLine(e)),
          ...HALL.certificates.map((c) => `Certificate: ${c.name}`),
          ...HALL.courses.map((c) => `Course: ${c.name}`),
        ],
        refs: [...(SCROLL?.rows ?? []).map((r) => defaultInfo(r.spot)), ...EASELS.map((e) => defaultInfo(e.spot)), ...HALL.courses.map((c) => courseInfo(c.id))],
      };
    case "skills-lab":
      return {
        blurb: "Tools I reach for.",
        lines: profile.skills.map((g) => `${g.label}: ${g.skills.map((s) => s.name).join(", ")}`),
      };
    case "timeline":
      return {
        blurb: profile.experience.length ? "Experience, step by step." : "No jobs yet, so the stones show the journey so far. Run along the path to light them up.",
        lines: JOURNEY.map((m) => (m.kind === "next" ? NEXT_MILESTONE_TEXT : `${m.head}: ${m.lines.join(", ")}${m.impact ? `. ${m.impact}` : ""}`)),
      };
    case "about":
      return { blurb: `Meet ${profile.name}: the story, what I love building and how to get in touch.`, lines: [] };
    case "mailbox":
      return {
        blurb: "Say hello.",
        // only real links (placeholders are "#"; no email on the site)
        lines: [
          ...(ctaState(profile.links.github).kind === "link" ? [`GitHub: ${profile.links.github}`] : []),
          ...(ctaState(profile.links.linkedin).kind === "link" ? [`LinkedIn: ${profile.links.linkedin}`] : []),
        ],
      };
    case "kiosk":
      return { blurb: "Prefer a fast, no-walking summary? Open Recruiter mode.", lines: [] };
    case "pottery":
      return { blurb: "Spin a pot on the wheel, fire it in the kiln and collect one pot for every skill.", lines: [] };
    default:
      return { blurb: "", lines: [] };
  }
}

function LoadingScreen() {
  const loaded = useWorld((s) => s.loaded);
  const { progress } = useProgress();
  const pct = loaded ? 100 : Math.round(progress);

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 bg-[#f3d9b8] px-6 text-center text-[#5a3d33] transition-opacity duration-700 ${
        loaded ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      aria-hidden={loaded}
    >
      <div>
        <p className="text-4xl font-semibold sm:text-5xl" style={{ fontFamily: "Mukta, sans-serif" }}>
          {LABELS.welcome.title}
        </p>
        <p className="mt-1 text-lg opacity-80" lang="ne" style={{ fontFamily: "Mukta, sans-serif" }}>
          {LABELS.welcome.ne}
        </p>
      </div>
      <h1 className="text-2xl font-semibold sm:text-3xl">I&rsquo;m {profile.name}</h1>
      <p className="text-sm opacity-80">Lighting the diyos&hellip; {pct}%</p>
      <div className="h-2 w-64 max-w-full overflow-hidden rounded-full bg-[#5a3d33]/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div
          className={`h-full rounded-full bg-[#c9a227] transition-[width] duration-300 ${pct === 0 ? "animate-pulse" : ""}`}
          style={{ width: `${Math.max(pct, 6)}%` }}
        />
      </div>
      <Link
        href={RECRUITER_HREF}
        className="rounded-full border border-[#5a3d33]/40 bg-white/60 px-5 py-2 text-sm font-medium transition hover:bg-white"
      >
        Recruiter mode
      </Link>
    </div>
  );
}

function ZoneCard() {
  const touch = useTouchOnly();
  const router = useRouter();
  const activeZone = useWorld((s) => s.activeZone);
  const panelOpen = useWorld((s) => s.panelOpen);
  const setPanelOpen = useWorld((s) => s.setPanelOpen);
  const focusProject = useWorld((s) => s.focusProject);
  const infoOpen = useWorld((s) => !!s.info);
  // the wheel card (hover / walk-up / chosen) takes the zone card's place
  const wheelCard = useWorld((s) => s.wheelHover !== null || s.wheelNear !== null || s.wheelSelected !== null);
  const zone = zoneById(activeZone);

  // Press E to enter the active zone.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyE" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e)) return;
      const { activeZone: id, panelOpen: open, setPanelOpen: set } = useWorld.getState();
      if (!id) return;
      if (id === "kiosk") router.push(RECRUITER_HREF);
      else if (id === "about") {
        const st = useWorld.getState();
        if (st.info?.kind === "about") st.closeInfo(true);
        else {
          st.clearInfoDismissed();
          st.openInfo(ABOUT_INFO);
        }
      } else if (id === "mailbox") {
        const st = useWorld.getState();
        if (st.info?.kind === "contact") st.closeInfo(true);
        else {
          st.clearInfoDismissed();
          st.openInfo(CONTACT_INFO);
        }
      } else set(!open);
    };
    const onNav = (e: Event) => router.push((e as CustomEvent<string>).detail || RECRUITER_HREF);
    window.addEventListener("keydown", onKey);
    window.addEventListener(NAVIGATE_EVENT, onNav);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(NAVIGATE_EVENT, onNav);
    };
  }, [router]);

  // The info panel replaces the card while it's open.
  // the pottery game's own HUD replaces the card while it is open
  if (!zone || infoOpen || wheelCard || (zone.id === "pottery" && panelOpen)) return null;
  const content = zoneContent(zone.id);
  const isKiosk = zone.id === "kiosk";
  const isAbout = zone.id === "about";
  const button =
    btnClass(true, "pointer-events-auto");

  return (
    <div className="pointer-events-none flex w-full justify-center">
      <div
        className={cardClass("pointer-events-auto box-border w-full max-w-[min(28rem,calc(100vw-32px))] min-w-0 [overflow-wrap:anywhere] p-4")}
        role="dialog"
        aria-label={zone.label}
      >
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: zone.color }} />
          <h2 className="min-w-0 text-lg font-semibold">
            {zone.label}
            {LABELS.zones[zone.id].ne && (
              <span className="ml-2 font-medium opacity-70" lang="ne" style={{ fontFamily: "Mukta, sans-serif" }}>
                {LABELS.zones[zone.id].ne}
              </span>
            )}
          </h2>
        </div>
        <p className="mt-1 text-sm opacity-80">{content.blurb}</p>
        {zone.id === "timeline" && (
          <button
            type="button"
            data-next-milestone
            className={btnClass(true, "pointer-events-auto mt-3 w-full !justify-start !text-left")}
            onClick={() => runAction({ type: "walkTo", zone: "mailbox" })}
          >
            {NEXT_MILESTONE_TEXT}
            <span className="block text-xs font-normal opacity-85">Tap to walk to the mailbox and send a message</span>
          </button>
        )}
        {panelOpen && content.lines.length > 0 && (
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-sm">
            {content.lines.map((l, i) => {
              const focused = !!focusProject && content.ids?.[i] === focusProject;
              const ref = content.refs?.[i];
              const look = rowClass(focused ? "!bg-[#c9a227]/30 font-semibold ring-2 ring-[#c9a227]" : "");
              return ref ? (
                <li key={i}>
                  <button
                    type="button"
                    className={`${look} w-full text-left transition`}
                    aria-current={focused ? "true" : undefined}
                    onClick={() => visitByVisitor(ref)}
                  >
                    {l}
                  </button>
                </li>
              ) : (
                <li key={i} className={look} aria-current={focused ? "true" : undefined}>
                  {l}
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs opacity-70">{zonePrompt(zone.prompt, touch)}</span>
          {isKiosk ? (
            <Link href={RECRUITER_HREF} className={button}>
              Open Recruiter mode
            </Link>
          ) : isAbout ? (
            <button type="button" className={button} onClick={() => { useWorld.getState().clearInfoDismissed(); useWorld.getState().openInfo(ABOUT_INFO); }}>
              Meet {profile.name.split(" ")[0]}
            </button>
          ) : zone.id === "pottery" ? (
            <button type="button" className={button} onClick={() => setPanelOpen(true)}>
              Make a pot 🏺
            </button>
          ) : content.lines.length > 0 ? (
            <button type="button" className={button} onClick={() => setPanelOpen(!panelOpen)}>
              {panelOpen ? "Close" : "Enter"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Hint() {
  const moved = useWorld((s) => s.moved);
  const loaded = useWorld((s) => s.loaded);
  const gharHint = useWorld((s) => s.gharHint);
  const potting = useWorld((s) => s.activeZone === "pottery" && s.panelOpen); // step45: the pottery guide card sits up here
  const [gone, setGone] = useState(false);
  const zoneHints = useHintStore((s) => s.zone);
  const live = loaded && !moved && !gharHint && !potting && genericHintsAllowed(zoneHints);
  // short landscape phones: show it 5 s, then fade out (reduced motion: just hide, no fade)
  useEffect(() => {
    if (!live || !window.matchMedia("(pointer: coarse) and (max-height: 500px)").matches) return;
    const t = window.setTimeout(() => setGone(true), 5000);
    return () => window.clearTimeout(t);
  }, [live]);
  return (
    <div className={hintWrapClass(live && !gone, "motion-reduce:transition-none")}>
      <p data-hint-pill className="rounded-lg border-2 border-[#c9a227] bg-[#3e2416] px-4 py-2 text-sm text-[#fbe9b7] shadow">
        <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">Click anywhere to walk</span>
        <span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">Tap to walk · or drag your left thumb</span>
        <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden"> · WASD / arrows to run, Shift to walk</span>
      </p>
    </div>
  );
}

/** One slot for every top hint: its top edge follows the real bottom of the top-row buttons (measured, not a magic number),
 *  and its right edge keeps off the minimap, so a hint never sits on a button, the minimap or another hint. */
function HintSlot({ children }: { children: React.ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const [pad, setPad] = useState(16);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const SEL = '[data-hud="left-pills"],[data-hud="right-pills"],[data-hud="menu-button"],[data-hud="skill-filters"]';
    let ro: ResizeObserver | null = null;
    const measure = () => {
      const bottoms: number[] = [];
      document.querySelectorAll(SEL).forEach((b) => {
        const r = b.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top < 220) bottoms.push(r.bottom);
      });
      node.style.top = `${hintTop(bottoms)}px`;
      setPad(hintRightPad(window.innerWidth));
    };
    const watch = () => {
      ro?.disconnect();
      document.querySelectorAll(SEL).forEach((b) => ro?.observe(b));
      measure();
    };
    ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    const mo = new MutationObserver(watch); // the pills mount later (picker, folding behind the menu button)
    mo.observe(node.parentElement ?? document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-hud"] });
    watch();
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div ref={el} data-hud-hint-slot className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-2 pl-4" style={{ top: 64, paddingRight: pad }}>
      {children}
    </div>
  );
}

const CAM_HINT_KEY = "world-cam-hint";
const CAM_HINT_MS = 6000;

/** Once per session, a few seconds after the visitor can play: how to look around. */
function CameraHint() {
  const [show, setShow] = useState(false);
  const ready = useWorld((s) => s.loaded && !!s.character && !s.pickerOpen && !s.cinema);
  const allowed = genericHintsAllowed(useHintStore((s) => s.zone));
  useEffect(() => {
    if (!ready) return;
    try {
      if (window.sessionStorage.getItem(CAM_HINT_KEY)) return;
      window.sessionStorage.setItem(CAM_HINT_KEY, "1");
    } catch {
      /* storage blocked: it just shows again next load */
    }
    let hide = 0;
    const start = window.setTimeout(() => {
      setShow(true);
      hide = window.setTimeout(() => setShow(false), CAM_HINT_MS);
    }, 2500);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(hide);
    };
  }, [ready]);
  return (
    <div
      className={hintWrapClass(show && allowed)}
      aria-hidden={!show || !allowed}
    >
      <p data-hint-pill className="rounded-lg border-2 border-[#c9a227] bg-[#3e2416] px-4 py-2 text-sm text-[#fbe9b7] shadow" role="status">
        <span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">Two fingers to turn and zoom</span>
        <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">Drag to look around · scroll to zoom</span>
      </p>
    </div>
  );
}

/** Back to the default wide view (also the R key). Only shown while the camera is somewhere else. */
function ResetViewButton() {
  const custom = useWorld((s) => s.viewCustom);
  const eagle = useWorld((s) => s.cameraMode === "eagle");
  const touch = useTouchOnly();
  if (!custom && !eagle) return null;
  return (
    <button
      type="button"
      onClick={() => worldControl.resetView?.()}
      aria-label={keyed("Reset view", "R", touch)}
      title={keyed("Reset view", "R", touch)}
      className={pillClass("h-10")}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12a8 8 0 1 0 2.5-5.8" />
        <path d="M4 4v4.5h4.5" />
      </svg>
      <span className="hidden sm:inline">Reset view</span>
    </button>
  );
}

/** Sky view of the whole island (also the V key); click again to come back down. */
function EagleViewButton() {
  const eagle = useWorld((s) => s.cameraMode === "eagle");
  const toggle = useWorld((s) => s.toggleEagle);
  const touch = useTouchOnly();
  return (
    <button
      type="button"
      onClick={toggle}
      data-tour="eagle"
      aria-label={keyed("Eagle view", "V", touch)}
      aria-pressed={eagle}
      title={keyed("Eagle view", "V", touch)}
      className={pillClass(`h-11 min-w-11 justify-center sm:h-10 ${eagle ? "!brightness-150" : ""}`)}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 9c3-1 6 0 10 5 4-5 7-6 10-5-1 5-4 8-10 9-6-1-9-4-10-9z" />
      </svg>
      <span className="hidden sm:inline">Eagle view</span>
    </button>
  );
}

/** Slow sky orbit of the whole island (also the O key): eagle view + auto-spin. Esc, O again or walking leaves it. */
function Spin360Button() {
  const spin = useWorld((s) => s.cameraMode === "eagle" && s.eagleSpin);
  const toggle = useWorld((s) => s.toggleSpin);
  const touch = useTouchOnly();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={keyed("360 degree view", "O", touch)}
      aria-pressed={spin}
      title={keyed("360° view", "O", touch)}
      className={pillClass(`h-11 min-w-11 justify-center sm:h-10 ${spin ? "!brightness-150" : ""}`)}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="9" ry="4" />
        <path d="M17 9.5l2.5 2.5-3 1" />
      </svg>
      <span className="hidden sm:inline">360°</span>
    </button>
  );
}

/** One-line hint while the 360 view is on. */
function Spin360Hint() {
  const spin = useWorld((s) => s.cameraMode === "eagle" && s.eagleSpin);
  if (!spin) return null;
  return (
    <div className={hintWrapClass(true)}>
      <p data-hint-pill className="rounded-lg border-2 border-[#c9a227] bg-[#3e2416] px-4 py-2 text-sm text-[#fbe9b7] shadow" role="status">
        <span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">360° view · drag to look around · Esc to exit</span>
        <span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">360° view · drag to look around · tap 🔄 to exit</span>
      </p>
    </div>
  );
}

/** Is a ground point in the Project Dalan (the gallery in front of the stands)? */
// the whole frontage counts, including the gate between the two wings
const inDalan = ([x, z]: [number, number]) =>
  z < DALAN.z1 + 3.2 && z > DALAN.z0 - 0.5 && x > DALAN.wings[0][0] - 0.6 && x < DALAN.wings[DALAN.wings.length - 1][1] + 0.6;
const HALL_HINT_MS = 9000;

/** First time the avatar reaches the Project Hall: one short line on what to do there. */
function HallHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let done = false;
    let timer = 0;
    const unsub = useWorld.subscribe((s) => {
      if (done || !s.character || s.pickerOpen) return;
      if (s.activeZone !== "project-hall" && !inDalan(s.position)) return;
      done = true;
      setShow(true);
      timer = window.setTimeout(() => setShow(false), HALL_HINT_MS);
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, []);
  const hidden = useWorld((s) => !!s.cinema);
  useZoneHint(show && !hidden);
  return (
    <div
      className={hintWrapClass(show && !hidden)}
      aria-hidden={!show || hidden}
    >
      <p data-hint-pill className="max-w-[min(34rem,calc(100vw-32px))] rounded-lg border-2 border-[#c9a227] bg-[#3e2416] px-4 py-2 text-center text-sm text-[#fbe9b7] shadow" role="status">
        Walk up to a screen to see a project. Tap <strong className="font-semibold text-[#ffe08a]">Watch demo</strong> to see it full screen.
      </p>
    </div>
  );
}

const pill =
  pillClass("h-10");

/** Dance emote (also the G key). */
function AvatarControls() {
  const spin = useWorld((s) => s.cameraMode === "eagle" && s.eagleSpin);
  const character = useWorld((s) => s.character);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "KeyG" || e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e)) return;
      const st = useWorld.getState();
      if (st.character && !st.pickerOpen) st.dance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const touch = useTouchOnly();
  if (!character) return null;
  return (
    <div data-hud="left-pills" className="absolute left-4 top-4 z-20 flex items-center gap-2">
      <button
        type="button"
        className={`${pill} [@media(pointer:coarse)]:max-[480px]:hidden`}
        onClick={() => useWorld.getState().dance()}
        data-tour="dance"
        aria-label={keyed(LABELS.ui.dance, "G", touch)}
        title={keyed(LABELS.ui.dance, "G", touch)}
      >
        <span aria-hidden="true">💃</span>
        <span className="hidden sm:inline">{LABELS.ui.dance}</span>
        <kbd className="hidden rounded bg-black/10 px-1.5 text-xs sm:inline [@media(hover:none)_and_(pointer:coarse)]:!hidden">G</kbd>
      </button>
      {!spin && <GuideMenu />}
      <GuestbookButton />
    </div>
  );
}

/** Phone (<= 480 px, or a touch device in landscape): the pill rows collapse behind one "⋯" button. Elsewhere it renders nothing extra. */
function PhoneMenu({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btn.current?.focus();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div
      ref={wrap}
      className="ph-menu"
      data-open={open ? "" : undefined}
      onClickCapture={(e) => {
        // choosing a plain action closes the sheet; buttons that open a popover (Go to, time) keep it open
        const b = (e.target as HTMLElement).closest("button,a");
        if (b && b !== btn.current && !b.hasAttribute("aria-haspopup") && !b.hasAttribute("aria-expanded") && !b.closest("[role=menu],[data-time-pop]")) setOpen(false);
      }}
    >
      <button ref={btn} data-hud="menu-button" type="button" className="ph-menu-btn" aria-expanded={open} aria-controls="ph-menu-body" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">⋯</span>
      </button>
      <div id="ph-menu-body" className="ph-menu-body">
        {children}
      </div>
    </div>
  );
}

/** Phone action cluster, bottom right: Dance, 360° and Map call the same store actions as the G / O / M keys. */
function PhoneActions() {
  const ready = useWorld((s) => s.loaded && !!s.character && !s.pickerOpen && !s.cinema);
  const follow = useWorld((s) => s.cameraMode === "follow");
  const spin = useWorld((s) => s.cameraMode === "eagle" && s.eagleSpin);
  const toggleSpin = useWorld((s) => s.toggleSpin);
  if (!ready) return null;
  return (
    <div data-hud="actions" className="ph-actions" role="group" aria-label="Actions">
      {follow && (
        <button type="button" data-tour="dance-phone" onClick={() => useWorld.getState().dance()} aria-label={LABELS.ui.dance}>
          <span aria-hidden="true">💃</span>
        </button>
      )}
      <button type="button" data-tour="spin-phone" onClick={toggleSpin} aria-label="360 degree view" aria-pressed={spin}>
        <span aria-hidden="true">🔄</span>
      </button>
      {follow && <PassportPhoneButton />}
      {follow && (
        <button type="button" data-tour="map-phone" onClick={() => useWorld.getState().setMinimapBig(!useWorld.getState().minimapBig)} aria-label="Map">
          <span aria-hidden="true">🗺️</span>
        </button>
      )}
    </div>
  );
}

function RightPills() {
  return (
    <div data-hud="right-pills" className="absolute right-4 top-4 z-20 flex items-center gap-2">
      <EagleViewButton />
      <Spin360Button />
      <ResetViewButton />
      <SoundToggle town className="h-11 min-w-11 sm:h-10" />
      <TimeDial />
      <Link href={RECRUITER_HREF} className={pillClass()}>
        Recruiter mode
      </Link>
    </div>
  );
}

export default function Overlay({ characters, thumbs = [], posters = [], aboutPhoto = null }: { characters: CharacterId[]; thumbs?: string[]; posters?: string[]; aboutPhoto?: string | null }) {
  const files = useMemo(() => ({ thumbs: new Set(thumbs), showcasePosters: new Set(posters) }), [thumbs, posters]);
  const cinema = useWorld((s) => !!s.cinema);
  const eagleMode = useWorld((s) => s.cameraMode === "eagle");
  const spin360 = useWorld((s) => s.cameraMode === "eagle" && s.eagleSpin);
  const tourDue = useOnboarding((s) => s.active); // step39: the welcome replaces the one-off hints while it is due or running
  const baghOpen = useBagh((s) => s.phase !== "off"); // step36: the game owns the screen input: no joystick, action cluster or robot chat
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {/* The world HUD steps aside while a project video is open: invisible (so out of the tab order
          and the accessibility tree) but still mounted, so focus can return to "Watch demo". */}
      <div className={cinema ? "invisible contents" : "contents"} aria-hidden={cinema || undefined}>
      <HintSlot>
        {!baghOpen && !tourDue && <Hint />}
        <HallHint />
        {!tourDue && <CameraHint />}
        <GharHint />
        <WheelHint />
        <Spin360Hint />
      </HintSlot>
      <AboutLogic />
      <ContactLogic />
      <SkillFilterBar />
      <PhoneMenu>
        <AvatarControls />
        <RightPills />
      </PhoneMenu>
      {!baghOpen && <PhoneActions />}
      {!spin360 && <MiniMap />}
      {!spin360 && <PassportButton />}
      <Passport />
      <Mission />
      <Toast />
      <HelpButton />
      <HelpPanel />
      <Onboarding />
      {/* Bottom dock: zone card above the robot chat; on touch screens it sits above the joystick. */}
      <div data-hud="dock" className="ph-dock pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 p-4 pb-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <ZoneCard />
        <PotteryHudHost />
        <BaghChalHudHost />
        <InfoPanel aboutPhoto={aboutPhoto} />
        <WheelCard />
        {!baghOpen && <RobotChat />}
      </div>
      {!cinema && !eagleMode && !baghOpen && <Joystick />}
      </div>
      <CinemaMode files={files} />
      <LoadingScreen />
      <CharacterInit available={characters} />
    </div>
  );
}
