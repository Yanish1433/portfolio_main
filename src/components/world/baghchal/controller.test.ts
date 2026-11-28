import assert from "node:assert/strict";
import { test } from "node:test";
import { UNDO_LIMIT, canUndo, marksFor, parseSaved, serializeSaved, tap } from "./controller";
import { applyMove, fromString, newGame, pt } from "./rules";

test("goat human: any empty point places a goat; a taken point does nothing; the tigers' turn does nothing", () => {
  const s = newGame();
  assert.deepEqual(tap(s, "G", null, pt(2, 2)), { selected: null, move: { kind: "place", to: pt(2, 2) } });
  assert.deepEqual(tap(s, "G", null, pt(0, 0)), { selected: null });
  const t = applyMove(s, { kind: "place", to: pt(2, 2) });
  assert.deepEqual(tap(t, "G", null, pt(3, 3)), { selected: null }, "not the goats' turn");
  assert.equal(marksFor(s, "G", null).length, 21);
  assert.equal(marksFor(t, "G", null).length, 0);
});

test("tiger human: tap a tiger to select it, then a glowing dot to move; jumps are marked as captures", () => {
  let s = newGame();
  s = applyMove(s, { kind: "place", to: pt(0, 1) });
  const a = tap(s, "T", null, pt(0, 0));
  assert.equal(a.selected, pt(0, 0));
  const marks = marksFor(s, "T", pt(0, 0));
  assert.deepEqual(marks.map((m) => [m.point, m.kind]).sort(), [[pt(0, 2), "jump"], [pt(1, 0), "step"], [pt(1, 1), "step"]].sort());
  const b = tap(s, "T", pt(0, 0), pt(0, 2));
  assert.deepEqual(b.move, { kind: "jump", from: pt(0, 0), over: pt(0, 1), to: pt(0, 2) });
  const c = tap(s, "T", pt(0, 0), pt(4, 4)); // another tiger: just reselects
  assert.equal(c.selected, pt(4, 4));
  const d = tap(s, "T", pt(0, 0), pt(2, 2)); // not a target
  assert.deepEqual(d, { selected: null });
  assert.equal(tap(s, "T", pt(0, 0), pt(0, 0)).selected, null, "tapping the selected piece again drops the selection");
});

test("goat human after placement: select a goat, then a free neighbour", () => {
  const s = fromString(`T...T\n.....\n..G..\n.....\nT...T`, "G", 0);
  assert.equal(tap(s, "G", null, pt(2, 2)).selected, pt(2, 2));
  assert.equal(marksFor(s, "G", pt(2, 2)).length, 8);
  const m = tap(s, "G", pt(2, 2), pt(2, 3));
  assert.deepEqual(m.move, { kind: "step", from: pt(2, 2), to: pt(2, 3) });
  assert.equal(tap(s, "G", pt(2, 2), pt(4, 4)).move, undefined);
});

test("a boxed-in piece is selected but marked stuck", () => {
  const s = fromString(`TGG..\nGG...\nG.G..\n.....\n....T`, "T", 0);
  const r = tap(s, "T", null, pt(0, 0));
  assert.equal(r.stuck, true);
  assert.deepEqual(marksFor(s, "T", pt(0, 0)), []);
});

test("undo is Easy only and needs a history and an idle board", () => {
  const h = [newGame()];
  assert.equal(UNDO_LIMIT, 3);
  assert.equal(canUndo(3, h, false), true);
  assert.equal(canUndo(1, h, false), true);
  assert.equal(canUndo(0, h, false), false);
  assert.equal(canUndo(3, [], false), false);
  assert.equal(canUndo(3, h, true), false);
});

test("saved game: round trip, and corrupt or inconsistent data starts fresh", () => {
  let s = newGame();
  s = applyMove(s, { kind: "place", to: pt(0, 1) });
  s = applyMove(s, { kind: "jump", from: pt(0, 0), over: pt(0, 1), to: pt(0, 2) });
  const back = parseSaved(serializeSaved({ state: s, side: "T", level: "medium" }));
  assert.ok(back);
  assert.deepEqual(back.state.board, s.board);
  assert.equal(back.state.eaten, 1);
  assert.equal(back.state.inHand, 19);
  assert.equal(back.side, "T");
  assert.equal(back.level, "medium");
  for (const bad of [null, "", "{nope", "[]", '{"v":2}', '{"v":1,"side":"X"}', JSON.stringify({ v: 1, side: "T", level: "easy", board: "1111", inHand: 20, eaten: 0, turn: "G", ply: 0, quiet: 0 })]) assert.equal(parseSaved(bad), null);
  const wrongCount = JSON.parse(serializeSaved({ state: s, side: "T", level: "medium" }));
  wrongCount.inHand = 3; // goats no longer add up to 20
  assert.equal(parseSaved(JSON.stringify(wrongCount)), null);
});
