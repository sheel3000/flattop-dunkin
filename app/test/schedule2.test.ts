// Checks for the calendar's arithmetic (version 2 of the Schedule page). Run: node app/test/schedule2.test.ts
// Every name here is made up ("Person A"). Real names never go in this repo.
import assert from "node:assert/strict";
import { addUp, readCell, type Row, type Shift } from "../src/dunkin/schedule.ts";
import { addShift, asPct, builtFrom, builtShort, canEdit, cellText, copyToDays, dayNeeds, daySpan, fit, leastOf, hm, hmText, inWindow, laborOf, long, moveShift, needFor, needLine, notInRoster, notOnWeek, onForecast, openHours, people, plannedWorked, pullEnd, pullStart, removeShift, rolesOf, setCell, setOff, setShift, shiftText, showBefore, shiftsIn, short, slide, snap, tidyActual, tidyDemand, tidyRoster, timeText, usualShifts, warnLines, warnings, type RosterPerson } from "../src/dunkin/schedule/model.ts";

let n = 0; const ok = (name: string, f: () => void) => { f(); n++; void name; };
const R = (name: string, ...c: string[]): Row => ({ n: name, c: Array.from({ length: 7 }, (_, i) => c[i] || "") });
const P = (name: string, more: Partial<RosterPerson> = {}): RosterPerson => ({ id: "id-" + name, name, role: "Crew", max_hours: null, minor: false, avail: [null, null, null, null, null, null, null], note: "", ...more });
const times = (t: string) => shiftsIn(t).map((x) => [x.s / 60, x.e / 60]);

