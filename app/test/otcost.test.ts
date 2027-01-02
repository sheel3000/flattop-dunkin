// The arithmetic of Labor > Overtime, on made-up stores. Run: npx tsx app/test/otcost.test.ts
import assert from "node:assert/strict";
import { about, cost, flag, guess, hires, inWeeks, lasting, plan, rowsOf, running, weekOf, type Ans, type Row } from "../src/dunkin/otcost.ts";

const columns = ["code", "rate", "days", "week_ot", "week_hours", "week_cost", "month_ot", "month_hours", "month_cost", "year_ot", "year_hours", "year_cost", "ot_per_week", "weeks_over_20", "weekly"], all = (n: number) => Array(12).fill(n) as number[];
const d: Ans = { allowed: true, to: "2027-01-01", week: ["2026-12-21", "2026-12-27"], month: ["2026-12-01", "2026-12-31"], year: ["2026-01-03", "2027-01-01"], states: ["IL"], unsure: [], months: [], columns,
  stores: [["A", 14, 364, 50, 400, 6000, 200, 1600, 24000, 2600, 20000, 300000, 60, 12, [...all(60).slice(6), 70, 62, 90, 55, 80, 66]], ["B", 16, 364, 0, 300, 5000, 10, 1200, 19000, 300, 15000, 240000, 8, 1, all(8)], ["C", 15, 364, null, null, null, null, null, null, 20, 900, 14000, 0.4, 0, [...all(0).slice(1), null]]] };
const [A, B, C] = rowsOf(d), w = (...x: number[]): Row => ({ ...B, weekly: [...all(0), ...x].slice(-12) });

assert.equal(A.code, "A"); assert.equal(C.weekly[11], 0, "a week with nothing on file counts as none");
// one and a half times the plain rate, split into the plain part and the half on top
const m = cost([A, B, C], "Month"); assert.equal(m.ot, 210); assert.equal(m.plain, 2960); assert.equal(m.extra, 1480); assert.equal(m.pay, 1.5 * m.plain); assert.equal(m.stores, 2); assert.equal(m.hours, 2800);
assert.equal(cost([C], "Week").pay, 0); assert.equal(about(39652.8), 39700); assert.equal(about(2309), 2310);
for (const r of [13.07, 14.12, 15.999]) { const x = cost([{ ...A, rate: r, month_ot: 457.1 }], "Month"); assert.equal(x.plain + x.extra, x.pay, "what is on screen adds up"); }

// the flag: six straight weeks of 20 hours or more, up to the last one
assert.equal(running([30, 10, 20, 25]), 2); assert.equal(running(all(0)), 0); assert.equal(running(all(20)), 12);
assert.equal(lasting(w(20, 20, 20, 20, 20, 20).weekly), true); assert.equal(lasting(w(20, 20, 20, 20, 20).weekly), false); assert.equal(lasting(w(30, 30, 30, 19.9, 30, 30, 30).weekly), false);
// one or two quiet weeks don't end it, three of the last four do, and then it takes six more
assert.equal(lasting(w(30, 30, 30, 30, 30, 30, 5).weekly), true); assert.equal(lasting(w(30, 30, 30, 30, 30, 30, 5, 5).weekly), true); assert.equal(lasting(w(30, 30, 30, 30, 30, 30, 5, 5, 30, 5).weekly), false); assert.equal(lasting(w(30, 30, 30, 30, 30, 30, 5, 5, 5, 30, 30).weekly), false);
assert.equal(flag(A, {}), "Worth a hire"); assert.equal(flag(A, { trim: true }), "Trim hours first"); assert.equal(flag(A, { unsure: true }), "Ask payroll first"); assert.equal(flag(A, { trim: true, unsure: true }), "Ask payroll first");
assert.equal(flag(w(22, 30, 20, 41), {}), "Keep an eye on it"); assert.equal(flag(w(22, 30, 20, 41), { trim: true }), "Keep an eye on it"); assert.equal(flag(w(30, 30, 30), {}), "Now and then"); assert.equal(flag(B, {}), "Now and then"); assert.equal(flag(C, {}), "Hardly any");

// hires come from the lowest of the last six weeks, never the peak
assert.equal(hires(A), 2); assert.equal(hires(w(24, 99, 99, 99, 99, 99)), 1); assert.equal(hires(w(75, 99, 99, 99, 99, 99)), 3); assert.equal(hires(w(99, 74.9, 99, 99, 99, 99)), 2);
// only the half rate is saved, never the hour
assert.equal(guess([14]), 560); assert.equal(guess([]), 0); const P = plan([{ r: A, n: 2 }], 560);
assert.equal(P.hours, 50); assert.equal(P.saves, 50 * 7 * 52); assert.equal(P.each, 9100); assert.equal(P.half, 7); assert.equal(P.weeks, 560 / 175); assert.equal(inWeeks(P.weeks), "About 3 weeks");
assert.equal(plan([{ r: B, n: 1 }], 0).hours, 8, "nobody takes more overtime than there is"); assert.equal(inWeeks(plan([{ r: B, n: 1 }], 0).weeks), "Right away"); assert.equal(inWeeks(60), "Over a year"); assert.equal(inWeeks(1), "About a week");
assert.equal(plan([{ r: A, n: 2 }, { r: A, n: 1 }], 0).people, 3); assert.equal(plan([], 500).weeks, null);
// a store's own page has the last word on its hours a week and its half rate
assert.equal(weekOf(A, { ot: 62, half: 6.98 }), 62); assert.equal(plan([{ r: A, page: { ot: 62, half: 6.98 }, n: 1 }], 0).saves, 25 * 6.98 * 52);
console.log("otcost: all good");
