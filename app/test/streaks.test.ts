// Comp streaks: the words, the turning points and the lists, on made-up stores. Run, from the repo: node app/test/streaks.test.ts
import { atRisk, flats, halfSay, holidaySay, justEnded, longest, milestone, onceUp, peaks, records, runs, since, slipping, turned, why, young, type Run, type SRow, type Streaks } from "../src/dunkin/streaks.ts";
const bad: string[] = []; let n = 0; const is = (got: unknown, want: unknown, t: string) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(t + ": got " + JSON.stringify(got) + ", not " + JSON.stringify(want)); };
const at = Array.from({ length: 20 }, (_, i) => new Date(Date.UTC(2030, 0, 7 + i * 7)).toISOString().slice(0, 10));
const R = (s: 1 | -1, k: number, x: Partial<Run> = {}): Run => ({ s, n: k, from: at[1], to: at[5], flat: 0, open: false, usd: s * 900, comp: s * 5, checks: s * 4, avg: s, by: "checks", ...x });
const S = (code: string, c: Run | null, p: Run | null = null, x: Partial<SRow> = {}): SRow => ({ code, state: "XX", near: null, week: { cur: c, prev: p }, now: null, ...x });

// flat, holiday and empty weeks neither make nor end a run
is(runs("uufuhu.u"), [{ s: 1, n: 5, a: 0, z: 7 }], "flats and holidays pause"); is(runs("uudfd").map((r) => [r.s, r.n]), [[1, 2], [-1, 2]], "a turn"); is(runs("ffh."), [], "nothing either way");
is(milestone("uudddddu", at), "First week up since Jan 14", "first week up"); is(milestone("dddddu", at), "First week up on file", "first up ever"); is(milestone("uddu", at), "", "two weeks down is no story");
is(milestone("uuuuddddddddduuu", at), "Longest run up since January", "longest since"); is(milestone("uudduuu", at), "Longest run up on file", "longest on file"); is(milestone("uuuddduuu", at), "", "too soon to say"); is(milestone("uuuuuu", at), "", "one run only");
is(why(R(-1, 9)), "Fewer checks", "checks down"); is(why(R(1, 9, { by: "avg", checks: -3 })), "Higher average check, fewer checks", "price, not visits"); is(why(R(1, 2, { by: "both" })), "More checks, higher average check", "both");
is(since(R(1, 3, { open: true })), "since Jan 14 or before", "open"); is(flats(R(1, 3, { flat: 1 })), "1 flat week not counted", "one flat"); is(flats(R(1, 3)), "", "none flat");
const L = [S("a", R(1, 3), R(-1, 15)), S("b", R(1, 1), R(-1, 45)), S("c", R(1, 2), R(-1, 3)), S("d", R(1, 7), R(-1, 9)), S("e", R(-1, 12), R(1, 2)), S("f", R(-1, 12, { comp: -20 })), S("g", null)];
is(turned(L).map((r) => r.code), ["a"], "turned"); is(onceUp(L).map((r) => r.code), ["b"], "one week up"); is(longest(L, -1).map((r) => r.code), ["f", "e"], "longest down, the deeper first"); is(longest(L, 1)[0].code, "d", "longest up");
const D = (days: number, holiday: string | null): Streaks => ({ last: at[9], band: 1, week: at[8], month: at[0], weeks: at, months: [], holidays: {}, now: { start: at[9], days, holiday }, groups: [], stores: [], waiting: [] });
const K = [S("a", R(1, 9), null, { now: { days: 4, comp: -3, checks: 0, avg: 0 } }), S("b", R(1, 9), null, { now: { days: 4, comp: -0.9, checks: 0, avg: 0 } }), S("c", R(1, 3), null, { now: { days: 4, comp: -3, checks: 0, avg: 0 } }), S("d", R(-1, 20), null, { now: { days: 4, comp: 6, checks: 0, avg: 0 } }), S("e", R(1, 9), null, { now: { days: 2, comp: -9, checks: 0, avg: 0 } })];
is(atRisk(D(4, null), K).map((r) => r.code), ["d", "a"], "at risk"); is(atRisk(D(4, "Easter"), K), [], "never in a holiday week"); is(atRisk(D(2, null), K), [], "not before the third day");
is(halfSay({ s: -1, n: 9, from: at[0] }), "9 weeks with fewer than half up", "breadth"); is(halfSay({ s: 1, n: 1, from: at[0] }), "Half or more up last week", "breadth, one week");
is([young(S("a", null, null, { opened: "2029-01-01" }), "2030-02-01"), young(S("a", null, null, { opened: "2029-01-01" }), "2030-09-01"), young(S("a", null), "2030-02-01")], [true, false, false], "first half-year");
// slipping is four weeks or more; a run up that ends is only news in the week it ends; a record only while it is recent
is(slipping([S("a", R(-1, 4)), S("b", R(-1, 3)), S("c", R(1, 9)), S("d", R(-1, 9))]).map((r) => r.code), ["d", "a"], "slipping");
is(justEnded([S("a", R(-1, 1), R(1, 48)), S("b", R(-1, 1, { to: at[4] }), R(1, 48)), S("c", R(-1, 1), R(1, 3)), S("d", R(-1, 2), R(1, 9))], at[5]).map((r) => r.code), ["a"], "just ended");
is(records([S("a", null, null, { top: [at[19], 500] }), S("b", null, null, { top: [at[15], 900] }), S("c", null, null, { top: [at[16], 700] })], at).map((r) => r.code), ["c", "a"], "recent records");
const HD = { holidays: { [at[2]]: "Easter" }, marks: { [at[3]]: ["Christmas", true] as [string, boolean], [at[4]]: ["Thanksgiving", false] as [string, boolean] } };
is([holidaySay(HD, at[2]), holidaySay(HD, at[3]), holidaySay(HD, at[4]), holidaySay(HD, at[5])], ["Easter was in this week in only one of the two years, so it isn't counted.", "Christmas week in both years, on another weekday. It counts.", "Thanksgiving week in both years. It counts.", ""], "holidays in words");
const C = (v: number, up: number): [number, number, number, number, number, number, number, number, number] => [v, 0, 0, 10, up, 0, 10 - up, 100, 100]; const pk = peaks([C(5, 7), C(20, 9), C(-3, 2), null, C(1, 8)], "uhd.u", at)!;
is([pk.best.d, pk.worst.d, pk.wide.d], [at[0], at[2], at[4]], "the held out week is no record");
console.log(n + " checks"); if (bad.length) { console.log(bad.join("\n")); process.exit(1); } console.log("no problems");
