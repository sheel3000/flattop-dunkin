// The sums for the days picked on the Reviews pages, on made-up rows. Run: node app/test/reviewspan.test.ts
import assert from "node:assert/strict";
import { against, byStore, picked, sameStores, series, topicsIn, type RSpan } from "../src/dunkin/reviews/span.ts";
const d: RSpan = { from: "2026-12-01", to: "2026-12-31", grain: "day", read_to: "2027-01-01",
  // C opened this year: never on either side of a year apart
  stores: [["A", true, true, true, null], ["B", true, true, true, null], ["C", true, true, false, null]],
  rows: [["A", "c", 2, 0, 0, 0, 10, 1, 1], ["A", "cp", 1, 0, 0, 0, 10, 1, 1], ["A", "p", 4, 0, 1, 0, 5, 0, 0], ["A", "y", 0, 1, 0, 0, 3, 0, 0], ["B", "c", 0, 0, 1, 0, 1, 0, 0], ["B", "cp", 0, 0, 1, 0, 1, 0, 0], ["C", "c", 5, 0, 0, 0, 0, 0, 0], ["C", "cp", 5, 0, 0, 0, 0, 0, 0], ["C", "p", 1, 0, 0, 0, 0, 0, 0]],
  topics: [["A", "food", 3, 2, 4, 3, 1, 1, 1, 0, 1, 2], ["C", "food", 2, 2, 0, 2, 9, 0, 0, 0, 0, 0], ["B", "wait", 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]], series: [["2026-12-02", "A", 2, 0, 0, 0, 10], ["2026-12-31", "C", 5, 0, 0, 0, 0]] };
const on = new Set(["A", "B", "C"]), all = picked(d, on); let n = 0; const t = (_: string, f: () => void) => { f(); n++; };
t("a total counts every store and every day", () => { assert.equal(all.n, 19); assert.equal(all.low, 7); assert.equal(all.sum, 2 + 50 + 3 + 5 + 5); assert.equal(all.done, 1); assert.equal(all.low3, 8); });
t("before: the matching days only, at the same stores", () => { const x = against(d, on, "prev", true)!; assert.equal(x.stores, 3); assert.equal(x.now.n, 18); assert.equal(x.was.n, 11); });
t("a year ago: the store that wasn't there is on neither side", () => { const x = against(d, on, "year", false)!; assert.equal(x.stores, 2); assert.equal(x.now.n, 14); assert.equal(x.was.n, 4); assert.ok(!sameStores(d, on, "year").has("C")); });
t("under half of the stores: no comparison", () => assert.equal(against(d, new Set(["C"]), "year", false), null));
t("a store's change needs ten on both sides", () => { const R = byStore(d, on, "prev", true), A = R.find((r) => r.code === "A")!; assert.ok(Math.abs(A.chg! - (51 / 11 - 32 / 10)) < 1e-9); assert.equal(R.find((r) => r.code === "B")!.chg, null); assert.equal(byStore(d, on, "year", false).find((r) => r.code === "C")!.was, null); });
t("topics: the days picked, then the same stores now and then", () => { const L = topicsIn(d, on, "low", "prev", true); assert.deepEqual(L.map((x) => [x.k, x.n, x.now, x.was]), [["food", 5, 4, 4], ["wait", 0, 0, 1]]); assert.deepEqual(L[0].stores.map((s) => s.code), ["A", "C"]); const y = topicsIn(d, on, "low", "year", false)[0]; assert.deepEqual([y.now, y.was], [3, 1]); });
t("the chart has every day, empty ones too", () => { const s = series(d, on); assert.equal(s.length, 31); assert.equal(s[1].s.n, 12); assert.equal(s[0].s.n, 0); assert.equal(series({ ...d, from: "2026-01-01", grain: "month" }, on).length, 12); assert.equal(series({ ...d, grain: "week" }, on)[0].b, "2026-11-30"); });
console.log(n + " checks passed");
