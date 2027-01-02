// The words and order of the morning check (src/dunkin/checks.ts), on made-up lines. Run, from the repo: node app/test/checks.test.ts
import { inOrder, leans, spaced, verdict, type Line, type State } from "../src/dunkin/checks.ts";
import { GROUPS } from "../src/dunkin/nav.ts";
import fs from "node:fs"; import path from "node:path";
const bad: string[] = []; let n = 0; const is = (a: unknown, b: unknown, t: string) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(t + ": " + JSON.stringify(a) + ", not " + JSON.stringify(b)); };
const l = (k: string, state: State, pages: string[] = []): Line => ({ k, state, says: k, since: null, pages });
const L = [l("a", "ok", ["home"]), l("b", "wait", ["items"]), l("c", "off", ["home/food", "labor"]), l("d", "note", ["home"]), l("e", "off", ["home"]), l("f", "ok")];
is(inOrder(L).map((x) => x.k), ["c", "e", "d", "b", "a", "f"], "trouble first, then small, then waiting, then right");
is(leans(L, "home", "").map((x) => x.k), ["e"], "Home leans on e, not on food");
is(leans(L, "home", "food").map((x) => x.k), ["c", "e"], "a check on all of Home is on its food screen too");
is(leans(L, "labor", "overtime").map((x) => x.k), ["c"], "every screen of a page"); is(leans(L, "items", "").length, 0, "waiting shows no tag"); is(leans(L, "data", "").length, 0, "Data shows them all already"); is(leans(undefined, "home", ""), [], "before the answer is in");
is(verdict({ allowed: true, lines: L }), { t: "2 to look at", bad: true }, "two off"); is(verdict({ allowed: true, lines: [l("a", "ok"), l("b", "wait")] }), { t: "Good so far", bad: false }, "one not in"); is(verdict({ allowed: true, lines: [l("a", "ok"), l("b", "note")] }), { t: "All good", bad: false }, "a small one is still good"); is(verdict({ allowed: true, late: true, lines: [l("a", "ok")] }), { t: "Late", bad: true }, "late");
is(spaced("Labor is in. To look at: 1401Illinois Route 59, 17W460 22nd St"), "Labor is in. To look at: 1401 Illinois Route 59, 17W460 22nd St", "the vendor's missing space");
// every page a check names is a screen the app has, so a tag can't be lost to a typing slip
const sql = fs.readFileSync(path.resolve(import.meta.dirname, "../../supabase/migrations/20270103070000_number_checks.sql"), "utf8"), named = [...new Set([...sql.matchAll(/pages := '\{([^}]*)\}'/g)].flatMap((m) => m[1].split(",").filter(Boolean)))];
const at = new Set(GROUPS.flatMap((g) => g.tabs.flatMap((t) => t.parts.flatMap((p) => [p.at[0], p.at.join("/")])))); at.add("store"); at.add("money/hour");
n++; if (named.length < 10) bad.push("the checks name " + named.length + " pages: the file reads differently now"); for (const p of named) { n++; if (!at.has(p)) bad.push("a check names " + p + ", which is not a screen"); }
console.log(n + " checks"); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("no problems");
