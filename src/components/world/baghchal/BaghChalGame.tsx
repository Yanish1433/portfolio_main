"use client";

// The running game (lazy chunk): the camera glide, taps on the board, the computer's turn and the result. The meshes and their
// animation belong to BaghChal.tsx / pieces.ts; this only drives them.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { play } from "@/lib/sound";
import { useWorld } from "@/store/world";
import { camRig } from "../input";
import { isLiteGl } from "../recovery";
import { useBonus } from "../passport/bonusStore";
import { thinkWait, smooth } from "./anim";
import { askMove } from "./aiClient";
import { marksFor, tap } from "./controller";
import { baghCtl, engine } from "./engine";
import { fitPose, pickPoint, reserveFor, type FitPose } from "./layout";
import type { Pieces } from "./pieces";
import { isLegal } from "./rules";
import { bagh, useBagh } from "./store";

const GLIDE_SECS = 0.9;
const HINT_SECS = 4.5;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const pos = new THREE.Vector3();
const look = new THREE.Vector3();

export default function BaghChalGame({ pieces, reducedMotion }: { pieces: Pieces; reducedMotion: boolean }) {
  const { gl, camera } = useThree();
  const cam = useRef<{ k: number; key: string; fit: FitPose | null }>({ k: 0, key: "", fit: null });
  const drv = useRef({ asking: false, token: 0, cancel: null as null | (() => void), hintTimer: 0 as number | ReturnType<typeof setTimeout> });

  // marks on the stone follow the store (only on the human's idle turn)
  useEffect(() => {
    const sync = () => {
      const s = useBagh.getState();
      const live = s.phase === "playing" && !s.busy && !s.result && !s.rulesOpen && s.game.turn === s.side && !s.game.outcome;
      pieces.setMarks(live ? marksFor(s.game, s.side, s.selected) : [], live ? s.selected : null, s.phase === "playing" ? s.hint : null, s.phase === "playing" ? s.lastMove : null);
    };
    sync();
    return useBagh.subscribe(sync);
  }, [pieces]);

  // anything that restarts or leaves the game drops a pending computer move
  useEffect(() => {
    const d = drv.current;
    const stop = () => {
      d.token++;
      d.cancel?.();
      d.cancel = null;
      d.asking = false;
    };
    let resetSeq = useBagh.getState().resetSeq;
    let phase = useBagh.getState().phase;
    const off = useBagh.subscribe((s) => {
      if (s.resetSeq !== resetSeq || s.phase !== phase) {
        resetSeq = s.resetSeq;
        phase = s.phase;
        if (s.thinking || d.asking) {
          stop();
          s.set({ thinking: false, busy: false });
        }
      }
    });
    return () => {
      off();
      stop();
    };
  }, []);

  // taps: a short press that did not drag. Resolved by maths against the 25 points (generous hit radius), not by the scene raycaster.
  useEffect(() => {
    const el = gl.domElement;
    let down: { id: number; x: number; y: number; t: number } | null = null;
    const coarse = isLiteGl() || (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
    const onDown = (e: PointerEvent) => {
      down = useBagh.getState().phase === "playing" ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    };
    const onUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || d.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12 || performance.now() - d.t > 700) return;
      const s = useBagh.getState();
      if (s.phase !== "playing" || s.busy || s.result || s.rulesOpen || s.game.turn !== s.side || s.game.outcome) return;
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const p = pickPoint([ray.ray.origin.x, ray.ray.origin.y, ray.ray.origin.z], [ray.ray.direction.x, ray.ray.direction.y, ray.ray.direction.z], coarse ? 0.3 : 0.26);
      if (p === null) {
        if (s.selected !== null) bagh.select(null);
        return;
      }
      const t = tap(s.game, s.side, s.selected, p);
      if (t.move) bagh.commit(t.move, "human");
      else bagh.select(t.selected, t.stuck ? "That one is boxed in: pick another." : null);
    };
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [gl, camera]);

  // Esc closes the rules card first, then the game (the game waits); it must not also close other overlays
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useBagh.getState();
      if (s.phase === "off" || e.code !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (s.rulesOpen) s.set({ rulesOpen: false });
      else bagh.exit();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  // hint (medium search, off the main thread)
  useEffect(() => {
    const d = drv.current;
    baghCtl.hint = () => {
      const s = useBagh.getState();
      if (s.phase !== "playing" || s.busy || s.result || s.game.turn !== s.side || s.game.outcome) return;
      askMove(s.game, "hint", (m) => {
        if (!m) return;
        const now = useBagh.getState();
        if (now.game !== s.game) return;
        now.set({ hint: m });
        clearTimeout(d.hintTimer);
        d.hintTimer = setTimeout(() => useBagh.getState().set({ hint: null }), HINT_SECS * 1000);
      });
    };
    return () => {
      baghCtl.hint = null;
      clearTimeout(d.hintTimer);
    };
  }, []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const g = useBagh.getState();
    const now = performance.now();
    const d = drv.current;

    if (g.phase === "playing") {
      const animating = now < engine.busyUntil;
      const busy = animating || d.asking;
      if (g.busy !== busy) g.set({ busy });
      if (!g.game.outcome && g.game.turn !== g.side && !d.asking && !animating) {
        // the computer's turn: search off the main thread, then wait out a 0.4-0.8 s "think" so it feels played, not instant
        d.asking = true;
        const token = ++d.token;
        const t0 = now;
        g.set({ thinking: true, busy: true });
        d.cancel = askMove(g.game, g.level, (m) => {
          setTimeout(() => {
            if (token !== d.token) return;
            d.asking = false;
            d.cancel = null;
            const s = useBagh.getState();
            s.set({ thinking: false });
            if (m && s.phase === "playing" && s.game.turn !== s.side && !s.game.outcome && isLegal(s.game, m)) bagh.commit(m, "ai");
          }, thinkWait(performance.now() - t0));
        });
      }
      if (g.game.outcome && !animating && !d.asking && !g.result) {
        const o = g.game.outcome;
        const won = o === g.side;
        const fresh = won ? useBonus.getState().win(g.side) : [];
        if (won) {
          play("fanfare");
          play("bc.win");
        } else play(o === "draw" ? "ui.chime" : "bc.lose");
        g.set({ result: { outcome: o, won, fresh }, busy: false });
      }
    }

    // camera: glide from the follow pose to the fitted 3/4 view and back (the follow camera is written by Player first this frame)
    const c = cam.current;
    const want = g.phase === "playing" ? 1 : 0;
    if (c.k !== want) c.k = reducedMotion ? want : want > c.k ? Math.min(want, c.k + dt / GLIDE_SECS) : Math.max(want, c.k - dt / GLIDE_SECS);
    if (c.k <= 0) return;
    const w = useWorld.getState();
    if (w.cameraMode !== "follow" || w.cinema) return;
    const cam3 = state.camera as THREE.PerspectiveCamera;
    const key = `${state.size.width}x${state.size.height}@${cam3.fov}`;
    if (c.key !== key || !c.fit) {
      c.key = key;
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      c.fit = fitPose(state.size.width, state.size.height, cam3.fov, reserveFor(state.size.width, state.size.height, coarse));
    }
    const e = smooth(c.k);
    pos.set(camRig.pos.x, camRig.pos.y, camRig.pos.z).lerp(look.set(...c.fit.pos), e);
    const lk = new THREE.Vector3(camRig.look.x, camRig.look.y, camRig.look.z).lerp(look.set(...c.fit.look), e);
    camera.position.copy(pos);
    camera.lookAt(lk);
  });

  return null;
}
