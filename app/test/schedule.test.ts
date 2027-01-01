// Checks for the schedule sheet's arithmetic. Run: node app/test/schedule.test.ts
// Every name here is made up ("Person A"). Real names never go in this repo.
import assert from "node:assert/strict";
import { addUp, clock, forSave, holiday, readCell, readPaste, said, sheetDate, standOut, sunday, sundayFor, usual, type HourRow, type Row } from "../src/dunkin/schedule.ts";

let n = 0; const ok = (name: string, f: () => void) => { f(); n++; void name; };
const hm = (t: string) => { const c = readCell(t); assert.equal(c.kind, "work", t + " should read"); return c.shifts.map((x) => [x.s / 60, x.e / 60]); };

ok("the shift texts on the sheet", () => {
  assert.deepEqual(hm("6am-11am"), [[6, 11]]);
  assert.deepEqual(hm("5am-2pm"), [[5, 14]]);
  assert.deepEqual(hm("4:30am-11am"), [[4.5, 11]]);
  assert.deepEqual(hm("12pm-7pm"), [[12, 19]]);
  assert.deepEqual(hm("1-7pm"), [[13, 19]]);
  assert.deepEqual(hm("12-7pm"), [[12, 19]]);
  assert.deepEqual(hm("7pm-5am"), [[19, 29]]);
  assert.equal(said(readCell("7pm-5am")), "7p to 5a next day, 10 hrs");
  assert.equal(said(readCell("4:30am-11am")), "4:30a to 11a, 6.5 hrs");
});
ok("not working", () => {
  for (const t of ["OFF", "off", "Off ", "-", "--", "—", "x", "N/A", "req off", "Request Off", "R/O", "vacation", "PTO", "closed"]) assert.equal(readCell(t).kind, "off", t);
  for (const t of ["", "   "]) assert.equal(readCell(t).kind, "empty");
});
ok("am or pm taken from the other time, unless that runs the shift backwards", () => {
  assert.deepEqual(hm("11-7pm"), [[11, 19]]);
  assert.deepEqual(hm("8-5pm"), [[8, 17]]);
  assert.deepEqual(hm("5-2pm"), [[5, 14]]);
  assert.deepEqual(hm("9-5am"), [[21, 29]]);
  assert.deepEqual(hm("10-6am"), [[22, 30]]);
  assert.deepEqual(hm("12-5am"), [[0, 5]]);
  assert.deepEqual(hm("7pm-5"), [[19, 29]]);
  assert.deepEqual(hm("6am-2"), [[6, 14]]);
  assert.deepEqual(hm("6am-11"), [[6, 11]]);
  assert.deepEqual(hm("6am-12"), [[6, 12]]);
  assert.deepEqual(hm("8pm-12"), [[20, 24]]);
});
ok("other ways of writing the same thing", () => {
  assert.deepEqual(hm("6AM - 11AM"), [[6, 11]]);
  assert.deepEqual(hm("6 am to 11 am"), [[6, 11]]);
  assert.deepEqual(hm("6a-2p"), [[6, 14]]);
  assert.deepEqual(hm("6a.m.-2p.m."), [[6, 14]]);
  assert.deepEqual(hm("6:00am–2:30pm"), [[6, 14.5]]);
  assert.deepEqual(hm("6.30am-2pm"), [[6.5, 14]]);
  assert.deepEqual(hm("630am-2pm"), [[6.5, 14]]);
  assert.deepEqual(hm("1130am-7pm"), [[11.5, 19]]);
  assert.deepEqual(hm("06:00-14:00"), [[6, 14]]);
  assert.deepEqual(hm("0600-1400"), [[6, 14]]);
  assert.deepEqual(hm("5-13"), [[5, 13]]);
  assert.deepEqual(hm("22:00-06:00"), [[22, 30]]);
  assert.deepEqual(hm("noon-7pm"), [[12, 19]]);
  assert.deepEqual(hm("7pm-midnight"), [[19, 24]]);
  assert.deepEqual(hm("midnight-6am"), [[0, 6]]);
  assert.deepEqual(hm("5am-2pm DT"), [[5, 14]]);
  assert.equal(readCell("5am-2pm DT").shifts[0].note, "dt");
});
ok("two shifts in one cell", () => {
  assert.deepEqual(hm("6am-11am, 4pm-9pm"), [[6, 11], [16, 21]]);
  assert.deepEqual(hm("6am-11am/4pm-9pm"), [[6, 11], [16, 21]]);
  assert.deepEqual(hm("6am-11am / 4-9pm"), [[6, 11], [16, 21]]);
  assert.deepEqual(hm("6am-11am & 4pm-9pm"), [[6, 11], [16, 21]]);
  assert.equal(said(readCell("6am-11am, 4pm-9pm")), "6a to 11a, 5 hrs and 4p to 9p, 5 hrs");
});
ok("what can't be read is kept and named, never dropped", () => {
  for (const t of ["6-2", "10-6", "open-2pm", "6am-close", "morning", "6am", "25pm-3am", "6am-6am", "6:75am-2pm", "???"]) { const c = readCell(t); assert.equal(c.kind, "bad", t); assert.ok(c.bad.length > 0, t); assert.ok(c.why, t); }
  assert.equal(readCell("6-2").why, "Add am or pm");
  // the part that was read still counts, and the part that wasn't is named
  const c = readCell("6am-11am, later"); assert.equal(c.kind, "bad"); assert.deepEqual(c.shifts.map((x) => [x.s / 60, x.e / 60]), [[6, 11]]); assert.deepEqual(c.bad, ["later"]);
  const d = readCell("6am-2pm (30 min break)"); assert.equal(d.kind, "bad"); assert.equal(d.shifts.length, 1);
  assert.equal(readCell("5am-2am").long, true);
  assert.equal(readCell("5am-2pm").long, undefined);
});
ok("clock", () => { assert.equal(clock(0), "12a"); assert.equal(clock(720), "12p"); assert.equal(clock(270), "4:30a"); assert.equal(clock(1740), "5a"); assert.equal(clock(1320, true), "10 PM"); assert.equal(clock(-120, true), "10 PM"); });

