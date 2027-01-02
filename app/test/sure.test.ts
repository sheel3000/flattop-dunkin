// Every finding has one of the three words and a reason (src/dunkin/money/sure.ts). Run, from the repo: node app/test/sure.test.ts
import { SURE, sureOf } from "../src/dunkin/money/sure.ts";
import fs from "node:fs"; import path from "node:path";
const bad: string[] = []; let n = 0; const ok = (b: unknown, t: string) => { n++; if (!b) bad.push(t); };
const src = fs.readFileSync(path.resolve(import.meta.dirname, "../src/dunkin/money/parts.tsx"), "utf8"), kinds = [...(/export type Kind = ([^;]+);/.exec(src)?.[1] || "").matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
ok(kinds.length >= 10, "the kinds of finding could be read"); for (const k of kinds) ok(sureOf(k), k + " has no word");
for (const [k, s] of Object.entries(SURE)) { ok(["Checked two ways", "One source", "Early"].includes(s.w), k + " has another word"); ok(s.t.length > 40 && s.t.length < 420, k + ": the reason is " + s.t.length + " letters"); ok(!/\u2014|\$\d|\b\d{6}\b/.test(s.t), k + ": a long dash, a dollar figure or a store number"); }
ok(sureOf("something") === null, "no badge for what nobody judged");
console.log(n + " checks"); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("no problems");
