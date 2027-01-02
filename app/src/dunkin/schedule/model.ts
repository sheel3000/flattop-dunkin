// The calendar's own arithmetic, with no screen in it so every rule can be checked on its own (app/test/schedule2.test.ts).
// What is saved never changes shape: a row is a name and seven texts. The calendar reads a text into shifts with the sheet's own reader,
// and writes a day back as clean text that the same reader reads to the same shifts. Text the reader can't read is never touched here.
// Names pass through and go nowhere else: nothing is logged or sent.
import { DAY3, DAYS, clock, h1, hw, hoursOf, readCell, type Row, type Shift, type Week } from "../schedule.ts";

// ---- a shift as text
/** "6am", "4:30pm", "12am" for midnight: the way the sheet is typed */
export const timeText = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
export const shiftText = (x: Shift) => timeText(x.s) + "-" + timeText(x.e) + (x.note ? " " + x.note : "");
const byStart = (a: Shift, b: Shift) => a.s - b.s || a.e - b.e;
const sameTimes = (a: Shift[], b: Shift[]) => a.length === b.length && a.every((x, i) => x.s === b[i].s && x.e === b[i].e);
/** A day's shifts as the text that is saved: "6am-10am, 4pm-8pm". Checked by reading it back; a note that would change the reading is left off */
export function cellText(shifts: Shift[]): string {
  const list = shifts.slice().sort(byStart); if (!list.length) return "";
  const text = list.map(shiftText).join(", "), back = readCell(text);
  if (back.kind === "work" && sameTimes(back.shifts, list)) return text;
  return list.map((x) => shiftText({ s: x.s, e: x.e })).join(", ");
}
/** The shifts in a cell as the reader reads them, each note with its capitals as typed. Nothing for a cell that is empty, off or not read */
export function shiftsIn(text: string): Shift[] {
  const c = readCell(text); if (c.kind !== "work") return [];
  const raw = text || "", low = raw.toLowerCase();
  return c.shifts.map((x) => { if (!x.note) return { s: x.s, e: x.e }; const at = low.indexOf(x.note); return { s: x.s, e: x.e, note: at >= 0 ? raw.slice(at, at + x.note.length) : x.note }; });
}
/** The calendar can change this cell: everything in it was read. A cell that was not read is fixed in the Sheet view and kept as typed */
export const canEdit = (text: string) => readCell(text).kind !== "bad";
export const isOff = (text: string) => readCell(text).kind === "off";

// ---- how long and where a shift can be
export const SNAP = 15, MIN_LEN = 15, MAX_LEN = 1440 - 15;
export const snap = (min: number, step = SNAP) => Math.round(min / step) * step;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The whole shift slid by some minutes: both ends move together, the start lands on a quarter hour and stays inside its own day */
export function slide(x: Shift, by: number): Shift { const len = x.e - x.s, s = clamp(snap(x.s + by), 0, 1440 - SNAP); return { ...x, s, e: s + len }; }
/** The start pulled earlier or later, the end staying put */
export function pullStart(x: Shift, by: number): Shift { return { ...x, s: clamp(snap(x.s + by), Math.max(0, x.e - MAX_LEN), Math.min(x.e - MIN_LEN, 1440 - SNAP)) }; }
/** The end pulled earlier or later, the start staying put. Past midnight is the next morning */
export function pullEnd(x: Shift, by: number): Shift { return { ...x, e: clamp(snap(x.e + by), x.s + MIN_LEN, x.s + MAX_LEN) }; }
/** A shift made to fit: start inside the day, at least a quarter hour long, under a full day */
export function fit(x: Shift): Shift { const s = clamp(Math.round(x.s), 0, 1440 - 1), e = clamp(Math.round(x.e), s + MIN_LEN, s + MAX_LEN); return x.note ? { s, e, note: x.note } : { s, e }; }

