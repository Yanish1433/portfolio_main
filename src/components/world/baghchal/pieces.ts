// The pieces on the board: instance matrices, move tweens, dust puffs and the glowing target dots. Plain three.js (no React, no GL calls),
// so it is unit-tested with the rig made of ordinary InstancedMesh objects. Nothing runs per frame unless something is moving.
import * as THREE from "three";
import { DROP_SECS, FADE_SECS, LEAP_SECS, SLIDE_SECS, TOPPLE_SECS, dropPos, fadeScale, leapPos, slidePos, timing, toppleAngle, type V3 } from "./anim";
import type { Mark } from "./controller";
import { GOAT, GOATS_TOTAL, TIGER, TIGERS, type Move, type State } from "./rules";
import { TOP, pointXZ } from "./spot";

export const MAX_DOTS = 28;
export const MAX_DUST = 24;

export interface Rig {
  tigers: THREE.InstancedMesh;
  goats: THREE.InstancedMesh;
  dots: THREE.InstancedMesh;
  dust: THREE.InstancedMesh;
}

export type Cue = "slide" | "place" | "land" | "capture";
type Piece = "T" | "G";
type Tw = { kind: "slide" | "leap" | "drop" | "topple"; piece: Piece; i: number; t: number; delay: number; dur: number; from: V3; to: V3; cued: boolean };
type Pending = { at: number; cue: Cue; x: number; z: number };

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eul = new THREE.Euler();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const col = new THREE.Color();

export const DOT_COLOR = { place: "#8ff0a8", step: "#4be07a", jump: "#ff5a48", select: "#ffd45a", hint: "#6cc8ff", last: "#f4eccd" } as const;

const rest = (point: number): V3 => {
  const [x, z] = pointXZ(point);
  return [x, TOP, z];
};
const yawOfGoat = (i: number) => ((i * 37) % 11) / 11 * 0.9 - 0.45;
/** A little wood-tone variety so the herd does not look stamped out. */
const goatTint = (i: number) => col.setRGB(0.92 + ((i * 53) % 7) * 0.018, 0.9 + ((i * 29) % 5) * 0.02, 0.88 + ((i * 17) % 4) * 0.025);

export class Pieces {
  readonly rig: Rig;
  onCue: ((cue: Cue, x: number, z: number) => void) | null = null;
  reduced = false;

  tigerAt = new Int8Array(25).fill(-1);
  goatAt = new Int8Array(25).fill(-1);
  /** Next goat instance to hand out (ids are never reused until reset). */
  nextGoat = 0;

  private tw: Tw[] = [];
  private pend: Pending[] = [];
  private clock = 0;
  // visual state per piece: x, y, z, yaw, tilt, scale
  private tv = new Float32Array(TIGERS * 6);
  private gv = new Float32Array(GOATS_TOTAL * 6);
  private dust: { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number }[] = [];
  private marks: Mark[] = [];
  private sel: number | null = null;
  private hint: Move | null = null;
  private last: Move | null = null;
  private pulse = 0;

  constructor(rig: Rig) {
    this.rig = rig;
    for (let i = 0; i < GOATS_TOTAL; i++) rig.goats.setColorAt(i, goatTint(i));
    for (let i = 0; i < TIGERS; i++) rig.tigers.setColorAt(i, col.set("#ffffff"));
    for (let i = 0; i < MAX_DOTS; i++) rig.dots.setColorAt(i, col.set("#ffffff"));
    rig.dust.count = 0;
    rig.dots.count = 0;
    rig.goats.count = 0;
    this.syncVisible();
  }

  get animating() {
    return this.tw.length > 0 || this.pend.length > 0 || this.dust.length > 0;
  }

  // ---- state -> pieces ----------------------------------------------------------------------------------------------

  /** Put every piece where `s` says, no animation. */
  reset(s: State) {
    this.tw = [];
    this.pend = [];
    this.dust = [];
    this.tigerAt.fill(-1);
    this.goatAt.fill(-1);
    let t = 0;
    let g = 0;
    for (let p = 0; p < 25; p++) {
      if (s.board[p] === TIGER && t < TIGERS) {
        this.tigerAt[p] = t;
        this.setTiger(t, rest(p));
        t++;
      } else if (s.board[p] === GOAT && g < GOATS_TOTAL) {
        this.goatAt[p] = g;
        this.setGoat(g, rest(p), 0, 1);
        g++;
      }
    }
    this.nextGoat = g;
    this.rig.goats.count = g;
    this.writeAll();
    this.syncVisible();
  }

