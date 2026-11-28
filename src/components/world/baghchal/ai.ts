// Bagh-Chal AI for both sides. Pure (no React / three / DOM), so the tests import it directly; ai.worker.ts is a 10-line wrapper.
// Negamax with alpha-beta, move ordering (captures and blocks first) and, on Hard, iterative deepening under a time budget.
// `chooseMoveSliced` is the same search as a generator, for the main-thread fallback when a Worker is not available
// (the caller runs it in <= 8 ms slices so a frame never stalls).
import { JUMPS, GOAT, TIGER, NEIGHBOURS, POINTS, applyMove, legalMoves, rowOf, colOf, type Move, type State } from "./rules";

export type Level = "easy" | "medium" | "hard";
export type Rng = () => number;

export interface ChooseOpts {
  rng?: Rng;
  /** Overrides the level's search depth (tests use a fixed depth so results are repeatable). */
  maxDepth?: number;
  /** Hard only: stop deepening after this many ms (default 600). Infinity = always reach maxDepth. */
  budgetMs?: number;
  now?: () => number;
}

export const LEVEL_DEPTH: Record<Level, number> = { easy: 1, medium: 3, hard: 6 };
export const HARD_BUDGET_MS = 600;
/** Easy goats play a random move this often. */
export const EASY_GOAT_BLUNDER = 0.3;

const WIN = 100000;

/** Static score, positive = good for the tigers. Goats eaten, trapped tigers, tiger mobility, goats that can be jumped. */
export function evaluate(s: State): number {
  const b = s.board;
  let steps = 0;
  let jumps = 0;
  let trapped = 0;
  const hanging = new Set<number>();
  for (let p = 0; p < POINTS; p++) {
    if (b[p] !== TIGER) continue;
    let free = 0;
    for (const q of NEIGHBOURS[p]) if (b[q] === 0) free++;
    let jmp = 0;
    for (const j of JUMPS[p]) {
      if (b[j.over] === GOAT && b[j.to] === 0) {
        jmp++;
        hanging.add(j.over);
      }
    }
    steps += free;
    jumps += jmp;
    if (free + jmp === 0) trapped++;
  }
  return s.eaten * 150 + steps * 3 + jumps * 12 + hanging.size * 20 - trapped * 45 - s.inHand * 0.5;
}

const terminal = (s: State, depthLeft: number): number => {
  if (s.outcome === "draw") return 0;
  const tigerWon = s.outcome === "T";
  const v = WIN + depthLeft; // a nearer win scores higher
  return (tigerWon ? s.turn === "T" : s.turn === "G") ? v : -v;
};

const sideSign = (s: State) => (s.turn === "T" ? 1 : -1);

/** Captures first, then goat moves that fill a landing point a tiger could jump to, then edge points for goats. */
export function orderMoves(s: State, moves: Move[]): Move[] {
  const b = s.board;
  let landing: Set<number> | null = null;
  let hanging: Set<number> | null = null;
  if (s.turn === "G") {
    landing = new Set();
    hanging = new Set();
    for (let p = 0; p < POINTS; p++) {
      if (b[p] !== TIGER) continue;
      for (const j of JUMPS[p])
        if (b[j.over] === GOAT && b[j.to] === 0) {
          landing.add(j.to);
          hanging.add(j.over);
        }
    }
  }
  const score = (m: Move) => {
    if (m.kind === "jump") return 100;
    if (!landing || !hanging) return 0;
    let v = 0;
    if (landing.has(m.to)) v += 50; // fills the point a tiger would land on
    if (m.kind === "step" && hanging.has(m.from)) v += 40; // moves the threatened goat away
    const r = rowOf(m.to);
    const c = colOf(m.to);
    if (r === 0 || r === 4 || c === 0 || c === 4) v += 2;
    return v;
  };
  return moves
    .map((m) => ({ m, v: score(m) }))
    .sort((a, c) => c.v - a.v)
    .map((x) => x.m);
}

class TimeUp extends Error {}

