// Cases a week, and what a store's order move comes to on one truck. Made-up numbers. Run: npx tsx test/caserate.test.ts
import assert from "node:assert/strict";
import { c1, lower, orders, rate, tryLine, unitOf, weeksOf } from "../src/dunkin/caserate";
import { line, type Act } from "../src/dunkin/storeread";
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, a + " is not " + b);
assert.equal(weeksOf("2026-07-25", "2026-12-26"), 22);
// 4,400 slices in cases of 100 over 22 weeks is 2 a week, and sales used half; four stores share it
const r = rate({ bought: 4400, used: 2200, pack: 100 }, 22)!; near(r.buy, 2); near(r.use, 1); near(rate({ bought: 4400, used: 2200, pack: 100 }, 22, 4)!.buy, 0.5);
assert.equal(rate({ bought: 1, used: 1, pack: 1 }, 0), null); near(rate({ bought: 7, used: 7, pack: null }, 7)!.buy, 1);
assert.deepEqual([c1(0), c1(0.02), c1(0.05), c1(4.95)], ["0.0", "under 0.1", "0.1", "5.0"]); assert.deepEqual([unitOf(600, "slices"), unitOf(1, "bags"), unitOf(null, "bags")], ["cases", "bags", "bags"]);
const o = (x: Partial<Act>): Act => ({ kind: "order", sure: "measured", usd: 1000, p: "P1", name: "Bacon", now: 5.231, target: 3.446, used: 2.877, mid: 20, alike: 43, ...x });
assert.equal(tryLine(o({})), "We'd try 3.4 a week, down from 5.2"); assert.equal(line(o({})), "About 5.2 cases a week now, try 3.4"); // the same two numbers as the card on the store's page
assert.equal(tryLine(o({ now: 1.846, target: 0.945, used: 0.829 })), "We'd try 4 cases in 4 weeks, down from 7");
assert.equal(tryLine(o({ now: undefined, target: undefined, now_usd: 525, target_usd: 397 })), "We'd try $397 a week, down from $525");
assert.equal(tryLine(o({ now: 196.6, target: 175.8, used: 162, unit: "croissants" })), "We'd try 176 a week, down from 197");
assert.equal(tryLine(o({ mix: true, target: undefined, used: 0, now: 1.5 })), null);
// one truck: the usual times what to try over what it buys now, up to a whole case
assert.deepEqual([3, 5, 6, 1, 0].map((u) => lower(o({}), u)), [2, 4, 4, null, null]); assert.equal(lower(o({ now: 4, target: 2 }), 4), 2); assert.equal(lower(o({ now: 1.05, target: 1 }), 2), null);
assert.equal(lower(o({ now: undefined, target: undefined, now_usd: 400, target_usd: 300 }), 4), 3); assert.equal(lower(o({ mix: true, target: undefined }), 4), null);
assert.deepEqual([...orders({ why: "fine", acts: [o({}), { kind: "trim", sure: "estimated", usd: 1 }] }).keys()], ["P1"]); assert.equal(orders(null).size, 0);
console.log("caserate: all good");
