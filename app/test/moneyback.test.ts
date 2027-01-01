// Checks Money back's arithmetic on made-up stores. Run: npx tsx app/test/moneyback.test.ts
import assert from "node:assert/strict";
import { BOX, MIX, PRESET, bags, clock, first, group, keep, less, listing, windowAt, year, type MStore, type Wday } from "../src/dunkin/moneyback";
const w = (d: number | null, m: number | null, d2 = 0, m2 = 0, h: number | null = 19): Wday => [d, m, d2, m2, 4, h], P = PRESET.Middle;
// 100 donuts left, a quarter on hand: 25, so two boxes. 400 Munchkins: 100, so two boxes. Three at most
assert.deepEqual(bags(w(100, 400), P), { n: 3, d: 2, m: 1 }); assert.deepEqual(bags(w(100, 400), { ...P, cap: 9 }), { n: 4, d: 2, m: 2 });
assert.equal(bags(w(47, 199), P).n, 0); assert.equal(bags(w(48, 0), P).n, 1); // one short of a box is no box
assert.equal(bags(w(100, 400, 0, 0, 16), P).n, 0); assert.equal(bags(w(100, 400, 0, 0, null), P).n, 0); assert.equal(bags(undefined, P).n, 0); // shut by 5 PM, or hours not on file
assert.equal(bags(w(100, 400), P, true).n, 0); assert.equal(bags(w(-5, null), P).n, 0); // after the smallest packs; nothing below zero
assert.deepEqual(bags(w(100, 80), { ...P, bag: MIX }), { n: 2, d: 2, m: 2 }); // a mix needs both: 25 donuts make four, 20 Munchkins make two
assert.ok(Math.abs(keep(P, 8) - (4.99 - 1.79 - 0.8)) < 1e-9);
const s: MStore = { code: "1", n: 28, dl: 0, ml: 0, over_cost: 0, night: false, ev: 20, evc: 8, w: Array.from({ length: 7 }, () => w(100, 400)) }, y = year(s, P, 8);
assert.equal(y.week, 21); assert.ok(Math.abs(y.sold - 21 * (365 / 7) * 0.75) < 1e-6); assert.ok(Math.abs(y.usd - (y.sold * 2.4 - 89)) < 1e-6);
assert.equal(year({ ...s, w: s.w.map(() => w(0, 0)) }, P, 8).usd, 0); // no bags, no fee
assert.equal(year(s, P, 8, false, { days: 6, listed: 9, sold: 9, money: 30 }).real, false); assert.ok(Math.abs(year(s, P, 8, false, { days: 10, listed: 30, sold: 20, money: 60 }).usd - (6 * 365 - 89)) < 1e-6);
assert.equal(group([s, { ...s, code: "2", w: s.w.map(() => w(0, 0)) }], P, 8).stores, 1); assert.equal(group([s], { ...P, lost: 1 }, 8).usd, 0); // a losing store sits out
assert.equal(less({ over_cost: 2800 } as any, 28, 0.5), 18250);
assert.equal(first([s, { ...s, code: "2", ev: 50 }, { ...s, code: "3", ev: 99, w: s.w.map(() => w(100, 400, 0, 0, 18)) }], P).map((x) => x.code).join(), "2,1");
assert.equal(first([{ ...s, night: true, ev: 90 }, { ...s, code: "2" }], P)[0].code, "2"); // open all night goes last
assert.equal(windowAt(w(1, 1, 0, 0, 23)), 21); assert.equal(clock(19), "7:00 PM"); assert.equal(clock(12, true), "12:30 PM"); assert.equal(clock(0), "12:00 AM");
for (const b of [BOX, MIX]) { const t = listing({ ...P, bag: b }, 19); assert.ok(!/dunkin|munchkin/i.test(t)); assert.ok(/eggs, milk, soy and wheat/.test(t)); assert.ok(/7:00 PM to 7:30 PM/.test(t)); }
console.log("Money back: all checks passed");
