import assert from "node:assert/strict";
import { test } from "node:test";
import { EASY_GOAT_BLUNDER, chooseMove, chooseMoveSliced, evaluate, hintMove, type Level } from "./ai";
import { applyMove, fromString, isLegal, legalMoves, newGame, pt, tigerMoves, type Move, type State } from "./rules";

/** A small seeded generator so every run plays the same. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const FIXED = { maxDepth: 4, budgetMs: Infinity };

const FREE_GOAT = fromString(
  `T...T
   .....
   ..TG.
   .....
   T...T`,
  "T",
  15,
);

test("evaluate: more goats eaten and a freer tiger score higher for the tigers", () => {
  const base = evaluate(newGame());
  assert.ok(evaluate({ ...newGame(), eaten: 2 }) > base);
  const boxed = fromString(`TGG..
GG...
G.G..
.....
....T`, "T", 5);
  const free = fromString(`T....\n.....\n.....\n.....\n....T`, "T", 5);
  assert.ok(evaluate(free) > evaluate(boxed));
});

test("Hard tiger never misses a free capture", () => {
  const m = chooseMove(FREE_GOAT, "hard", FIXED);
  assert.ok(m && m.kind === "jump", JSON.stringify(m));
  // the same with other free goats around the board, tigers on different points
  const spots = [
    `T...T\n.....\n.G...\n.....\nT...T`, // (0,0) over (1,1)? (2,2) is empty
    `T...T\n.....\n.....\n...G.\nT...T`,
    `T...T\n..G..\n..T..\n.....\nT...T`,
  ].map((a) => fromString(a, "T", 12));
  for (const s of spots) {
    if (!tigerMoves(s.board).some((x) => x.kind === "jump")) continue;
    const mv = chooseMove(s, "hard", FIXED);
    assert.equal(mv?.kind, "jump");
  }
  // mid-game positions reached by playing: whenever a capture is available the Hard tiger takes one
  let s = newGame();
  const rng = seeded(7);
  let checked = 0;
  for (let i = 0; i < 40 && !s.outcome; i++) {
    const mv = s.turn === "G" ? chooseMove(s, "easy", { rng, maxDepth: 1 }) : chooseMove(s, "hard", { maxDepth: 3, budgetMs: Infinity });
    if (s.turn === "T" && tigerMoves(s.board).some((x) => x.kind === "jump")) {
      checked++;
      assert.equal(mv?.kind, "jump", `ply ${i}`);
    }
    s = applyMove(s, mv!);
  }
  assert.ok(checked > 0, "the scripted game offered at least one capture to check");
});

test("Easy tiger always takes a free goat", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const m = chooseMove(FREE_GOAT, "easy", { rng: seeded(seed) });
    assert.equal(m?.kind, "jump", `seed ${seed}`);
  }
});

test("Easy goat blunders sometimes (random move), and plays the search move otherwise", () => {
  const s = fromString(`T...T\n.....\n..TG.\n.....\nT...T`, "G", 10);
  assert.ok(EASY_GOAT_BLUNDER > 0 && EASY_GOAT_BLUNDER < 0.5);
  const blunder = chooseMove(s, "easy", { rng: () => 0 }); // 0 < the blunder chance: moves[0]
  assert.ok(blunder && isLegal(s, blunder));
  const careful = chooseMove(s, "easy", { rng: () => 0.99 });
  assert.ok(careful && isLegal(s, careful));
  const after = applyMove(s, careful!);
  assert.ok(!tigerMoves(after.board).some((x) => x.kind === "jump"), "depth 1 still sees the capture");
});

test("Hard goat never leaves a free capture when an alternative exists", () => {
  const placing = fromString(`T...T\n.....\n..TG.\n.....\nT...T`, "G", 10);
  const stepping = fromString(`T...T\n.....\n..TG.\n.G...\nT...T`, "G", 0);
  for (const s of [placing, stepping]) {
    assert.ok(tigerMoves(s.board).some((m) => m.kind === "jump"), "the goat on (2,3) is under attack");
    assert.ok(legalMoves(s).some((m) => !tigerMoves(applyMove(s, m, false).board).some((x) => x.kind === "jump")), "an answer exists");
    const m = chooseMove(s, "hard", FIXED)!;
    const after = applyMove(s, m);
    assert.ok(!tigerMoves(after.board).some((x) => x.kind === "jump"), `${JSON.stringify(m)} leaves a capture`);
  }
});

test("Hard goat: across a played game it never hangs a goat it could have saved", () => {
  let s = newGame();
  const rng = seeded(11);
  let goatTurns = 0;
  for (let i = 0; i < 24 && !s.outcome; i++) {
    let m: Move | null;
    if (s.turn === "G") {
      m = chooseMove(s, "hard", { maxDepth: 3, budgetMs: Infinity });
      const safe = legalMoves(s).filter((x) => !tigerMoves(applyMove(s, x, false).board).some((j) => j.kind === "jump"));
      if (safe.length) {
        goatTurns++;
        assert.ok(!tigerMoves(applyMove(s, m!, false).board).some((j) => j.kind === "jump"), `ply ${i}`);
      }
    } else m = chooseMove(s, "easy", { rng, maxDepth: 1 });
    s = applyMove(s, m!);
  }
  assert.ok(goatTurns > 5);
});

test("Medium and Hard are deterministic for a fixed depth, and the sliced fallback plays the same move", () => {
  const spots: State[] = [FREE_GOAT, fromString(`T...T\n.....\n..TG.\n.....\nT...T`, "G", 10), newGame(), applyMove(newGame(), { kind: "place", to: pt(2, 2) })];
  for (const s of spots)
    for (const level of ["medium", "hard"] as Level[]) {
      const opts = { maxDepth: 3, budgetMs: Infinity, rng: () => 0.5 };
      const sync = chooseMove(s, level, opts);
      const gen = chooseMoveSliced(s, level, opts);
      let r = gen.next();
      let slices = 0;
      while (!r.done) {
        slices++;
        r = gen.next();
      }
      assert.deepEqual(r.value, sync, `${level}`);
      assert.ok(slices >= 0);
    }
});

test("the sliced search yields often (so a caller can cap each slice)", () => {
  const s = applyMove(newGame(), { kind: "place", to: pt(2, 2) });
  const gen = chooseMoveSliced(s, "hard", { maxDepth: 4, budgetMs: Infinity });
  let yields = 0;
  for (let r = gen.next(); !r.done; r = gen.next()) yields++;
  assert.ok(yields > 10, `yields ${yields}`);
});

test("Hard stays inside its time budget and returns a legal move", () => {
  let s = newGame();
  for (let i = 0; i < 6; i++) {
    const m = chooseMove(s, "easy", { rng: seeded(i + 3) })!;
    s = applyMove(s, m);
  }
  const t0 = performance.now();
  const m = chooseMove(s, "hard", { budgetMs: 250 });
  const dt = performance.now() - t0;
  assert.ok(m && isLegal(s, m));
  assert.ok(dt < 250 + 400, `took ${dt.toFixed(0)} ms`); // a node batch may overrun the budget a little
});

test("hint is a legal move for the side to move", () => {
  const s = applyMove(newGame(), { kind: "place", to: pt(1, 1) });
  const h = hintMove(s);
  assert.ok(h && isLegal(s, h));
});

test("a Medium vs Medium game always ends (win, loss or draw)", () => {
  let s = newGame();
  const rng = seeded(5);
  let plies = 0;
  while (!s.outcome && plies < 600) {
    s = applyMove(s, chooseMove(s, "medium", { rng, maxDepth: 2 })!);
    plies++;
  }
  assert.ok(s.outcome, `no result after ${plies} plies`);
});

test("no move is returned when the game is over", () => {
  const over = fromString(`T....\n.....\n.....\n.....\n....T`, "T", 0, 5);
  const done = { ...over, outcome: "T" as const };
  assert.equal(chooseMove(done, "hard"), null);
});
