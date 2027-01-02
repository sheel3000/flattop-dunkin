// Checks for drafting a week: hundreds of made-up stores and people, each draft read back by rules written again here, apart from the program's own.
// Run: node app/test/draft.test.ts   (MANY=2000 for a longer run, SAY=1 to print the numbers). Every name is made up.
import assert from "node:assert/strict";
import { addDays, addUp, hoursOf, readCell, type Row } from "../src/dunkin/schedule.ts";
import { RULES, SLOT, buildGrid, cover, draftWeek, evenPer, gapWords, isFixed, learn, plainNote, setFixed, shareHours, tidyRules, whyGap, type Ask, type Rules } from "../src/dunkin/schedule/draft.ts";
import { breakLines, laborDay, lawWarnings, noDayOff, schoolOutGuess, summer, withLaw, youngRule } from "../src/dunkin/schedule/law.ts";
import { cellText, hm, nameKey, shiftsIn, tidyDemand, tidyRoster, warnLines, warnings, type Demand, type RosterPerson } from "../src/dunkin/schedule/model.ts";

let n = 0; const ok = (name: string, f: () => void) => { try { f(); } catch (e) { console.error("FAILED: " + name); throw e; } n++; }, say = (...x: unknown[]) => { if (process.env.SAY) console.log(...x); };
const R = (name: string, ...c: string[]): Row => ({ n: name, c: Array.from({ length: 7 }, (_, i) => c[i] || "") });
const P = (name: string, more: Partial<RosterPerson> = {}): RosterPerson => ({ id: "id-" + name.replace(/\s/g, "-"), name, role: "Crew", max_hours: null, minor: false, avail: [null, null, null, null, null, null, null], note: "", ...more });
const WEEK = "2027-01-10", ds = (w = WEEK) => Array.from({ length: 7 }, (_, i) => addDays(w, i)), OFF = { from: "00:00", to: "00:00" };
/** A store open 5 AM to 10 PM, and one that never shuts. Made up */
const DAYT = [0, 0, 0, 0, 0, 14, 38, 64, 71, 58, 44, 40, 46, 37, 30, 28, 26, 22, 18, 14, 9, 5, 0, 0], ALLT = [3, 2, 2, 3, 8, 22, 44, 68, 74, 60, 45, 40, 44, 38, 32, 28, 26, 22, 18, 15, 11, 8, 6, 4], LIFT = [0.92, 1, 1.02, 1.03, 1.01, 1.12, 1.05];
const demand = (curve: number[], k = 1, w = WEEK, all = false): Demand => tidyDemand({ days: ds(w).map((day, i) => ({ day, basis: "weekdays", n_days: 6, based_on: [], hours: curve.map((c, hour) => ({ hour, checks: c * k * LIFT[i], sales: c * k * LIFT[i] * 9 })).filter((h) => h.checks > 0), open: all ? { from: 0, to: 24, all_day: true, days: 8, hours: Array.from({ length: 24 }, (_, h) => h) } : { from: 5, to: 22, all_day: false, days: 8, hours: Array.from({ length: 17 }, (_, h) => h + 5) } })), rate: { hourly: 14.25, from: "2026-12-03", to: "2026-12-30", days: 28 } });
const ask = (more: Partial<Ask> = {}): Ask => ({ rows: [], before: [], sheets: [], roster: [], D: demand(DAYT), ds: ds(), per: 9.4, state: "IL", schoolOut: false, ...more });
const team = (k: number, more: (i: number) => Partial<RosterPerson> = () => ({})) => Array.from({ length: k }, (_, i) => P("Person " + (i + 1), more(i)));
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** The rules, written a second time and read straight off the sheet: every way a draft could break a promise, in words. Fixed shifts are the manager's own and are left out */
function broken(rows: Row[], a: Ask, fixed: Row[] = []): string[] {
  const out: string[] = [], rules = a.rules || RULES, was = new Map<string, { a: number; z: number }[]>(), kept = new Set<string>(); for (const r of fixed) r.c.forEach((t, d) => shiftsIn(t).forEach((x) => kept.add(nameKey(r.n) + d + "," + x.s + "," + x.e)));
  for (const r of a.before) r.c.forEach((t, d) => shiftsIn(t).forEach((x) => was.set(nameKey(r.n), (was.get(nameKey(r.n)) || []).concat([{ a: (d - 7) * 1440 + x.s, z: (d - 7) * 1440 + x.e }]))));
  const names = rows.map((r) => nameKey(r.n)).filter(Boolean); if (new Set(names).size !== names.length) out.push("a person on two lines");
  for (const r of rows) {
    const k = nameKey(r.n), p = a.roster.find((q) => nameKey(q.name) === k), mine: { d: number; a: number; z: number; s: number; e: number; mine: boolean }[] = [];
    r.c.forEach((t, d) => { assert.notEqual(readCell(t).kind === "bad" && !a.rows.some((q) => q.c[d] === t), true, "wrote a box that can't be read"); for (const x of shiftsIn(t)) mine.push({ d, a: d * 1440 + x.s, z: d * 1440 + x.e, s: x.s, e: x.e, mine: !kept.has(k + d + "," + x.s + "," + x.e) }); });
    if (!mine.some((x) => x.mine)) continue; const H = mine.reduce((t, x) => t + (x.z - x.a) / 60, 0), D7 = new Set(mine.map((x) => x.d)).size;
    const most = Math.min(p?.max_hours ?? 999, p?.over40 || rules.over40 ? 60 : 40); if (H > most + 1e-9) out.push(r.n + " " + H + " hours over " + most);
    if (D7 > rules.days) out.push(r.n + " works " + D7 + " days");
    mine.sort((x, y) => x.a - y.a); const last = Math.max(-1e9, ...(was.get(k) || []).map((x) => x.z)); if (mine[0].mine && mine[0].a - last < rules.rest * 60) out.push(r.n + " short rest after last week");
    mine.forEach((x, j) => { if (j && (x.mine || mine[j - 1].mine) && x.a - mine[j - 1].z < rules.rest * 60) out.push(r.n + " day " + x.d + " short rest or twice in a day"); if (!x.mine) return;
      const h = (x.e - x.s) / 60, again = a.mode === "last" && a.before.some((q) => nameKey(q.n) === k && shiftsIn(q.c[x.d]).some((y) => y.s === x.s && y.e === x.e)); if (!again && h > rules.long + 1e-9) out.push(r.n + " shift too long " + h); if (!again && h < rules.short - 1e-9 && !p?.under16) out.push(r.n + " shift too short " + h); if (x.s % 15 || x.e % 15) out.push("odd minutes");
      const w = p?.avail[x.d]; if (w) { const f = hm(w.from)!, t0 = hm(w.to)!, t = t0 < f ? t0 + 1440 : t0; if (f === t0) out.push(r.n + " on a day off"); else if (x.s < f || x.e > t) out.push(r.n + " outside hours"); }
      const was0 = a.rows.find((q) => nameKey(q.n) === k); if (was0 && readCell(was0.c[x.d]).kind === "off") out.push(r.n + " on a day marked off");
      if (x.d < (a.from || 0)) out.push("changed a day already worked");
      if (p?.minor) { const school = !a.schoolOut && x.d >= 1 && x.d <= 5; if (p.under16 && (x.s < 420 || x.e > (a.ds[x.d] >= "2027-06-01" && a.ds[x.d] <= "2027-09-06" ? 1260 : 1140))) out.push(r.n + " under 16 out of hours"); if (p.under16 && school && (h > 3 || x.s < 900)) out.push(r.n + " under 16 on a school day"); if (!p.under16 && a.state === "MI" && (x.s < 360 || x.e > 1410)) out.push(r.n + " 16 out of hours"); } });
    if (p?.under16 && H > (a.schoolOut ? 40 : 18)) out.push(r.n + " under 16 too many hours"); if (p?.minor && !p.under16 && a.state === "MI" && H > (a.schoolOut ? 48 : 24)) out.push(r.n + " 16 too many hours");
    const all = (was.get(k) || []).concat(mine); let run = 0, prev = -99; for (const d of Array.from(new Set(all.map((x) => Math.floor(x.a / 1440)))).sort((x, y) => x - y)) { run = d === prev + 1 ? run + 1 : 1; prev = d; if (run >= 7 && d >= 0 && mine.some((x) => x.mine && x.d <= d && x.d > d - run)) { out.push(r.n + " 7 days running"); break; } }
  }
  return out;
}
/** What the page would say about it. "close to 40" is not a broken rule */
const spoken = (rows: Row[], a: Ask) => { const W = addUp(rows, a.before), w = withLaw(warnings(rows, W, a.roster, a.before, (a.rules || RULES).rest * 60), lawWarnings(rows, W, a.roster, a.before, a.state, a.ds, a.schoolOut)); return warnLines(w).filter((x) => x.kind !== "near40" && !(x.kind === "over40" && a.roster.some((p) => p.over40 && nameKey(p.name) === nameKey(rows[x.i].n)))); };

