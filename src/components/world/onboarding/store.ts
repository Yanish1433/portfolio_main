import { create } from "zustand";

/** `active`: the welcome is due or running (the one-off hints stay out of its way). `showing`: its card is on screen right now. */
export const useOnboarding = create<{ active: boolean; showing: boolean }>(() => ({ active: false, showing: false }));
