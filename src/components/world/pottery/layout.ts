// Where the potter's corner stands (step41: north of the Temple Pond, behind the Skills camera so it no longer blocks that view). Pure: zones.ts imports this, so no zones import here.
export const POTTERY = { x: 12.5, z: 7 };
type Rect = { kind: "rect"; x: number; z: number; w: number; d: number };
type XZ = { x: number; z: number };

/** Every coordinate of the corner is `origin + an offset`: moving the corner is a one-line change (POTTERY). pottery.test.ts checks that it translates as one. */
export function potteryLayoutAt(o: XZ) {
  const wheel = { x: o.x - 0.6, z: o.z + 0.5, headY: 0.74, headR: 0.5 };
  const shelf = { x: o.x + 0.1, z: o.z - 1.15, w: 3.3, d: 0.5, boards: [0.5, 1.1, 1.7] as const, slotX: [-1.15, -0.4, 0.4, 1.15] as const };
  return {
    wheel,
    shelf,
    pile: { x: o.x + 1.1, z: o.z + 0.8 },
    drying: [
      [o.x + 0.8, o.z - 0.2, 0.9],
      [o.x + 1.5, o.z + 0.1, 0.7],
      [o.x + 1.4, o.z - 0.5, 0.8],
    ] as [number, number, number][],
    bucket: { x: o.x + 0.85, z: o.z + 1.05 },
    mat: { x: o.x + 1.15, z: o.z - 0.15 },
    ring: { x: o.x - 2.4, z: o.z + 1.4, radius: 0.95 },
    obstacles: [
      { kind: "rect", x: shelf.x, z: shelf.z, w: shelf.w + 0.2, d: shelf.d + 0.2 },
      { kind: "rect", x: wheel.x, z: wheel.z, w: 1.5, d: 1.2 },
      { kind: "rect", x: o.x + 1.3, z: o.z + 0.3, w: 1.6, d: 2.0 },
    ] as Rect[],
  };
}

const L0 = potteryLayoutAt(POTTERY);
/** The wheel head's centre (x, z), its top face height and radius. The clay sits on it. */
export const WHEEL = L0.wheel;
/** Back shelf (faces south): board heights and where the 8 pots stand (x offsets from the shelf centre, 2 tiers of 4). */
export const SHELF = L0.shelf;
/** Clay pile (east of the wheel) and the drying pots [x, z, scale]. */
export const PILE = L0.pile;
export const DRYING = L0.drying;
/** The water bucket by the wheel and the clay mat (centre) under the drying pots. */
export const BUCKET = L0.bucket;
export const MAT = L0.mat;
/** The glowing entrance ring: west of the wheel, so the avatar stands beside the pot and the camera sees both. */
export const POTTERY_RING = L0.ring;
export const POTTERY_OBSTACLES: Rect[] = L0.obstacles;

/** World position of shelf slot `i` (0..7): tier 0 is the low board. */
export function shelfSlot(i: number): { x: number; y: number; z: number } {
  const tier = i >= 4 ? 1 : 0;
  return { x: SHELF.x + SHELF.slotX[i % 4], y: SHELF.boards[tier] + 0.025, z: SHELF.z + 0.02 };
}

/** Yaw (about Y) for the pot on shelf slot `i`: its medallion (u = 0.5, local -z) turns toward the walkway (the entrance ring), but never more than 0.5 rad off due south (the shelf face). */
export function shelfYaw(i: number): number {
  const s = shelfSlot(i);
  const yaw = Math.atan2(-(POTTERY_RING.x - s.x), -(POTTERY_RING.z - s.z)); // local -z -> (-sin yaw, -cos yaw) = direction to the ring
  return Math.PI + Math.max(-0.5, Math.min(0.5, yaw - Math.PI));
}

/** Atlas: 8 cells (one per shelf slot, = SHELF_MAX), each cellW x cellH px; the logo of pot i sits at u = 0.5 of cell i. */
export const ATLAS = { cells: 8, cellW: 256, cellH: 512 };
/** Shelf pot scale: the tallest pot (H_MAX) times this must fit under the next board (see the test). */
export const SHELF_SCALE = 0.6;