// ---- changes to the week. Each gives back new rows, or nothing when it can't be done (the cell was not read, or isn't there)
export type At = { i: number; d: number; k: number };
const put = (rows: Row[], i: number, d: number, text: string): Row[] => rows.map((r, x) => (x !== i ? r : { ...r, c: r.c.map((t, y) => (y === d ? text : t)) }));
const ok = (rows: Row[], i: number, d: number) => !!rows[i] && d >= 0 && d < 7 && canEdit(rows[i].c[d]);
/** Where a shift sits in its cell once the cell is written again, earliest first */
const place = (list: Shift[], x: Shift) => list.slice().sort(byStart).indexOf(x);
export function addShift(rows: Row[], i: number, d: number, x0: Shift): { rows: Row[]; k: number } | null {
  if (!ok(rows, i, d)) return null; const x = fit(x0), list = shiftsIn(rows[i].c[d]).concat([x]);
  return { rows: put(rows, i, d, cellText(list)), k: place(list, x) };
}
export function setShift(rows: Row[], at: At, x0: Shift): { rows: Row[]; k: number } | null {
  if (!ok(rows, at.i, at.d)) return null; const list = shiftsIn(rows[at.i].c[at.d]); if (!list[at.k]) return null;
  const x = fit({ ...x0, note: x0.note ?? list[at.k].note }); list[at.k] = x;
  return { rows: put(rows, at.i, at.d, cellText(list)), k: place(list, x) };
}
export function removeShift(rows: Row[], at: At): Row[] | null {
  if (!ok(rows, at.i, at.d)) return null; const list = shiftsIn(rows[at.i].c[at.d]); if (!list[at.k]) return null;
  return put(rows, at.i, at.d, cellText(list.filter((_, k) => k !== at.k)));
}
/** A shift carried to another person or another day with its times kept. copy leaves the first one where it was */
export function moveShift(rows: Row[], from: At, to: { i: number; d: number }, copy = false): { rows: Row[]; k: number } | null {
  if (!ok(rows, from.i, from.d) || !ok(rows, to.i, to.d)) return null; const x = shiftsIn(rows[from.i].c[from.d])[from.k]; if (!x) return null;
  if (from.i === to.i && from.d === to.d) return copy ? null : { rows, k: from.k };
  const out = copy ? rows : removeShift(rows, from); return out ? addShift(out, to.i, to.d, { ...x }) : null;
}
/** The same shift on other days for the same person. A day that already has it, or that was not read, is left alone. Gives back the days it went to */
export function copyToDays(rows: Row[], at: At, days: number[]): { rows: Row[]; went: number[] } {
  const x = rows[at.i] ? shiftsIn(rows[at.i].c[at.d])[at.k] : undefined, went: number[] = []; if (!x) return { rows, went };
  let out = rows;
  for (const d of days) { if (d === at.d || !ok(out, at.i, d)) continue; if (shiftsIn(out[at.i].c[d]).some((y) => y.s === x.s && y.e === x.e)) continue; const r = addShift(out, at.i, d, { ...x }); if (r) { out = r.rows; went.push(d); } }
  return { rows: out, went };
}
/** A whole cell set to these shifts: paste, a preset, or cleared with none */
export function setCell(rows: Row[], i: number, d: number, shifts: Shift[]): Row[] | null { return ok(rows, i, d) ? put(rows, i, d, cellText(shifts.map(fit))) : null; }
export function setOff(rows: Row[], i: number, d: number): Row[] | null { return ok(rows, i, d) ? put(rows, i, d, "OFF") : null; }

// ---- people: lines with the same name are one person
export const nameKey = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");
export type Who = { key: string; name: string; /** the lines on the sheet that are this person */ rows: number[]; hours: number; shifts: number };
export function people(rows: Row[], W: Week): Who[] {
  const by = new Map<string, Who>(), out: Who[] = [];
  rows.forEach((r, i) => { const k = nameKey(r.n), p = W.people[i]; let w = k ? by.get(k) : undefined; if (!w) { w = { key: k || "#" + i, name: r.n.trim(), rows: [], hours: 0, shifts: 0 }; if (k) by.set(k, w); out.push(w); } w.rows.push(i); w.hours += p ? p.hours : 0; w.shifts += p ? p.shifts : 0; });
  return out;
}

