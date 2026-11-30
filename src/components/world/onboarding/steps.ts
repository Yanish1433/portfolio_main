// step42: the town tutorial (Help first + 4 steps) and the Help panel's rows. English only. Every step has desktop AND phone copy.
import { PLACE_IDS } from "../passport/logic";
import { clearGuideFlag } from "../pottery/guideRules";

export const REPLAY_EVENT = "onboarding:replay";

const N = PLACE_IDS.length;

export interface Step {
  id: "intro" | "walk" | "look" | "goto" | "passport" | "ready";
  title: string;
  desktop: string;
  phone: string;
  /** CSS selectors of the thing to ring, in order of preference (the first one that is on screen wins; a target hidden in the ⋯ sheet falls back to the ⋯ button). */
  target: { desktop: string[]; phone: string[] };
  /** Cut-out scrim around the target (button steps only: the walk and look steps need the whole 3D canvas). */
  scrim?: boolean;
  /** The step moves on by itself when the visitor does the thing (Next always works too). */
  advanceOn?: "walk" | "look" | "press";
}

const GO = ['[data-tour="go"]'];
const PASSPORT = ['[data-tour="passport-phone"]', '[data-tour="passport"]'];

/** Index 0 is the heading card; 1..TUTORIAL_STEPS are the numbered steps; the last one is the end card. */
export const STEPS: Step[] = [
  {
    id: "intro",
    title: "🤖 Namaste! Quick tutorial (4 steps)",
    desktop: "❓ Stuck anytime? Tap Help to see everything you can do here.",
    phone: "❓ Stuck anytime? Tap Help to see everything you can do here.",
    target: { desktop: ['[data-tour="help"]'], phone: ['[data-tour="help"]'] },
    scrim: true,
  },
  {
    id: "walk",
    title: "Walk",
    desktop: "Click the ground to walk there, or use W A S D. Hold Shift to stroll.",
    phone: "Tap the ground to walk there, or drag the joystick with your left thumb.",
    target: { desktop: [], phone: [] },
    advanceOn: "walk",
  },
  {
    id: "look",
    title: "Look around",
    desktop: "Drag the mouse to look around, scroll to zoom.",
    phone: "Drag one finger to look around. Two fingers turn and zoom.",
    target: { desktop: [], phone: [] },
    advanceOn: "look",
  },
  {
    id: "goto",
    title: "👣 Go to… and 🗺 Map",
    desktop: "Go to… lists every place and walks you there. The map (press M) shows where you are.",
    phone: "Go to… (in the ⋯ menu) lists every place and walks you there. The 🗺 button opens the map.",
    target: { desktop: GO, phone: GO },
    scrim: true,
    advanceOn: "press",
  },
  {
    id: "passport",
    title: "📖 Your mission",
    desktop: `Collect ${N} stamps in your Passport, one at each place.`,
    phone: `Collect ${N} stamps in your Passport, one at each place.`,
    target: { desktop: PASSPORT, phone: PASSPORT },
    scrim: true,
    advanceOn: "press",
  },
  {
    id: "ready",
    title: "🎉 You're ready!",
    desktop: "There's more to find: dancing, Bagh-Chal, eagle view, notes… Tap ❓ Help anytime.",
    phone: "There's more to find: dancing, Bagh-Chal, eagle view, notes… Tap ❓ Help anytime.",
    target: { desktop: [], phone: [] },
  },
];

/** The numbered steps (without the heading and the end card). */
export const TUTORIAL_STEPS = STEPS.length - 2;

export interface Feature {
  id: string;
  icon: string;
  name: string;
  /** Touch-only wording of the name (no key letters); defaults to `name`. */
  phoneName?: string;
  /** The row's one-line description (also the Show me card text; `phone` is the touch wording). */
  desktop: string;
  phone: string;
  /** CSS selectors of the real button (first one on screen wins). Empty: Show me only explains. */
  target: string[];
  /** Hide the row when none of the targets exists on this device (e.g. notes when the guestbook is off). */
  needsTarget?: boolean;
  /** Runs when the visitor presses Show me (the pottery row clears its first-time guide flag). */
  onShow?: () => void;
}

export const FEATURES: Feature[] = [
  { id: "dance", icon: "💃", name: "Dance with Lakhey (G)", phoneName: "Dance with Lakhey", desktop: "Press G, or click Dance, and Lakhey dances.", phone: "Tap 💃 and Lakhey dances.", target: ['[data-tour="dance-phone"]', '[data-tour="dance"]'] },
  {
    id: "bagh",
    icon: "🐯",
    name: "Bagh-Chal",
    desktop: "The tiger-and-goats board is west of the west pati. Walk up to it, then press Play (E).",
    phone: "The tiger-and-goats board is west of the west pati. Walk up to it, then tap Play.",
    target: [],
  },
  { id: "notes", icon: "✍", name: "Leave a note", desktop: "Write a note for the next visitor.", phone: "Write a note for the next visitor.", target: ['[data-tour="notes"]'], needsTarget: true },
  { id: "eagle", icon: "🦅", name: "Eagle view (V) / 360° (O)", phoneName: "Eagle view / 360°", desktop: "Fly up to see the whole island. 360° spins it slowly.", phone: "Fly up to see the whole island. 🔄 spins it slowly.", target: ['[data-tour="spin-phone"]', '[data-tour="eagle"]'] },
  { id: "tour", icon: "🧭", name: "Quick tour (about a minute)", desktop: "Lakhey walks you past every place.", phone: "Lakhey walks you past every place.", target: ['[data-tour="quicktour"]'] },
  { id: "time", icon: "🌙", name: "Change the time", desktop: "Slide the clock to see day, dusk and night.", phone: "Slide the clock to see day, dusk and night.", target: ['[data-tour="time"]'] },
  { id: "map", icon: "🗺", name: "Map (M)", phoneName: "Map", desktop: "The map shows where you are and every place.", phone: "The map shows where you are and every place.", target: ['[data-tour="map-phone"]', '[data-tour="map"]'] },
  {
    id: "pottery",
    icon: "🏺",
    name: "Make a pot",
    desktop: "Walk to the potter's corner (use Go to…) and press Make a pot. The shaping guide shows again.",
    phone: "Walk to the potter's corner (use Go to…) and tap Make a pot. The shaping guide shows again.",
    target: GO,
    onShow: clearGuideFlag,
  },
  { id: "goto", icon: "👣", name: "Go to…", desktop: "Pick a place and the golden footprints lead you there.", phone: "Pick a place and the golden footprints lead you there.", target: GO },
  { id: "passport", icon: "📖", name: "Passport", desktop: `Your stamp book: ${N} places, ${N} stamps.`, phone: `Your stamp book: ${N} places, ${N} stamps.`, target: PASSPORT },
];

/** The row title for this device (key letters only on a keyboard device). */
export const featureName = (f: Feature, touch: boolean) => (touch ? f.phoneName ?? f.name : f.name);

export const replayOnboarding = () => window.dispatchEvent(new CustomEvent(REPLAY_EVENT));
