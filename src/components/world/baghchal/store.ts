"use client";
// Bagh-Chal UI + session state. The HUD reads it; the 3D layer writes `busy` and `near` on changes only, never per frame.
// The game itself (a State from rules.ts) lives here so it survives closing the panel, and is mirrored to sessionStorage.
import { create } from "zustand";
import type { Level } from "./ai";
import { SAVE_KEY, UNDO_LIMIT, canUndo, parseSaved, serializeSaved } from "./controller";
import { applyMove, newGame, other, type Move, type Outcome, type Side, type State } from "./rules";
import type { BonusId } from "../passport/bonus";

export type Phase = "off" | "setup" | "playing";
export type MoveEvent = { seq: number; move: Move; by: "human" | "ai"; before: State };
export type Result = { outcome: Exclude<Outcome, null>; won: boolean; fresh: BonusId[] };

type BaghUi = {
  phase: Phase;
  side: Side;
  level: Level;
  game: State;
  history: State[];
  /** Undos left this game (captain: 3 per game). */
  undosLeft: number;
  selected: number | null;
  lastMove: Move | null;
  event: MoveEvent | null;
  /** Bumped when the pieces must jump straight to `game` (new game, undo, resume), with no animation. */
  resetSeq: number;
  /** A move is animating or the computer is thinking: taps are ignored. */
  busy: boolean;
  thinking: boolean;
  rulesOpen: boolean;
  hint: Move | null;
  result: Result | null;
  /** Standing close enough to the board (and allowed to play): shows the Play button. */
  near: boolean;
  note: string | null;
  set: (p: Partial<Omit<BaghUi, "set">>) => void;
};

export const useBagh = create<BaghUi>((set) => ({
  phase: "off",
  side: "T",
  level: "easy",
  game: newGame(),
  history: [],
  undosLeft: UNDO_LIMIT,
  selected: null,
  lastMove: null,
  event: null,
  resetSeq: 0,
  busy: false,
  thinking: false,
  rulesOpen: false,
  hint: null,
  result: null,
  near: false,
  note: null,
  set: (p) => set(p),
}));

const st = () => useBagh.getState();
const put = (p: Partial<Omit<BaghUi, "set">>) => st().set(p);

/** A game that can be resumed. */
export const inProgress = (s: Pick<BaghUi, "game">) => s.game.ply > 0 && !s.game.outcome;

function save() {
  try {
    const { game, side, level } = st();
    if (game.ply > 0 && !game.outcome) sessionStorage.setItem(SAVE_KEY, serializeSaved({ state: game, side, level }));
    else sessionStorage.removeItem(SAVE_KEY);
  } catch {
    /* private mode: the game lives in memory for this page */
  }
}

let hydrated = false;
/** Read the saved game back once per page load. */
export function hydrate() {
  if (hydrated) return;
  hydrated = true;
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(SAVE_KEY);
  } catch {
    /* blocked */
  }
  const saved = parseSaved(raw);
  if (saved) put({ game: saved.state, side: saved.side, level: saved.level, history: [], resetSeq: st().resetSeq + 1 });
}

export const bagh = {
  /** "Play" / "Resume": the setup card, or straight back to the saved game. */
  open() {
    if (inProgress(st())) put({ phase: "playing", selected: null, hint: null, result: null, note: null, resetSeq: st().resetSeq + 1 });
    else put({ phase: "setup", result: null });
  },
  start(side: Side, level: Level) {
    put({ phase: "playing", side, level, game: newGame(), history: [], undosLeft: UNDO_LIMIT, selected: null, lastMove: null, event: null, hint: null, result: null, note: null, busy: false, thinking: false, resetSeq: st().resetSeq + 1 });
    save();
  },
  /** Back to the setup card (new game) from a result or a game. */
  setup() {
    put({ phase: "setup", result: null, hint: null, selected: null, thinking: false, busy: false });
  },
  /** Close: the game waits for the visitor (walking away pauses it the same way). */
  exit() {
    put({ phase: "off", selected: null, hint: null, rulesOpen: false, thinking: false, busy: false });
    save();
  },
  /** Play a move for either side; the 3D layer sees `event`. */
  commit(move: Move, by: "human" | "ai") {
    const s = st();
    const before = s.game;
    const game = applyMove(before, move);
    put({
      game,
      history: by === "human" ? [...s.history, before] : s.history,
      selected: null,
      lastMove: move,
      hint: null,
      note: null,
      event: { seq: (s.event?.seq ?? 0) + 1, move, by, before },
    });
    save();
  },
  undo() {
    const s = st();
    if (!canUndo(s.undosLeft, s.history, s.busy)) return;
    const prev = s.history[s.history.length - 1];
    put({ game: prev, history: s.history.slice(0, -1), undosLeft: s.undosLeft - 1, selected: null, lastMove: null, hint: null, result: null, resetSeq: s.resetSeq + 1, thinking: false });
    save();
  },
  toggleRules() {
    put({ rulesOpen: !st().rulesOpen });
  },
  select(p: number | null, note: string | null = null) {
    put({ selected: p, note });
  },
};

export const humanSide = (s: Pick<BaghUi, "side">) => s.side;
export const computerOf = (s: Pick<BaghUi, "side">) => other(s.side);
