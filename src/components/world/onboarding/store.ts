import { create } from "zustand";

/** `active`: the tutorial is due or running (the one-off hints stay out of its way). `showing`: a coach card is on screen right now. */
export const useOnboarding = create<{ active: boolean; showing: boolean }>(() => ({ active: false, showing: false }));

/** step42: the ❓ Help panel, the one-off "Show me" coach mark, and the soft glow on the Help button after the tutorial. */
export const useHelp = create<{ open: boolean; coach: string | null; glow: boolean }>(() => ({ open: false, coach: null, glow: false }));
