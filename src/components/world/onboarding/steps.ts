// step39: the welcome's six steps. English only. Every step has desktop AND phone copy.
export const REPLAY_EVENT = "onboarding:replay";

export interface Step {
  id: "welcome" | "walk" | "look" | "places" | "goal" | "extras";
  title: string;
  desktop: string;
  phone: string;
  /** CSS selectors of the things to ring (first visible one per list entry), by device. A hidden target falls back to the phone ⋯ button. */
  ring: { desktop: string[]; phone: string[] };
  /** The step moves on by itself when the visitor does the thing. */
  advanceOn?: "walk" | "look";
}

export const STEPS: Step[] = [
  {
    id: "welcome",
    title: "Hi, I'm your guide",
    desktop: "Hi, I'm your guide. Want a 30-second look?",
    phone: "Hi, I'm your guide. Want a 30-second look?",
    ring: { desktop: [], phone: [] },
  },
  {
    id: "walk",
    title: "Walk",
    desktop: "Click the ground to walk there, or use W A S D. Hold Shift to stroll.",
    phone: "Tap the ground to walk there, or drag the left thumb.",
    ring: { desktop: [], phone: [] },
    advanceOn: "walk",
  },
  {
    id: "look",
    title: "Look around",
    desktop: "Drag to look around, scroll to zoom.",
    phone: "Drag to look around. Two fingers turn and zoom.",
    ring: { desktop: [], phone: [] },
    advanceOn: "look",
  },
  {
    id: "places",
    title: "Find places",
    desktop: "👣 Go to… lists every place. The minimap (M) shows where you are.",
    phone: "👣 Go to… (in the ⋯ menu) lists every place. The 🗺️ button opens the map.",
    ring: { desktop: ['[data-tour="go"]', '[data-hud="minimap"]'], phone: ['[data-tour="go"]', '[data-hud="actions"]'] },
  },
  {
    id: "goal",
    title: "Your goal",
    desktop: "Collect 8 stamps in your Passport 📖, one at each place.",
    phone: "Collect 8 stamps in your Passport 📖, one at each place.",
    ring: { desktop: ['[data-hud="passport-btn"]'], phone: ['[data-hud="actions"]'] },
  },
  {
    id: "extras",
    title: "Extras",
    desktop: "Try Bagh-Chal, make a pot, or press G to dance. The sound button sets the audio. Want a guided tour?",
    phone: "Try Bagh-Chal, make a pot, or tap 💃 to dance. The sound button sets the audio. Want a guided tour?",
    ring: { desktop: [], phone: [] },
  },
];

export const replayOnboarding = () => window.dispatchEvent(new CustomEvent(REPLAY_EVENT));
