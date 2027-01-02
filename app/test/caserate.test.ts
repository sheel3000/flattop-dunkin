// What to order from what sales used: cases a week, and what the middle store would have bought. Made-up numbers. Run: npx tsx test/caserate.test.ts
import assert from "node:assert/strict";
import { c1, rate, unitOf, weeksOf } from "../src/dunkin/caserate";
const near = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-9, a + " is not " + b);
assert.equal(weeksOf("2026-07-25", "2026-12-26"), 22);
// 4,400 slices in cases of 100 over 22 weeks is 2 a week; sales used half; the middle store leaves a fifth unrung, so it would have bought 1.25 for the same sales
const r = rate({ bought: 4400, used: 2200, mid: 0.2, pack: 100 }, 22)!; near(r.buy, 2); near(r.use, 1); near(r.mid, 1.25);
// what is past the middle store is the same whether it is read in cases or in shares
near((r.buy - r.mid!) / r.buy, (0.5 - 0.2) / 0.8);
// an average store
near(rate({ bought: 4400, used: 2200, mid: 0.2, pack: 100 }, 22, 4)!.buy, 0.5);
// a store at the middle one's share buys exactly what the middle store would
const m = rate({ bought: 1000, used: 770, mid: 0.23, pack: 10 }, 10)!; near(m.mid, m.buy);
// the middle store under zero counts as none left; one that rings up next to nothing says nothing, and so does nothing used
near(rate({ bought: 100, used: 90, mid: -0.02, pack: 1 }, 1)!.mid, 90); assert.equal(rate({ bought: 100, used: 1, mid: 0.99, pack: 1 }, 1)!.mid, null); assert.equal(rate({ bought: 100, used: 0, mid: 0.5, pack: 1 }, 1)!.mid, null);
assert.equal(rate({ bought: 1, used: 1, mid: 0, pack: 1 }, 0), null); near(rate({ bought: 7, used: 7, mid: 0, pack: null }, 7)!.buy, 1);
assert.deepEqual([c1(0), c1(0.02), c1(0.05), c1(4.95)], ["0.0", "under 0.1", "0.1", "5.0"]); assert.deepEqual([unitOf(600, "slices"), unitOf(1, "bags"), unitOf(null, "bags")], ["cases", "bags", "bags"]);
console.log("caserate: all good");