const SHEET = ["\tSunday 1-3\tMonday 1-4\tTuesday 1-5\tWednesday 1-6\tThursday 1-7\tFriday 1-8\tSaturday 1-9", "Person A\t6am-11am\tOFF\t5am-2pm\t-\t4:30am-11am\t\t12pm-7pm", "Person B\tOFF\t1-7pm\t12-7pm\t7pm-5am\tOFF\t6am-11am, 4pm-9pm\tnights", "Person C\t\t\t\t\t\t\t"].join("\r\n");
ok("a pasted sheet with a heading row", () => {
  const p = readPaste(SHEET); assert.equal(p.header, true); assert.deepEqual(p.sunday, [1, 3]); assert.equal(p.rows.length, 3);
  assert.deepEqual(p.rows[0], { n: "Person A", c: ["6am-11am", "OFF", "5am-2pm", "-", "4:30am-11am", "", "12pm-7pm"] });
  assert.equal(p.rows[1].c[6], "nights"); assert.equal(readCell(p.rows[1].c[6]).kind, "bad");
  assert.deepEqual(p.rows[2], { n: "Person C", c: ["", "", "", "", "", "", ""] });
});
ok("a pasted sheet with no heading row", () => {
  const p = readPaste("Person A\t6am-11am\tOFF\t5am-2pm\t-\t4:30am-11am\t\t12pm-7pm\nPerson B\tOFF\t1-7pm");
  assert.equal(p.header, false); assert.equal(p.sunday, null); assert.equal(p.rows.length, 2); assert.equal(p.rows[0].c[6], "12pm-7pm"); assert.deepEqual(p.rows[1].c, ["OFF", "1-7pm", "", "", "", "", ""]);
});
ok("days and dates on two rows, a week that starts on Monday in the spreadsheet, and extra columns", () => {
  const p = readPaste(["Name\tRole\tSun\tMon\tTue\tWed\tThu\tFri\tSat\tTotal", "\t\t1/3\t1/4\t1/5\t1/6\t1/7\t1/8\t1/9\t", "Person A\tCrew\t6am-11am\t\t\t\t\t\t7pm-5am\t15"].join("\n"));
  assert.deepEqual(p.sunday, [1, 3]); assert.equal(p.rows.length, 1); assert.deepEqual(p.rows[0], { n: "Person A", c: ["6am-11am", "", "", "", "", "", "7pm-5am"] });
  const q = readPaste(["Name\tMon\tTue\tWed\tThu\tFri\tSat\tSun", "Person A\tm\tt\tw\tth\tf\tsa\tsu"].join("\n")); assert.deepEqual(q.rows[0].c, ["su", "m", "t", "w", "th", "f", "sa"]);
});
ok("a first person whose shifts have no am or pm is not taken for a row of dates, and a name that starts like a day is not a heading", () => {
  const p = readPaste(["\tSun\tMon\tTue\tWed\tThu\tFri\tSat", "Person A\t12-7\t12-7\t1-7\t2-10\t\t\t", "Person B\t6am-11am\t\t\t\t\t\t"].join("\n"));
  assert.equal(p.rows.length, 2); assert.equal(p.rows[0].n, "Person A"); assert.equal(p.sunday, null);
  const q = readPaste(["Monitor Person\t6am-11am\tOFF\tOFF\tOFF\tOFF\tOFF\tOFF", "Sunny Person\tOFF\t6am-11am", "Saturn Person\tOFF", "Friday Person\tOFF"].join("\n")); assert.equal(q.header, false); assert.equal(q.rows.length, 4);
});
ok("where a pasted sheet's dates say it belongs", () => { assert.equal(sundayFor([1, 3], "2026-12-27"), "2027-01-03"); assert.equal(sundayFor([12, 27], "2027-01-03"), "2026-12-27"); assert.equal(sundayFor([1, 4], "2026-12-27"), null); assert.equal(sunday("2026-12-31"), "2026-12-27"); assert.equal(sunday("2027-01-03"), "2027-01-03"); assert.equal(sheetDate("2027-01-03"), "1-3"); });

