// The stretch of days a page shows: one day, a week (Monday to Sunday), a calendar month, or any range. The date arithmetic only: no state, no screen, no imports,
// so app/test/period.test.ts can read it as it is. Every date is a plain "2026-12-30"; no time zone is involved.

export type Kind = "day" | "week" | "month" | "range";
export type Period = { k: Kind; from: string; to: string };
export type Stretch = { from: string; to: string; /** in words, as the picker writes it */ label: string };
/** A period as a page reads it */
export type View = Period & {
  /** calendar days from "from" to "to" */ days: number; /** those of them with sales on file */ have: string[]; /** the last of them: what S.day is */ last: string;
  /** "Dec 2026", "Dec 1 to 14", "Wed, Dec 30" */ label: string; /** the same, as short as it goes, for a phone's top bar */ short: string;
  /** "14 of 31 days" when the month or week isn't over, or a day in it isn't on file. null when it is whole */ partial: string | null;
  /** what it is held against: the stretch just before, and a year before */ prev: Stretch; year: Stretch;
  /** set when the page can't do what was picked and shows something near it instead: the words to say so */ instead: string | null;
};
const KINDS: Kind[] = ["day", "week", "month", "range"];
const D = (d: string) => new Date(d + "T12:00:00Z"), iso = (x: Date) => x.toISOString().slice(0, 10), fmt = (d: string, o: Intl.DateTimeFormatOptions) => D(d).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const addDays = (d: string, n: number) => { const x = D(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
/** Days from a to z, both counted */
export const length = (a: string, z: string) => Math.round((D(z).getTime() - D(a).getTime()) / 864e5) + 1;
/** The Monday of a day's week, as everywhere in the app */
export const weekStart = (d: string) => addDays(d, -((D(d).getUTCDay() + 6) % 7));
export const monthStart = (d: string) => d.slice(0, 7) + "-01";
export const monthEnd = (d: string) => { const x = D(monthStart(d)); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return iso(x); };
/** The first of the month n months on */
export const addMonths = (d: string, n: number) => { const x = D(monthStart(d)); x.setUTCMonth(x.getUTCMonth() + n); return iso(x); };
/** The same date n months on, or that month's last day when it has no such date (Feb 29, the 31st) */
const sameDate = (d: string, n: number) => { const m = addMonths(d, n), z = monthEnd(m), x = m.slice(0, 8) + d.slice(8); return x > z ? z : x; };

/** The period of a kind that holds a day. A range can't be made from one day: it is the 7 days ending on it */
export const holding = (k: Kind, d: string): Period => (k === "week" ? { k, from: weekStart(d), to: addDays(weekStart(d), 6) } : k === "month" ? { k, from: monthStart(d), to: monthEnd(d) } : k === "range" ? { k, from: addDays(d, -6), to: d } : { k: "day", from: d, to: d });
const real = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(D(d).getTime()) && iso(D(d)) === d;

// ---- the address: when=2026-12-30 (a day), when=w2026-12-28 (its week), when=2026-12 (a month), when=2026-12-01_2026-12-14 (a range)
export const write = (p: Period) => (p.k === "month" ? p.from.slice(0, 7) : p.k === "week" ? "w" + p.from : p.k === "range" ? p.from + "_" + p.to : p.to);
export function read(t: string | null | undefined): Period | null {
  const s = String(t || ""); if (/^\d{4}-\d{2}$/.test(s)) return real(s + "-01") ? holding("month", s + "-01") : null;
  if (s[0] === "w") return real(s.slice(1)) ? holding("week", s.slice(1)) : null;
  const [a, z] = s.split("_"); if (!real(a)) return null; if (z == null) return holding("day", a);
  return real(z) ? { k: "range", from: a < z ? a : z, to: a < z ? z : a } : null;
}

// ---- in words
const yr = (d: string) => ", " + d.slice(0, 4), m = (d: string) => fmt(d, { month: "short", day: "numeric" });
/** ref: the latest day on file. A year is written only when it isn't that day's year, or when the stretch crosses into another */
export function label(p: Period, ref = ""): string {
  const { from: a, to: z } = p, other = z.slice(0, 4) !== ref.slice(0, 4);
  if (p.k === "month") return fmt(a, { month: "short", year: "numeric" });
  if (a === z) return fmt(z, { weekday: "short", month: "short", day: "numeric" }) + (other ? yr(z) : "");
  if (a.slice(0, 4) !== z.slice(0, 4)) return m(a) + yr(a) + " to " + m(z) + yr(z);
  return m(a) + " to " + (a.slice(0, 7) === z.slice(0, 7) ? String(Number(z.slice(8))) : m(z)) + (other ? yr(z) : "");
}
export function short(p: Period, ref = ""): string {
  const { from: a, to: z } = p, y = (d: string) => " '" + d.slice(2, 4);
  if (p.k === "month") return label(p, ref); if (a === z) return z.slice(0, 4) === ref.slice(0, 4) ? label(p, ref) : m(z) + yr(z);
  if (a.slice(0, 4) !== z.slice(0, 4)) return m(a) + y(a) + " to " + m(z) + y(z);
  return label({ ...p, k: "range" }, z) + (z.slice(0, 4) === ref.slice(0, 4) ? "" : y(z));
}

// ---- what it is held against
/** A year before. A day, a week and a range: 364 days back, so each day meets the same weekday. A month: the same dates */
export const yearBefore = (p: Period): { from: string; to: string } => (p.k === "month" ? { from: sameDate(p.from, -12), to: p.to === monthEnd(p.to) ? monthEnd(addMonths(p.to, -12)) : sameDate(p.to, -12) } : { from: addDays(p.from, -364), to: addDays(p.to, -364) });
/** Just before. A day: the same weekday a week before. A week: the same days of the week before. A month: the month before, or its first 14 days while only 14 are in. A range: as many days, right before it */
export function justBefore(p: Period): { from: string; to: string } {
  if (p.k === "day" || p.k === "week") return { from: addDays(p.from, -7), to: addDays(p.to, -7) };
  if (p.k === "month") return { from: addMonths(p.from, -1), to: p.to === monthEnd(p.to) ? addDays(p.from, -1) : sameDate(p.to, -1) };
  const n = length(p.from, p.to); return { from: addDays(p.from, -n), to: addDays(p.from, -1) };
}

// ---- against the days on file (all: every day on file, oldest first)
const inside = (all: string[], a: string, z: string) => all.filter((d) => d >= a && d <= z);
/** The last day on file in it, or "" when there is none: then it can't be picked */
export const lastIn = (p: Period, all: string[]) => { for (let i = all.length - 1; i >= 0; i--) { if (all[i] < p.from) return ""; if (all[i] <= p.to) return all[i]; } return ""; };
/** One step of whatever is picked, over what isn't on file. null when there is nothing that way */
export function step(p: Period, by: 1 | -1, all: string[]): Period | null {
  const first = all[0] || "", latest = all[all.length - 1] || ""; if (!first) return null;
  if (p.k === "day") { const d = by > 0 ? all.find((x) => x > p.to) : all.filter((x) => x < p.from).pop(); return d ? holding("day", d) : null; }
  if (p.k === "range") {
    // whole months move by months, so October to December steps to July to September; anything else moves by its own length, and stops flush with the first or the latest day
    const whole = p.from.slice(8) === "01" && p.to === monthEnd(p.to), n = length(p.from, p.to), mm = whole ? (Number(p.to.slice(0, 4)) - Number(p.from.slice(0, 4))) * 12 + Number(p.to.slice(5, 7)) - Number(p.from.slice(5, 7)) + 1 : 0;
    let a = whole ? addMonths(p.from, mm * by) : addDays(p.from, n * by), z = whole ? monthEnd(addMonths(p.to, mm * by)) : addDays(p.to, n * by);
    if (by > 0) { if (p.to >= latest) return null; if (z > latest) { z = latest; a = whole && a <= latest ? a : addDays(z, 1 - n); } } else { if (p.from <= first) return null; if (a < first) { a = first; z = addDays(a, n - 1); } }
    const q: Period = { k: "range", from: a, to: z }; return lastIn(q, all) ? q : null;
  }
  const d = by > 0 ? all.find((x) => x > p.to) : all.filter((x) => x < p.from).pop(); return d ? holding(p.k, d) : null;
}
const WORD: Record<Kind, string> = { day: "day", week: "week", month: "month", range: "dates" };
/** What a page can do, in words: "By month only", "One day at a time", "By day or month". "" when it can do everything */
export const only = (can: Kind[]) => { const c = KINDS.filter((k) => can.includes(k)); return c.length === 4 || !c.length ? "" : c.length === 1 ? (c[0] === "day" ? "One day at a time" : "By " + WORD[c[0]] + " only") : "By " + c.slice(0, -1).map((k) => WORD[k]).join(", ") + " or " + WORD[c[c.length - 1]]; };
/** The period nearest to what was picked that a page can do. A page that takes a range can show any stretch as it is */
export function near(p: Period, can: Kind[], day: string): Period {
  if (can.includes(p.k)) return p; if (can.includes("range")) return { ...p, k: "range" };
  const long = length(p.from, p.to) > 7, order: Kind[] = long ? ["month", "week", "day"] : p.k === "day" ? ["day", "week", "month"] : ["week", "day", "month"];
  return holding(order.find((k) => can.includes(k)) || "day", day);
}
/** What was picked, as a page that can do these kinds reads it. It never runs past the latest day on file */
export function view(p: Period, all: string[], can: Kind[] = KINDS): View {
  const latest = all[all.length - 1] || p.to, pickedLast = lastIn(p, all) || latest, q = near(p, can, pickedLast), moved = q.from !== p.from || q.to !== p.to, to = q.to > latest && q.from <= latest ? latest : q.to, r: Period = { k: q.k, from: q.from, to };
  const have = inside(all, r.from, r.to), of = length(q.from, q.k === "range" ? to : q.to), y = yearBefore(r), b = justBefore(r), L = label(q.k === "week" || q.k === "month" ? q : r, latest);
  const say = (s: { from: string; to: string }): Stretch => ({ ...s, label: label({ k: r.k === "month" && s.from.slice(8) === "01" && s.to === monthEnd(s.to) ? "month" : r.k === "month" ? "range" : r.k, ...s }, latest) });
  return { ...r, days: length(r.from, r.to), have, last: have[have.length - 1] || "", label: L, short: short(q.k === "week" || q.k === "month" ? q : r, latest), partial: have.length < of ? have.length + " of " + of + " days" : null, prev: say(b), year: say(y), instead: moved ? only(can) + " here: showing " + L : null };
}

/** The quick picks. They count from the latest day on file, not from the clock, so "This month" on the 1st is still the month that has days in it */
export function quick(latest: string, first: string, today = ""): { l: string; p: Period }[] {
  const r = (from: string, to: string): Period => ({ k: "range", from: from < first ? first : from, to });
  return [{ l: today && addDays(today, -1) === latest ? "Yesterday" : "Latest day", p: holding("day", latest) }, { l: "Last 7 days", p: r(addDays(latest, -6), latest) }, { l: "Last 28 days", p: r(addDays(latest, -27), latest) }, { l: "This month", p: holding("month", latest) }, { l: "Last month", p: holding("month", addMonths(latest, -1)) }, { l: "Last 3 months", p: r(addMonths(latest, -2), latest) }, { l: latest.slice(0, 4) === (today || latest).slice(0, 4) ? "This year" : "All of " + latest.slice(0, 4), p: r(latest.slice(0, 4) + "-01-01", latest) }].filter((x) => x.p.to >= first) as { l: string; p: Period }[];
}
/** A period that starts or ends the same, whatever it is called */
export const sameP = (a: Period, b: Period) => a.k === b.k && a.from === b.from && a.to === b.to;