ok("a time the way the sheet types it", () => {
  assert.equal(timeText(360), "6am"); assert.equal(timeText(270), "4:30am"); assert.equal(timeText(0), "12am"); assert.equal(timeText(720), "12pm"); assert.equal(timeText(1440), "12am"); assert.equal(timeText(1740), "5am"); assert.equal(timeText(1125), "6:45pm");
  assert.equal(shiftText({ s: 360, e: 840 }), "6am-2pm"); assert.equal(shiftText({ s: 270, e: 660 }), "4:30am-11am"); assert.equal(shiftText({ s: 1140, e: 1740 }), "7pm-5am");
  assert.equal(cellText([{ s: 960, e: 1200 }, { s: 360, e: 600 }]), "6am-10am, 4pm-8pm"); assert.equal(cellText([]), "");
});
ok("text out and back: every quarter-hour start with every quarter-hour length reads back as the same shift", () => {
  let count = 0;
  for (let s = 0; s < 1440; s += 15) for (let len = 15; len <= 1425; len += 15) { const x = { s, e: s + len }, t = cellText([x]), c = readCell(t); assert.equal(c.kind, "work", t); assert.deepEqual(c.shifts.map((q) => [q.s, q.e]), [[x.s, x.e]], t); count++; }
  assert.equal(count, 96 * 95);
  // odd minutes typed on the sheet are kept to the minute
  for (const [s, e] of [[370, 845], [1, 2 * 60 + 7], [1439, 1439 + 61], [725, 1445]]) { const t = cellText([{ s, e }]); assert.deepEqual(readCell(t).shifts.map((q) => [q.s, q.e]), [[s, e]], t); }
});
ok("overnight: the end is the next morning, out and back", () => {
  assert.equal(cellText([{ s: 19 * 60, e: 29 * 60 }]), "7pm-5am"); assert.deepEqual(times("7pm-5am"), [[19, 29]]);
  assert.equal(cellText([{ s: 20 * 60, e: 24 * 60 }]), "8pm-12am"); assert.deepEqual(times("8pm-12am"), [[20, 24]]);
  assert.equal(cellText([{ s: 0, e: 6 * 60 }]), "12am-6am"); assert.deepEqual(times("12am-6am"), [[0, 6]]);
  assert.equal(cellText([{ s: 12 * 60, e: 24 * 60 }]), "12pm-12am"); assert.deepEqual(times("12pm-12am"), [[12, 24]]);
  assert.equal(cellText([{ s: 23 * 60 + 45, e: 24 * 60 + 15 }]), "11:45pm-12:15am"); assert.deepEqual(times("11:45pm-12:15am"), [[23.75, 24.25]]);
  assert.equal(long({ s: 19 * 60, e: 29 * 60 }), "7 PM to 5 AM next day"); assert.equal(short({ s: 19 * 60, e: 29 * 60 }), "7p-5a"); assert.equal(long({ s: 360, e: 840 }), "6 AM to 2 PM");
});
ok("two shifts in a day, and a note kept with its capitals", () => {
  assert.deepEqual(times("6am-10am, 4pm-8pm"), [[6, 10], [16, 20]]);
  assert.equal(cellText(shiftsIn("6am-10am / 4-8pm")), "6am-10am, 4pm-8pm");
  assert.deepEqual(shiftsIn("5am-2pm DT"), [{ s: 300, e: 840, note: "DT" }]); assert.equal(cellText(shiftsIn("5am-2pm DT")), "5am-2pm DT"); assert.equal(readCell("5am-2pm DT").shifts[0].note, "dt");
  assert.equal(cellText(shiftsIn("DT 5am-2pm")), "5am-2pm DT");
  // a note that would stop the text being read is left off, never the shift
  assert.equal(cellText([{ s: 300, e: 840, note: "9 to 5" }]), "5am-2pm");
});
ok("what was not read is never touched by the calendar", () => {
  assert.equal(canEdit("6-2"), false); assert.equal(canEdit("nights"), false); assert.equal(canEdit("6am-11am, later"), false); assert.equal(canEdit(""), true); assert.equal(canEdit("OFF"), true); assert.equal(canEdit("6am-2pm"), true);
  const rows = [R("Person A", "6-2", "6am-2pm"), R("Person B", "nights")];
  assert.equal(addShift(rows, 0, 0, { s: 360, e: 840 }), null); assert.equal(setCell(rows, 1, 0, []), null); assert.equal(setOff(rows, 0, 0), null);
  assert.equal(moveShift(rows, { i: 0, d: 1, k: 0 }, { i: 1, d: 0 }), null); assert.equal(removeShift(rows, { i: 0, d: 0, k: 0 }), null);
  assert.deepEqual(copyToDays(rows, { i: 0, d: 1, k: 0 }, [0, 2]).rows[0].c.slice(0, 3), ["6-2", "6am-2pm", "6am-2pm"]);
  assert.deepEqual(shiftsIn("6-2"), []); assert.deepEqual(shiftsIn("OFF"), []);
});
ok("snapping to a quarter hour", () => {
  assert.equal(snap(7), 0); assert.equal(snap(8), 15); assert.equal(snap(22), 15); assert.equal(snap(23), 30); assert.equal(snap(-8), -15); assert.equal(snap(367), 360); assert.equal(snap(20, 30), 30);
  // sliding keeps the length and lands the start on the quarter hour
  assert.deepEqual(slide({ s: 360, e: 840 }, 22), { s: 375, e: 855 }); assert.deepEqual(slide({ s: 360, e: 840 }, -38), { s: 315, e: 795 }); assert.deepEqual(slide({ s: 370, e: 845 }, 0), { s: 375, e: 850 });
  // the start stays inside its own day, so a slid shift is still that day's shift
  assert.deepEqual(slide({ s: 60, e: 300 }, -500), { s: 0, e: 240 }); assert.deepEqual(slide({ s: 1320, e: 1560 }, 500), { s: 1425, e: 1665 });
  assert.deepEqual(pullStart({ s: 360, e: 840 }, -52), { s: 315, e: 840 }); assert.deepEqual(pullStart({ s: 360, e: 840 }, 1000), { s: 825, e: 840 }); assert.deepEqual(pullStart({ s: 60, e: 300 }, -1000), { s: 0, e: 300 });
  assert.deepEqual(pullEnd({ s: 360, e: 840 }, 38), { s: 360, e: 885 }); assert.deepEqual(pullEnd({ s: 360, e: 840 }, -1000), { s: 360, e: 375 }); assert.deepEqual(pullEnd({ s: 1140, e: 1380 }, 300), { s: 1140, e: 1680 });
  // never a full day or more: "6am-6am" can't be read back
  assert.deepEqual(pullEnd({ s: 360, e: 840 }, 5000), { s: 360, e: 360 + 1425 }); assert.equal(readCell(cellText([pullEnd({ s: 360, e: 840 }, 5000)])).kind, "work");
  assert.deepEqual(fit({ s: -30, e: 5000 }), { s: 0, e: 1425 }); assert.deepEqual(fit({ s: 600, e: 600 }), { s: 600, e: 615 });
  // every place a drag can leave a shift is text the reader reads back
  for (let by = -1500; by <= 1500; by += 35) for (const x of [slide({ s: 360, e: 840 }, by), pullStart({ s: 360, e: 840 }, by), pullEnd({ s: 1140, e: 1380 }, by)]) { const t = cellText([x]); assert.deepEqual(readCell(t).shifts.map((q) => [q.s, q.e]), [[x.s, x.e]], t); assert.equal(x.s % 15, 0); assert.equal(x.e % 15, 0); }
});
ok("changes to the week write clean text and leave the other cells exactly as typed", () => {
  const rows = [R("Person A", "6AM - 11AM", "OFF", "5am-2pm DT", "", "1-7pm"), R("Person B", "", "7pm-5am")];
  const a = addShift(rows, 0, 3, { s: 360, e: 840 })!; assert.equal(a.rows[0].c[3], "6am-2pm"); assert.equal(a.k, 0); assert.equal(a.rows[0].c[0], "6AM - 11AM"); assert.equal(a.rows[0].c[4], "1-7pm"); assert.equal(a.rows[1], rows[1]);
  // onto a day marked off, and a second shift in a day
  assert.equal(addShift(rows, 0, 1, { s: 360, e: 840 })!.rows[0].c[1], "6am-2pm");
  const two = addShift(a.rows, 0, 3, { s: 960, e: 1200 })!; assert.equal(two.rows[0].c[3], "6am-2pm, 4pm-8pm"); assert.equal(two.k, 1);
  const early = addShift(a.rows, 0, 3, { s: 240, e: 330 })!; assert.equal(early.rows[0].c[3], "4am-5:30am, 6am-2pm"); assert.equal(early.k, 0);
  // changing one keeps its note, and says where it now sits in the day
  assert.equal(setShift(rows, { i: 0, d: 2, k: 0 }, { s: 330, e: 840 })!.rows[0].c[2], "5:30am-2pm DT");
  const swap = setShift(two.rows, { i: 0, d: 3, k: 0 }, { s: 1260, e: 1380 })!; assert.equal(swap.rows[0].c[3], "4pm-8pm, 9pm-11pm"); assert.equal(swap.k, 1);
  assert.equal(removeShift(two.rows, { i: 0, d: 3, k: 0 })![0].c[3], "4pm-8pm"); assert.equal(removeShift(a.rows, { i: 0, d: 3, k: 0 })![0].c[3], "");
  assert.equal(removeShift(rows, { i: 0, d: 3, k: 0 }), null); assert.equal(setShift(rows, { i: 0, d: 1, k: 0 }, { s: 0, e: 60 }), null);
  // carried to another person and day: times kept, the first cell emptied
  const m = moveShift(rows, { i: 1, d: 1, k: 0 }, { i: 0, d: 5 })!; assert.equal(m.rows[0].c[5], "7pm-5am"); assert.equal(m.rows[1].c[1], "");
  const c = moveShift(rows, { i: 1, d: 1, k: 0 }, { i: 0, d: 5 }, true)!; assert.equal(c.rows[0].c[5], "7pm-5am"); assert.equal(c.rows[1].c[1], "7pm-5am");
  assert.equal(moveShift(rows, { i: 1, d: 1, k: 0 }, { i: 1, d: 1 })!.rows, rows); assert.equal(moveShift(rows, { i: 1, d: 1, k: 0 }, { i: 1, d: 1 }, true), null);
  // the same shift on other days, skipping a day that already has it
  const cp = copyToDays(rows, { i: 0, d: 2, k: 0 }, [0, 1, 2, 3, 4]); assert.deepEqual(cp.went, [0, 1, 3, 4]); assert.deepEqual(cp.rows[0].c.slice(0, 5), ["5am-2pm DT, 6am-11am", "5am-2pm DT", "5am-2pm DT", "5am-2pm DT", "5am-2pm DT, 1pm-7pm"]);
  assert.deepEqual(copyToDays(cp.rows, { i: 0, d: 2, k: 0 }, [1, 3]).went, []);
  assert.equal(setCell(rows, 0, 0, [{ s: 600, e: 900 }, { s: 300, e: 540 }])![0].c[0], "5am-9am, 10am-3pm"); assert.equal(setCell(rows, 0, 0, [])![0].c[0], ""); assert.equal(setOff(rows, 0, 3)![0].c[3], "OFF");
});
ok("a week saved by the sheet opens unchanged: reading every cell and writing none leaves the rows as they were", () => {
  const rows = [R("Person A", "6AM - 11AM", "OFF", "5am-2pm DT", "-", "1-7pm", "nights", "06:00-14:00"), R("", "x"), R("Person C")], w = addUp(rows);
  people(rows, w); warnings(rows, w, [P("Person A")], rows); rows.forEach((r) => r.c.forEach((t) => { shiftsIn(t); canEdit(t); }));
  assert.deepEqual(rows, [R("Person A", "6AM - 11AM", "OFF", "5am-2pm DT", "-", "1-7pm", "nights", "06:00-14:00"), R("", "x"), R("Person C")]);
});