const R = (n: string, ...c: string[]): Row => ({ n, c: Array.from({ length: 7 }, (_, i) => c[i] || "") });
ok("who is on by hour, with half hours and a shift across midnight", () => {
  const w = addUp([R("Person A", "4:30am-11am"), R("Person B", "6am-11am", "7pm-5am"), R("Person C", "", "", "", "", "", "", "7pm-5am")]);
  assert.equal(w.on[0][4], 0.5); assert.equal(w.on[0][5], 1); assert.equal(w.on[0][6], 2); assert.equal(w.on[0][10], 2); assert.equal(w.on[0][11], 0);
  assert.equal(w.on[1][19], 1); assert.equal(w.on[1][23], 1); assert.equal(w.on[2][0], 1); assert.equal(w.on[2][4], 1); assert.equal(w.on[2][5], 0);
  assert.deepEqual(w.written, [11.5, 10, 0, 0, 0, 0, 10]); assert.deepEqual(w.worked, [11.5, 5, 5, 0, 0, 0, 5]); assert.equal(w.out, 5); assert.equal(w.overnight, true);
  assert.equal(w.hours, 31.5); assert.deepEqual(w.heads, [2, 1, 0, 0, 0, 0, 1]); assert.equal(w.shifts, 4);
  // every hour written is either inside the week or carried past Saturday night
  assert.equal(w.worked.reduce((a, b) => a + b, 0) + w.out, w.hours);
});
ok("last Saturday's overnight shift shows on this Sunday morning", () => {
  const w = addUp([R("Person A", "6am-11am")], [R("Person A", "", "", "", "", "", "", "7pm-5am"), R("Person B", "", "", "", "", "", "", "2pm-10pm")]);
  assert.equal(w.on[0][0], 1); assert.equal(w.on[0][4], 1); assert.equal(w.on[0][5], 0); assert.equal(w.carried, 5); assert.equal(w.worked[0], 10); assert.equal(w.hours, 5);
  assert.deepEqual(w.people[0].notes, ["Last Sat ends 5 AM, Sun starts 6 AM: 1 hour between"]);
});
ok("each person's week", () => {
  const w = addUp([R("Person A", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-3pm"), R("Person B", "2pm-10pm", "5am-1pm", "", "2pm-10pm", "", "6am-2pm"), R("Person C", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm", "6am-2pm"), R("Person D", "7pm-5am", "6am-11am"), R("Person E", "6am-2pm, 1pm-5pm", "huh")]);
  const [a, b, c, d, e] = w.people;
  assert.equal(a.hours, 41); assert.equal(a.over40, true); assert.equal(a.days, 5); assert.deepEqual(a.notes, []);
  assert.equal(b.over40, false); assert.deepEqual(b.notes, ["Sun ends 10 PM, Mon starts 5 AM: 7 hours between"]);
  assert.equal(c.hours, 40); assert.equal(c.over40, false);
  assert.deepEqual(d.notes, ["Sun ends 5 AM, Mon starts 6 AM: 1 hour between"]);
  assert.deepEqual(e.notes, ["Sun: two shifts overlap"]); assert.equal(e.unread, 1); assert.equal(w.unread, 1);
});
ok("what gets saved", () => { assert.deepEqual(forSave([R(" Person A ", " 6am-11am "), R(""), R("", "OFF"), R("Person B")]), [R("Person A", "6am-11am"), R("", "OFF"), R("Person B")]); });

