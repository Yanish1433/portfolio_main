// The live 3D piece engine (set by BaghChal.tsx) for the lazily loaded game driver (BaghChalGame.tsx).
import type { Pieces } from "./pieces";

export const engine = {
  pieces: null as Pieces | null,
  /** performance.now() (ms) until which a move animation is running. */
  busyUntil: 0,
};

/** Controls the HUD buttons call (set by the running game). */
export const baghCtl = {
  hint: null as null | (() => void),
};
