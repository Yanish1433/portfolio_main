"use client";

// step42: the ❓ Help button (always visible, phone and desktop) and its "What can I do here?" panel.
// Each row's [Show me] closes the panel and runs ONE coach mark on that feature's real button.
import { useEffect, useMemo, useRef } from "react";
import { useWorld } from "@/store/world";
import { useBagh } from "../baghchal/store";
import { play } from "@/lib/sound";
import { Coach, targetExists, useView } from "./Coach";
import { visibleRows } from "./rules";
import { FEATURES, featureName, replayOnboarding } from "./steps";
import { useHelp } from "./store";
import c from "./coach.module.css";

export function HelpButton() {
  const ready = useWorld((w) => w.loaded && !!w.character && !w.pickerOpen && !w.cinema);
  const baghOpen = useBagh((s) => s.phase !== "off");
  const open = useHelp((h) => h.open);
  const glow = useHelp((h) => h.glow);
  if (!ready || baghOpen) return null;
  return (
    <button
      type="button"
      data-hud="help-btn"
      data-tour="help"
      className={`${c.help} ${glow ? c.helpGlow : ""}`}
      aria-label="Help: what can I do here?"
      aria-expanded={open}
      title="Help"
      onClick={() => {
        play("paper.turn");
        useHelp.setState((h) => ({ open: !h.open, coach: null }));
      }}
    >
      <span aria-hidden="true">❓</span>
    </button>
  );
}

const close = () => useHelp.setState({ open: false });

function Panel() {
  const view = useView();
  const box = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => visibleRows(FEATURES, (id) => targetExists(FEATURES.find((f) => f.id === id)?.target ?? [])), []);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!box.current?.contains(t as Node) && !t?.closest?.('[data-tour="help"]')) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  if (!view) return null;
  const phone = view.vw <= 480 || (view.coarse && view.vh <= 500);
  const landscape = view.vh <= 500;
  const style = phone
    ? { left: 12, bottom: 12, width: Math.min(460, view.vw - 24 - (landscape ? 232 : 72)), maxHeight: Math.round(view.vh * 0.6) }
    : { left: 16, top: 120, width: Math.min(400, view.vw - 32), maxHeight: view.vh - 120 - 16 };
  return (
    <div ref={box} tabIndex={-1} data-hud="help-panel" role="dialog" aria-label="What can I do here?" className={c.panel} style={style}>
      <div className={c.panelHead}>
        <h2 className={c.panelTitle}>❓ What can I do here?</h2>
        <button type="button" className={c.x} aria-label="Close help" onClick={close}>
          ✕
        </button>
      </div>
      <ul className={c.rows}>
        {rows.map((f) => (
          <li key={f.id} className={c.item}>
            <span className={c.icon} aria-hidden="true">
              {f.icon}
            </span>
            <span className={c.what}>
              <span className={c.name}>{featureName(f, view.touch)}</span>
              <span className={c.desc}>{view.touch ? f.phone : f.desktop}</span>
            </span>
            <button type="button" className={`${c.btn} ${c.primary}`} onClick={() => {
                f.onShow?.();
                useHelp.setState({ open: false, coach: f.id });
              }}>
              Show me
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={`${c.btn} ${c.ghost} ${c.replay}`}
        onClick={() => {
          close();
          replayOnboarding();
        }}
      >
        ↺ Replay the tutorial
      </button>
    </div>
  );
}

function ShowMe({ id }: { id: string }) {
  const view = useView();
  const f = FEATURES.find((x) => x.id === id);
  useEffect(() => {
    const done = () => useHelp.setState({ coach: null });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
    };
    const t = window.setTimeout(done, 20000);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  if (!f || !view) return null;
  const done = () => useHelp.setState({ coach: null });
  return (
    <Coach
      label={`Show me: ${featureName(f, view.touch)}`}
      title={`${f.icon} ${featureName(f, view.touch)}`}
      text={view.touch ? f.phone : f.desktop}
      targets={f.target}
      buttons={[{ label: "Got it", primary: true, onClick: done }]}
      onPress={done}
    />
  );
}

export default function HelpPanel() {
  const open = useHelp((h) => h.open);
  const coach = useHelp((h) => h.coach);
  // a project video, the picker or the Bagh-Chal board close it
  const busyWorld = useWorld((w) => !!w.cinema || w.pickerOpen);
  const baghOpen = useBagh((s) => s.phase !== "off");
  const hidden = busyWorld || baghOpen;
  if (hidden) return null;
  return (
    <>
      {open && <Panel />}
      {coach && <ShowMe id={coach} />}
    </>
  );
}