const warn = (rows: Row[], roster: RosterPerson[] = [], before: Row[] = []) => warnings(rows, addUp(rows, before), roster, before);
const kinds = (rows: Row[], roster: RosterPerson[] = [], before: Row[] = []) => warnLines(warn(rows, roster, before)).map((x) => x.kind);
ok("over 40 hours, and how many over", () => {
  const w = warn([R("Person A", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-4:30pm"), R("Person B", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm")]);
  assert.deepEqual(w.over, [{ name: "Person A", hours: 42.5, over: 2.5 }]); assert.deepEqual(w.row[0].map((x) => [x.kind, x.tag, x.text]), [["over40", "Over 40", "Person A: 42.5 hours this week, 2.5 over 40."]]);
  // exactly 40 is not over; it is close
  assert.deepEqual(w.row[1].map((x) => [x.kind, x.text]), [["near40", "Person B: 40 hours this week, close to 40."]]); assert.equal(w.near, 1);
});
ok("close to 40 starts at 36", () => {
  assert.deepEqual(kinds([R("Person A", "6am-3pm", "6am-3pm", "6am-3pm", "6am-3pm")]), ["near40"]);
  assert.deepEqual(kinds([R("Person A", "6am-3pm", "6am-3pm", "6am-3pm", "6am-2:45pm")]), []);
});
ok("two lines with the same name are one person", () => {
  const rows = [R("Person A", "6am-2pm", "6am-2pm", "6am-2pm"), R("person  a", "", "", "", "6am-2pm", "6am-2pm", "6am-3pm")], w = warn(rows);
  assert.deepEqual(people(rows, addUp(rows)).map((p) => [p.name, p.rows, p.hours]), [["Person A", [0, 1], 49]]);
  assert.deepEqual(w.over, [{ name: "Person A", hours: 49, over: 9 }]); assert.equal(w.row[0][0].kind, "over40"); assert.equal(w.row[1][0].kind, "over40"); assert.equal(warnLines(w).length, 1);
  // lines with no name are never joined
  assert.equal(people([R("", "6am-2pm"), R("", "6am-2pm")], addUp([R("", "6am-2pm"), R("", "6am-2pm")])).length, 2);
});
ok("under 10 hours between a close and the next open", () => {
  const w = warn([R("Person A", "2pm-10pm", "5am-1pm"), R("Person B", "2pm-8pm", "6am-2pm"), R("Person C", "7pm-5am", "6am-11am"), R("Person D", "6am-10am, 4pm-8pm")]);
  assert.deepEqual(warnLines(w).map((x) => [x.kind, x.text]), [["rest", "Person A: Sun ends 10 PM, Mon starts 5 AM, 7 hours between."], ["rest", "Person C: Sun ends 5 AM, Mon starts 6 AM, 1 hour between."]]);
  // both shifts carry the mark
  assert.equal(w.shift["0:0:0"][0].tag, "Short rest"); assert.equal(w.shift["0:1:0"][0].tag, "Short rest"); assert.equal(w.shift["1:1:0"], undefined);
  // exactly 10 hours is enough; a split shift in one day is not a close and an open
  assert.deepEqual(kinds([R("Person A", "2pm-8pm", "6am-2pm")]), []); assert.deepEqual(kinds([R("Person D", "6am-10am, 4pm-8pm")]), []);
  // last Saturday's close counts against this Sunday's open
  assert.deepEqual(warnLines(warn([R("Person A", "5am-1pm")], [], [R("Person A", "", "", "", "", "", "", "3pm-11pm")])).map((x) => x.text), ["Person A: last Sat ends 11 PM, Sun starts 5 AM, 6 hours between."]);
  assert.deepEqual(kinds([R("Person A", "9am-1pm")], [], [R("Person A", "", "", "", "", "", "", "3pm-11pm")]), []);
});
ok("a shift over 10 hours", () => {
  const w = warn([R("Person A", "6am-4:30pm"), R("Person B", "6am-4pm"), R("Person C", "7pm-6am")]);
  assert.deepEqual(warnLines(w).map((x) => [x.kind, x.text]), [["long", "Person A, Sun: a 10.5 hour shift, 6 AM to 4:30 PM."], ["long", "Person C, Sun: a 11 hour shift, 7 PM to 6 AM."]]);
  assert.equal(w.shift["0:0:0"][0].tag, "Long shift"); assert.equal(w.shift["1:0:0"], undefined);
});
ok("a shift outside the person's usual availability", () => {
  const roster = [P("Person A", { avail: [{ from: "06:00", to: "14:00" }, null, { from: "00:00", to: "00:00" }, { from: "15:00", to: "01:00" }, null, null, null] })];
  const w = warn([R("Person A", "6am-2pm", "2pm-10pm", "12pm-4pm", "4pm-12:30am"), R("Person B", "2pm-10pm")], roster);
  assert.deepEqual(warnLines(w).map((x) => x.text), ["Person A, Tue: 12 PM to 4 PM is on a day they are usually off."]);
  const v = warn([R("Person A", "5:30am-2pm", "", "", "4pm-1:30am")], roster);
  assert.deepEqual(warnLines(v).map((x) => [x.kind, x.text]), [["avail", "Person A, Sun: 5:30 AM to 2 PM is outside their usual 6 AM to 2 PM."], ["avail", "Person A, Wed: 4 PM to 1:30 AM is outside their usual 3 PM to 1 AM."]]);
  assert.equal(v.shift["0:0:0"][0].tag, "Outside usual hours");
  assert.equal(inWindow({ s: 360, e: 840 }, null), true); assert.equal(inWindow({ s: 960, e: 1470 }, { from: "15:00", to: "01:00" }), true); assert.equal(inWindow({ s: 0, e: 1425 }, { from: "00:00", to: "24:00" }), true);
  // someone who is not in the roster has no usual hours to be outside of
  assert.deepEqual(kinds([R("Person Z", "1am-3am")], roster), []);
});
ok("over their own maximum hours", () => {
  const roster = [P("Person A", { max_hours: 20 }), P("Person B", { max_hours: 24 }), P("Person C", { max_hours: 0 })], rows = [R("PERSON A", "6am-2pm", "6am-2pm", "6am-12:30pm"), R("Person B", "6am-2pm", "6am-2pm", "6am-2pm"), R("Person C", "6am-2pm")];
  assert.deepEqual(warnLines(warn(rows, roster)).map((x) => [x.kind, x.tag, x.text]), [["max", "Over maximum", "PERSON A: 22.5 hours this week, over their maximum of 20."]]);
});
ok("a person scheduled twice at the same time", () => {
  const w = warn([R("Person A", "6am-2pm, 1pm-5pm"), R("Person B", "7pm-5am", "4am-9am"), R("Person C", "6am-2pm"), R("Person C", "10am-6pm"), R("Person D", "6am-2pm, 2pm-6pm")]);
  assert.deepEqual(warnLines(w).map((x) => [x.kind, x.text]), [["double", "Person A, Sun: scheduled twice at the same time, 6 AM to 2 PM and 1 PM to 5 PM."], ["double", "Person B, Mon: scheduled twice at the same time, 7 PM to 5 AM from Sun and 4 AM to 9 AM."], ["double", "Person C, Sun: scheduled twice at the same time, 6 AM to 2 PM and 10 AM to 6 PM."]]);
  assert.equal(w.shift["0:0:0"][0].tag, "Twice at once"); assert.equal(w.shift["0:0:1"][0].tag, "Twice at once"); assert.equal(w.shift["2:0:0"].length, 1); assert.equal(w.shift["3:0:0"].length, 1);
  // back to back is not twice
  assert.equal(w.shift["4:0:0"], undefined);
  assert.deepEqual(warnLines(warn([R("Person A", "3am-9am")], [], [R("Person A", "", "", "", "", "", "", "7pm-5am")])).map((x) => x.text), ["Person A: last Saturday's shift runs into Sunday's."]);
});
ok("nothing to say about a quiet week, and nothing said about a cell that was not read", () => {
  const w = warn([R("Person A", "6am-2pm", "OFF", "6am-2pm"), R("Person B", "nights", "6-2")], [P("Person A", { max_hours: 30 })]);
  assert.deepEqual(w.list, []); assert.deepEqual(w.over, []); assert.equal(w.near, 0);
});