  /** Animate `move` (the state has already moved on). Returns when the whole animation ends (s). */
  apply(move: Move): number {
    const red = this.reduced;
    if (move.kind === "place") {
      const i = this.nextGoat++;
      this.goatAt[move.to] = i;
      this.rig.goats.count = Math.max(this.rig.goats.count, i + 1);
      const to = rest(move.to);
      this.setGoat(i, to, 0, 1);
      const tm = timing("place", red);
      this.tw.push({ kind: "drop", piece: "G", i, t: 0, delay: 0, dur: red ? 0.001 : DROP_SECS, from: to, to, cued: false });
      this.cue(red ? 0 : DROP_SECS * 0.75, "place", to[0], to[2]);
      this.syncVisible();
      return tm.total;
    }
    const tiger = this.tigerAt[move.from] >= 0;
    const arr = tiger ? this.tigerAt : this.goatAt;
    const i = arr[move.from];
    arr[move.from] = -1;
    arr[move.to] = i;
    const from = rest(move.from);
    const to = rest(move.to);
    const piece: Piece = tiger ? "T" : "G";
    if (move.kind === "step") {
      const tm = timing("step", red);
      this.tw.push({ kind: "slide", piece, i, t: 0, delay: 0, dur: red ? tm.move : SLIDE_SECS, from, to, cued: false });
      this.cue(0, "slide", from[0], from[2]);
      return tm.total;
    }
    // jump: the tiger leaps (reduced motion: slides), the goat it passed tips over and fades with a puff of dust
    const tm = timing("jump", red);
    this.tw.push({ kind: red ? "slide" : "leap", piece: "T", i, t: 0, delay: 0, dur: red ? tm.move : LEAP_SECS, from, to, cued: false });
    this.cue(0, "slide", from[0], from[2]);
    this.cue(red ? tm.move : LEAP_SECS, "land", to[0], to[2]);
    const gi = this.goatAt[move.over];
    this.goatAt[move.over] = -1;
    if (gi >= 0) {
      const at = rest(move.over);
      if (red) {
        this.tw.push({ kind: "topple", piece: "G", i: gi, t: 0, delay: 0.05, dur: 0.001, from: at, to: at, cued: false });
      } else {
        this.tw.push({ kind: "topple", piece: "G", i: gi, t: 0, delay: LEAP_SECS * 0.45, dur: TOPPLE_SECS + FADE_SECS, from: at, to: at, cued: false });
        this.cue(LEAP_SECS * 0.45, "capture", at[0], at[2]);
      }
    }
    return tm.total;
  }

  private cue(at: number, cue: Cue, x: number, z: number) {
    if (at <= 0) this.onCue?.(cue, x, z);
    else this.pend.push({ at: this.clock + at, cue, x, z });
  }

  // ---- marks (dots) ----------------------------------------------------------------------------------------------------

  setMarks(marks: Mark[], selected: number | null, hint: Move | null, last: Move | null) {
    this.marks = marks;
    this.sel = selected;
    this.hint = hint;
    this.last = last;
    this.writeDots(0);
  }

  // ---- per frame ----------------------------------------------------------------------------------------------------------

  /** Advance everything by dt seconds; true while something still moves (the caller may skip frames when false and no dots pulse). */
  update(dt: number): boolean {
    this.clock += dt;
    let touched = false;
    if (this.pend.length) {
      for (let k = this.pend.length - 1; k >= 0; k--) {
        const c = this.pend[k];
        if (this.clock >= c.at) {
          this.pend.splice(k, 1);
          if (c.cue === "capture" && !this.reduced) this.puff(c.x, c.z);
          this.onCue?.(c.cue, c.x, c.z);
        }
      }
    }
    for (let k = this.tw.length - 1; k >= 0; k--) {
      const w = this.tw[k];
      w.t += dt;
      const lt = w.t - w.delay;
      if (lt < 0) continue;
      touched = true;
      const u = lt / w.dur;
      const done = u >= 1;
      if (w.piece === "T") {
        const pos = w.kind === "leap" ? leapPos(w.from, w.to, u) : slidePos(w.from, w.to, u);
        this.setTiger(w.i, done ? w.to : pos);
      } else if (w.kind === "drop") {
        this.setGoat(w.i, dropPos(w.to, u), 0, 1);
      } else if (w.kind === "slide") {
        this.setGoat(w.i, slidePos(w.from, w.to, u), 0, 1);
      } else {
        // topple: tips forward about its foot, then shrinks to nothing
        const secs = lt;
        this.setGoat(w.i, w.from, toppleAngle(secs), done ? 0 : fadeScale(secs));
      }
      if (done) {
        this.tw.splice(k, 1);
        if (w.piece === "G" && w.kind === "drop") this.setGoat(w.i, w.to, 0, 1);
        if (w.piece === "G" && w.kind === "topple") this.setGoat(w.i, w.from, Math.PI / 2, 0);
      }
    }
    if (touched || this.tw.length) this.writePieces();
    if (this.dust.length) this.stepDust(dt);
    if (this.marks.length || this.sel !== null || this.hint) {
      this.pulse += dt;
      this.writeDots(this.pulse);
    }
    return this.animating;
  }

