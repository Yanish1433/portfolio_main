// What a tap on the board means, and the saved game format (pure; the store and the 3D layer call these).
import type { Level } from "./ai";
import { EMPTY, GOAT, GOATS_TOTAL, POINTS, TIGER, legalMoves, newGame, posKey, other, type Cell, type Move, type Side, type State } from "./rules";

/** The moves of the side to move that start on `from` (step / jump), for the glowing targets. */
export const movesFrom = (s: State, from: number): Move[] => legalMoves(s).filter((m) => m.kind !== "place" && m.from === from);

export type Mark = { point: number; kind: "place" | "step" | "jump" };

/** The glowing dots: every empty point while the human places goats, else the targets of the selected piece. */
export function marksFor(s: State, human: Side, selected: number | null): Mark[] {
  if (s.outcome || s.turn !== human) return [];
  if (human === "G" && s.inHand > 0) return legalMoves(s).map((m) => ({ point: m.to, kind: "place" as const }));
  if (selected === null) return [];
  return movesFrom(s, selected).map((m) => ({ point: m.to, kind: m.kind === "jump" ? ("jump" as const) : ("step" as const) }));
}

/** The human's own piece on a point (a tiger for Bagh, a goat for Goats). */
const own = (s: State, human: Side, p: number) => s.board[p] === (human === "T" ? TIGER : GOAT);

export interface Tap {
  selected: number | null;
  move?: Move;
  /** A tap on a piece that can not move (the HUD may nudge). */
  stuck?: boolean;
}

/** One tap on point `p`. Not the human's turn, or the game is over: nothing. */
export function tap(s: State, human: Side, selected: number | null, p: number): Tap {
  if (s.outcome || s.turn !== human) return { selected: null };
  if (human === "G" && s.inHand > 0) {
    if (s.board[p] !== EMPTY) return { selected: null };
    return { selected: null, move: { kind: "place", to: p } };
  }
  if (selected !== null) {
    const m = movesFrom(s, selected).find((x) => x.to === p);
    if (m) return { selected: null, move: m };
  }
  if (own(s, human, p)) {
    if (selected === p) return { selected: null };
    const any = movesFrom(s, p).length > 0;
    return { selected: p, stuck: !any };
  }
  return { selected: null };
}

// ---- undo (max 3 per game, any level) ---------------------------------------------------------------------------------------------------

export const UNDO_LIMIT = 3;
export const canUndo = (undosLeft: number, history: readonly State[], busy: boolean) => undosLeft > 0 && history.length > 0 && !busy;

// ---- saved game (sessionStorage, versioned; corrupt data starts fresh) -----------------------------------------------------

export const SAVE_KEY = "baghchal:v1";
export interface Saved {
  state: State;
  side: Side;
  level: Level;
}

export const serializeSaved = (x: Saved): string =>
  JSON.stringify({ v: 1, side: x.side, level: x.level, board: x.state.board.join(""), inHand: x.state.inHand, eaten: x.state.eaten, turn: x.state.turn, ply: x.state.ply, quiet: x.state.quiet, seen: x.state.seen });

export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (!d || d.v !== 1) return null;
    const side = d.side === "T" || d.side === "G" ? d.side : null;
    const level = d.level === "easy" || d.level === "medium" || d.level === "hard" ? d.level : null;
    const turn = d.turn === "T" || d.turn === "G" ? d.turn : null;
    if (!side || !level || !turn || typeof d.board !== "string" || d.board.length !== POINTS || !/^[012]+$/.test(d.board)) return null;
    const board = [...d.board].map((c) => Number(c)) as Cell[];
    const inHand = Number(d.inHand);
    const eaten = Number(d.eaten);
    const ply = Number(d.ply);
    const quiet = Number(d.quiet);
    if (![inHand, eaten, ply, quiet].every((n) => Number.isInteger(n) && n >= 0)) return null;
    const tigers = board.filter((c) => c === TIGER).length;
    const goats = board.filter((c) => c === GOAT).length;
    // the pieces must add up: 4 tigers, and goats on the board + in hand + eaten = 20
    if (tigers !== 4 || inHand > GOATS_TOTAL || eaten >= 5 || goats + inHand + eaten !== GOATS_TOTAL) return null;
    const seen: Record<string, number> = {};
    if (d.seen && typeof d.seen === "object" && !Array.isArray(d.seen)) for (const [k, v] of Object.entries(d.seen as Record<string, unknown>)) if (typeof v === "number" && v >= 1 && v < 3) seen[k] = v;
    const state: State = { board, inHand, eaten, turn, ply, quiet, seen, outcome: null };
    seen[posKey(state)] = Math.max(seen[posKey(state)] ?? 0, 1);
    return { state, side, level };
  } catch {
    return null;
  }
}

/** Which side the computer plays. */
export const computerSide = (human: Side): Side => other(human);

export const freshGame = (): State => newGame();