// ---- the roster
export type Window = { from: string; to: string };
export type RosterPerson = { id: string; name: string; role: string; max_hours: number | null; minor: boolean; /** Sunday first. Nothing means any time. The same time twice means off that day */ avail: (Window | null)[]; note: string; /** under 16. Asked only for a minor, because the legal hours differ; no birthday is kept */ under16?: boolean; /** the hours this person usually gets. Nothing means a fair share */ usual_hours?: number | null; /** may be drafted past 40 hours */ over40?: boolean };
export type RosterSettings = { checks_per_person_hour: number | null; /** the fewest people on in any open hour, and overnight. Nothing means one */ least_on?: number | null; least_night?: number | null; /** roles added to the short list */ roles?: string[]; /** the week saved as the usual one, in the shape of a saved schedule */ usual_week?: Row[] };
export type Roster = { people: RosterPerson[]; settings: RosterSettings; updated_at: string | null };
export const ROLES = ["Opener", "Closer", "Shift lead", "Crew", "Baker"];
const HM = /^(\d{1,2}):(\d{2})$/;
/** "06:30" to minutes from midnight, or nothing when it isn't a time */
export const hm = (t: string | null | undefined): number | null => { const m = HM.exec((t || "").trim()); if (!m) return null; const h = Number(m[1]), mm = Number(m[2]); return h > 24 || mm > 59 || (h === 24 && mm) ? null : h * 60 + mm; };
export const hmText = (min: number) => String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, "0") + ":" + String(((min % 60) + 60) % 60).padStart(2, "0");
const win = (x: any): Window | null => (x && typeof x === "object" && hm(x.from) != null && hm(x.to) != null ? { from: String(x.from), to: String(x.to) } : null);
const num0 = (x: any): number | null => (typeof x === "number" && isFinite(x) ? x : typeof x === "string" && x.trim() && isFinite(Number(x)) ? Number(x) : null);
const rowsIn = (x: any): Row[] => (Array.isArray(x) ? x.filter((r) => r && typeof r === "object").map((r: any) => ({ n: typeof r.n === "string" ? r.n : "", c: Array.from({ length: 7 }, (_, i) => (Array.isArray(r.c) && typeof r.c[i] === "string" ? r.c[i] : "")) })) : []);
/** Whatever the database answered, as a clean roster. Anything missing or misshapen becomes its plain default, so the screen never trips on it */
export function tidyRoster(x: any): Roster {
  const ppl: RosterPerson[] = (Array.isArray(x?.people) ? x.people : []).filter((p: any) => p && typeof p === "object" && typeof p.name === "string").map((p: any, i: number) => ({ id: typeof p.id === "string" && p.id ? p.id : "p" + i, name: p.name, role: typeof p.role === "string" ? p.role : "", max_hours: num0(p.max_hours), minor: p.minor === true, avail: Array.from({ length: 7 }, (_, d) => win(Array.isArray(p.avail) ? p.avail[d] : null)), note: typeof p.note === "string" ? p.note : "", ...(p.under16 === true ? { under16: true } : {}), ...(num0(p.usual_hours) ? { usual_hours: num0(p.usual_hours) } : {}), ...(p.over40 === true ? { over40: true } : {}) }));
  const s = x?.settings && typeof x.settings === "object" ? x.settings : {}, per = num0(s.checks_per_person_hour), usual = rowsIn(s.usual_week);
  const settings: RosterSettings = { checks_per_person_hour: per != null && per > 0 ? per : null };
  for (const k of ["least_on", "least_night"] as const) { const v = num0(s[k]); if (v != null && v >= 1 && v <= 20) settings[k] = Math.round(v); }
  if (Array.isArray(s.roles)) settings.roles = s.roles.filter((r: any) => typeof r === "string" && r.trim()).map((r: string) => r.trim());
  if (usual.length) settings.usual_week = usual;
  return { people: ppl, settings, updated_at: typeof x?.updated_at === "string" ? x.updated_at : null };
}
/** The short list of roles: the five it starts with, the ones he added, and any a person already has */
export function rolesOf(r: Roster | null): string[] { const out = ROLES.slice(), have = new Set(out.map((x) => x.toLowerCase())); for (const x of (r?.settings.roles || []).concat((r?.people || []).map((p) => p.role))) { const t = (x || "").trim(); if (t && !have.has(t.toLowerCase())) { have.add(t.toLowerCase()); out.push(t); } } return out; }
/** A job to hand out and not a person: "Opener 1", "Open shift 2" */
export const JOB = /^(opener|mid|closer|night|open shift) \d+$/i;
/** Names on the schedule that the roster doesn't have, each once, as typed */
export function notInRoster(rows: Row[], ppl: RosterPerson[]): string[] { const have = new Set(ppl.map((p) => nameKey(p.name))), seen = new Set<string>(), out: string[] = []; for (const r of rows) { const k = nameKey(r.n); if (k && !JOB.test(k) && !have.has(k) && !seen.has(k)) { seen.add(k); out.push(r.n.trim()); } } return out; }
/** Roster people with no line on this week's schedule */
export function notOnWeek(rows: Row[], ppl: RosterPerson[]): RosterPerson[] { const on = new Set(rows.map((r) => nameKey(r.n))); return ppl.filter((p) => nameKey(p.name) && !on.has(nameKey(p.name))); }
export const findPerson = (ppl: RosterPerson[], name: string) => { const k = nameKey(name); return k ? ppl.find((p) => nameKey(p.name) === k) || null : null; };
/** "6 AM to 2 PM", "Off", or nothing for any time */
export const windowWords = (w: Window | null) => { if (!w) return ""; const f = hm(w.from)!, t = hm(w.to)!; return f === t ? "Off" : clock(f, true) + " to " + clock(t, true); };
/** A shift sits inside a usual window. A window whose end is earlier than its start runs into the next morning */
export function inWindow(x: Shift, w: Window | null): boolean { if (!w) return true; const f = hm(w.from), t0 = hm(w.to); if (f == null || t0 == null) return true; if (f === t0) return false; const t = t0 < f ? t0 + 1440 : t0; return x.s >= f && x.e <= t; }

