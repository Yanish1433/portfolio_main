/** step46: every top-of-screen hint pill lives in ONE slot (see HintSlot in Overlay) under the button row.
 *  A shown hint takes its place in the slot's column; a hidden one is out of the flow, so hints never leave gaps or overlap each other. */
export const hintWrapClass = (on: boolean, extra = "") =>
  `pointer-events-none flex w-full justify-center transition-opacity duration-500 ${on ? "relative opacity-100" : "absolute inset-x-0 top-0 opacity-0"} ${extra}`;

export const HINT_GAP = 8;
export const HINT_TOP_FALLBACK = 64;

/** Where the slot's top edge goes: just under the lowest top-row button (no buttons measured yet: a fallback). */
export const hintTop = (rowBottoms: number[]): number => (rowBottoms.length ? Math.max(...rowBottoms) + HINT_GAP : HINT_TOP_FALLBACK);

/** Right padding that keeps the pill clear of the minimap (120 px wide up to 640, 180 px after; nothing needed above 960). */
export const hintRightPad = (vw: number): number => (vw <= 640 ? 144 : vw <= 960 ? 204 : 16);
