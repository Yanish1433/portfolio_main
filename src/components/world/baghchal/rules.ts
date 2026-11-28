// Bagh-Chal (Tigers and Goats) rules. Pure: no React, no three. Point index = row * 5 + col (row 0 = north edge).
//
// 4 tigers start on the corners, the goats (20) are placed one per turn first, the goat side moves first. Tigers may step or
// capture while the goats are still being placed. Diagonal lines exist only through the "even" points (row + col even).

export const N = 5;
export const POINTS = N * N;
export const GOATS_TOTAL = 20;
export const TIGERS = 4;
export const WIN_EATEN = 5;
/** Draw after this many plies with no capture (counted after the placement phase only). */
export const QUIET_LIMIT = 100;
/** Draw on the 3rd occurrence of the same position. */
export const REPEAT_LIMIT = 3;

export const EMPTY = 0;
export const TIGER = 1;
export const GOAT = 2;
export type Cell = 0 | 1 | 2;
export type Side = "T" | "G";
export const other = (s: Side): Side => (s === "T" ? "G" : "T");

export const rowOf = (p: number) => Math.floor(p / N);
export const colOf = (p: number) => p % N;
export const pt = (r: number, c: number) => r * N + c;
export const CORNERS = [pt(0, 0), pt(0, 4), pt(4, 0), pt(4, 4)];

const DIRS: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N;
const isDiag = (dr: number, dc: number) => dr !== 0 && dc !== 0;

/** NEIGHBOURS[p] = the points one line-step away. */
export const NEIGHBOURS: number[][] = Array.from({ length: POINTS }, (_, p) => {
  const r = rowOf(p);
  const c = colOf(p);
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    if (isDiag(dr, dc) && (r + c) % 2 !== 0) continue; // odd points have no diagonal lines
    if (inside(r + dr, c + dc)) out.push(pt(r + dr, c + dc));
  }
  return out;
});

/** Every drawn line segment once (a < b). */
export const EDGES: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let p = 0; p < POINTS; p++) for (const q of NEIGHBOURS[p]) if (p < q) out.push([p, q]);
  return out;
})();

export const hasEdge = (a: number, b: number) => NEIGHBOURS[a].includes(b);

/** JUMPS[p] = the (over, to) pairs a tiger on p can capture along a line (the line must run unbroken p -> over -> to). */
export const JUMPS: { over: number; to: number }[][] = Array.from({ length: POINTS }, (_, p) => {
  const r = rowOf(p);
  const c = colOf(p);
  const out: { over: number; to: number }[] = [];
  for (const [dr, dc] of DIRS) {
    if (isDiag(dr, dc) && (r + c) % 2 !== 0) continue;
    if (!inside(r + 2 * dr, c + 2 * dc)) continue;
    const over = pt(r + dr, c + dc);
    const to = pt(r + 2 * dr, c + 2 * dc);
    if (hasEdge(p, over) && hasEdge(over, to)) out.push({ over, to });
  }
  return out;
});

export type Move =
  | { kind: "place"; to: number }
  | { kind: "step"; from: number; to: number }
  | { kind: "jump"; from: number; to: number; over: number };

export type Outcome = "T" | "G" | "draw" | null;

export interface State {
  board: Cell[];
  /** Goats still to place. */
  inHand: number;
  eaten: number;
  turn: Side;
  /** Plies played, for display. */
  ply: number;
  /** Plies since the last capture, counted after the placement phase. */
  quiet: number;
  /** Position -> times seen (only kept up to date by applyMove(.., track = true)). */
  seen: Record<string, number>;
  outcome: Outcome;
}

export const posKey = (s: Pick<State, "board" | "turn" | "inHand">) => `${s.board.join("")}${s.turn}${s.inHand}`;

export function newGame(): State {
  const board: Cell[] = new Array(POINTS).fill(EMPTY);
  for (const c of CORNERS) board[c] = TIGER;
  const s: State = { board, inHand: GOATS_TOTAL, eaten: 0, turn: "G", ply: 0, quiet: 0, seen: {}, outcome: null };
  s.seen[posKey(s)] = 1;
  return s;
}