// ---- what is worth a second look. Said in words and marked quietly; nothing here stops a save
export type WarnKind = "over40" | "near40" | "max" | "rest" | "long" | "avail" | "double" | "days7" | "young" | "alone";
export type Warn = { kind: WarnKind; /** the line on the sheet */ i: number; /** the day and the shift in it, or nothing for the person's whole week */ d: number | null; k: number | null; /** two or three words for the mark */ tag: string; /** the plain line */ text: string; /** the official page a legal line was read on */ src?: { label: string; url: string } };
export type Warns = { list: Warn[]; /** by "line:day:shift" */ shift: Record<string, Warn[]>; /** by line, for the person's whole week */ row: Record<number, Warn[]>; over: { name: string; hours: number; over: number }[]; near: number };
export const OVER = 40, NEAR = 36, REST = 600, LONG = 600;
const named = (w: Who) => w.name || "Line " + (w.rows[0] + 1);
const fromTo = (s: number, e: number) => clock(s, true) + " to " + clock(e, true);
export function warnings(rows: Row[], W: Week, roster: RosterPerson[] = [], before: Row[] = [], /** the store's own fewest hours between two days' shifts, in minutes */ rest = REST): Warns {
  const list: Warn[] = [], over: Warns["over"] = []; let near = 0;
  const was = new Map<string, number>(); for (const r of before) { const k = nameKey(r.n), x = shiftsIn(r.c[6] || ""); if (k && x.length) was.set(k, Math.max(was.get(k) ?? -Infinity, ...x.map((q) => q.e - 1440))); }
  for (const w of people(rows, W)) {
    const who = named(w), p = findPerson(roster, w.name);
    if (w.hours > OVER) { over.push({ name: who, hours: w.hours, over: w.hours - OVER }); for (const i of w.rows) list.push({ kind: "over40", i, d: null, k: null, tag: "Over 40", text: who + ": " + hw(w.hours) + " this week, " + h1(w.hours - OVER) + " over 40." }); }
    else if (w.hours >= NEAR && !JOB.test(w.name)) { near++; for (const i of w.rows) list.push({ kind: "near40", i, d: null, k: null, tag: "Close to 40", text: who + ": " + hw(w.hours) + " this week, close to 40." }); }
    if (p && p.max_hours != null && p.max_hours > 0 && w.hours > p.max_hours) for (const i of w.rows) list.push({ kind: "max", i, d: null, k: null, tag: "Over maximum", text: who + ": " + hw(w.hours) + " this week, over their maximum of " + h1(p.max_hours) + "." });
    const all: { i: number; d: number; k: number; a: number; z: number; x: Shift }[] = [];
    for (const i of w.rows) rows[i].c.forEach((t, d) => shiftsIn(t).forEach((x, k) => all.push({ i, d, k, a: d * 1440 + x.s, z: d * 1440 + x.e, x })));
    all.sort((m, n) => m.a - n.a || m.z - n.z);
    for (const q of all) {
      if (q.z - q.a > LONG) list.push({ kind: "long", i: q.i, d: q.d, k: q.k, tag: "Long shift", text: who + ", " + DAY3[q.d] + ": a " + hw((q.z - q.a) / 60).replace(" hours", " hour") + " shift, " + fromTo(q.x.s, q.x.e) + "." });
      const a = p ? p.avail[q.d] : null;
      if (a && !inWindow(q.x, a)) list.push({ kind: "avail", i: q.i, d: q.d, k: q.k, tag: "Outside usual hours", text: who + ", " + DAY3[q.d] + ": " + fromTo(q.x.s, q.x.e) + (windowWords(a) === "Off" ? " is on a day they are usually off." : " is outside their usual " + windowWords(a) + ".") });
    }
    const z0 = was.get(w.key);
    if (z0 != null && all.length) { const q = all[0], gap = q.a - z0; if (gap < 0) list.push({ kind: "double", i: q.i, d: q.d, k: q.k, tag: "Twice at once", text: who + ": last Saturday's shift runs into " + DAYS[q.d] + "'s." }); else if (gap < rest) list.push({ kind: "rest", i: q.i, d: q.d, k: q.k, tag: "Short rest", text: who + ": last Sat ends " + clock(z0, true) + ", " + DAY3[q.d] + " starts " + clock(q.a, true) + ", " + hw(gap / 60) + " between." }); }
    let last = all[0];
    for (let j = 1; j < all.length; j++) {
      const q = all[j], gap = q.a - last.z;
      if (gap < 0) { const t = who + ", " + DAY3[q.d] + ": scheduled twice at the same time, " + fromTo(last.x.s, last.x.e) + (last.d !== q.d ? " from " + DAY3[last.d] : "") + " and " + fromTo(q.x.s, q.x.e) + "."; list.push({ kind: "double", i: q.i, d: q.d, k: q.k, tag: "Twice at once", text: t }, { kind: "double", i: last.i, d: last.d, k: last.k, tag: "Twice at once", text: t }); }
      else if (q.d !== last.d && gap < rest) { const t = who + ": " + DAY3[last.d] + " ends " + clock(last.z, true) + ", " + DAY3[q.d] + " starts " + clock(q.a, true) + ", " + hw(gap / 60) + " between."; list.push({ kind: "rest", i: q.i, d: q.d, k: q.k, tag: "Short rest", text: t }, { kind: "rest", i: last.i, d: last.d, k: last.k, tag: "Short rest", text: t }); }
      if (q.z > last.z) last = q;
    }
  }
  const shift: Warns["shift"] = {}, row: Warns["row"] = {};
  for (const x of list) { if (x.d == null) (row[x.i] ||= []).push(x); else (shift[x.i + ":" + x.d + ":" + x.k] ||= []).push(x); }
  return { list, shift, row, over, near };
}
/** The lines to read out, each once (a short rest or a double booking marks two shifts with the same words) */
export function warnLines(w: Warns): Warn[] { const seen = new Set<string>(), order: WarnKind[] = ["double", "young", "alone", "days7", "over40", "max", "rest", "avail", "long", "near40"]; return w.list.filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true))).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)); }

