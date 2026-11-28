// Pure helpers (no audio, no DOM): distance gain, stereo pan, cooldown, voice-cap eviction.

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 1 inside `ref`, 0 beyond `max`, smooth and monotonic non-increasing in between. */
export function distanceGain(d: number, ref: number, max: number): number {
  if (!(max > ref)) return d <= ref ? 1 : 0;
  const t = clamp((d - ref) / (max - ref), 0, 1);
  return (1 - t) * (1 - t);
}

/** Stereo pan -1 (left) .. 1 (right) for a source at (dx, dz) from the listener. Yaw uses the three.js convention (forward = -Z at yaw 0). */
export function panFor(dx: number, dz: number, yaw: number): number {
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return 0;
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return clamp((dx * rx + dz * rz) / len, -1, 1);
}

/** True when the same sound may start again (`last` is the previous start in ms, undefined if never). */
export const cooldownOk = (last: number | undefined, now: number, ms: number) => last === undefined || now - last >= ms;

export interface VoiceInfo {
  tier: number;
  start: number;
}

/** Voice cap: "free" while there is room; else the index to evict (lowest tier, then oldest), or "drop" when the new sound is lower than all. */
export function voiceSlot(voices: readonly VoiceInfo[], cap: number, newTier: number): "free" | "drop" | number {
  if (voices.length < cap) return "free";
  let at = -1;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    if (at < 0 || v.tier < voices[at].tier || (v.tier === voices[at].tier && v.start < voices[at].start)) at = i;
  }
  return at >= 0 && voices[at].tier <= newTier ? at : "drop";
}
