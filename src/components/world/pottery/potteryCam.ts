// Shared, non-React state between the pottery game and the follow camera (Player.tsx): plain fields, no per-frame store writes.
export const potteryCam = {
  /** The close-up is wanted (the game is in shape / firing). */
  want: false,
  /** How far the camera has eased into it (0..1); Player writes it. */
  k: 0,
  /** Height (px) of the HUD card measured up from the bottom of the screen: phones frame the clay above it. */
  hudPx: 0,
  /** The shaping guide card is up: "top" = it sits above the clay (portrait phones), "side" = left of it (short landscape screens), null = elsewhere / none. */
  guide: null as null | "top" | "side",
  /** Eased 0..1 of `guide` (Player writes it, so the framing never jumps when the guide ends). */
  gk: 0,
  /** The last guide placement (kept while `gk` eases back to 0). */
  gm: null as null | "top" | "side",
  /** The clay's fixed framing box on screen (css px), updated by the game a few times a second; the guide card avoids it. */
  rect: null as null | { x: number; y: number; w: number; h: number },
};
/** The camera must not orbit / zoom / auto-frame while the close-up is on or easing out. */
export const potteryCamBusy = () => potteryCam.want || potteryCam.k > 0.001;

if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) (window as unknown as { __potteryCam?: unknown }).__potteryCam = potteryCam;