function negamax(s: State, depth: number, alpha: number, beta: number, ctx: { nodes: number; stop: () => boolean }): number {
  if (s.outcome) return terminal(s, depth);
  if (depth === 0) return sideSign(s) * evaluate(s);
  if ((++ctx.nodes & 1023) === 0 && ctx.stop()) throw new TimeUp();
  const moves = orderMoves(s, legalMoves(s));
  let best = -Infinity;
  for (const m of moves) {
    const v = -negamax(applyMove(s, m, false), depth - 1, -beta, -alpha, ctx);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

type Scored = { m: Move; v: number };

/** Search every root move to `depth`; best first. `prev` (the previous iteration's best) is tried first. */
function searchRoot(s: State, depth: number, first: Move | null, ctx: { nodes: number; stop: () => boolean }, margin = 1): Scored[] {
  let moves = orderMoves(s, legalMoves(s));
  if (first) moves = [first, ...moves.filter((m) => m !== first)];
  const out: Scored[] = [];
  let alpha = -Infinity;
  for (const m of moves) {
    // full window for ties: noise needs the real value of near-best moves, so only prune clearly worse ones
    const v = -negamax(applyMove(s, m, false), depth - 1, -Infinity, -(alpha - margin), ctx);
    out.push({ m, v });
    if (v > alpha) alpha = v;
  }
  return out.sort((a, b) => b.v - a.v);
}

function pickWithNoise(scored: Scored[], rng: Rng, noise: number): Move {
  let best = scored[0];
  let bv = -Infinity;
  for (const x of scored) {
    const v = Math.max(-WIN, Math.min(WIN, x.v)) + rng() * noise;
    if (v > bv) {
      bv = v;
      best = x;
    }
  }
  return best.m;
}

const neverStop = () => false;

/** The move the computer plays for the side to move, or null when there is none. */
export function chooseMove(s: State, level: Level, opts: ChooseOpts = {}): Move | null {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? (() => performance.now());
  if (level === "easy") {
    if (s.turn === "T") {
      const jumps = moves.filter((m) => m.kind === "jump");
      if (jumps.length) return jumps[Math.floor(rng() * jumps.length)]; // the tiger always takes a free goat
    } else if (rng() < EASY_GOAT_BLUNDER) return moves[Math.floor(rng() * moves.length)];
    const ctx = { nodes: 0, stop: neverStop };
    return pickWithNoise(searchRoot(s, opts.maxDepth ?? LEVEL_DEPTH.easy, null, ctx), rng, 60);
  }
  if (level === "medium") {
    const ctx = { nodes: 0, stop: neverStop };
    return pickWithNoise(searchRoot(s, opts.maxDepth ?? LEVEL_DEPTH.medium, null, ctx, 8), rng, 4);
  }
  // hard: iterative deepening
  const maxDepth = opts.maxDepth ?? LEVEL_DEPTH.hard;
  const budget = opts.budgetMs ?? HARD_BUDGET_MS;
  const t0 = now();
  const ctx = { nodes: 0, stop: () => now() - t0 > budget };
  let best: Move = moves[0];
  for (let d = 1; d <= maxDepth; d++) {
    try {
      const scored = searchRoot(s, d, best, ctx);
      best = scored[0].m;
      if (Math.abs(scored[0].v) >= WIN) break; // a forced result: deeper only repeats it
    } catch (e) {
      if (e instanceof TimeUp) break;
      throw e;
    }
    if (now() - t0 > budget) break;
  }
  return best;
}

/** The move for a hint: the medium search, no randomness. */
export const hintMove = (s: State): Move | null => chooseMove(s, "medium", { rng: () => 0 });

// ---- the same search as a generator (main-thread fallback, sliced) ------------------------------------------------------

type GenCtx = { nodes: number; deadline: number; now: () => number };

function* negamaxGen(s: State, depth: number, alpha: number, beta: number, ctx: GenCtx): Generator<void, number, void> {
  if (s.outcome) return terminal(s, depth);
  if (depth === 0) return sideSign(s) * evaluate(s);
  if ((++ctx.nodes & 63) === 0) {
    yield;
    if (ctx.now() > ctx.deadline) throw new TimeUp();
  }
  const moves = orderMoves(s, legalMoves(s));
  let best = -Infinity;
  for (const m of moves) {
    const v = -(yield* negamaxGen(applyMove(s, m, false), depth - 1, -beta, -alpha, ctx));
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function* searchRootGen(s: State, depth: number, first: Move | null, ctx: GenCtx, margin = 1): Generator<void, Scored[], void> {
  let moves = orderMoves(s, legalMoves(s));
  if (first) moves = [first, ...moves.filter((m) => m !== first)];
  const out: Scored[] = [];
  let alpha = -Infinity;
  for (const m of moves) {
    const v = -(yield* negamaxGen(applyMove(s, m, false), depth - 1, -Infinity, -(alpha - margin), ctx));
    out.push({ m, v });
    if (v > alpha) alpha = v;
  }
  return out.sort((a, b) => b.v - a.v);
}

/**
 * Same decisions as chooseMove, as a generator: `yield` every ~64 nodes, so the caller can run it in short slices
 * (`for (;;) { const r = gen.next(); if (r.done) return r.value; if (elapsed > 8 ms) await nextFrame(); }`).
 */
export function* chooseMoveSliced(s: State, level: Level, opts: ChooseOpts = {}): Generator<void, Move | null, void> {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  const rng = opts.rng ?? Math.random;
  const now = opts.now ?? (() => performance.now());
  if (level === "easy") {
    if (s.turn === "T") {
      const jumps = moves.filter((m) => m.kind === "jump");
      if (jumps.length) return jumps[Math.floor(rng() * jumps.length)];
    } else if (rng() < EASY_GOAT_BLUNDER) return moves[Math.floor(rng() * moves.length)];
    const sc = yield* searchRootGen(s, opts.maxDepth ?? LEVEL_DEPTH.easy, null, { nodes: 0, deadline: Infinity, now });
    return pickWithNoise(sc, rng, 60);
  }
  if (level === "medium") {
    const sc = yield* searchRootGen(s, opts.maxDepth ?? LEVEL_DEPTH.medium, null, { nodes: 0, deadline: Infinity, now }, 8);
    return pickWithNoise(sc, rng, 4);
  }
  const maxDepth = opts.maxDepth ?? LEVEL_DEPTH.hard;
  const budget = opts.budgetMs ?? HARD_BUDGET_MS;
  const ctx: GenCtx = { nodes: 0, deadline: now() + budget, now };
  let best: Move = moves[0];
  for (let d = 1; d <= maxDepth; d++) {
    try {
      const scored = yield* searchRootGen(s, d, best, ctx);
      best = scored[0].m;
      if (Math.abs(scored[0].v) >= WIN) break;
    } catch (e) {
      if (e instanceof TimeUp) break;
      throw e;
    }
    if (now() > ctx.deadline) break;
  }
  return best;
}
