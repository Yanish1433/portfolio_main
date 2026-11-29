import { create } from "zustand";

/** `started`: the intro card has been seen on this device (the tracker then replaces the plain 📖 label). `card`: which card is on screen. */
export const useMission = create<{ started: boolean; card: "none" | "intro" | "done" }>(() => ({ started: false, card: "none" }));