// ---- what the store usually does, and how many people that takes by the manager's own number
export type DemandHour = { hour: number; checks: number; sales: number };
/** basis says what the days in based_on are: ordinary same weekdays, the same holiday a year earlier, or same weekdays that are all holidays because nothing else is on file */
export type DemandDay = { day: string; weekday: number; holiday: string | null; n_days: number; based_on: string[]; basis: "weekdays" | "same_holiday" | "holidays_only" | "forecast" | null; hours: DemandHour[]; checks: number; sales: number;
  /** set when the day is planned on the forecast: the morning it was made, and what this page planned on before (the average of past weekdays) */ made?: string; before?: { hours: DemandHour[]; checks: number; sales: number };
  /** what was rung up, once the day is over */ came?: { hours: DemandHour[]; checks: number; sales: number };
  /** when the store is usually open that weekday, from the one source of store hours. Not there on a holiday, or before two such days are on file */ open?: Open };
export type Open = { from: number; /** the hour after the last one; past 24 is the next morning */ to: number; all: boolean; days: number; /** every open hour of that date, last night's stretch past midnight included */ hours: number[] };
export type Demand = { days: DemandDay[]; /** the same days 364 days earlier, where on file; checks is missing when only the day's total is on file */ last_year: { day: string; weekday: number; holiday: string | null; checks: number | null; sales: number | null }[]; rate: { hourly: number; from: string; to: string; days: number } | null; usual: { checks_per_labor_hour: number; sales_per_labor_hour: number; labor_share: number; from: string; to: string; days: number } | null };
const n0 = (x: any) => (typeof x === "number" && isFinite(x) ? x : typeof x === "string" && x.trim() && isFinite(Number(x)) ? Number(x) : 0);
const nn = (x: any): number | null => (x == null || x === "" || !isFinite(Number(x)) ? null : Number(x));
const day10 = (x: any) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : "");
const hoursIn = (x: any): DemandHour[] => (Array.isArray(x) ? x : []).filter((h: any) => h && Number(h.hour) >= 0 && Number(h.hour) < 24).map((h: any) => ({ hour: Math.floor(Number(h.hour)), checks: n0(h.checks), sales: n0(h.sales) }));
const totals = (hours: DemandHour[], x: any) => ({ hours, checks: x?.checks != null ? n0(x.checks) : hours.reduce((a, h) => a + h.checks, 0), sales: x?.sales != null ? n0(x.sales) : hours.reduce((a, h) => a + h.sales, 0) });
/** The day as it is planned on: the forecast where there is one, with the average of past weekdays kept as "before". Without one, the average, as it always was */
function planOn(d: DemandDay, raw: any): DemandDay {
  const f = raw?.forecast, hours = hoursIn(f?.hours), c = hoursIn(raw?.came?.hours), out: DemandDay = hours.length ? { ...d, ...totals(hours, f), basis: "forecast", made: day10(f.made), before: { hours: d.hours, checks: d.checks, sales: d.sales } } : d;
  const o = raw?.open, hs = (Array.isArray(o?.hours) ? o.hours : []).map(Number).filter((h: number) => h >= 0 && h < 24);
  const opened = o && hs.length ? { ...out, open: { from: n0(o.from), to: n0(o.to), all: o.all_day === true, days: Math.round(n0(o.days)), hours: hs } } : out;
  return c.length ? { ...opened, came: totals(c, raw.came) } : opened;
}
export function tidyDemand(x: any): Demand {
  const days: DemandDay[] = (Array.isArray(x?.days) ? x.days : []).filter((d: any) => d && typeof d === "object" && day10(d.day)).map((d: any) => { const hours = hoursIn(d.hours); return planOn({ day: day10(d.day), weekday: new Date(day10(d.day) + "T12:00:00Z").getUTCDay(), holiday: typeof d.holiday === "string" && d.holiday.trim() ? d.holiday.trim() : null, n_days: Math.max(0, Math.round(n0(d.n_days))), based_on: (Array.isArray(d.based_on) ? d.based_on : []).map(day10).filter(Boolean).sort(), basis: d.basis === "weekdays" || d.basis === "same_holiday" || d.basis === "holidays_only" ? d.basis : null, hours, checks: d.checks != null ? n0(d.checks) : hours.reduce((a, h) => a + h.checks, 0), sales: d.sales != null ? n0(d.sales) : hours.reduce((a, h) => a + h.sales, 0) }, d); });
  const r = x?.rate, u = x?.usual;
  return { days, last_year: (Array.isArray(x?.last_year) ? x.last_year : []).filter((d: any) => d && day10(d.day)).map((d: any) => ({ day: day10(d.day), weekday: new Date(day10(d.day) + "T12:00:00Z").getUTCDay(), holiday: typeof d.holiday === "string" && d.holiday.trim() ? d.holiday.trim() : null, checks: nn(d.checks), sales: nn(d.sales) })),
    rate: r && n0(r.hourly) > 0 ? { hourly: n0(r.hourly), from: day10(r.from), to: day10(r.to), days: Math.round(n0(r.days)) } : null,
    usual: u && typeof u === "object" ? { checks_per_labor_hour: n0(u.checks_per_labor_hour), sales_per_labor_hour: n0(u.sales_per_labor_hour), labor_share: n0(u.labor_share), from: day10(u.from), to: day10(u.to), days: Math.round(n0(u.days)) } : null };
}
/** Under four days is an early read: said wherever the expectation is shown */
export const EARLY = 4;
/** "from 4 days", "from 3 days, early read", or nothing when no day is on file */
export const builtShort = (x: DemandDay | null) => (x?.basis === "forecast" ? "forecast" : !x || !x.n_days ? "" : "from " + x.n_days + (x.n_days === 1 ? " day" : " days") + (x.n_days < EARLY ? ", early read" : ""));
/** What a day's usual is built from, in a sentence or two. md writes a date as "Dec 28" */
export function builtFrom(x: DemandDay, md: (d: string) => string): string {
  const wd = DAYS[x.weekday], a = x.based_on, span = a.length ? (a[0] === a[a.length - 1] ? md(a[0]) : md(a[0]) + " to " + md(a[a.length - 1])) : "", n = x.n_days, early = n < EARLY ? " An early read: " + (n === 1 ? "1 day" : n + " days") + "." : "";
  if (x.basis === "forecast") return "Forecast" + (x.made ? " made " + md(x.made) : "") + ", from this store's last weeks, the season and the same day last year." + (x.holiday ? " " + x.holiday + " is counted in." : "");
  if (!n) return "No " + wd + "s are on file yet to build it from.";
  if (x.basis === "same_holiday") return md(x.day) + " is " + (x.holiday || "a holiday") + ", so this is built from the same holiday a year earlier" + (a[0] ? ", " + md(a[0]) + ", " + a[0].slice(0, 4) : "") + ", not from a usual " + wd + "." + early;
  const last = (n === 1 ? "1 " + wd : "the last " + n + " " + wd + "s") + " on file" + (span ? ", " + span : "");
  if (x.basis === "holidays_only") return "Built from " + last + ". The only " + wd + "s on file are holidays, so it may not look like a usual " + wd + "." + early;
  if (x.holiday) return md(x.day) + " is " + x.holiday + ". Built from ordinary " + wd + "s (" + last + "). Holidays usually run differently." + early;
  return "Built from " + last + "." + early;
}
/** The answer's entry for one date of the week, or nothing */
export const demandDay = (D: Demand | null, day: string) => (D ? D.days.find((x) => x.day === day) || null : null);
/** A share written either way (0.241 or 24.1) as a percent */
export const asPct = (v: number | null | undefined) => (v == null || !isFinite(v) || v <= 0 ? null : v <= 1.5 ? v * 100 : v);
/** People needed in an hour: its usual transactions divided by transactions for each person in an hour, to the nearest whole person, never under one while there is anything to ring up */
export const needFor = (checks: number, per: number | null | undefined): number | null => (!per || per <= 0 ? null : checks >= 1 ? Math.max(1, Math.round(checks / per)) : 0);
/** The old line stays next to the forecast until this day, so the two can be compared. After it, it is still used for one thing: an hour that had a visit in it never drops under one person */
export const BEFORE_UNTIL = "2027-01-15";
export const showBefore = (today: string) => today <= BEFORE_UNTIL;
/** The test behind the switch (docs: README, "The schedule plans on the forecast"): every store and day of the weeks from Nov 1 to Dec 31, 2026, seen from the Sunday each week starts. Average miss, percent */
export const TEST = { from: "2026-11-01", to: "2026-12-31", day: 6.5, dayBefore: 8.3, hour: 18.6, hourBefore: 20.0, holiday: 8.7, holidayBefore: 13.7 };
/** Any day of the week planned on the forecast */
export const onForecast = (D: Demand | null, week?: string[]) => !!D && D.days.some((x) => x.basis === "forecast" && (!week || week.includes(x.day)));
export type HourLine = { h: number; checks: number; sales: number; on: number; /** the same hour on the old line, and what came, where there is one */ before?: number; came?: number; need: number | null; /** thin: a whole person short. heavy: a whole person over. Only said for an hour with transactions */ word: "" | "thin" | "heavy" };
/** The fewest people a manager wants on. Overnight is 10 PM to 5 AM, and it only counts at a store that is open then */
export type Least = { on: number; night: number };
export const LEAST: Least = { on: 1, night: 1 }, overnight = (h: number) => h >= 22 || h < 5;
export const leastOf = (s: RosterSettings | null | undefined): Least => { const on = s?.least_on || 1; return { on, night: s?.least_night || on }; };
export function dayNeeds(day: DemandDay | null, on: number[], per: number | null | undefined, least: Least = LEAST): HourLine[] {
  const open = new Set(day?.open?.hours || []), all = !!day?.open?.all;
  const c = Array(24).fill(0) as number[], s = Array(24).fill(0) as number[]; for (const h of day ? day.hours : []) { c[h.hour] += h.checks; s[h.hour] += h.sales; }
  const was = day?.before ? (Array(24).fill(0) as number[]) : null, came = day?.came ? (Array(24).fill(0) as number[]) : null; if (was) for (const h of day!.before!.hours) was[h.hour] += h.checks; if (came) for (const h of day!.came!.hours) came[h.hour] += h.checks;
  // fewer expected visits never take the last person off: an open hour, or one with a visit on either line, keeps the fewest the manager wants
  return c.map((checks, h) => { const n = day ? needFor(checks, per) : null, in_ = open.has(h) || checks >= 1 || (!!was && was[h] >= 1), need = n == null || !in_ ? n : Math.max(n, all && overnight(h) ? least.night : least.on), p = on[h] || 0; return { h, checks, sales: s[h], on: p, ...(was ? { before: was[h] } : {}), ...(came ? { came: came[h] } : {}), need, word: need == null || need < 1 ? "" : p <= need - 1 ? "thin" : p >= need + 1 ? "heavy" : "" }; });
}
const hr = (h: number) => (h % 12 || 12) + (h % 24 < 12 ? " AM" : " PM");
const onWord = (v: number) => (v <= 0 ? "no one on" : h1(v) + " on");
/** "7 AM: 3 on, about 4 needed" */
export const needLine = (x: HourLine) => hr(x.h) + ": " + onWord(x.on) + (x.need == null ? "" : ", about " + x.need + " needed");
/** The first and last hour the store is open that day, or with a transaction where its hours aren't on file */
export function openHours(day: DemandDay | null): [number, number] | null { if (day?.open) { const L = day.open.hours.concat(day.hours.filter((h) => h.checks >= 1).map((h) => h.hour)); return [Math.min(...L), Math.max(...L)]; } const hs = (day ? day.hours.concat(day.before?.hours || []) : []).filter((h) => h.checks >= 1).map((h) => h.hour); return hs.length ? [Math.min(...hs), Math.max(...hs)] : null; }
/** The stretch a day's timeline shows, in minutes from that day's midnight and on whole hours: from the store's first usual hour to its last, widened to hold every shift, with an hour of room each side where the day has it. Past 1440 is the next morning, shown only when a shift runs into it */
export function daySpan(day: DemandDay | null, shifts: Shift[], carriedTo = 0): { from: number; to: number } {
  const o = openHours(day), a: number[] = [], z: number[] = [];
  if (o) { a.push(o[0] * 60); z.push((o[1] + 1) * 60); } for (const x of shifts) { a.push(x.s); z.push(x.e); } if (carriedTo > 0) { a.push(0); z.push(carriedTo); }
  if (!a.length) return { from: 5 * 60, to: 22 * 60 };
  const end = Math.ceil(Math.max(...z) / 60) * 60, from = Math.max(0, Math.floor(Math.min(...a) / 60) * 60 - 60), to = end <= 1440 ? Math.min(1440, end + 60) : Math.min(48 * 60, end + 60);
  return { from, to: Math.max(to, from + 6 * 60) };
}

