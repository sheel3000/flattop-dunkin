// The sentence a card opens with (components/takeaway.ts), on made-up rows. Run: node app/test/takeaway.test.ts
import assert from "node:assert/strict";
import { clear, few, lead, moved, past } from "../src/components/takeaway.ts";
const rows = (v: (number | null | undefined)[]) => v.map((x, i) => ({ k: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][i], v: x })), high = (d: { k: string }) => "Highest on " + d.k, low = (d: { k: string }) => "Lowest on " + d.k;
// a clear gap, both ends
assert.equal(lead(rows([20, 21, 20.5, 26]), high, { pct: true }), "Highest on Thursday"); assert.equal(lead(rows([100, 90, 130]), high), "Highest on Wednesday"); assert.equal(lead(rows([100, 60, 130]), low, { end: "low" }), "Lowest on Tuesday");
// a near tie says nothing, and neither does a real one
assert.equal(lead(rows([20, 25.4, 26]), high, { pct: true }), null); assert.equal(lead(rows([100, 128, 130]), high), null); assert.equal(lead(rows([5, 5, 5]), high), null); assert.equal(lead(rows([0, 0]), high), null);
// exactly on the line counts, whatever the decimals do
assert.equal(lead(rows([24.1, 23.1]), high, { pct: true }), "Highest on Monday"); assert.equal(lead(rows([20, 25.4, 26]), high, { pct: true, gap: 0.5 }), "Highest on Wednesday");
// one row, or none
assert.equal(lead(rows([20]), high), null); assert.equal(lead([], high), null); assert.equal(past(rows([30]), 28, String), null);
// a missing row could have been the one: silent, unless the sentence says what is on file. A broken number counts as missing
assert.equal(lead(rows([20, null, 30]), high), null); assert.equal(lead(rows([20, undefined, 30]), high, { onFile: "days" }), "Highest on Wednesday, of the 2 days on file"); assert.equal(lead(rows([20, NaN, 30]), high), null); assert.equal(lead(rows([null, 30]), high, { onFile: "days" }), null);
// below zero: the gap is held against the larger size, and the order is the real one
assert.equal(lead(rows([-10, -4, -12]), high), "Highest on Tuesday"); assert.equal(lead(rows([-10, -4, -12]), low, { end: "low" }), "Lowest on Wednesday"); assert.equal(lead(rows([-100, -4, -101]), low, { end: "low" }), null); assert.equal(lead(rows([-3, 2]), high), "Highest on Tuesday");
// one number against another
const say = (up: boolean) => (up ? "up" : "down"); assert.equal(moved(110, 100, say), "up"); assert.equal(moved(90, 100, say), "down"); assert.equal(moved(101, 100, say), null); assert.equal(moved(null, 100, say), null); assert.equal(moved(24, 22.5, say, { pct: true }), "up"); assert.equal(moved(-5, 5, say), "down"); assert.equal(clear(0, 0), false);
// past a line: on the line is not past it, and only rows on file are counted
const n = (a: number, b: number) => a + " of " + b; assert.equal(past(rows([28, 29, 31, null]), 28, n), "2 of 3"); assert.equal(past(rows([20, 21]), 28, n), null); assert.equal(past(rows([20, 21, 30]), 25, n, "under"), "2 of 3"); assert.equal(past(rows([30, 31]), null, n), null);
// a few that make up half
assert.equal(few([90, 5, 5, 5].map((v) => ({ k: "a", v })), n), "1 of 4"); assert.equal(few([10, 10, 10, 10].map((v) => ({ k: "a", v })), n), null); assert.equal(few([90, 5, 5, -5].map((v) => ({ k: "a", v })), n), null); assert.equal(few([0, 0, 0, 0].map((v) => ({ k: "a", v })), n), null);
console.log("takeaway: every check passed");
