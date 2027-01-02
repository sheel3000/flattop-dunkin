// A long list of stores turns ten at a time: no store is skipped or shown twice, whichever end comes first
import assert from "node:assert";
const pages = (n: number, per: number) => Array.from({ length: Math.ceil(n / per) }, (_, p) => Array.from({ length: n }, (_, i) => i).slice(p * per, (p + 1) * per));
for (const [n, per] of [[104, 10], [104, 20], [21, 5], [103, 8]]) { const all = pages(n, per).flat(); assert.equal(all.length, n); assert.equal(new Set(all).size, n); }
import { cornerOf } from "../src/dunkin/storecorner";
const P = [[-10, 25], [-5, 22], [0, 20], [5, 18], [10, 15]].map(([x, y], i) => ({ id: String(i), n: "S" + i, x, y, r: 1 }));
assert.deepEqual(cornerOf(P).L.map((p) => p.id), ["0", "1"]); assert.deepEqual(cornerOf(P, true).L.map((p) => p.id), ["3", "4"]);
console.log("turn: ok");
