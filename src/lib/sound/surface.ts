// What is under the avatar's feet: brick (the journey lane), stone (the plaza and the slab paths) or grass (everything else, the rim).
// Derived from the same layout data as the town (zones.ts); the slab list mirrors the paths in nepal/Town.tsx.
import { CHAUTARI, COURTYARD, MARKET, PAGODA, PALACE, POND, TIMELINE_PATH } from "@/components/world/zones";

export type Surface = "brick" | "stone" | "grass";

type Seg = [number, number, number, number, number]; // x0 z0 x1 z1 halfWidth

function distToSeg(px: number, pz: number, s: Seg): number {
  const dx = s[2] - s[0];
  const dz = s[3] - s[1];
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - s[0]) * dx + (pz - s[1]) * dz) / l2)) : 0;
  return Math.hypot(px - (s[0] + dx * t), pz - (s[1] + dz * t));
}

const BRICK: Seg[] = [
  [-1, 7.4, TIMELINE_PATH[0][0], TIMELINE_PATH[0][1], 0.9],
  ...TIMELINE_PATH.slice(0, -1).map((p, i): Seg => [p[0], p[1], TIMELINE_PATH[i + 1][0], TIMELINE_PATH[i + 1][1], 1.0]),
];
const pz = PAGODA.z;
const pb = PAGODA.base / 2 + 0.9;
const STONE: Seg[] = [
  [0, 18.5, 0, pz + PAGODA.base / 2 + 0.6, 1.1], // main axis from the south
  [0, 18.5, 0, MARKET.laneZ, 1.1],
  [MARKET.stalls[0].x - 1.2, MARKET.laneZ, MARKET.stalls[MARKET.stalls.length - 1].x + 2.2, MARKET.laneZ, 0.8],
  [0, pz - pb, 0, PALACE.z + PALACE.d / 2 + 0.8, 1.1], // to the golden gate
  [-pb, pz - pb, -6, -10, 0.8], // to the dalan entrance
  [-pb, -2.5, COURTYARD.x1 + 0.4, -2.5, 0.9], // to the pathshala
  [pb, -3, 11, -3, 0.9], // to pottery square
  [0.8, 9.5, 10, 8.2, 0.7], // to the hulak
  [7.3, 8.6, 7.3, POND.z + POND.d / 2 + 1.5, 0.6], // the pond
  [7.3, POND.z + POND.d / 2 + 1.5, POND.x + POND.w / 2 - 0.8, POND.z + POND.d / 2 + 1.5, 0.7],
  [11, -3, 11, 0.4, 0.75], // the chautari
  [11, 0.4, CHAUTARI.x, 0.4, 0.75],
  [CHAUTARI.x, 0.4, CHAUTARI.x, CHAUTARI.z + CHAUTARI.lowerD / 2 + 0.9, 0.75],
];
const PLAZA_HALF = PAGODA.base / 2 + 1.6; // the paved square round the plinth

export function surfaceAt(x: number, z: number): Surface {
  for (const s of BRICK) if (distToSeg(x, z, s) < s[4]) return "brick";
  if (Math.abs(x - PAGODA.x) < PLAZA_HALF && Math.abs(z - PAGODA.z) < PLAZA_HALF) return "stone";
  for (const s of STONE) if (distToSeg(x, z, s) < s[4]) return "stone";
  return "grass";
}
