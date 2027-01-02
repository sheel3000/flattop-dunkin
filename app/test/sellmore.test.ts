// The words on Selling more. Made-up numbers. Run: node test/sellmore.test.ts
import assert from "node:assert/strict";
import { inRow, lead, line, moveLine, n, task, taskOf, trendSay, worth, type Pt, type Sell, type Topic } from "../src/dunkin/sellmore.ts";

const T = (x: Partial<Topic>): Topic => ({ k: "food", name: "Food with a drink", unit: "of 100 drinks", rate: 17.7, like: 37, gap: -19.3, state: "below", usd: 10951, from: 7, hrate: 17.5, hlike: 41.1, trend: "flat", span: 4, wobble: 1.8, ...x }), D = (L: Topic[]): Sell => ({ allowed: true, made_at: "2027-01-02T14:22:00Z", code: "1", dt: true, alike: 12, ladder: L, groups: [], alerts: [], missing: [], per100: null, asks: { from: "2026-12-04", to: "2026-12-31", days: 28 }, items: { from: "2026-12-05", to: "2027-01-01" }, week: "2026-12-21" });
// where it loses the most, in its worst hours
assert.equal(lead(D([T({})])), "Food goes with 18 of 100 morning drinks. Stores like it: 41");
assert.equal(lead(D([T({ from: 13 })])), "Food goes with 18 of 100 drinks, 1 to 4 PM. Stores like it: 41");
assert.equal(lead(D([T({ k: "donut" })])), "A donut goes with 18 of 100 morning drinks. Stores like it: 41");
assert.equal(lead(D([T({ k: "cup", from: 11 })])), "18 of 100 cups are large or bigger, 11 AM to 2 PM. Stores like it: 41");
// a gap worth next to nothing doesn't lead
assert.equal(lead(D([T({ k: "cup", usd: 200 }), T({ state: "ahead", usd: undefined }), T({ k: "donut", state: "ahead", usd: undefined })])), "Ahead of stores like it on food and donuts with a drink");
assert.equal(lead(D([T({ state: "level", usd: undefined })])), "It adds on about as much as stores like it");
assert.equal(lead(D([T({ state: undefined, like: undefined, usd: undefined })])), null, "nobody to hold it against: nothing is claimed");
assert.equal(line(T({})), "18 of 100 drinks. Stores like it: 37");
assert.equal(line(T({ rate: 36.6, like: 37.4, gap: -0.8 })), "36.6 of 100 drinks. Stores like it: 37.4", "never the same number twice when they differ");
assert.equal(line(T({ k: "items", unit: "a check", rate: 1.81, like: 2.32 })), "1.81 a check. Stores like it: 2.32");
assert.equal(line(T({ like: undefined })), "18 of 100 drinks");
assert.equal(n("Bagels", 5.64, 7.3), "5.6"); assert.equal(n("Bagels", 9.9, 10.2), "10");
assert.equal(worth(T({})), "$11K"); assert.equal(worth(T({ state: "ahead" })), null); assert.equal(worth(T({ usd: undefined })), null);
// trend, in words
assert.match(trendSay(T({})), /^Flat over the last 8 weeks\. One week is often 1\.8 off/);
assert.match(trendSay(T({ trend: "worse", z: -3.6, moved: -4.2 })), /^Worse by 4\.2 in four weeks, after taking off what other stores did/);
assert.match(trendSay(T({ trend: "better", z: 0.4, moved: 0.2, z12: 3, moved12: 3.4 })), /^Better by 3\.4 than three months ago/);
assert.equal(trendSay(T({ trend: "too short", w: [["2026-12-07", 1, 1, null], ["2026-12-14", 1, 1, null]] })), "Too new to say. It takes six full weeks in a row on file, and two are in.");
assert.equal(trendSay(T({ trend: "too short", w: undefined })), "Too new to say. It takes six full weeks in a row on file.");
// a week or a month that isn't on file is a hole, not a step
const W: Pt[] = [["2026-09-14", 30, 40, null], ["2026-10-26", 31, 41, null], ["2026-11-02", 32, 42, 29]], R = inRow(W, "w");
assert.equal(R.length, 8); assert.equal(R[0].at, "2026-09-14"); assert.equal(R[1].v, null); assert.deepEqual(R[7], { at: "2026-11-02", v: 32, like: 42, year: 29 });
assert.deepEqual(inRow([["2026-08-01", 1, null, null], ["2026-11-01", 2, null, null]], "m").map((x) => x.at), ["2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01"]);
assert.equal(inRow([["2026-01-05", 1, null, null], ["2026-12-28", 2, null, null]], "w").length, 1, "starts where something is on file"); assert.deepEqual(inRow([], "w"), []);
// the same job has the same name as on the plan card
assert.equal(task(T({})).title, "Ask for food with each drink"); assert.equal(task(T({ k: "donut" })).title, "Ask for a donut with each drink"); assert.equal(task(T({ k: "Hash browns", name: "Hash browns" })).title, "Sell more hash browns"); assert.equal(task(T({ k: "Wake-Up Wraps", name: "Wake-Up Wraps" })).title, "Sell more Wake-Up Wraps");
assert.equal(taskOf({ kind: "stopped", topic: "x", since: "2026-12-30", t: "Stopped selling x", says: "None since Dec 30.", checks: ["Is it here?"] }).why, "None since Dec 30. Is it here?");
assert.equal(moveLine(["1", "food", "Food with a drink", "of 100 drinks", 34, 29, -4, -3.6, 4]), "Food with a drink: 34 then 29 of 100 drinks. Moving like other stores, it would be 33");
console.log("sellmore: all right");