ok("fixed: a word in the shift's own note, kept with the other notes, in and out of the saved text", () => {
  assert.equal(cellText([setFixed({ s: 360, e: 840 }, true)]), "6am-2pm fixed"); assert.equal(isFixed(shiftsIn("6am-2pm fixed")[0]), true); assert.equal(isFixed(shiftsIn("6am-2pm DT Fixed")[0]), true); assert.equal(isFixed(shiftsIn("6am-2pm DT")[0]), false); assert.equal(isFixed(shiftsIn("6am-2pm prefixed")[0]), false);
  assert.equal(cellText([setFixed(shiftsIn("6am-2pm DT")[0], true)]), "6am-2pm DT fixed"); assert.equal(cellText([setFixed(shiftsIn("6am-2pm DT fixed")[0], false)]), "6am-2pm DT"); assert.equal(cellText([setFixed(shiftsIn("6am-2pm fixed")[0], false)]), "6am-2pm"); assert.equal(plainNote("DT fixed"), "DT"); assert.equal(plainNote("fixed"), ""); assert.equal(plainNote(undefined), "");
});
ok("the need: visits over the number, never under the smallest crew in an open hour, half an hour each side of the doors", () => {
  const g = buildGrid(demand(DAYT), ds(), 9.4, { on: 2, night: 2 }, RULES), at = (d: number, h: number) => g.need[d * 96 + h * 4];
  assert.equal(at(0, 4), 0); assert.equal(at(0, 4.5), 2); assert.equal(at(0, 5), 2); assert.equal(at(1, 8), 8); assert.equal(at(0, 21), 2); assert.equal(at(0, 22), 2); assert.equal(at(0, 22.5), 0); assert.equal(g.from, "visits"); assert.equal(g.open[4.5 * 4], 0);
  // never shut: no setting up at midnight, and Saturday night runs on into Sunday morning
  const a = buildGrid(demand(ALLT, 1, WEEK, true), ds(), 9.4, { on: 1, night: 2 }, RULES); for (let q = 0; q < 7 * 96; q++) assert.ok(a.need[q] >= 1, "open hour with nobody needed"); assert.equal(a.need[2 * 4], 2); assert.equal(a.need[7 * 96 + 8], 2); assert.equal(a.need[7 * 96 + 32], 0);
  // no hours on file: a plain day is assumed and said
  const u = buildGrid(null, ds(), null, { on: 1, night: 1 }, RULES); assert.equal(u.from, "guess"); assert.equal(u.hours, 7 * 17);
  assert.equal(buildGrid(demand(DAYT), ds(), null, { on: 1, night: 1 }, RULES).from, "hours");
});
ok("the starting number: a week comes to the hours the store usually works for its visits, not more; asking for two at a time then adds hours in plain sight", () => {
  for (const [curve, k] of [[DAYT, 1], [DAYT, 0.5], [ALLT, 1]] as [number[], number][]) { const D = demand(curve, k, WEEK, curve === ALLT), visits = D.days.reduce((t, x) => t + x.checks, 0), usual = 9.4, per = evenPer(D, ds(), usual)!, plain = buildGrid(D, ds(), usual, { on: 1, night: 1 }, RULES).hours, even = buildGrid(D, ds(), per, { on: 1, night: 1 }, RULES).hours, goal = visits / usual; say("usual hours " + goal.toFixed(0) + ", by the plain average " + plain.toFixed(0) + ", by the starting number " + even.toFixed(0) + " (" + per + ")"); assert.ok(Math.abs(even - goal) < goal * 0.03, even + " for " + goal); assert.ok(Math.abs(even - goal) <= Math.abs(plain - goal)); assert.ok(buildGrid(D, ds(), per, { on: 2, night: 2 }, RULES).hours > even); }
  assert.equal(evenPer(null, ds(), 9.4), 9.4); assert.equal(evenPer(demand(DAYT), ds(), null), null); assert.equal(evenPer(tidyDemand({ days: [] }), ds(), 9), 9);
});
ok("hours are shared toward what each person usually gets, never past what they can work", () => {
  assert.deepEqual(shareHours(100, [{ cap: 40, usual: null }, { cap: 40, usual: null }, { cap: 20, usual: null }]), [40, 40, 20]); assert.deepEqual(shareHours(60, [{ cap: 40, usual: 30 }, { cap: 40, usual: null }]), [30, 30]); assert.deepEqual(shareHours(30, [{ cap: 40, usual: 40 }, { cap: 40, usual: 20 }]), [20, 10]);
  assert.deepEqual(shareHours(0, [{ cap: 40, usual: null }]), [0]); const t = shareHours(70, [{ cap: 40, usual: 30 }, { cap: 32, usual: 20 }]); assert.ok(Math.abs(t[0] + t[1] - 70) < 0.1 && t[1] <= 32);
  const r = draftWeek(ask({ roster: team(14) })), h = addUp(r.rows).people.map((p) => p.hours).sort((a, b) => a - b); say("equal shares, 14 people:", h[0], "to", h[13]); assert.equal(r.rows.length, 14); assert.ok(h[13] - h[0] <= 10, h.join());
  // someone who usually gets 15 hours isn't handed 40
  const s = draftWeek(ask({ roster: team(16, (i) => (i < 3 ? { usual_hours: 12 } : {})) })), sh = addUp(s.rows).people; for (let i = 0; i < 3; i++) { const at = s.rows.findIndex((q) => q.n === "Person " + (i + 1)); assert.ok(at < 0 || sh[at].hours <= 20, String(sh[at]?.hours)); }
});
ok("a plain week: every open hour covered, opening and closing too, nobody over, and the same answer every time", () => {
  const a = ask({ roster: team(16) }), r = draftWeek(a), c = cover(r.rows, [], r.grid); assert.deepEqual(broken(r.rows, a), []); assert.deepEqual(spoken(r.rows, a), []); assert.equal(c.bare, 0); assert.ok(c.pct! >= 97, String(c.pct)); assert.ok(c.over <= c.need * 0.03, String(c.over));
  assert.deepEqual(draftWeek(a).rows, r.rows); assert.equal(r.by, "people"); assert.ok(r.rows.every((q) => a.roster.some((p) => p.name === q.n)));
  // what it writes is the sheet's own text: read, written and read again it is the same
  for (const q of r.rows) for (const t of q.c) assert.equal(cellText(shiftsIn(t)), t);
});
ok("nobody in the list yet: jobs to hand out, each one a job somebody could hold", () => {
  const a = ask(), r = draftWeek(a), c = cover(r.rows, [], r.grid); assert.equal(r.by, "jobs"); assert.ok(r.rows.every((q) => SLOT.test(q.n)), r.rows.map((q) => q.n).join()); assert.deepEqual(broken(r.rows, a), []); assert.equal(c.bare, 0); assert.ok(c.pct! > 97);
  for (const q of r.rows) { const L = q.c.flatMap((t) => shiftsIn(t)), s = L.map((x) => x.s); assert.ok(Math.max(...s) - Math.min(...s) <= 180, q.n + " " + q.c.join(" | ")); }
  // drafting again replaces the jobs, it doesn't pile up; a name put on a job makes it a person
  const again = draftWeek({ ...a, rows: r.rows }); assert.deepEqual(again.rows, r.rows);
  const named = draftWeek({ ...a, rows: r.rows.map((q, i) => (i ? q : { ...q, n: "Person A" })) }); assert.equal(named.by, "people");
});
ok("fixed shifts, days off, boxes that weren't read and days already worked are left exactly as they were", () => {
  const rows = [R("Person 1", "OFF", "6am-2pm fixed", "", "5am-11am"), R("Person 2", "nights", "10am-3pm DT fixed", "x"), R("Person 3", "", "", "", "", "", "", "2pm-10pm fixed")], a = ask({ rows, roster: team(14) }), r = draftWeek(a), line = (k: string) => r.rows.find((q) => q.n === k)!;
  assert.equal(line("Person 1").c[0], "OFF"); assert.equal(line("Person 1").c[1], "6am-2pm fixed"); assert.equal(line("Person 2").c[0], "nights"); assert.equal(line("Person 2").c[1], "10am-3pm DT fixed"); assert.equal(line("Person 2").c[2], "x"); assert.equal(line("Person 3").c[6], "2pm-10pm fixed"); assert.equal(r.kept, 3); assert.deepEqual(broken(r.rows, a, rows), []);
  const b = { ...a, from: 3 }, s = draftWeek(b); for (const k of rows) for (let d = 0; d < 3; d++) assert.equal(s.rows.find((q) => q.n === k.n)!.c[d], k.c[d]); for (const q of s.rows) if (!rows.some((k) => k.n === q.n)) for (let d = 0; d < 3; d++) assert.equal(q.c[d], ""); assert.deepEqual(broken(s.rows, b, rows), []);
  assert.deepEqual(draftWeek({ ...a, from: 7 }).rows, rows);
});
ok("only the gaps: nothing that is there moves, and what was missing is filled", () => {
  const full = draftWeek(ask({ roster: team(16) })).rows, holes = full.map((q, i) => ({ n: q.n, c: q.c.map((t, d) => ((i * 3 + d) % 6 === 0 ? "" : t)) })), a = ask({ rows: holes, roster: team(16), mode: "gaps" }), before = cover(holes, [], buildGrid(a.D, a.ds, a.per, { on: 1, night: 1 }, RULES)), r = draftWeek(a), c = cover(r.rows, [], r.grid);
  for (const q of holes) q.c.forEach((t, d) => { if (t) assert.equal(r.rows.find((k) => k.n === q.n)!.c[d], t); }); assert.ok(c.pct! > before.pct! + 5, before.pct + " to " + c.pct); assert.deepEqual(broken(r.rows, a, holes), []); assert.equal(c.bare, 0);
});
ok("start from last week: last week's shifts stay where nothing stops them, days off and holes are worked around", () => {
  const last = draftWeek(ask({ roster: team(15), ds: ds(addDays(WEEK, -7)), D: demand(DAYT, 1, addDays(WEEK, -7)) })).rows, a = ask({ before: last, sheets: [last], roster: team(15), rows: [R("Person 1", "OFF", "OFF", "OFF")], mode: "last" }), r = draftWeek(a); assert.deepEqual(broken(r.rows, a), []);
  let stay = 0, all = 0; for (const q of last) q.c.forEach((t, d) => { if (!t || (q.n === "Person 1" && d < 3)) return; all++; if (r.rows.find((k) => k.n === q.n)?.c[d] === t) stay++; }); say("last week kept:", stay, "of", all); assert.ok(stay / all > 0.9, stay + "/" + all); assert.equal(cover(r.rows, last, r.grid).bare, 0);
  // no list of people, only last week's sheet: the names on it are the people
  const b = ask({ before: last, sheets: [last] }), s = draftWeek(b); assert.equal(s.by, "people"); assert.ok(s.rows.every((q) => last.some((k) => k.n === q.n)));
});
ok("the sheets on file teach the start times, the lengths and each person's usual hours", () => {
  const five = (t: string) => Array(5).fill(t) as string[], last = [R("Person 1", "", ...five("4:30am-11:30am")), R("Person 2", "", ...five("6:45am-12:45pm")), R("Person 3", ...five("6:45am-12:45pm")), R("Person 4", ...five("11:15am-5:15pm")), R("Person 5", "", ...five("4:15pm-10:30pm"))], L = learn([last, last]); assert.equal(L.weeks, 2); assert.equal(L.who.get("person 2")!.hours, 30); assert.equal(L.who.get("person 2")!.start, 405); assert.deepEqual(L.lengths, { short: 6, usual: 6, long: 7 }); assert.equal(learn([[R("Person 1", "6am-2pm")]]).lengths, null);
  const a = ask({ before: last, sheets: [last], roster: team(14) }), r = draftWeek(a), all = r.rows.flatMap((q) => q.c.flatMap((t) => shiftsIn(t).map((x) => x.s))), own = all.filter((s) => [405, 675, 975].includes(s)).length; say("starts from the sheet (6:45, 11:15, 4:15):", own, "of", all.length); assert.ok(own > all.length * 0.25, own + "/" + all.length); assert.deepEqual(broken(r.rows, a), []);
  // the person who works nights on the sheet isn't moved to mornings
  const five5 = r.rows.find((q) => q.n === "Person 5")!.c.flatMap((t) => shiftsIn(t)); assert.ok(five5.length && five5.every((x) => x.s >= 720), cellText(five5));
});
ok("a store that never shuts: somebody on in every hour, nights too, with and without last Saturday's night", () => {
  for (const k of [18, 24]) for (const before of [[], [R("Person 1", "", "", "", "", "", "", "10pm-6am"), R("Person 2", "", "", "", "", "", "", "9pm-5am")]]) { const a = ask({ D: demand(ALLT, 1, WEEK, true), roster: team(k), before, least: { on: 1, night: 2 } }), r = draftWeek(a), c = cover(r.rows, before, r.grid); assert.deepEqual(broken(r.rows, a), []); assert.equal(c.bare, 0, c.gaps.slice(0, 3).map((g) => gapWords(g, null)).join()); assert.ok(c.pct! > 93, String(c.pct)); say("24 hours,", k, "people:", c.pct!.toFixed(1) + "%"); }
  const j = draftWeek(ask({ D: demand(ALLT, 1, WEEK, true) })); assert.equal(cover(j.rows, [], j.grid).bare, 0); assert.ok(j.rows.some((q) => /^Night/.test(q.n)));
});
ok("too few people: it says where, how much and why, and breaks nothing to hide it", () => {
  const a = ask({ roster: team(6, (i) => ({ max_hours: 30, avail: i < 3 ? [OFF, null, null, null, null, null, OFF] : Array(7).fill(null) })) }), r = draftWeek(a), c = cover(r.rows, [], r.grid); assert.deepEqual(broken(r.rows, a), []); assert.ok(c.short > 200); assert.ok(c.gaps.length);
  const g = c.gaps[0], w = whyGap(g, { ...a, rows: r.rows }); assert.equal(w.of, 6); assert.equal(w.off + w.day + w.full + w.rest + w.can, 6); const t = gapWords(g, w); say(t); assert.match(t, /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) .+: (\d+ short|nobody on)\. Of 6 people, /);
  assert.equal(gapWords({ d: 6, s: 840, e: 1080, by: 1, bare: false, none: false }, { can: 0, of: 12, off: 5, day: 4, full: 3, rest: 0 }), "Sat 2 PM to 6 PM: 1 short. Of 12 people, 5 can't work then, 4 already work that day and 3 are at the most hours or days.");
  // the hours left over can go out as open shifts, with everybody else left where they are
  const o = draftWeek({ ...a, rows: r.rows, mode: "open" }); assert.deepEqual(o.rows.slice(0, r.rows.length), r.rows); assert.ok(o.rows.slice(r.rows.length).every((q) => /^Open shift \d+$/.test(q.n))); assert.ok(cover(o.rows, [], o.grid).pct! > 97);
  assert.deepEqual(draftWeek(ask({ roster: [P("Person 1", { avail: Array(7).fill(OFF) })] })).rows, []);
});
ok("young people: the hours each state's law gives, and never alone", () => {
  assert.equal(laborDay(2026), "2026-09-07"); assert.equal(laborDay(2027), "2027-09-06"); assert.equal(summer("2027-06-01"), true); assert.equal(summer("2027-05-31"), false); assert.equal(summer("2027-09-06"), true); assert.equal(summer("2027-09-07"), false); assert.equal(schoolOutGuess("2026-12-27"), true); assert.equal(schoolOutGuess("2026-12-20"), true); assert.equal(schoolOutGuess("2027-01-03"), false); assert.equal(schoolOutGuess("2027-07-04"), true); assert.equal(schoolOutGuess("2026-12-13"), false); assert.equal(schoolOutGuess("2027-03-07"), false);
  const kid = P("Person 1", { minor: true, under16: true }), teen = P("Person 2", { minor: true }); assert.equal(youngRule(P("x"), "IL", WEEK, false), null); assert.equal(youngRule(teen, "IL", WEEK, false), null); assert.equal(youngRule(teen, "IN", WEEK, false), null);
  for (const s of ["IL", "IN", "MI"]) { const r = youngRule(kid, s, "2027-01-11", false)!; assert.deepEqual([r.from, r.to, r.maxDay, r.maxWeek], [420, 1140, 3, 18]); assert.ok(r.hours.url.startsWith("https://")); } assert.equal(youngRule(kid, "IL", "2027-07-12", true)!.to, 1260); assert.equal(youngRule(kid, "IN", "2027-01-16", false)!.maxDay, 8); assert.equal(youngRule(kid, "MI", "2027-01-16", false)!.maxDay, 3);
  const m = youngRule(teen, "MI", "2027-01-11", false)!; assert.deepEqual([m.from, m.to, m.maxDay, m.maxWeek, m.maxDays], [360, 1350, 10, 24, 6]); assert.equal(youngRule(teen, "MI", "2027-01-15", false)!.to, 1410);
  for (const state of ["IL", "IN", "MI"]) for (const schoolOut of [false, true]) { const a = ask({ state, schoolOut, roster: team(14, (i) => (i < 2 ? { minor: true, under16: true } : i < 5 ? { minor: true } : {})) }), r = draftWeek(a); assert.deepEqual(broken(r.rows, a), []); assert.deepEqual(spoken(r.rows, a).map((x) => x.text), []); assert.ok(r.rows.some((q) => q.n === "Person 1"), "the under 16 got nothing"); }
});
ok("the law said back: each broken rule gets a line with the official page beside it", () => {
  const law = (rows: Row[], roster: RosterPerson[], state: string, out = false, before: Row[] = []) => lawWarnings(rows, addUp(rows, before), roster, before, state, ds(), out), grown = R("Person 9", ...Array(7).fill("4am-11pm")), kid = P("Person 1", { minor: true, under16: true }), teen = P("Person 2", { minor: true }), mine = (L: ReturnType<typeof law>, who: string) => L.filter((x) => x.text.startsWith(who));
  const late = mine(law([R("Person 1", "", "4pm-8pm"), grown], [kid], "IL"), "Person 1"); assert.deepEqual(late.map((x) => x.tag), ["Too early or late", "Too many hours"]); assert.equal(late[0].text, "Person 1, Mon: 4 PM to 8 PM. Under 16 the hours are 7 AM to 7 PM."); assert.match(late[0].src!.url, /ilga\.gov/); assert.match(late[1].text, /The most under 16 is 3 hours on a school day/);
  assert.deepEqual(mine(law([R("Person 1", "", "", "9am-12pm"), grown], [kid], "IN"), "Person 1").map((x) => x.tag), ["School hours"]); assert.deepEqual(mine(law([R("Person 1", "", "", "9am-12pm"), grown], [kid], "IN", true), "Person 1"), []);
  assert.match(mine(law([R("Person 2", "", "3pm-9pm", "3pm-9pm", "3pm-9pm", "3pm-9pm", "3pm-9pm"), grown], [teen], "MI"), "Person 2")[0].text, /30 hours this week. The most at 16 and 17 is 24/); assert.deepEqual(mine(law([R("Person 2", "", "3pm-9pm", "3pm-9pm", "3pm-9pm", "3pm-9pm", "3pm-9pm"), grown], [teen], "IL"), "Person 2"), []);
  assert.deepEqual(mine(law([R("Person 2", "4pm-11pm"), grown], [teen], "MI"), "Person 2").map((x) => x.tag), ["Too early or late"]);
  const alone = law([R("Person 1", "9am-1pm"), R("Person 8", "9am-11am")], [kid], "IL"); assert.equal(alone[0].tag, "No adult on"); assert.match(alone[0].text, /2 hours with no adult on. Illinois asks for someone 21 or older/);
  // seven days running, this week alone and across the week's edge; six is fine; twenty hours or less is outside the Illinois act
  const seven = law([R("Person 9", ...Array(7).fill("6am-2pm"))], [], "IL"); assert.equal(seven[0].kind, "days7"); assert.match(seven[0].src!.url, /082001400K2/); assert.equal(law([R("Person 9", ...Array(6).fill("6am-2pm"))], [], "IL").length, 0);
  const edge = law([R("Person 9", "6am-2pm", "6am-2pm", "6am-2pm")], [], "IL", false, [R("Person 9", "", "", "", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm")]); assert.match(edge[0].text, /7 days in a row without a full day off, up to Tue/); assert.equal(law([R("Person 9", ...Array(7).fill("6am-8am"))], [], "IL")[0].src, undefined); assert.equal(law([R("Person 9", ...Array(7).fill("6am-2pm"))], [], "IN")[0].src, undefined);
  assert.equal(noDayOff([0, 1, 2, 3, 4, 5].map((d) => ({ a: d * 1440 + 360, z: d * 1440 + 840 }))), null); assert.ok(noDayOff([0, 1, 2, 3, 4, 5].map((d) => ({ a: d * 1440 + d * 200, z: d * 1440 + d * 200 + 900 }))));
  const b = breakLines([R("Person 9", "6am-2pm", "6am-1pm", "6am-6pm")], [], "IL"); assert.equal(b.length, 1); assert.match(b[0].t, /^2 shifts are 7.5 hours or longer.+20 minute.+1 shift of 12 hours or more needs a second one\.$/); assert.match(breakLines([], [], "IN")[0].t, /^Indiana isn't on the federal list/); assert.equal(breakLines([R("Person 2", "3pm-9pm")], [teen], "MI").length, 2); assert.equal(breakLines([R("Person 9", "6am-2pm")], [], "IA").length, 0);
});
ok("the store's own rules are kept to, and nonsense becomes the default", () => {
  assert.deepEqual(tidyRules(null), RULES); assert.deepEqual(tidyRules({ short: 99, long: 6, days: "x", over40: 1 }), { ...RULES, long: 6 }); assert.equal(tidyRules({ short: 8, long: 6 }).long, 8);
  for (const rules of [{ ...RULES, short: 5, long: 6 }, { ...RULES, days: 4, rest: 12 }, { ...RULES, long: 10 }, { ...RULES, early: 60, late: 0 }] as Rules[]) { const a = ask({ rules, roster: team(18) }), r = draftWeek(a); assert.deepEqual(broken(r.rows, a), []); assert.equal(cover(r.rows, [], r.grid).bare, 0); }
  const o = ask({ rules: { ...RULES, over40: true, days: 6 }, roster: team(8) }), r = draftWeek(o); assert.deepEqual(broken(r.rows, o), []); assert.ok(addUp(r.rows).people.some((p) => p.hours > 40));
  const one = ask({ roster: team(8, (i) => (i ? {} : { over40: true })), rules: { ...RULES, days: 6 } }), s = draftWeek(one); assert.deepEqual(broken(s.rows, one), []); assert.ok(addUp(s.rows).people.every((p) => p.hours <= 40 || s.rows[p.i].n === "Person 1"));
  const ro = tidyRoster({ people: [{ id: "a", name: "Person A", under16: true, minor: true, usual_hours: "18", over40: true }, { id: "b", name: "Person B", usual_hours: 0 }] }); assert.deepEqual([ro.people[0].under16, ro.people[0].usual_hours, ro.people[0].over40], [true, 18, true]); assert.equal("usual_hours" in ro.people[1], false);
});

// ---- many made-up stores
const MANY = Number(process.env.MANY || 300); let worst = 0, sum = 0, sayers = 0; const pcts: number[] = [];
ok(MANY + " made-up stores and crews: no rule broken, nothing the page would warn about, and every shortfall said", () => {
  for (let t = Number(process.env.START || 0), end = t + MANY; t < end; t++) {
    const d = dice(t + 1), pick = <T,>(L: T[]) => L[Math.floor(d() * L.length)], hh = (h: number) => String(h % 24).padStart(2, "0") + ":00", all = d() < 0.25, k = 4 + Math.floor(d() * 27), week = pick([WEEK, "2027-07-11", "2026-12-27", "2027-09-05"]), state = pick(["IL", "IN", "MI"]);
    const roster = team(k, () => ({ role: pick(["Opener", "Closer", "Shift lead", "Crew", "Baker", ""]), max_hours: pick([null, null, 40, 32, 28, 20, 12]), ...(d() < 0.15 ? { minor: true, ...(d() < 0.4 ? { under16: true } : {}) } : {}), usual_hours: pick([undefined, undefined, 15, 25, 38]), over40: d() < 0.05, avail: Array.from({ length: 7 }, () => { const x = d(); if (x < 0.6) return null; if (x < 0.78) return OFF; const f = pick([0, 4, 5, 6, 9, 12, 14, 16, 20]); return { from: hh(f), to: pick([hh(f + 6), hh(f + 9), "24:00"]) }; }) }));
    for (const p of roster) for (const w of p.avail) if (w && w !== OFF && w.from === w.to) w.to = "24:00";
    const rules = tidyRules({ short: pick([3, 4, 5]), long: pick([6, 8, 9, 10]), days: pick([4, 5, 5, 6]), rest: pick([8, 10, 12]) }), word = () => (d() < 0.5 ? "" : d() < 0.2 ? "OFF" : d() < 0.2 ? "nights" : pick(["5am-1pm", "2pm-10pm", "6am-11am", "9pm-5am"]) + (d() < 0.5 ? " fixed" : ""));
    const before = d() < 0.5 ? roster.slice(0, 3 + Math.floor(d() * 8)).map((p) => R(p.name, ...Array.from({ length: 7 }, () => (d() < 0.35 ? "" : pick(["5am-1pm", "2pm-10pm", "6am-11am", "9pm-5am"]))))) : [], rows = d() < 0.4 ? roster.slice(0, 1 + Math.floor(d() * 4)).map((p) => R(p.name, ...Array.from({ length: 7 }, word))) : [];
    const a: Ask = { rows, before, sheets: before.length ? [before] : [], roster, D: demand(all ? ALLT : DAYT, 0.5 + d() * 1.4, week, all), ds: ds(week), per: 8 + d() * 4, least: { on: pick([1, 1, 2]), night: pick([1, 2]) }, rules, state, schoolOut: schoolOutGuess(week), from: d() < 0.15 ? Math.floor(d() * 7) : 0, mode: pick(["week", "week", "week", "gaps", "last"]) };
    const t0 = performance.now(), r = draftWeek(a), ms = performance.now() - t0; if (ms > 400) say("slow: store " + t, ms.toFixed(0) + " ms", k + " people", a.mode); worst = Math.max(worst, ms); sum += ms;
    const fixed = rows.map((q) => ({ n: q.n, c: q.c.map((x, i) => (a.mode === "gaps" || i < a.from! || shiftsIn(x).some(isFixed) ? x : "")) })), bad = broken(r.rows, a, fixed); assert.deepEqual(bad, [], "store " + t + " (" + a.mode + "): " + bad.slice(0, 4).join("; "));
    // whatever the page warns about has to be there already in what the manager fixed or last week left, never something the draft made. A long shift is a setting
    const said = spoken(r.rows, a).filter((x) => x.kind !== "long"), mine = said.filter((x) => { const was = new Set(spoken(fixed, a).map((y) => y.kind + nameKey(fixed[y.i].n))); return !was.has(x.kind + nameKey(r.rows[x.i].n)); }); assert.deepEqual(mine.map((x) => x.text), [], "store " + t); if (said.length) sayers++;
    const c = cover(r.rows, before, r.grid, a.from); if (c.pct != null) pcts.push(c.pct); const g = c.gaps.reduce((s, x) => s + ((x.e - x.s) / 60) * x.by, 0); assert.ok(g + 1e-6 >= c.short, "a shortfall nobody was told about");
  }
  say(MANY + " stores: slowest " + worst.toFixed(0) + " ms, average " + (sum / MANY).toFixed(0) + " ms; need met, middle store " + pcts.sort((x, y) => x - y)[Math.floor(pcts.length / 2)].toFixed(1) + "%; weeks that carried a warning in from fixed shifts " + sayers);
});
ok("a broken rule put in by hand is always said", () => {
  const roster = team(12, (i) => ({ max_hours: 32, ...(i === 0 ? { minor: true, under16: true } : {}), avail: i === 1 ? [OFF, null, null, null, null, null, null] : Array(7).fill(null) })), a = ask({ roster }), base = draftWeek(a).rows, put = (who: string, cells: Record<number, string>) => base.filter((q) => q.n !== who).concat([R(who, ...Array.from({ length: 7 }, (_, d) => cells[d] || ""))]), has = (rows: Row[], kind: string) => assert.ok(spoken(rows, a).some((x) => x.kind === kind), kind);
  has(put("Person 2", { 0: "6am-2pm" }), "avail"); has(put("Person 3", { 1: "2pm-10pm", 2: "5am-1pm" }), "rest"); has(put("Person 3", { 1: "6am-2pm, 1pm-5pm" }), "double"); has(put("Person 3", { 1: "6am-2pm", 2: "6am-2pm", 3: "6am-2pm", 4: "6am-2pm", 5: "6am-2pm" }), "max"); has(put("Person 3", { 0: "6am-2pm", 1: "6am-2pm", 2: "6am-2pm", 3: "6am-2pm", 4: "6am-2pm", 5: "6am-2pm" }), "over40"); has(put("Person 3", Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, "6am-10am"]))), "days7"); has(put("Person 1", { 1: "3pm-8pm" }), "young"); has(put("Person 3", { 1: "6am-5pm" }), "long"); has([R("Person 1", "9am-12pm")], "alone");
});

// ---- next to a week made by hand, the way a manager might from a pattern: the same shifts every day, people going round
ok("against a simple week made by hand with the same people: more of the need met for the same hours", () => {
  const roster = team(16), a = ask({ roster }), r = draftWeek(a), g = r.grid, mine = cover(r.rows, [], g), H = addUp(r.rows).hours;
  // nine shifts a day, 63 hours, so the week comes to about the same hours as the draft; each person five days in the same job
  const day = ["4:30am-12:30pm", "5am-11am", "6am-2pm", "6am-12pm", "7am-3pm", "7am-1pm", "11am-5pm", "2pm-10:30pm", "4pm-10:30pm"], rows = roster.map((p) => R(p.name)); let at = 0; for (let d = 0; d < 7; d++) for (const t of day) { for (let k = 0; k < rows.length; k++) { const q = rows[(at + k) % rows.length]; if (!q.c[d] && q.c.filter(Boolean).length < 5 && addUp([q]).hours + hoursOf(shiftsIn(t)[0]) <= 40) { q.c[d] = t; at = (at + k + 1) % rows.length; break; } } }
  const hand = cover(rows, [], g), HH = addUp(rows).hours; say("by hand: " + HH + " hours, " + hand.pct!.toFixed(1) + "% of the need, " + hand.short + " short, " + hand.over + " extra, " + spoken(rows, a).length + " warnings. Draft: " + H + " hours, " + mine.pct!.toFixed(1) + "%, " + mine.short + " short, " + mine.over + " extra, 0 warnings"); assert.ok(mine.short < hand.short / 2); assert.ok(mine.over < hand.over); assert.ok(Math.abs(HH - H) < 15, HH + " and " + H);
});
ok("fast: 25 people in well under two seconds here", () => { const a = ask({ roster: team(25, (i) => ({ max_hours: [40, 32, 24, null][i % 4] })) }); draftWeek(a); const t = performance.now(); draftWeek(a); const ms = performance.now() - t; say("25 people:", ms.toFixed(0), "ms on this computer"); assert.ok(ms < 1500, String(ms)); });
console.log("draft checks passed: " + n);
