// The two corners: weaker sales with higher labor than the middle store, and the other way round. The middle store itself is in neither
import assert from "node:assert";
import { cornerOf } from "../src/dunkin/corner.ts";
const P = [[-10, 25], [-5, 22], [0, 20], [5, 18], [10, 15]].map(([x, y], i) => ({ id: String(i), n: "S" + i, x, y, r: 1 }));
assert.deepEqual(cornerOf(P).L.map((p) => p.id), ["0", "1"]); assert.deepEqual(cornerOf(P, true).L.map((p) => p.id), ["3", "4"]);
console.log("corner: ok");
