// Pure helpers for the shader-compile storm hunt (step33). `newPrograms` diffs the renderer's program cache keys between
// two looks; `forceVisible` shows hidden objects/materials for one compile pass, then restores them.
import type * as THREE from "three";

/** Keys present now that were not there before (order kept). */
export function newPrograms(prev: ReadonlySet<string>, now: Iterable<string>): string[] {
  const out: string[] = [];
  for (const k of now) if (!prev.has(k)) out.push(k);
  return out;
}

type Flag = { visible: boolean };
type Cull = { frustumCulled: boolean };

/**
 * Run `fn` with every object and material flag in `objects` / `mats` forced visible (and un-culled), then restore the
 * previous state. `compile` and the shadow pass skip invisible things, so a hidden night lamp would otherwise link its
 * program on first show (mid-session, a 50-300 ms frame). Always restores, even if `fn` throws.
 */
export function forceVisible<T>(objects: readonly THREE.Object3D[], mats: readonly Flag[], fn: () => T): T {
  const saved: { o: Flag & Partial<Cull>; v: boolean; c?: boolean }[] = [];
  const show = (o: THREE.Object3D) => {
    const x = o as unknown as Flag & Cull;
    saved.push({ o: x, v: x.visible, c: x.frustumCulled });
    x.visible = true;
    x.frustumCulled = false;
  };
  for (const o of objects) o.traverse(show);
  const savedMats = mats.map((m) => ({ m, v: m.visible }));
  for (const m of mats) m.visible = true;
  try {
    return fn();
  } finally {
    for (const s of saved) {
      s.o.visible = s.v;
      if (s.c !== undefined) s.o.frustumCulled = s.c;
    }
    for (const s of savedMats) s.m.visible = s.v;
  }
}

/** ?debug: log each newly linked program with its time (one line per frame that linked anything). */
export function installCompileLog(gl: THREE.WebGLRenderer, now: () => number = () => performance.now()): () => void {
  const seen = new Set<string>();
  const log: { t: number; name: string; key: string }[] = [];
  (window as unknown as { __compiles?: unknown }).__compiles = log;
  let raf = 0;
  const tick = () => {
    const progs = gl.info.programs ?? [];
    const keys = new Map<string, string>();
    for (const p of progs) keys.set(p.cacheKey, p.name);
    for (const k of newPrograms(seen, keys.keys())) {
      seen.add(k);
      log.push({ t: Math.round(now()), name: keys.get(k) ?? "?", key: k.slice(0, 24) });
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
