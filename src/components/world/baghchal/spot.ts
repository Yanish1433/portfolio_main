// Constants of the board's place in the town (zones.ts reads this for the obstacle and the spot).
import { N } from "./rules";

/**
 * The board stands on open ground west of the west pati (zones.ts PATIS[0] at -8, 4), clear of the timeline lane, the plaza, the school
 * courtyard and the Ghar's ring (layout.test.ts checks >= 3 m to every zone ring). Row 0 is the north edge.
 */
export const BAGH = { x: -12.4, z: 3.0 };
/** Line spacing, the stone slab, the low plinth under it (m) and the heights of the surfaces. */
export const SPACING = 0.5;
export const SLAB = 2.5;
export const PLINTH = 2.74;
export const PLINTH_TOP = 0.08;
export const TOP = 0.22;
/** Tallest piece (tiger), for camera fitting. */
export const PIECE_H = 0.5;
/** The walk-up check: closer than this to the board's centre shows the Play button. */
export const NEAR = 3.4;
/** Walking (or being taken) farther than this while a game is open pauses it. */
export const FAR = 7;
/** Solid footprint for the avatar's collision (the plinth + a hand). */
export const OBSTACLE = { x: BAGH.x, z: BAGH.z, w: PLINTH + 0.2, d: PLINTH + 0.2 };

export const pointXZ = (p: number): [number, number] => [BAGH.x + (p % N - 2) * SPACING, BAGH.z + (Math.floor(p / N) - 2) * SPACING];
export const nearBoard = (x: number, z: number, r = NEAR) => Math.hypot(x - BAGH.x, z - BAGH.z) < r;

