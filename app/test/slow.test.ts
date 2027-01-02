// Screens whose numbers need weeks: which they are, and the days they show for one day picked at the top
import assert from "node:assert";
import { LENGTHS, slowAt, stretchOf } from "../src/dunkin/slow.ts";
assert.deepEqual(stretchOf("2027-01-01", 28, "2025-04-01"), { k: "range", from: "2026-12-05", to: "2027-01-01" });
assert.deepEqual(stretchOf("2027-01-01", 91, "2025-04-01"), { k: "range", from: "2026-10-03", to: "2027-01-01" });
assert.deepEqual(stretchOf("2027-01-01", 364, "2026-06-01"), { k: "range", from: "2026-06-01", to: "2027-01-01" });
assert.deepEqual(stretchOf("2027-01-01", 1, "2025-04-01"), { k: "day", from: "2027-01-01", to: "2027-01-01" });
assert.equal(slowAt("delivery", "quality")!.start, 91); assert.equal(slowAt("delivery", "quality")!.day, undefined); assert.equal(slowAt("reviews", "359168")!.start, 91);
for (const [p, s] of [["reviews", "inbox"], ["reviews", "fix"], ["today", ""], ["home", ""], ["stores", ""], ["labor", ""], ["items", ""]]) assert.equal(slowAt(p, s), null, p + "/" + s);
for (const [n] of LENGTHS) assert.equal(n % 7, 0, "whole weeks, so every weekday counts the same and a year before is 364 days back");
console.log("slow: ok");
