// Sales > Delivery > Is it on, on made-up stores. Run: npx tsx test/appwatch.test.ts
import { clock, forStore, fresh, offBefore, only, perDay, todo, type Watch } from "../src/dunkin/appwatch";
let n = 0; const is = (a: unknown, b: unknown, m: string) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(m, "expected", b, "got", a); process.exitCode = 1; } };
const dark = { code: "1", app: "21", from: "2026-12-06", h: 6, to: "2026-12-07", th: 8, missed: 18.8, usd: 331, still: false };
const W: Watch = { from: "2026-11-20", to: "2026-12-31", made_at: "2027-01-01T14:29:00Z", line: 12, avg: { "21": 17, "20": 18 }, mid: {}, stores: [["1", 28, 280, 28], ["2", 28, 0, 14], ["3", 3, 9, 1], ["4", 20, 100, 0]], not_on: [{ code: "2", app: "21", days: 28, usual: 4.4, usd: 28300, ever: false }, { code: "4", app: "20", days: 20, usual: 1.2, usd: 7700, ever: false }], dark: [dark, { ...dark, code: "4", still: true }], late: [{ code: "1", n: 0.1, usual: 0.6 }], early: [] };
is([clock(0), clock(6), clock(12), clock(13), clock(24)], ["12 AM", "6 AM", "12 PM", "1 PM", "12 AM"], "clock");
is(todo(W).map((x) => x.k + (x.app || "") + ":" + x.codes), ["off21:4", "none21:2", "none20:4", "late:1"], "what to do, off now first");
is(fresh(W), ["3"], "too new"); is(perDay(W, "21"), [{ code: "1", v: 10 }, { code: "4", v: 5 }], "orders a day leave out the new store and the one that isn't on it");
is(offBefore(W).length, 1, "came back"); is(todo(only(W, new Set(["3"]))), [], "a store with nothing wrong");
is(forStore(W, "4").map((x) => x.t), ["DoorDash looks switched off", "Not on Uber Eats"], "one store"); is(forStore(W, "3"), [], "a new store says nothing");
console.log(n + " checks");