const hours = (day: string, tx: number[], each = 10): HourRow[] => tx.map((t, h) => ["S", day, h, t, t * each] as HourRow);
ok("a weekday's usual: the same weekdays on file, averaged, and how many", () => {
  const flat = (v: number) => Array(24).fill(v);
  const u = usual([...hours("2026-12-15", flat(10)), ...hours("2026-12-22", flat(20)), ...hours("2026-12-29", flat(30)), ...hours("2026-12-30", flat(7))]);
  assert.deepEqual(u[2]!.days, ["2026-12-15", "2026-12-22", "2026-12-29"]); assert.equal(u[2]!.tx[7], 20); assert.equal(u[2]!.amt[7], 200); assert.equal(u[2]!.txDay, 480);
  assert.deepEqual(u[3]!.days, ["2026-12-30"]); assert.equal(u[3]!.tx[0], 7); assert.equal(u[0], null); assert.equal(u[6], null);
  assert.equal(usual(hours("2026-12-29", flat(1)).concat(hours("2026-12-22", flat(3))), 1)[2]!.tx[5], 1);
});
ok("a holiday is left out when an ordinary day is on file, and used and named when it is all there is", () => {
  assert.equal(holiday("2026-12-25"), "Christmas Day"); assert.equal(holiday("2026-12-24"), "Christmas Eve"); assert.equal(holiday("2027-01-01"), "New Year's Day"); assert.equal(holiday("2026-11-26"), "Thanksgiving"); assert.equal(holiday("2026-11-19"), null); assert.equal(holiday("2026-12-30"), null);
  const flat = (v: number) => Array(24).fill(v);
  const only = usual(hours("2026-12-25", flat(2))); assert.deepEqual(only[5]!.days, ["2026-12-25"]); assert.deepEqual(only[5]!.left, []);
  const both = usual([...hours("2026-12-18", flat(40)), ...hours("2026-12-25", flat(2))]); assert.deepEqual(both[5]!.days, ["2026-12-18"]); assert.deepEqual(both[5]!.left, ["2026-12-25"]); assert.equal(both[5]!.tx[9], 40);
});
ok("transactions for each person on, against the store's own usual", () => {
  const on = Array.from({ length: 7 }, () => Array(24).fill(0)), tx = Array(24).fill(0);
  for (let h = 6; h < 18; h++) { on[2][h] = 2; tx[h] = 40; } tx[7] = 190; tx[15] = 10; tx[3] = 6; tx[4] = 9; tx[20] = 12;
  const u = usual(hours("2026-12-29", tx)), s = standOut(on, u);
  assert.equal(s.typical, 25); assert.deepEqual(s.high.map((x) => [x.d, x.h, x.on, x.tx, x.each]), [[2, 7, 2, 190, 95]]); assert.deepEqual(s.low.map((x) => [x.d, x.h, x.each]), [[2, 15, 5]]);
  assert.deepEqual(s.none.map((x) => [x.d, x.h, x.h2, x.tx]), [[2, 3, 4, 15], [2, 20, undefined, 12]]);
  // one person on is the fewest a store can run on, so a quiet hour with one on is not called out
  for (let h = 6; h < 18; h++) on[2][h] = 1; on[2][7] = 1; const one = standOut(on, u); assert.equal(one.typical, 50); assert.deepEqual(one.low, []); assert.deepEqual(one.high.map((x) => x.h), [7]);
  assert.deepEqual(standOut(on, usual([])).high, []);
});
console.log("schedule checks passed: " + n);