/** A position from a picture, for tests and the AI: "T" tiger, "G" goat, "." empty, 25 chars (spaces and newlines ignored). */
export function fromString(art: string, turn: Side, inHand = 0, eaten = 0): State {
  const chars = art.replace(/\s+/g, "");
  if (chars.length !== POINTS) throw new Error(`board needs ${POINTS} points, got ${chars.length}`);
  const board = [...chars].map((ch) => (ch === "T" ? TIGER : ch === "G" ? GOAT : EMPTY)) as Cell[];
  const s: State = { board, inHand, eaten, turn, ply: 0, quiet: 0, seen: {}, outcome: null };
  s.seen[posKey(s)] = 1;
  return s;
}

export function tigerMoves(board: readonly Cell[]): Move[] {
  const out: Move[] = [];
  for (let p = 0; p < POINTS; p++) {
    if (board[p] !== TIGER) continue;
    for (const q of NEIGHBOURS[p]) if (board[q] === EMPTY) out.push({ kind: "step", from: p, to: q });
    for (const j of JUMPS[p]) if (board[j.over] === GOAT && board[j.to] === EMPTY) out.push({ kind: "jump", from: p, to: j.to, over: j.over });
  }
  return out;
}

export function goatMoves(board: readonly Cell[], inHand: number): Move[] {
  const out: Move[] = [];
  if (inHand > 0) {
    for (let p = 0; p < POINTS; p++) if (board[p] === EMPTY) out.push({ kind: "place", to: p });
    return out;
  }
  for (let p = 0; p < POINTS; p++) {
    if (board[p] !== GOAT) continue;
    for (const q of NEIGHBOURS[p]) if (board[q] === EMPTY) out.push({ kind: "step", from: p, to: q });
  }
  return out;
}

/** Moves of the side to move (none once the game is over). */
export function legalMoves(s: State): Move[] {
  if (s.outcome) return [];
  return s.turn === "T" ? tigerMoves(s.board) : goatMoves(s.board, s.inHand);
}

/** Tigers that have no step and no jump. */
export function trappedTigers(board: readonly Cell[]): number {
  let n = 0;
  for (let p = 0; p < POINTS; p++) {
    if (board[p] !== TIGER) continue;
    let free = false;
    for (const q of NEIGHBOURS[p]) if (board[q] === EMPTY) free = true;
    for (const j of JUMPS[p]) if (board[j.over] === GOAT && board[j.to] === EMPTY) free = true;
    if (!free) n++;
  }
  return n;
}

export const sameMove = (a: Move, b: Move) =>
  a.kind === b.kind && a.to === b.to && ("from" in a ? "from" in b && a.from === b.from : !("from" in b));

export const isLegal = (s: State, m: Move) => legalMoves(s).some((x) => sameMove(x, m));

/**
 * Play a move (no legality check: use isLegal). `track` keeps the repetition table up to date (the game does; the AI search
 * passes false and only gets the quiet counter and the win checks).
 */
export function applyMove(s: State, m: Move, track = true): State {
  const board = s.board.slice();
  let inHand = s.inHand;
  let eaten = s.eaten;
  let capture = false;
  if (m.kind === "place") {
    board[m.to] = GOAT;
    inHand--;
  } else {
    board[m.to] = board[m.from];
    board[m.from] = EMPTY;
    if (m.kind === "jump") {
      board[m.over] = EMPTY;
      eaten++;
      capture = true;
    }
  }
  // plies made while goats are still in hand (the placement phase) never count towards the quiet limit
  const quiet = capture ? 0 : s.inHand === 0 ? s.quiet + 1 : s.quiet;
  return finish(s, board, inHand, eaten, quiet, track);
}

function finish(prev: State, board: Cell[], inHand: number, eaten: number, quiet: number, track: boolean): State {
  const turn = other(prev.turn);
  const next: State = { board, inHand, eaten, turn, ply: prev.ply + 1, quiet, seen: prev.seen, outcome: null };
  if (eaten >= WIN_EATEN) next.outcome = "T";
  else if (turn === "T" && tigerMoves(board).length === 0) next.outcome = "G";
  else if (turn === "G" && goatMoves(board, inHand).length === 0) next.outcome = "T"; // goats can't move: the tigers win
  if (track) {
    const key = posKey(next);
    const seen = { ...prev.seen };
    seen[key] = (seen[key] ?? 0) + 1;
    next.seen = seen;
    if (!next.outcome && seen[key] >= REPEAT_LIMIT) next.outcome = "draw";
  }
  if (!next.outcome && quiet >= QUIET_LIMIT) next.outcome = "draw";
  return next;
}
