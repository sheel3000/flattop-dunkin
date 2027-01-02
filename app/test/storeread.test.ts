// The words and sums of "What we'd do here", on made-up stores.
import { K, amounts, hours, line, nothing, people, rows, task, title, words, worth, type Act, type Ans, type SRead } from "../src/dunkin/storeread";
let bad = 0; const is = (a: unknown, b: unknown, t: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.error("FAIL " + t + "\n  got  " + JSON.stringify(a) + "\n  want " + JSON.stringify(b)); } }, ok = (v: boolean, t: string) => is(v, true, t);
const o = (x: Partial<Act>): Act => ({ kind: "order", sure: "measured", usd: 1000, name: "Bacon", now: 5.231, target: 3.446, used: 2.877, mid: 20, alike: 43, ...x });
is(line(o({})), "About 5.2 cases a week now, try 3.4", "bacon, a week");
is(line(o({ name: "Lemonade", now: 1.846, target: 0.945, used: 0.829 })), "About 7 cases in 4 weeks now, try 4", "under two a week goes to four weeks");
is(line(o({ now: 0.615, target: 0.485, used: 0.3 })), "About 8 cases in 13 weeks now, try 6", "no whole case in four weeks goes to thirteen");
is(amounts(o({ now: 2.3, target: 2.01, used: 2.04 })).next, "2.1", "never rounds to less than it used");
is(line(o({ name: "Croissants", now: 196.6, target: 175.8, used: 162, unit: "croissants" })), "About 197 croissants a week now, try 176", "billed one at a time");
is(line(o({ now: undefined, target: undefined, now_usd: 525, target_usd: 397 })), "About $525 a week now, try $397", "no stock count: dollars");
const mix = o({ name: "2% milk bottles", now: 1.5, used: 0, target: undefined, mix: true, sure: "check" });
is([title(mix), line(mix)], ["Find out how 2% milk bottles are rung up", "Buys about 6 cases in 4 weeks, rings up almost none"], "hardly rung up: find out, no target");
is([hours(7, 10), hours(11, 14), hours(21, 24)], ["7 to 10 AM", "11 AM to 2 PM", "9 PM to 12 AM"], "hours");
is([K(42), K(880), K(4700), K(9960), K(11991)], ["$40", "$880", "$4,700", "$10K", "$12K"], "dollars");
const ask: Act = { kind: "ask", sure: "estimated", usd: 3798, usd_high: 12595, from: 4, to: 7, what: "food", rate: 26.4, like: 32.8, more: 4, days: 28 }, trim: Act = { kind: "trim", sure: "estimated", usd: 4700, usd_high: 11800, hours_week: 34, hours: 451, ot: 65 }, spread: Act = { kind: "spread", sure: "estimated", usd: 880, usd_high: 6157, hours: 361, ot: 76, weeks: 14, half: 7.04 };
is([title(o({})), title(o({ name: "Plain bagels" }))], ["Order less bacon", "Order fewer plain bagels"], "less and fewer"); is(line(ask), "4 to 7 AM: 26 of 100 drinks go with food. Stores like it: 33", "ask"); is(worth(ask), ["$3,800 to $13K", "a year"], "a range"); is(worth(o({})), ["$1,000", "a year"], "one number");
const s = (x: Partial<SRead>): SRead => ({ acts: [], why: "fine", counted: true, rated: true, ...x }), did = (usd: number) => ({ usd, lo: 1, hi: 2, n: 9, stores: 5 });
const d: Ans = { allowed: true, made_at: "2030-01-02", food: { from: "2029-10-01", to: "2029-12-30" }, labor: { from: "2029-10-01", to: "2029-12-30" }, asks: { from: "2029-12-04", to: "2029-12-31", days: 28 }, past: { hours_cut: did(33), hours_added: did(-45) },
  stores: { "100001": s({ acts: [trim, o({})], why: "trim" }), "100002": s({ acts: [ask, spread], why: "spread" }), "100003": s({ why: "clock" }), "100004": s({}) } };
is(rows(d, "Everything").map((r) => [r.code, r.usd, r.n]), [["100001", 5700, 2], ["100002", 4678, 2]], "low ends added, most first"); is(rows(d, "People").map((r) => [r.code, r.usd]), [["100001", 4700], ["100002", 880]], "one view"); is(nothing(d), ["100003", "100004"], "nothing clear");
is([people(d.stores["100001"], d), people(d.stores["100003"], d)?.wait], [null, true], "a store with a labor move says no more; a clock store waits");
const every: Act[] = [o({}), mix, o({ sure: "check", mid: 78 }), o({ now: undefined, now_usd: 525, target_usd: 397, sure: "check" }), ask, { ...ask, sure: "check", what: "donut" }, trim, spread];
ok(/check portions/.test(words(every[0], d).steps[0]) && /cut the next order/.test(words(every[0], d).steps[1]), "portions and throwaways first, then the order");
ok(every.filter((a) => a.kind === "order").every((a) => /see the shelf/.test(words(a, d).dont)), "says nobody can see the shelf");
const all = every.flatMap((a) => { const w = words(a, d); return [title(a), line(a), ...w.steps, w.dont, w.dollars, w.sure, task(a, d).why]; }).concat((["clock", "broke", "all24", "new", "none", "overtime", "over", "fine"] as const).flatMap((why) => { const p = people(s({ why, ot: 59 }), d)!; return [p.t, p.s]; }));
ok(all.every((t) => t.length > 5 && !/undefined|NaN|null|—/.test(t)), "no holes in any sentence"); ok(!all.some((t) => /\bhire (someone|a)|add hours to|saves? you|you will save/i.test(t)), "never says to hire or add hours, never promises a saving");
ok(every.every((a) => !/\d/.test(title(a).replace("2%", "").replace("40", ""))), "a title has no number that moves, so a task is never added twice");
if (bad) process.exit(1); console.log("storeread: ok");
