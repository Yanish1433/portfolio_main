import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BONUS_IDS, BONUS_KEY, bonusCount, parseBonus, recordWin, serializeBonus } from "./bonus";
import { PLACE_IDS, STORAGE_KEY, allCollected, parseStamps, serialize } from "./logic";

describe("bonus stamps (Bagh-Chal)", () => {
  it("live under their own key and never join the 8 places", () => {
    assert.equal(BONUS_KEY, "passport:bonus:v1");
    assert.notEqual(BONUS_KEY, STORAGE_KEY);
    assert.equal(PLACE_IDS.length, 8);
    for (const id of BONUS_IDS) assert.ok(!(PLACE_IDS as readonly string[]).includes(id));
    // the place parser still drops them, so the 8/8 count and the "all 8" fanfare are untouched
    assert.deepEqual(parseStamps(serialize({ "bagh-raja": "2026-01-01T00:00:00Z" })), {});
    assert.equal(allCollected({ "bagh-raja": "2026-01-01T00:00:00Z", master: "2026-01-01T00:00:00Z" }), false);
  });
  it("a win as the tigers earns Bagh Raja, as the goats Goat Guardian; both earn Master", () => {
    let r = recordWin({}, "T", new Date("2026-02-01T10:00:00Z"));
    assert.deepEqual(r.fresh, ["bagh-raja"]);
    r = recordWin(r.bonus, "T");
    assert.deepEqual(r.fresh, [], "a repeat win earns nothing new");
    r = recordWin(r.bonus, "G", new Date("2026-02-02T10:00:00Z"));
    assert.deepEqual(r.fresh, ["goat-guardian", "master"]);
    assert.equal(bonusCount(r.bonus), 3);
    assert.equal(r.bonus["bagh-raja"], "2026-02-01T10:00:00.000Z", "the first date is kept");
  });
  it("saves and loads; corrupt data gives none; Master needs both wins", () => {
    const b = recordWin(recordWin({}, "T").bonus, "G").bonus;
    assert.deepEqual(parseBonus(serializeBonus(b)), b);
    for (const bad of [null, "", "{nope", "[]", '{"v":2,"bonus":{}}', '{"v":1,"bonus":5}']) assert.deepEqual(parseBonus(bad), {});
    assert.deepEqual(parseBonus('{"v":1,"bonus":{"master":"2026-01-01","x":"2026-01-01","bagh-raja":"junk"}}'), {});
    assert.deepEqual(parseBonus('{"v":1,"bonus":{"bagh-raja":"2026-01-01"}}'), { "bagh-raja": "2026-01-01" });
  });
});