// ---- labor as the week is built
export type Labor = { hours: number; /** hours times the store's average pay: an estimate */ cost: number | null; rate: Demand["rate"]; /** the seven days' usual sales, when all seven are there */ sales: number | null; /** estimated cost as a percent of those sales */ share: number | null; usualShare: number | null; usual: Demand["usual"]; over: Warns["over"]; overHours: number; near: number };
export function laborOf(W: Week, warns: Warns, D: Demand | null, week: string[]): Labor {
  const rate = D ? D.rate : null, cost = rate ? W.hours * rate.hourly : null, ds = D ? week.map((d) => demandDay(D, d)) : [], sales = ds.length === 7 && ds.every((x) => x && x.hours.length) ? ds.reduce((a, x) => a + x!.sales, 0) : null;
  return { hours: W.hours, cost, rate, sales, share: cost != null && sales != null && sales > 0 ? (cost / sales) * 100 : null, usualShare: D && D.usual ? asPct(D.usual.labor_share) : null, usual: D ? D.usual : null, over: warns.over, overHours: warns.over.reduce((a, x) => a + x.over, 0), near: warns.near };
}

// ---- a person's usual shifts, for the quick choices
const sk = (x: Shift) => x.s + "-" + x.e;
/** The shifts this person works most, this weekday first, from the weeks given (this one, last week, the usual week). When they have few, the store's most common ones fill in */
export function usualShifts(name: string, d: number, weeks: Row[][], most = 4): Shift[] {
  const k = nameKey(name), mine = new Map<string, { x: Shift; n: number }>(), all = new Map<string, { x: Shift; n: number }>();
  const add = (m: Map<string, { x: Shift; n: number }>, x: Shift, n: number) => { const q = m.get(sk(x)); if (q) q.n += n; else m.set(sk(x), { x: { s: x.s, e: x.e }, n }); };
  for (const rows of weeks) for (const r of rows) r.c.forEach((t, day) => { for (const x of shiftsIn(t)) { add(all, x, 1); if (k && nameKey(r.n) === k) add(mine, x, day === d ? 3 : 1); } });
  const top = (m: Map<string, { x: Shift; n: number }>) => Array.from(m.values()).sort((a, b) => b.n - a.n || a.x.s - b.x.s || a.x.e - b.x.e).map((q) => q.x), out = top(mine).slice(0, most);
  for (const x of top(all)) { if (out.length >= most) break; if (!out.some((y) => sk(y) === sk(x))) out.push(x); }
  return out;
}

