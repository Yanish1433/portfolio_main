// The bob + orbit of a floating rock, in ONE place: a GLSL chunk (the rocks, their leaves and the sky temples
// all include it, so they cannot drift apart) and a TypeScript twin built from the same constants (tests).
// Pure (three.js only).
import * as THREE from "three";

export const FLOAT_MOTION = {
  /** Phase of a rock: from its world centre. */
  phX: 0.37,
  phZ: 0.61,
  /** Vertical bob: two slow sines (angular speed, phase multiplier, amplitude in rock-local units). */
  bobA: [0.5, 1, 0.1] as const,
  bobB: [0.23, 1.7, 0.06] as const,
  /** Sideways sway. */
  swayX: [0.31, 2.3, 0.04] as const,
  /** Orbit around the island axis: rad/s = base + spread * fract(ph * 3.1); the sign comes from fract(ph * 7.7). */
  orbitBase: 0.012,
  orbitSpread: 0.012,
};

const f = (n: number) => n.toFixed(4);
const M = FLOAT_MOTION;

/** GLSL: floatBob (rock-local offset, added BEFORE the rock matrix), floatOrbit (world shift, added AFTER it), floatMotion (both). */
export const FLOAT_MOTION_GLSL = /* glsl */ `
float floatPhase(vec3 ip) { return ip.x * ${f(M.phX)} + ip.z * ${f(M.phZ)}; }
vec3 floatBob(vec3 ip, float t) {
  float ph = floatPhase(ip);
  return vec3(sin(t * ${f(M.swayX[0])} + ph * ${f(M.swayX[1])}) * ${f(M.swayX[2])},
              sin(t * ${f(M.bobA[0])} + ph * ${f(M.bobA[1])}) * ${f(M.bobA[2])} + sin(t * ${f(M.bobB[0])} + ph * ${f(M.bobB[1])}) * ${f(M.bobB[2])}, 0.0);
}
vec3 floatOrbit(vec3 w, vec3 ip, float t) {
  float ph = floatPhase(ip);
  float oa = t * (${f(M.orbitBase)} + ${f(M.orbitSpread)} * fract(ph * 3.1)) * (fract(ph * 7.7) > 0.5 ? 1.0 : -1.0);
  w.xz += vec2(ip.x * (cos(oa) - 1.0) - ip.z * sin(oa), ip.x * sin(oa) + ip.z * (cos(oa) - 1.0));
  return w;
}
vec3 floatMotion(vec3 local, mat4 rm, float t) {
  vec3 ip = rm[3].xyz;
  return floatOrbit((rm * vec4(local + floatBob(ip, t), 1.0)).xyz, ip, t);
}
`;

/** Local-space bob offset of the rock whose world centre is `ip`. */
export function floatBobJS(ip: THREE.Vector3, t: number, out = new THREE.Vector3()) {
  const ph = ip.x * M.phX + ip.z * M.phZ;
  return out.set(
    Math.sin(t * M.swayX[0] + ph * M.swayX[1]) * M.swayX[2],
    Math.sin(t * M.bobA[0] + ph * M.bobA[1]) * M.bobA[2] + Math.sin(t * M.bobB[0] + ph * M.bobB[1]) * M.bobB[2],
    0,
  );
}

/** TypeScript twin of `floatMotion` in GLSL: where a rock-local point is at time t (world space; the Island group is at the origin). */
export function floatMotionJS(local: THREE.Vector3, rockMatrix: THREE.Matrix4, t: number, out = new THREE.Vector3()) {
  const ip = new THREE.Vector3().setFromMatrixPosition(rockMatrix);
  const ph = ip.x * M.phX + ip.z * M.phZ;
  out.copy(local).add(floatBobJS(ip, t)).applyMatrix4(rockMatrix);
  const fr = (x: number) => x - Math.floor(x);
  const oa = t * (M.orbitBase + M.orbitSpread * fr(ph * 3.1)) * (fr(ph * 7.7) > 0.5 ? 1 : -1);
  out.x += ip.x * (Math.cos(oa) - 1) - ip.z * Math.sin(oa);
  out.z += ip.x * Math.sin(oa) + ip.z * (Math.cos(oa) - 1);
  return out;
}
