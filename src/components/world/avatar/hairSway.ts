// Runtime hair sway for Lakhey's mane: a damped spring per axis, driven by the avatar's yaw rate and acceleration,
// added on top of the baked hair-chain motion (blender/scripts/clips.py `bake_hair`). The baked clips already
// give the follow-through of the choreography, but an in-place clip cannot react to a turn made at run time.
// Pure step function + a tiny object that owns preallocated scratch (no allocations per frame).
import * as THREE from "three";

export type Spring = { x: number; v: number };

/** One semi-implicit Euler step of x'' = k (target - x) - 2 zeta sqrt(k) x'. Stable for dt up to ~0.05 s; dt <= 0 is a no-op. */
export function springStep(s: Spring, target: number, dt: number, k = 70, zeta = 0.3): void {
  if (!(dt > 0)) return;
  const h = Math.min(dt, 0.05);
  s.v += (k * (target - s.x) - 2 * zeta * Math.sqrt(k) * s.v) * h;
  s.x += s.v * h;
}

const CHAIN_RE = /^mixamorigHair([LCR])([123])$/;

export type HairSway = { update(dt: number, heading: number, speed: number, weight: number): void };

/** Finds the 9 hair bones (none on other models: returns null) and returns an updater to call AFTER the mixer. */
export function createHairSway(scene: THREE.Object3D): HairSway | null {
  const bones: { b: THREE.Bone; k: number }[] = [];
  scene.traverse((o) => {
    const m = CHAIN_RE.exec(o.name);
    if ((o as THREE.Bone).isBone && m) bones.push({ b: o as THREE.Bone, k: [0.6, 0.85, 1][Number(m[2]) - 1] });
  });
  if (!bones.length) return null;
  const roll: Spring = { x: 0, v: 0 };
  const pitch: Spring = { x: 0, v: 0 };
  const qHead = new THREE.Quaternion(), qBody = new THREE.Quaternion(), qd = new THREE.Quaternion(), qr = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const fwd = new THREE.Vector3(), side = new THREE.Vector3();
  const head = scene.getObjectByName("mixamorigHead");
  let lastHeading = NaN, lastSpeed = 0;
  return {
    update(dt, heading, speed, weight) {
      if (!(dt > 0)) return;
      const yawRate = Number.isNaN(lastHeading) ? 0 : Math.atan2(Math.sin(heading - lastHeading), Math.cos(heading - lastHeading)) / dt;
      const accel = (speed - lastSpeed) / dt;
      lastHeading = heading;
      lastSpeed = speed;
      springStep(roll, THREE.MathUtils.clamp(-yawRate * 0.06, -0.3, 0.3), dt);
      springStep(pitch, THREE.MathUtils.clamp(accel * 0.02, -0.25, 0.25), dt);
      if (!head || weight <= 0) return;
      head.getWorldQuaternion(qHead);
      scene.getWorldQuaternion(qBody);
      fwd.set(0, 0, 1).applyQuaternion(qBody);
      side.set(1, 0, 0).applyQuaternion(qBody);
      qd.setFromAxisAngle(fwd, roll.x * weight);
      qr.setFromAxisAngle(side, pitch.x * weight);
      qd.multiply(qr);
      qd.premultiply(qb.copy(qHead).invert()).multiply(qHead); // world-axis swing -> the Head's local frame
      for (const { b, k } of bones) b.quaternion.premultiply(qb.identity().slerp(qd, k));
    },
  };
}