// ---- planned next to worked, for days already worked
export type Actual = { days: { day: string; clocked_hours: number | null; overtime_hours: number | null; cost: number | null; net: number | null; checks: number | null }[] };
export function tidyActual(x: any): Actual { return { days: (Array.isArray(x?.days) ? x.days : []).filter((d: any) => d && day10(d.day)).map((d: any) => ({ day: day10(d.day), clocked_hours: nn(d.clocked_hours), overtime_hours: nn(d.overtime_hours), cost: nn(d.cost), net: nn(d.net), checks: nn(d.checks) })) }; }
export type PlanDay = { day: string; d: number; /** hours on the schedule, by the day a shift starts */ planned: number; clocked: number | null; overtime: number | null; cost: number | null; net: number | null; checks: number | null; /** what the day was planned on: the forecast, or the average of past weekdays */ usualSales: number | null; usualChecks: number | null; worked: boolean; forecast?: boolean };
export function plannedWorked(W: Week, week: string[], D: Demand | null, A: Actual | null): PlanDay[] {
  return week.map((day, d) => { const a = A ? A.days.find((x) => x.day === day) || null : null, u = demandDay(D, day), has = !!u && u.hours.length > 0; return { day, d, planned: W.written[d], clocked: a ? a.clocked_hours : null, overtime: a ? a.overtime_hours : null, cost: a ? a.cost : null, net: a ? a.net : null, checks: a ? a.checks : null, usualSales: has ? u!.sales : null, usualChecks: has ? u!.checks : null, worked: !!a, ...(has && u!.basis === "forecast" ? { forecast: true } : {}) }; });
}

// ---- how a shift is said
/** "6a-2p" */
export const short = (x: Shift) => clock(x.s) + "-" + clock(x.e);
/** "6 AM to 2 PM", and "7 PM to 5 AM next day" */
export const long = (x: Shift) => fromTo(x.s, x.e) + (x.e > 1440 ? " next day" : "");
export const lenWords = (x: Shift) => hw(hoursOf(x));
export { hr as hourWord, onWord };
