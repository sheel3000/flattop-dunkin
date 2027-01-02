// The sums behind "Same stores and new stores" and the per-store changes, on made-up stores. Run: node app/test/samestores.test.ts
import assert from "node:assert/strict";
import { allPct, exact, fromNew, grew, partsOf, perChange, perStore, samePct, wholeOf, type SMonth, beside } from "../src/dunkin/samestores.ts";
const m = (p: Partial<SMonth> = {}): SMonth => ({ month: "2031-12", whole: true, through: null, net: 1110.3, ly_net: 1000.1, change: 110.2, stores: 3, ly_stores: 2, store_days: 93, ly_store_days: 62,
  same: { stores: 2, days: 62, net: 980.15, ly_net: 990.05, change: -9.9 }, new: { count: 1, net: 130.15, stores: [["100003", "2031-11-02", 130.15]] }, closed: { count: 0, ly_net: 0 }, other: { net: 0, ly_net: 10.05, change: -10.05 }, ...p });
const cent = (v: number) => Math.round(v * 100);
// every store is up, the same stores are down, and the parts add up to the cent and to the percent
const a = m(), P = partsOf(a);
assert.equal(samePct(a).toFixed(2), "-1.00"); assert.equal(allPct(a).toFixed(2), "11.02");
assert.deepEqual(P.map((x) => x.k), ["same", "new", "other"]);
assert.equal(P.reduce((t, x) => t + cent(x.usd), 0), cent(a.change)); assert.ok(Math.abs(P.reduce((t, x) => t + x.pts, 0) - allPct(a)) < 1e-9);
assert.equal(a.new.stores.reduce((t, s) => t + cent(s[2]), 0), cent(a.new.net));
// a store that closed takes its sales a year before away
const c = m({ change: 60.2, ly_net: 1050.1, closed: { count: 1, ly_net: 50 } }); assert.deepEqual(partsOf(c).map((x) => x.k), ["same", "new", "closed", "other"]); assert.equal(partsOf(c)[2].usd, -50); assert.equal(partsOf(c).reduce((t, x) => t + cent(x.usd), 0), cent(c.change));
// no new store: the line stays and reads nothing. A month still running, or with nothing a year before, is left out; the rest are oldest first
assert.deepEqual(partsOf(m({ new: { count: 0, net: 0, stores: [] }, other: { net: 0, ly_net: 0, change: 0 } })).map((x) => x.k), ["same", "new"]);
assert.deepEqual(wholeOf({ months: [m(), m({ month: "2032-01", whole: false }), m({ month: "2031-11" }), m({ month: "2031-10", ly_net: 0 })] }).map((x) => x.month), ["2031-11", "2031-12"]); assert.deepEqual(wholeOf(null), []);
assert.equal(fromNew(a), ", all of it from new stores"); assert.equal(fromNew(m({ change: 200 })), ", most of it from new stores"); assert.equal(fromNew(m({ change: 900 })), ""); assert.equal(fromNew(m({ change: -5 })), "");
// written with a sign and cents
assert.equal(exact(116356.6), "+$116,356.60"); assert.equal(exact(-608.53), "\u2212$608.53"); assert.equal(exact(0), "+$0.00");
// a total up 2% with 5% more store days is down for one store
assert.equal(perStore(1020, 105)!.toFixed(4), "9.7143"); assert.equal(perStore(1020, 0), null); assert.equal(perStore(null, 5), null);
assert.equal(perChange(1020, 105, 1000, 100)!.toFixed(2), "-2.86"); assert.equal(perChange(1020, 105, 1000, 0), null); assert.equal(perChange(1020, undefined, 1000, 100), null);
assert.equal(grew(37, 47), "37 to 47 stores"); assert.equal(grew(37, 37), ""); assert.equal(grew(0, 47), "");
// one store beside the others: its own dollars come out first. Three stores sold 300 a year ago and 330 now; this one went 100 to 90, so the other two went 200 to 240
{ const M = { month: "2026-11", same: { stores: 3, days: 90, net: 330, ly_net: 300, change: 30 } } as any, B = beside([["2026-10-01", 31, 1, 1], ["2026-11-01", 30, 90, 100]], [M]);
  assert.equal(B.length, 1); assert.equal(B[0].own.toFixed(6), "-10.000000"); assert.equal(B[0].rest.toFixed(6), "20.000000"); assert.equal(B[0].n, 2);
  assert.deepEqual(beside([["2026-11-01", 30, 90, 100]], [{ ...M, same: { ...M.same, stores: 1 } }]), []); }
console.log("same stores: every check passed");
