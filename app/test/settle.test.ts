// Stores still settling: what the page makes of dunkin_settling's rows, on made-up stores. Run: node app/test/settle.test.ts
import assert from "node:assert/strict";
import { rowOf, settleSay } from "../src/dunkin/settle.ts";
const r = rowOf(["100001", "2031-08-30", "2033-02-27", 27, 100000, 125000, 9000, 12000]);
assert.equal(r.sales!.toFixed(1), "-20.0"); assert.equal(r.visits!.toFixed(1), "-25.0"); assert.equal(settleSay(r), "checks \u221225.0%");
// opened under a year ago: nothing to hold it against, and never a zero
const n = rowOf(["100002", "2032-10-11", "2034-04-10", 0, null, null, null, null]); assert.equal(n.sales, null); assert.equal(n.visits, null); assert.equal(settleSay(n), "sales");
// a few days with a year ago say nothing yet
assert.equal(rowOf(["100003", "2031-12-28", "2033-06-26", 4, 900, 300, 90, 30]).sales, null);
console.log("settling: every check passed");