  // ---- internals ----------------------------------------------------------------------------------------------------------

  private setTiger(i: number, p: V3) {
    const o = i * 6;
    this.tv[o] = p[0];
    this.tv[o + 1] = p[1];
    this.tv[o + 2] = p[2];
    this.tv[o + 3] = 0;
    this.tv[o + 4] = 0;
    this.tv[o + 5] = 1;
  }
  private setGoat(i: number, p: V3, tilt: number, scale: number) {
    const o = i * 6;
    this.gv[o] = p[0];
    this.gv[o + 1] = p[1];
    this.gv[o + 2] = p[2];
    this.gv[o + 3] = yawOfGoat(i);
    this.gv[o + 4] = tilt;
    this.gv[o + 5] = scale;
  }
  private put(mesh: THREE.InstancedMesh, i: number, v: Float32Array, sc: number) {
    const o = i * 6;
    eul.set(v[o + 4], v[o + 3], 0, "YXZ");
    q.setFromEuler(eul);
    const s = v[o + 5] * sc;
    mesh.setMatrixAt(i, m4.compose(p3.set(v[o], v[o + 1], v[o + 2]), q, s3.set(s, s, s)));
  }
  private writePieces() {
    for (let i = 0; i < TIGERS; i++) this.put(this.rig.tigers, i, this.tv, 1.0);
    for (let i = 0; i < this.rig.goats.count; i++) this.put(this.rig.goats, i, this.gv, 1.22);
    this.rig.tigers.instanceMatrix.needsUpdate = true;
    this.rig.goats.instanceMatrix.needsUpdate = true;
  }
  private writeAll() {
    this.writePieces();
    this.writeDots(0);
  }

  private puff(x: number, z: number) {
    const n = 7;
    for (let k = 0; k < n && this.dust.length < MAX_DUST; k++) {
      const a = (k / n) * Math.PI * 2 + k * 0.7;
      const sp = 0.22 + (k % 3) * 0.07;
      this.dust.push({ x, y: TOP + 0.04, z, vx: Math.cos(a) * sp, vy: 0.2 + (k % 2) * 0.1, vz: Math.sin(a) * sp, t: 0, life: 0.6 + (k % 3) * 0.08, s: 0.8 + (k % 4) * 0.15 });
    }
    this.rig.dust.visible = true;
  }
  private stepDust(dt: number) {
    for (let k = this.dust.length - 1; k >= 0; k--) {
      const d = this.dust[k];
      d.t += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.vx *= 1 - dt * 2.5;
      d.vz *= 1 - dt * 2.5;
      d.vy *= 1 - dt * 1.5;
      if (d.t >= d.life) this.dust.splice(k, 1);
    }
    const mesh = this.rig.dust;
    mesh.count = this.dust.length;
    this.dust.forEach((d, i) => {
      const u = d.t / d.life;
      const s = d.s * (0.5 + u * 1.3) * (1 - u * u); // grows, then thins away (scale, not opacity)
      mesh.setMatrixAt(i, m4.compose(p3.set(d.x, d.y, d.z), q.identity(), s3.set(s, s * 0.8, s)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (!this.dust.length) mesh.visible = false;
  }

  private writeDots(t: number) {
    const mesh = this.rig.dots;
    let n = 0;
    const put = (point: number, color: string, scale: number, dy: number) => {
      if (n >= MAX_DOTS) return;
      const [x, z] = pointXZ(point);
      mesh.setMatrixAt(n, m4.compose(p3.set(x, TOP + 0.004 + dy, z), q.identity(), s3.set(scale, 1, scale)));
      mesh.setColorAt(n, col.set(color));
      n++;
    };
    const breathe = 1 + Math.sin(t * 5) * 0.09;
    if (this.last) put(this.last.to, DOT_COLOR.last, 1.1, 0);
    if (this.sel !== null) put(this.sel, DOT_COLOR.select, 1.55, 0.001);
    for (const m of this.marks) put(m.point, DOT_COLOR[m.kind], (m.kind === "place" ? 0.62 : 0.85) * breathe, 0.003);
    if (this.hint) {
      if (this.hint.kind !== "place") put(this.hint.from, DOT_COLOR.hint, 1.7 * breathe, 0.002);
      put(this.hint.to, DOT_COLOR.hint, 1.0 * breathe, 0.004);
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** Hidden meshes cost nothing: goats until the first one lands, dots and dust while empty. */
  syncVisible() {
    this.rig.goats.visible = this.rig.goats.count > 0;
    this.rig.dots.visible = this.rig.dots.count > 0;
    this.rig.dust.visible = this.dust.length > 0;
  }
}
