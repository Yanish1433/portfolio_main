import assert from "node:assert/strict";
import { test } from "node:test";
import { CORNERS, EDGES, GOAT, JUMPS, NEIGHBOURS, QUIET_LIMIT, TIGER, applyMove, colOf, fromString, isLegal, legalMoves, newGame, pt, rowOf, tigerMoves, trappedTigers, type Move } from "./rules";

test("board graph: 56 segments (40 orthogonal + 16 diagonal), diagonals only through even points", () => {
  assert.equal(EDGES.length, 56);
  const diag = EDGES.filter(([a, b]) => rowOf(a) !== rowOf(b) && colOf(a) !== colOf(b));
  assert.equal(diag.length, 16);
  for (const [a, b] of diag) {
    assert.equal((rowOf(a) + colOf(a)) % 2, 0, `diagonal from odd point ${a}`);
    assert.equal((rowOf(b) + colOf(b)) % 2, 0, `diagonal to odd point ${b}`);
  }
  assert.equal(NEIGHBOURS[pt(0, 0)].length, 3);
  assert.equal(NEIGHBOURS[pt(0, 1)].length, 3); // odd edge point: no diagonals
  assert.equal(NEIGHBOURS[pt(1, 2)].length, 4);
  assert.equal(NEIGHBOURS[pt(2, 2)].length, 8);
  assert.deepEqual([...NEIGHBOURS[pt(0, 1)]].sort(), [pt(0, 0), pt(0, 2), pt(1, 1)].sort());
  for (let p = 0; p < 25; p++) for (const q of NEIGHBOURS[p]) assert.ok(NEIGHBOURS[q].includes(p), "edges are symmetric");
});

test("jump table: along unbroken lines only, never off the board", () => {
  assert.equal(JUMPS[pt(0, 0)].length, 3);
  assert.deepEqual(JUMPS[pt(0, 0)].map((j) => j.to).sort((a, b) => a - b), [pt(0, 2), pt(2, 0), pt(2, 2)]);
  assert.deepEqual(JUMPS[pt(0, 1)].map((j) => j.to).sort((a, b) => a - b), [pt(0, 3), pt(2, 1)]);
  assert.ok(JUMPS[pt(1, 2)].every((j) => rowOf(j.to) === 1 || colOf(j.to) === 2), "no diagonal jump from an odd point");
  for (let p = 0; p < 25; p++)
    for (const j of JUMPS[p]) {
      assert.ok(j.to >= 0 && j.to < 25);
      assert.equal(rowOf(j.over) * 2, rowOf(p) + rowOf(j.to));
      assert.equal(colOf(j.over) * 2, colOf(p) + colOf(j.to));
    }
});

test("start: tigers on the corners, 20 goats in hand, the goats move first and can only place", () => {
  const s = newGame();
  assert.deepEqual(CORNERS.map((c) => s.board[c]), [TIGER, TIGER, TIGER, TIGER]);
  assert.equal(s.inHand, 20);
  assert.equal(s.turn, "G");
  const ms = legalMoves(s);
  assert.equal(ms.length, 21);
  assert.ok(ms.every((m) => m.kind === "place"));
});

test("placement phase: tigers may capture; a jump removes exactly one goat and moves the tiger", () => {
  let s = newGame();
  s = applyMove(s, { kind: "place", to: pt(0, 1) });
  assert.equal(s.turn, "T");
  assert.equal(s.inHand, 19);
  const jump: Move = { kind: "jump", from: pt(0, 0), over: pt(0, 1), to: pt(0, 2) };
  assert.ok(isLegal(s, jump));
  s = applyMove(s, jump);
  assert.equal(s.eaten, 1);
  assert.equal(s.board[pt(0, 1)], 0);
  assert.equal(s.board[pt(0, 0)], 0);
  assert.equal(s.board[pt(0, 2)], TIGER);
  assert.equal(s.inHand, 19, "the eaten goat is gone, not returned to the hand");
  assert.equal(s.turn, "G");
});

