// The words and sums of the days ahead (src/dunkin/forecast.ts), on made-up numbers. Run, from the repo: node app/test/forecast.test.ts
import { against, causes, change, pc, side, uneven, type ADay } from "../src/dunkin/forecast.ts";
const bad: string[] = []; let n = 0; const is = (a: unknown, b: unknown, t: string) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(t + ": " + JSON.stringify(a) + ", not " + JSON.stringify(b)); };
const d = (o: Partial<ADay>): ADay => ({ day: "2030-01-01", net: 100, checks: 10, ...o });
is(change(110, 100), 10.000000000000009, "change"); is(change(110, 0), null, "no year ago"); is(change(null, 100), null, "no number"); is(pc(-4.26), "\u22124.3%", "minus"); is(pc(0.04), "0.0%", "about zero"); is(pc(2), "+2.0%", "plus");
is(causes(d({})), [], "an ordinary day says nothing"); is(causes(d({ name: "Halloween" })), ["Halloween"], "a name alone");
is(causes(d({ name: "Easter", why: { name: "Easter", move: -18 } })), ["Easter, 18% under a usual day last year"], "a holiday and its move"); is(causes(d({ why: { name: "Veterans Day", move: 1 } })), ["Veterans Day"], "a tiny move isn't said");
is(causes(d({ why: { move: -15, snow: 1, cold: 3 } })), ["This date ran 15% under a usual day last year", "Snow of 1 in. or more at 1 store", "A low under 10\u00B0 at 3 stores"], "no name, snow and cold"); is(causes(d({ why: { snow: 1 } }), true), ["Snow of 1 in. or more"], "one store");
is(side(90, 95, 105), -1, "under"); is(side(110, 95, 105), 1, "over"); is(side(95, 95, 105), 0, "on the edge is inside"); is(side(10, null, null), 0, "no range");
is(against(108, 100), "8.0% over what was expected", "over in words"); is(against(85, 100), "15% under what was expected", "under in words"); is(against(100.3, 100), "right on what was expected", "about right");
is(uneven([d({ name: "New Year's Day", was: "Day after New Year's" })]), "New Year's Day is in these days and wasn't in last year's", "only this year"); is(uneven([d({ was: "Easter" })]), "Easter was in last year's days and isn't in these", "only last year"); is(uneven([d({ name: "Thanksgiving" }), d({ was: "Thanksgiving" })]), null, "in both");
console.log(n + " checks"); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("no problems");
