// What the findings say: no yearly dollars where none were measured, two lines for the kitchen's charges, and a year ago only on settled stores. Made-up numbers.
// Run, from the repo: node app/test/findings.test.ts
import { settled, slides, type Row } from "../src/dunkin/profit.ts";
import fs from "node:fs"; import path from "node:path";
const bad: string[] = []; let n = 0; const ok = (b: unknown, t: string) => { n++; if (!b) bad.push(t); };
const at = (f: string) => fs.readFileSync(path.resolve(import.meta.dirname, f), "utf8");
// dollars() and linesOf() live in a file with screens in it, so they are read out of it and run on their own
const src = at("../src/dunkin/money/parts.tsx"), cut = (a: string) => { const i = src.indexOf(a); return src.slice(i, src.indexOf("\n", i)); }, plain = (t: string) => t.replace("export ", "").replace(/\(r: IRow\): \[string, string\]/, "(r)").replace(/\(rows: IRow\[\]\): IRow\[\]/, "(rows)").replace("(r: IRow)", "(r)").replace(/ as \{ usd: number; claim: string \}\[\]/, "");
const { dollars, linesOf } = new Function("k", plain(cut("export const dollars")) + "\n" + plain(cut("export const linesOf")) + "\nreturn { dollars, linesOf };")((v: number) => "$" + Math.round(v / 1000) + "K") as { dollars: (r: any) => [string, string]; linesOf: (r: any[]) => any[] };
ok(dollars({ kind: "visits", usd: null, n: 9, x: { seen: 40000, days: 12 } }).join(" ") === "$40K over 12 weekdays", "visits say the days, not a year");
ok(dollars({ kind: "orders", usd: null, n: 7, x: {} }).join(" ") === "7 stores", "orders say stores, no dollars");
ok(dollars({ kind: "broke", usd: 50000, usd_high: 90000, x: {} }).join(" ") === "from $50K a year", "broke away says from");
ok(dollars({ kind: "hour", usd: 50000, usd_high: 90000, x: {} })[1] === "a year", "the last hour has one number");
ok(dollars({ kind: "opened", usd: 50000, usd_high: 90000, x: null })[1] === "to $90K a year", "a range still says to");
const L = linesOf([{ kind: "fees", usd: 30000, claim: "both", x: { lines: [{ usd: 20000, claim: "a" }, { usd: 10000, claim: "b" }] } }, { kind: "visits", usd: null, claim: "v", x: { seen: 15000 } }, { kind: "cash", usd: null, claim: "c", x: {} }, { kind: "use", usd: 12000, claim: "u", x: null }]);
ok(L.map((r) => r.claim).join("") === "avubc", "the kitchen's charges are two lines, in their own places"); ok(L[0].usd + L[3].usd !== undefined && L.filter((r) => r.kind === "fees").reduce((t, r) => t + r.usd, 0) === 30000, "the two lines add up to the finding");
// settled: a store counts from its day on
const R = (c: string, left: number): Row => [c, 1000, 31, 1000 - left, 0, 1000 - left, 0.01, 31, 4, null], C = { B: "2031-06-02" };
ok(settled([R("A", 1), R("B", 1)], C, "2031-06-01").length === 1, "a day short of 78 weeks is out"); ok(settled([R("A", 1), R("B", 1)], C, "2031-07-01").length === 2, "and in after it"); ok(settled([R("A", 1)], undefined, "2031-07-01").length === 1, "an older answer without the days leaves every store in");
const M = [["2030-08", [R("A", 500), R("B", 500)]], ["2031-05", [R("A", 400), R("B", 400)]], ["2031-06", [R("A", 300), R("B", 300)]], ["2031-07", [R("A", 200), R("B", 200)]], ["2031-08", [R("A", 100), R("B", 100)]]] as [string, Row[]][], late = { B: "2031-08-15" }, S = slides(M, "2031-08", late).L;
ok(S.length === 2 && S.find((x) => x.code === "A")!.year != null && S.find((x) => x.code === "B")!.year === null, "three months down counts either way, a year ago only once settled");
// the files say the same as the screens
const sql = at("../../supabase/migrations/20270103090000_findings_hold.sql"); ok(/'orders', '', 'cost', null, null,/.test(sql), "orders carry no dollars"); ok(!/dunkin_more|donut_live_|donut_trim|donut_special|donut_group\(|holiday_on/.test(sql.replace(/^--.*$/gm, "")), "nothing locked is touched");
console.log(n + " checks"); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("no problems");