test("no jump over a tiger or an empty point, onto an occupied point, or off the board", () => {
  const overTiger = fromString(`TT...
                                .....
                                .....
                                .....
                                ....T`, "T", 5);
  assert.ok(!tigerMoves(overTiger.board).some((m) => m.kind === "jump"));
  const overGoat = fromString(`TG.G.
                               .....
                               .....
                               .....
                               ....T`, "T", 5);
  const jumps = tigerMoves(overGoat.board).filter((m) => m.kind === "jump");
  assert.equal(jumps.length, 1, "over (0,1) to (0,2) only; (0,3) is not adjacent");
  const landingTaken = fromString(`TGG..
                                   .....
                                   .....
                                   .....
                                   ....T`, "T", 5);
  assert.ok(!tigerMoves(landingTaken.board).some((m) => m.kind === "jump" && m.over === pt(0, 1)));
  const edgeTaken = fromString(`.....
                                .....
                                .....
                                ....G
                                ....T`, "T", 5);
  assert.ok(!tigerMoves(edgeTaken.board).some((m) => m.kind === "jump") === false, "(4,4) over (3,4) to the empty (2,4) is a jump");
  const offBoard = fromString(`G....
                               .T...
                               .....
                               .....
                               .....`, "T", 5);
  assert.ok(!tigerMoves(offBoard.board).some((m) => m.kind === "jump"), "a goat in the corner has no point beyond it");
  const farEdge = fromString(`.....
                              .....
                              .....
                              ...T.
                              ....G`, "T", 5);
  assert.ok(!tigerMoves(farEdge.board).some((m) => m.kind === "jump"), "(3,3) over (4,4) would leave the board");
});

test("trapped-tiger detection", () => {
  const boxed = fromString(`TGG..
                            GG...
                            G.G..
                            .....
                            ....T`, "T", 0);
  assert.equal(trappedTigers(boxed.board), 1, "every neighbour and every landing point is taken");
  const open = fromString(`TG...
                           GG...
                           .....
                           .....
                           ....T`, "T", 0);
  assert.equal(trappedTigers(open.board), 0, "jumps over the goats are possible");
});

test("goats win when no tiger can move (outcome G, checked when it is the tigers' turn)", () => {
  const t = fromString(`TGGGT
                        GGGGG
                        GGGGG
                        GGG.G
                        TGGGT`, "G", 0);
  assert.equal(trappedTigers(t.board), 3, "the hole at (3,3) frees the fourth tiger");
  const done = applyMove(t, { kind: "step", from: pt(3, 2), to: pt(3, 3) });
  assert.equal(done.turn, "T");
  assert.equal(done.outcome, "G");
  assert.deepEqual(legalMoves(done), []);
});

test("five goats eaten = tigers win; the capture ends the game", () => {
  let s = fromString(`T....
                      .G...
                      .....
                      .....
                      ....T`, "T", 10, 4);
  s = applyMove(s, { kind: "jump", from: pt(0, 0), over: pt(1, 1), to: pt(2, 2) });
  assert.equal(s.eaten, 5);
  assert.equal(s.outcome, "T");
  assert.deepEqual(legalMoves(s), []);
});

const SHUFFLE: Move[] = [
  { kind: "step", from: pt(0, 0), to: pt(0, 1) },
  { kind: "step", from: pt(3, 4), to: pt(2, 4) },
  { kind: "step", from: pt(0, 1), to: pt(0, 0) },
  { kind: "step", from: pt(2, 4), to: pt(3, 4) },
];
const SHUFFLE_START = `T....
                       .....
                       .....
                       ....G
                       ....T`;

test("the position-repetition draw: the 3rd occurrence of a position ends the game", () => {
  let s = fromString(SHUFFLE_START, "T", 0);
  let plies = 0;
  while (!s.outcome && plies < 40) s = applyMove(s, SHUFFLE[plies++ % 4]);
  assert.equal(s.outcome, "draw");
  assert.equal(plies, 8, "the start position is seen at ply 0, 4 and 8");
});

test("100 plies with no capture is a draw (repetition off); the placement phase does not count", () => {
  let s = fromString(SHUFFLE_START, "T", 0);
  for (let i = 0; i < QUIET_LIMIT - 1; i++) {
    s = applyMove(s, SHUFFLE[i % 4], false);
    assert.equal(s.outcome, null, `ply ${i + 1}`);
  }
  s = applyMove(s, SHUFFLE[(QUIET_LIMIT - 1) % 4], false);
  assert.equal(s.outcome, "draw");
  let p = newGame();
  p = applyMove(p, { kind: "place", to: pt(2, 2) });
  p = applyMove(p, { kind: "step", from: pt(0, 0), to: pt(0, 1) });
  assert.equal(p.quiet, 0, "plies while goats are still in hand are not counted");
});

test("goats can only step once placed, never jump", () => {
  const s = fromString(`T....
                        .....
                        ..GG.
                        .....
                        ....T`, "G", 0);
  const ms = legalMoves(s);
  assert.ok(ms.length > 0 && ms.every((m) => m.kind === "step"));
  assert.ok(ms.every((m) => s.board[(m as { from: number }).from] === GOAT));
});