const flat = (day: string, by: Record<number, number>, each = 9, more: any = {}) => ({ day, weekday: 0, holiday: null, n_days: 6, based_on: ["2026-11-22", "2026-11-29"], basis: "weekdays", hours: Object.entries(by).map(([h, c]) => ({ hour: Number(h), checks: c, sales: c * each })), ...more });
ok("people needed: usual transactions divided by the manager's own number", () => {
  assert.equal(needFor(100, 25), 4); assert.equal(needFor(88, 25), 4); assert.equal(needFor(87, 25), 3); assert.equal(needFor(3, 25), 1); assert.equal(needFor(0.4, 25), 0); assert.equal(needFor(0, 25), 0); assert.equal(needFor(100, null), null); assert.equal(needFor(100, 0), null);
  const D = tidyDemand({ allowed: true, days: [flat("2027-01-03", { 5: 12, 6: 60, 7: 100, 8: 90, 9: 40, 14: 30 })] }), on = Array(24).fill(0); on[4] = 1; on[5] = 1; on[6] = 2; on[7] = 3; on[8] = 3.5; on[9] = 4; on[14] = 0;
  const L = dayNeeds(D.days[0], on, 25);
  assert.deepEqual(L.filter((x) => x.word).map((x) => [x.h, x.on, x.need, x.word]), [[7, 3, 4, "thin"], [9, 4, 2, "heavy"], [14, 0, 1, "thin"]]);
  assert.equal(needLine(L[7]), "7 AM: 3 on, about 4 needed"); assert.equal(needLine(L[14]), "2 PM: no one on, about 1 needed"); assert.equal(needLine(L[8]), "8 AM: 3.5 on, about 4 needed");
  // setting up before the doors open is not called heavy: no usual transactions in that hour
  assert.equal(L[4].word, ""); assert.equal(L[4].need, 0);
  // without his number, or without the store's usual, nothing is said
  assert.deepEqual(dayNeeds(D.days[0], on, null).filter((x) => x.word), []); assert.deepEqual(dayNeeds(null, on, 25).filter((x) => x.word || x.need != null), []);
  assert.equal(needLine(dayNeeds(D.days[0], on, null)[7]), "7 AM: 3 on");
});
ok("a day with a forecast is planned on it; the old average stays as before, and never lets an hour drop under one person", () => {
  const raw = { ...flat("2027-01-04", { 5: 1.2, 7: 100, 12: 40, 21: 1.1 }), forecast: { made: "2027-01-01", ahead: 4, checks: 121.5, sales: 1000, hours: [{ hour: 5, checks: 0.8, sales: 7 }, { hour: 7, checks: 86, sales: 700 }, { hour: 12, checks: 34, sales: 280 }, { hour: 21, checks: 0.7, sales: 6 }] }, came: { checks: 118, sales: 990, hours: [{ hour: 7, checks: 84, sales: 680 }, { hour: 12, checks: 34, sales: 310 }] } };
  const D = tidyDemand({ days: [raw, flat("2027-01-16", { 7: 50 })] }), x = D.days[0], on = Array(24).fill(0); on[5] = 1; on[7] = 4; on[12] = 2;
  assert.equal(x.basis, "forecast"); assert.equal(x.made, "2027-01-01"); assert.equal(x.checks, 121.5); assert.equal(x.sales, 1000); assert.equal(Math.round(x.before!.checks * 10) / 10, 142.3); assert.equal(x.came!.checks, 118);
  const L = dayNeeds(x, on, 25); assert.deepEqual([5, 7, 12, 21, 3].map((h) => L[h].need), [1, 3, 1, 1, 0]); assert.equal(L[7].before, 100); assert.equal(L[7].came, 84); assert.equal(L[7].word, "heavy"); assert.equal(L[12].word, "heavy");
  // the last hour of the day had a visit before: one person is still asked for, and it is still an open hour
  assert.equal(L[21].word, "thin"); assert.equal(L[5].word, ""); assert.deepEqual(openHours(x), [5, 21]);
  // no forecast for a day: the average, exactly as before, and nothing marked as the old line
  assert.equal(D.days[1].basis, "weekdays"); assert.equal(D.days[1].before, undefined); assert.equal(dayNeeds(D.days[1], on, 25)[7].before, undefined); assert.equal(onForecast(D), true); assert.equal(onForecast(D, ["2027-01-16"]), false);
  assert.equal(builtShort(x), "forecast"); assert.equal(builtFrom(x, (d) => d.slice(5)), "Forecast made 01-01, from this store's last weeks, the season and the same day last year.");
  assert.equal(plannedWorked(addUp([]), ["2027-01-04"], D, null)[0].forecast, true);
  assert.equal(showBefore("2027-01-15"), true); assert.equal(showBefore("2027-01-16"), false);
});
ok("the store's hours, and what a day's timeline shows", () => {
  const D = tidyDemand({ days: [flat("2027-01-03", { 5: 12, 6: 60, 21: 8, 22: 0.4 })] });
  assert.deepEqual(openHours(D.days[0]), [5, 21]); assert.equal(openHours(null), null);
  assert.deepEqual(daySpan(D.days[0], []), { from: 4 * 60, to: 23 * 60 });
  assert.deepEqual(daySpan(D.days[0], [{ s: 4 * 60 + 30, e: 11 * 60 }, { s: 19 * 60, e: 29 * 60 }]), { from: 3 * 60, to: 30 * 60 });
  // a store that never closes shows the whole day and stops at midnight unless a shift runs past it
  const all = tidyDemand({ days: [flat("2027-01-03", Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, 5])))] }).days[0];
  assert.deepEqual(daySpan(all, [{ s: 360, e: 840 }]), { from: 0, to: 1440 }); assert.deepEqual(daySpan(all, [{ s: 22 * 60, e: 30 * 60 }]), { from: 0, to: 31 * 60 });
  assert.deepEqual(daySpan(null, []), { from: 300, to: 1320 }); assert.deepEqual(daySpan(null, [{ s: 0, e: 120 }]), { from: 0, to: 360 });
  // last night's overnight shift is on the morning's timeline
  assert.deepEqual(daySpan(null, [{ s: 600, e: 900 }], 5 * 60), { from: 0, to: 16 * 60 });
});
ok("the database's answers, tidied: missing or misshapen parts become plain defaults", () => {
  const D = tidyDemand({ allowed: true, store: "S", week: "2027-01-03", days: [{ day: "2027-01-04T00:00:00", weekday: 9, holiday: " New Year's Day ", n_days: "4", based_on: ["2026-12-07", 5], hours: [{ hour: 7, checks: "88", sales: "812.5" }, { hour: 30, checks: 1, sales: 1 }], checks: null, sales: undefined }], last_year: [{ day: "2026-01-05", checks: 700, sales: 6100 }, {}], rate: { hourly: "14.82", from: "2026-12-01", to: "2026-12-28" }, usual: { checks_per_labor_hour: 21.4, sales_per_labor_hour: 190, labor_share: 0.241, from: "2026-12-01", to: "2026-12-28" } });
  assert.deepEqual(D.days[0], { day: "2027-01-04", weekday: 1, holiday: "New Year's Day", n_days: 4, based_on: ["2026-12-07"], basis: null, hours: [{ hour: 7, checks: 88, sales: 812.5 }], checks: 88, sales: 812.5 });
  assert.deepEqual(D.rate, { hourly: 14.82, from: "2026-12-01", to: "2026-12-28", days: 0 }); assert.deepEqual(D.last_year, [{ day: "2026-01-05", weekday: 1, holiday: null, checks: 700, sales: 6100 }]); assert.equal(D.usual!.checks_per_labor_hour, 21.4);
  // a day with nothing on file: no hours, and a day on file last year only as a total has no transactions
  const E = tidyDemand({ days: [{ day: "2027-01-05", weekday: 2, holiday: null, n_days: 0, based_on: [], basis: null, hours: [], checks: null, sales: null }], last_year: [{ day: "2026-01-06", weekday: 2, holiday: null, checks: null, sales: 5100.5 }], rate: { hourly: 13.58, from: "2026-12-03", to: "2026-12-30", days: 26 }, usual: { checks_per_labor_hour: 7.9, sales_per_labor_hour: 73.2, labor_share: 18.5, from: "2026-12-03", to: "2026-12-30", days: 24 } });
  assert.equal(E.days[0].hours.length, 0); assert.equal(E.days[0].checks, 0); assert.equal(E.last_year[0].checks, null); assert.equal(E.last_year[0].sales, 5100.5); assert.equal(E.rate!.days, 26); assert.equal(E.usual!.days, 24);
  assert.deepEqual(tidyDemand(null), { days: [], last_year: [], rate: null, usual: null }); assert.equal(tidyDemand({ rate: { hourly: 0 } }).rate, null);
  assert.equal(Math.round(asPct(0.241)! * 1000) / 1000, 24.1); assert.equal(asPct(24.1), 24.1); assert.equal(asPct(null), null); assert.equal(asPct(0), null);
  const ro = tidyRoster({ allowed: true, people: [{ id: "a", name: "Person A", role: "Opener", max_hours: "32", minor: true, avail: [{ from: "06:00", to: "14:00" }, null, { from: "x", to: "y" }], note: null }, { name: 5 }, null], settings: { checks_per_person_hour: "22", roles: ["Drive-thru", "", 4], usual_week: [{ n: "Person A", c: ["6am-2pm"] }] }, updated_at: "2026-12-31T00:00:00Z" });
  assert.deepEqual(ro.people, [{ id: "a", name: "Person A", role: "Opener", max_hours: 32, minor: true, avail: [{ from: "06:00", to: "14:00" }, null, null, null, null, null, null], note: "" }]);
  assert.deepEqual(ro.settings, { checks_per_person_hour: 22, roles: ["Drive-thru"], usual_week: [R("Person A", "6am-2pm")] }); assert.equal(ro.updated_at, "2026-12-31T00:00:00Z");
  assert.deepEqual(tidyRoster(undefined), { people: [], settings: { checks_per_person_hour: null }, updated_at: null }); assert.equal(tidyRoster({ settings: { checks_per_person_hour: -3 } }).settings.checks_per_person_hour, null);
  assert.deepEqual(rolesOf(ro), ["Opener", "Closer", "Shift lead", "Crew", "Baker", "Drive-thru"]); assert.deepEqual(rolesOf(null), ["Opener", "Closer", "Shift lead", "Crew", "Baker"]);
  assert.deepEqual(tidyActual({ days: [{ day: "2026-12-27", clocked_hours: "61.5", overtime_hours: 0, cost: null, net: 4100.2, checks: 512 }, { nope: 1 }] }), { days: [{ day: "2026-12-27", clocked_hours: 61.5, overtime_hours: 0, cost: null, net: 4100.2, checks: 512 }] });
  assert.equal(hm("06:30"), 390); assert.equal(hm("24:00"), 1440); assert.equal(hm("24:30"), null); assert.equal(hm("6"), null); assert.equal(hmText(390), "06:30"); assert.equal(hmText(1500), "01:00");
});
ok("what a day's usual is built from, in words: how many days, an early read under four, and a holiday said plainly", () => {
  const md = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const day = (more: any) => tidyDemand({ days: [{ day: "2027-01-08", holiday: null, n_days: 4, based_on: ["2026-12-11", "2026-12-18", "2026-12-04", "2026-12-25"], basis: "weekdays", hours: [{ hour: 7, checks: 50, sales: 400 }], ...more }] }).days[0];
  assert.equal(builtFrom(day({}), md), "Built from the last 4 Fridays on file, Dec 4 to Dec 25."); assert.equal(builtShort(day({})), "from 4 days");
  const three = day({ n_days: 3, based_on: ["2026-12-04", "2026-12-11", "2026-12-18"] });
  assert.equal(builtFrom(three, md), "Built from the last 3 Fridays on file, Dec 4 to Dec 18. An early read: 3 days."); assert.equal(builtShort(three), "from 3 days, early read");
  assert.equal(builtFrom(day({ n_days: 1, based_on: ["2026-12-18"] }), md), "Built from 1 Friday on file, Dec 18. An early read: 1 day."); assert.equal(builtShort(day({ n_days: 1 })), "from 1 day, early read");
  // a holiday built from ordinary days says so; built from the same holiday a year back says that instead
  assert.equal(builtFrom(day({ day: "2027-01-01", holiday: "New Year's Day" }), md), "Jan 1 is New Year's Day. Built from ordinary Fridays (the last 4 Fridays on file, Dec 4 to Dec 25). Holidays usually run differently.");
  assert.equal(builtFrom(day({ day: "2027-01-01", holiday: "New Year's Day", n_days: 1, based_on: ["2026-01-01"], basis: "same_holiday" }), md), "Jan 1 is New Year's Day, so this is built from the same holiday a year earlier, Jan 1, 2026, not from a usual Friday. An early read: 1 day.");
  assert.equal(builtFrom(day({ n_days: 1, based_on: ["2026-12-25"], basis: "holidays_only" }), md), "Built from 1 Friday on file, Dec 25. The only Fridays on file are holidays, so it may not look like a usual Friday. An early read: 1 day.");
  const none = day({ n_days: 0, based_on: [], basis: null, hours: [] }); assert.equal(builtFrom(none, md), "No Fridays are on file yet to build it from."); assert.equal(builtShort(none), ""); assert.equal(builtShort(null), "");
});
const WEEK = ["2027-01-03", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09"];
ok("labor as the week is built: hours, an estimated cost at the store's average pay, and its share of usual sales", () => {
  const rows = [R("Person A", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-1pm"), R("Person B", "2pm-10pm")], W = addUp(rows), w = warnings(rows, W);
  const D = tidyDemand({ days: WEEK.map((d) => flat(d, { 7: 100 }, 10)), rate: { hourly: 15, from: "2026-12-01", to: "2026-12-28" }, usual: { checks_per_labor_hour: 20, sales_per_labor_hour: 200, labor_share: 24.1, from: "2026-12-01", to: "2026-12-28" } });
  const L = laborOf(W, w, D, WEEK);
  assert.equal(L.hours, 55); assert.equal(L.cost, 825); assert.equal(L.sales, 7000); assert.equal(Math.round(L.share! * 100) / 100, 11.79); assert.equal(L.usualShare, 24.1); assert.deepEqual(L.over, [{ name: "Person A", hours: 47, over: 7 }]); assert.equal(L.overHours, 7);
  // a day missing from the answer: no share, rather than a share of six days
  const six = laborOf(W, w, tidyDemand({ days: WEEK.slice(1).map((d) => flat(d, { 7: 100 }, 10)), rate: { hourly: 15 } }), WEEK); assert.equal(six.cost, 825); assert.equal(six.sales, null); assert.equal(six.share, null);
  const none = laborOf(W, w, null, WEEK); assert.equal(none.hours, 55); assert.equal(none.cost, null); assert.equal(none.share, null); assert.equal(none.usualShare, null);
});
ok("planned next to worked", () => {
  const rows = [R("Person A", "6am-2pm", "7pm-5am")], W = addUp(rows), D = tidyDemand({ days: WEEK.slice(0, 2).map((d) => flat(d, { 7: 100 }, 10)) }), A = tidyActual({ days: [{ day: "2027-01-03", clocked_hours: 9.25, overtime_hours: 0.5, cost: 140, net: 980, checks: 96 }] });
  const P2 = plannedWorked(W, WEEK, D, A);
  assert.deepEqual(P2[0], { day: "2027-01-03", d: 0, planned: 8, clocked: 9.25, overtime: 0.5, cost: 140, net: 980, checks: 96, usualSales: 1000, usualChecks: 100, worked: true });
  // an overnight shift counts on the day it starts; a day not worked yet has nothing beside it
  assert.equal(P2[1].planned, 10); assert.equal(P2[1].worked, false); assert.equal(P2[1].clocked, null); assert.equal(P2[1].usualChecks, 100); assert.equal(P2[2].usualChecks, null);
  assert.equal(plannedWorked(W, WEEK, null, null).every((x) => !x.worked && x.usualSales == null), true);
});
ok("an open hour keeps the fewest people wanted, overnight with its own number at a store that never closes", () => {
  const open = (from: number, to: number, all = false) => ({ from, to, all_day: all, days: 8, hours: Array.from({ length: to - from }, (_, i) => from + i) }), day = (o: any, by: Record<number, number>) => tidyDemand({ days: [{ day: "2027-01-04", n_days: 8, based_on: [], basis: "weekdays", hours: Object.entries(by).map(([h, c]) => ({ hour: Number(h), checks: c, sales: c * 8 })), open: o }] }).days[0], none = Array(24).fill(0);
  // 2 AM has well under a visit: nobody was asked for before, one is now that the store is known to be open
  const all = day(open(0, 24, true), { 2: 0.4, 7: 60, 14: 26, 23: 3 }), L = dayNeeds(all, none, 25); assert.deepEqual([2, 7, 14, 23].map((h) => L[h].need), [1, 2, 1, 1]); assert.equal(L[2].word, "thin"); assert.equal(L.every((x) => x.need! >= 1), true);
  const M = dayNeeds(all, none, 25, leastOf({ checks_per_person_hour: null, least_night: 2 })); assert.deepEqual([2, 4, 5, 14, 21, 22].map((h) => M[h].need), [2, 2, 1, 1, 1, 2]);
  const two = dayNeeds(all, none, 25, leastOf({ checks_per_person_hour: null, least_on: 2 })); assert.deepEqual([2, 7, 14].map((h) => two[h].need), [2, 2, 2]); assert.deepEqual(daySpan(all, []), { from: 0, to: 1440 });
  // a store that closes: the night number never counts, and a shut hour asks for nobody
  const shut = day(open(5, 20), { 5: 0.3, 7: 60, 19: 2 }), N = dayNeeds(shut, none, 25, { on: 1, night: 3 }); assert.deepEqual([4, 5, 7, 19, 20, 23].map((h) => N[h].need), [0, 1, 2, 1, 0, 0]); assert.deepEqual(openHours(shut), [5, 19]); assert.deepEqual(daySpan(shut, []), { from: 4 * 60, to: 21 * 60 });
  // no hours on file, a holiday for one: as it was
  const old = day(undefined, { 7: 60, 20: 0.5 }); assert.equal(old.open, undefined); assert.equal(dayNeeds(old, none, 25)[20].need, 0); assert.equal(dayNeeds(day(open(5, 20), { 7: 60 }), none, null)[7].need, null);
  assert.deepEqual(tidyRoster({ settings: { least_on: 2, least_night: "3" } }).settings, { checks_per_person_hour: null, least_on: 2, least_night: 3 }); assert.deepEqual(tidyRoster({ settings: { least_on: 0, least_night: 99 } }).settings, { checks_per_person_hour: null });
});
ok("a person's usual shifts, this weekday first, then the store's most common", () => {
  const now = [R("Person A", "6am-2pm", "6am-2pm", "5am-1pm"), R("Person B", "2pm-10pm", "2pm-10pm", "2pm-10pm")], last = [R("person a", "5am-1pm", "6am-2pm"), R("Person C", "4:30am-11am")];
  assert.deepEqual(usualShifts("Person A", 2, [now, last]).map(short), ["5a-1p", "6a-2p", "2p-10p", "4:30a-11a"]);
  assert.deepEqual(usualShifts("Person A", 1, [now, last]).map(short), ["6a-2p", "5a-1p", "2p-10p", "4:30a-11a"]);
  assert.deepEqual(usualShifts("Somebody new", 0, [now, last], 2).map(short), ["6a-2p", "2p-10p"]); assert.deepEqual(usualShifts("Person A", 0, [[], []]), []);
});
ok("who is on the schedule and not in the roster, and the other way round", () => {
  const rows = [R("Person A", "6am-2pm"), R(" person b "), R("Person B"), R("", "6am-2pm"), R("Person D")], roster = [P("Person A"), P("Person C"), P("PERSON D")];
  assert.deepEqual(notInRoster(rows, roster), ["person b"]); assert.deepEqual(notOnWeek(rows, roster).map((p) => p.name), ["Person C"]);
});
console.log("schedule2 checks passed: " + n);
