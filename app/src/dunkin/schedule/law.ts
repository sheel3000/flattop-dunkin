// The state rules a schedule can break, each with the official page it was read on (January 2, 2027), and the checks that use them.
// They warn, they never stop a save, and they are not legal advice. Only what could be read on an official page is here:
// where nothing was found for a state, that is said instead of guessed. No screen in this file, so app/test/draft.test.ts can check it as it is.
import { DAY3, clock, h1, hw, type Row, type Week } from "../schedule.ts";
import { findPerson, nameKey, people, shiftsIn, type RosterPerson, type Warn, type Warns } from "./model.ts";

export type Src = { label: string; url: string };
export const READ_ON = "January 2, 2027";
export const SRC = {
  ilRest: { label: "Illinois, 820 ILCS 140/2", url: "https://www.ilga.gov/ftp/ILCS/Ch%200820/Act%200140/082001400K2.html" },
  ilMeal: { label: "Illinois, 820 ILCS 140/3", url: "https://www.ilga.gov/ftp/ILCS/Ch%200820/Act%200140/082001400K3.html" },
  ilYoung: { label: "Illinois, 820 ILCS 206/25", url: "https://www.ilga.gov/ftp/ILCS/Ch%200820/Act%200206/082002060K25.html" },
  ilYoungMeal: { label: "Illinois, 820 ILCS 206/35", url: "https://ilga.gov/documents/legislation/ilcs/documents/082002060K35.htm" },
  inYoung: { label: "Indiana Code 22-2-18.1-17", url: "https://iga.in.gov/ic/2026/Title_22/Article_2/Chapter_18.1.pdf" },
  miYoung: { label: "Michigan, MCL 409.110", url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-409-110" },
  miOlder: { label: "Michigan, MCL 409.111", url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-409-111" },
  miMeal: { label: "Michigan, MCL 409.112", url: "https://www.legislature.mi.gov/Laws/MCL?objectName=MCL-409-112" },
  us: { label: "Federal, 29 CFR 570.35", url: "https://www.ecfr.gov/current/title-29/section-570.35" },
  usMeal: { label: "U.S. Labor Department, meal breaks by state", url: "https://www.dol.gov/agencies/whd/state/meal-breaks" },
} satisfies Record<string, Src>;
const NAMES: Record<string, string> = { IL: "Illinois", IN: "Indiana", MI: "Michigan" };
export const stateName = (s: string | null | undefined) => NAMES[s || ""] || "";

// ---- the calendar the rules turn on
const wd = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
const plus = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** The first Monday of September */
export const laborDay = (year: number) => { for (let n = 1; n < 8; n++) { const d = year + "-09-0" + n; if (wd(d) === 1) return d; } return year + "-09-01"; };
/** June 1 through Labor Day, when the evening limit for a person under 16 is 9 PM and not 7 PM */
export const summer = (d: string) => d >= d.slice(0, 4) + "-06-01" && d <= laborDay(Number(d.slice(0, 4)));
/** A first guess, which the manager can change for the week: school is out from June to mid August, and in the weeks that hold Christmas and New Year's Day */
export function schoolOutGuess(week: string): boolean { const end = plus(week, 6), y = week.slice(0, 4); return (week >= y + "-06-01" && end <= y + "-08-14") || (end >= y + "-12-25") || (week >= y + "-12-20") || week === y + "-01-01"; }

// ---- young people
export type YoungRule = { /** minutes from midnight a shift may start and must end by, for one day */ from: number; to: number; maxDay: number; maxWeek: number; maxDays: number; /** where each comes from */ hours: Src; day: Src; week: Src };
export const isUnder16 = (p: RosterPerson | null | undefined) => !!p && p.minor && p.under16 === true;
/** What the law allows this person on this date. Nothing for an adult, and nothing for a 16 or 17 year old where no limit was found (Illinois and Indiana) */
export function youngRule(p: RosterPerson | null | undefined, state: string | null, day: string, schoolOut: boolean): YoungRule | null {
  if (!p || !p.minor) return null; const d = wd(day), school = !schoolOut && d >= 1 && d <= 5;
  if (isUnder16(p)) {
    const s = state === "IL" ? SRC.ilYoung : state === "IN" ? SRC.inYoung : state === "MI" ? SRC.miYoung : SRC.us;
    // Michigan gives three hours a day for every day of a school week, the others for a school day. Its 8 hours is the federal one
    return { from: 420, to: summer(day) ? 1260 : 1140, maxDay: school || (state === "MI" && !schoolOut) ? 3 : 8, maxWeek: schoolOut ? 40 : 18, maxDays: 7, hours: s, day: state === "MI" && schoolOut ? SRC.us : s, week: s };
  }
  if (state === "MI") return { from: 360, to: d === 5 || d === 6 || schoolOut ? 1410 : 1350, maxDay: 10, maxWeek: schoolOut ? 48 : 24, maxDays: 6, hours: SRC.miOlder, day: SRC.miOlder, week: SRC.miOlder };
  return null;
}
/** School itself. Nobody under 16 works during it by law; the draft keeps every minor out of it, and the clock hours are a guess */
export const SCHOOL = { from: 480, to: 900 };

// ---- seven days in a row
const DAY = 1440, FULL = 24 * 60;
/** Stretches of work with never a full 24 hours off, as [first minute, last minute, days with a shift starting in it], minutes counted from this Sunday's midnight */
export function stretches(list: { a: number; z: number }[]): { a: number; z: number; days: number }[] {
  const L = list.slice().sort((p, q) => p.a - q.a), out: { a: number; z: number; set: Set<number> }[] = [];
  for (const x of L) { const o = out[out.length - 1], d = Math.floor(x.a / DAY); if (o && x.a - o.z < FULL) { o.z = Math.max(o.z, x.z); o.set.add(d); } else out.push({ a: x.a, z: x.z, set: new Set([d]) }); }
  return out.map((o) => ({ a: o.a, z: o.z, days: o.set.size }));
}
/** The most days in a row with a shift, and whether any seven days go by with no full day off */
export function noDayOff(list: { a: number; z: number }[]): { run: number; end: number } | null {
  const days = Array.from(new Set(list.map((x) => Math.floor(x.a / DAY)))).sort((a, b) => a - b); let run = 0, best = 0, end = 0;
  days.forEach((d, i) => { run = i && days[i - 1] === d - 1 ? run + 1 : 1; if (run > best) { best = run; end = d; } });
  if (best >= 7) return { run: best, end };
  const s = stretches(list).find((x) => x.z - x.a > 6 * DAY); return s ? { run: s.days, end: Math.floor((s.z - 1) / DAY) } : null;
}

export type LawLine = { t: string; src: Src };
/** What to plan for, said once for the week and not as a warning on each shift */
export function breakLines(rows: Row[], roster: RosterPerson[], state: string | null): LawLine[] {
  let long = 0, twelve = 0, young = 0; for (const r of rows) { const p = findPerson(roster, r.n); for (const c of r.c) for (const x of shiftsIn(c)) { const len = x.e - x.s; if (len >= 450) long++; if (len >= 720) twelve++; if (p?.minor && len > 300 && (state === "MI" || isUnder16(p))) young++; } }
  const out: LawLine[] = [], n = (k: number) => k + (k === 1 ? " shift" : " shifts");
  if (state === "IL" && long) out.push({ t: n(long) + (long === 1 ? " is" : " are") + " 7.5 hours or longer. Each needs a 20 minute meal break that starts within the first 5 hours." + (twelve ? " " + n(twelve) + " of 12 hours or more " + (twelve === 1 ? "needs" : "need") + " a second one." : ""), src: SRC.ilMeal });
  if (young && state === "MI") out.push({ t: n(young) + " over 5 hours for someone under 18. Each needs a 30 minute break by the fifth hour.", src: SRC.miMeal });
  if (young && state === "IL") out.push({ t: n(young) + " over 5 hours for someone under 16. Each needs a 30 minute break by the fifth hour.", src: SRC.ilYoungMeal });
  if (state === "IN" || state === "MI") out.push({ t: stateName(state) + " isn't on the federal list of states with a meal break rule for adults (list dated January 1, 2023).", src: SRC.usMeal });
  return out;
}

/** Everything the law and plain care say about this week, in the same shape as the page's other warnings so the marks land on the same shifts */
export function lawWarnings(rows: Row[], W: Week, roster: RosterPerson[], before: Row[], state: string | null, ds: string[], schoolOut: boolean): Warn[] {
  const out: Warn[] = [], was = new Map<string, { a: number; z: number }[]>();
  for (const r of before) { const k = nameKey(r.n); if (!k) continue; r.c.forEach((t, d) => shiftsIn(t).forEach((x) => { const L = was.get(k) || []; L.push({ a: (d - 7) * DAY + x.s, z: (d - 7) * DAY + x.e }); was.set(k, L); })); }
  // grown-ups on, by quarter hour, for a minor left alone
  const adults = new Int16Array(8 * 96); for (const r of before) { const p = findPerson(roster, r.n); if (!p?.minor) for (const x of shiftsIn(r.c[6] || "")) for (let q = 96; q < Math.ceil(x.e / 15); q++) adults[q - 96]++; }
  rows.forEach((r) => { const p = findPerson(roster, r.n); if (p?.minor) return; r.c.forEach((t, d) => shiftsIn(t).forEach((x) => { for (let q = d * 96 + Math.ceil(x.s / 15); q < d * 96 + Math.floor(x.e / 15); q++) adults[q]++; })); });
  for (const w of people(rows, W)) {
    const who = w.name || "Line " + (w.rows[0] + 1), p = findPerson(roster, w.name), all: { i: number; d: number; k: number; s: number; e: number }[] = [];
    for (const i of w.rows) rows[i].c.forEach((t, d) => shiftsIn(t).forEach((x, k) => all.push({ i, d, k, s: x.s, e: x.e })));
    if (!all.length) continue;
    const off = noDayOff((w.name ? was.get(w.key) || [] : []).concat(all.map((x) => ({ a: x.d * DAY + x.s, z: x.d * DAY + x.e }))));
    if (off && off.end >= 0) { const il = state === "IL" && w.hours > 20; for (const i of w.rows) out.push({ kind: "days7", i, d: null, k: null, tag: "No day off", text: who + ": " + off.run + " days in a row without a full day off" + (off.end < 6 ? ", up to " + DAY3[off.end] : "") + "." + (il ? " Illinois asks for 24 hours of rest in every 7 days for anyone over 20 hours a week." : ""), src: il ? SRC.ilRest : undefined }); }
    if (!p?.minor) continue;
    const byDay = new Map<number, number>();
    for (const x of all) {
      byDay.set(x.d, (byDay.get(x.d) || 0) + (x.e - x.s) / 60); const r = youngRule(p, state, ds[x.d], schoolOut), at = { i: x.i, d: x.d, k: x.k };
      if (r && (x.s < r.from || x.e > r.to)) out.push({ kind: "young", ...at, tag: "Too early or late", text: who + ", " + DAY3[x.d] + ": " + clock(x.s, true) + " to " + clock(x.e, true) + ". " + (isUnder16(p) ? "Under 16" : "At 16 and 17") + " the hours are " + clock(r.from, true) + " to " + clock(r.to, true) + (isUnder16(p) ? "" : " for students") + ".", src: r.hours });
      if (isUnder16(p) && !schoolOut && wd(ds[x.d]) >= 1 && wd(ds[x.d]) <= 5 && x.s < SCHOOL.to && x.e > SCHOOL.from) out.push({ kind: "young", ...at, tag: "School hours", text: who + ", " + DAY3[x.d] + ": " + clock(x.s, true) + " to " + clock(x.e, true) + " looks like school hours. Nobody under 16 can work then.", src: SRC.us });
      let alone = 0; for (let q = x.d * 96 + Math.ceil(x.s / 15); q < x.d * 96 + Math.floor(x.e / 15); q++) if (!adults[q]) alone++;
      if (alone) out.push({ kind: "alone", ...at, tag: "No adult on", text: who + ", " + DAY3[x.d] + ": " + hw(alone / 4) + " with no adult on." + (state === "IL" && isUnder16(p) ? " Illinois asks for someone 21 or older on site with anyone under 16." : ""), src: state === "IL" && isUnder16(p) ? SRC.ilYoungMeal : undefined });
    }
    const first = youngRule(p, state, ds[0], schoolOut); if (!first) continue;
    for (const [d, h] of byDay) { const r = youngRule(p, state, ds[d], schoolOut)!; if (h > r.maxDay + 1e-9) { const x = all.find((q) => q.d === d)!; out.push({ kind: "young", i: x.i, d, k: x.k, tag: "Too many hours", text: who + ", " + DAY3[d] + ": " + hw(h) + ". The most " + (isUnder16(p) ? "under 16" : "at 16 and 17") + " is " + hw(r.maxDay) + (r.maxDay === 3 ? " on a school day" : " a day") + ".", src: r.day }); } }
    if (w.hours > first.maxWeek + 1e-9) for (const i of w.rows) out.push({ kind: "young", i, d: null, k: null, tag: "Too many hours", text: who + ": " + hw(w.hours) + " this week. The most " + (isUnder16(p) ? "under 16" : "at 16 and 17") + " is " + h1(first.maxWeek) + (schoolOut ? " with school out." : " in a school week."), src: first.week });
    if (state === "MI" && !isUnder16(p) && w.hours / byDay.size > 8 + 1e-9) for (const i of w.rows) out.push({ kind: "young", i, d: null, k: null, tag: "Too many hours", text: who + ": " + h1(w.hours / byDay.size) + " hours a day on average. The most at 16 and 17 is 8.", src: first.week });
    if (byDay.size > first.maxDays) for (const i of w.rows) out.push({ kind: "young", i, d: null, k: null, tag: "Too many days", text: who + ": " + byDay.size + " days this week. The most at 16 and 17 is " + first.maxDays + ".", src: first.week });
  }
  return out;
}
/** The page's own warnings and these, as one list with one set of marks */
export function withLaw(w: Warns, law: Warn[]): Warns {
  const shift: Warns["shift"] = { ...w.shift }, row: Warns["row"] = { ...w.row };
  for (const x of law) { if (x.d == null) row[x.i] = (row[x.i] || []).concat([x]); else { const k = x.i + ":" + x.d + ":" + x.k; shift[k] = (shift[k] || []).concat([x]); } }
  return { ...w, list: w.list.concat(law), shift, row };
}
