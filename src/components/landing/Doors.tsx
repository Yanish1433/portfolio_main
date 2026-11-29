"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import type { MouseEvent } from "react";
import { getMode, play } from "@/lib/sound";
import { RECRUITER_HREF, WORLD_HREF } from "./routes";
import s from "./landing.module.css";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const plain = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

let rang = false;
/** The door bell: once per page load, on the first hover/focus, soft (an accent, not a notification). Respects the sound mode. */
const ringOnce = () => {
  if (rang || getMode() === "off") return;
  rang = true;
  play("bell", { vol: 0.5 });
};

/** The main action: a carved wooden door. Hover/focus opens it a crack and gold light spills out; a click swings it open, then goes. */
export function ExploreDoor() {
  const router = useRouter();
  const door = useRef<HTMLAnchorElement>(null);
  const warm = () => router.prefetch(WORLD_HREF);
  const go = (e: MouseEvent) => {
    if (!plain(e)) return;
    play("paper.turn");
    if (reduced()) return;
    e.preventDefault();
    door.current?.setAttribute("data-go", "true");
    window.setTimeout(() => router.push(WORLD_HREF), 450);
  };
  return (
    <Link
      ref={door}
      href={WORLD_HREF}
      prefetch={false}
      className={s.enter}
      data-sound="off"
      onPointerEnter={() => {
        warm();
        ringOnce();
      }}
      onFocus={() => {
        warm();
        ringOnce();
      }}
      onTouchStart={warm}
      onClick={go}
    >
      <span className={s.enterLight} aria-hidden="true" />
      <span className={`${s.leaf} ${s.leafL}`} aria-hidden="true" />
      <span className={`${s.leaf} ${s.leafR}`} aria-hidden="true" />
      <span className={s.enterLabel}>
        Enter the town <span aria-hidden="true">→</span>
      </span>
    </Link>
  );
}

/** The quiet second choice: the one-minute book. */
export function ReadDoor() {
  const router = useRouter();
  return (
    <Link href={RECRUITER_HREF} prefetch={false} className={s.quick} data-sound="off" onPointerEnter={() => router.prefetch(RECRUITER_HREF)}>
      Too busy? Read it in 1 min
    </Link>
  );
}
