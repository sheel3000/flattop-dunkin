// What overtime costs, when it is worth a part-timer, and what that would save: the arithmetic behind Labor > Overtime. The numbers come from dunkin_overtime_cost() (store totals, no names).
// An overtime hour is paid at one and a half times the plain rate. Somebody works the hour either way, so only the half on top can be saved, and only when the store's total hours stay the same.
// No imports that run, so app/test/otcost.test.ts can read this file as it is.
export type Period = "Week" | "Month" | "Year";
export type Ans = { allowed: boolean; none?: boolean; to: string; week: [string, string]; month: [string, string]; year: [string, string]; states: string[]; columns: string[]; stores: (string | number | (number | null)[] | null)[][]; /** first of the month, overtime hours, the extra in dollars, days on file */ months: [string, number, number, number][]; /** stores with a manager clock nobody has explained */ unsure: string[] };
export type Row = { code: string; rate: number; week_ot: number | null; week_hours: number | null; month_ot: number | null; month_hours: number | null; year_ot: number | null; year_hours: number | null; /** the last 12 full weeks */ ot_per_week: number; weekly: number[] };
/** What a store's own page says ("What we'd do here"): its overtime hours a week and the half rate. Where it has them they win, so the two pages never disagree */
export type Page = { ot?: number; half?: number };

export const rowsOf = (d: Ans): Row[] => (d.stores || []).map((r) => { const o = Object.fromEntries(d.columns.map((c, i) => [c, r[i]])) as unknown as Row; return { ...o, weekly: (o.weekly || []).map((x) => Number(x) || 0) }; });
/** The dollars an estimate deserves: to the hundred from $10,000, to the ten below it */
export const about = (v: number) => (Math.abs(v) >= 10000 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10);

const F = { Week: ["week_ot", "week_hours"], Month: ["month_ot", "month_hours"], Year: ["year_ot", "year_hours"] } as const;
/** Overtime of some stores over a period: hours, what they would cost at plain pay, the extra on top, and both together. Rounded parts are added, so what is on screen adds up */
export function cost(rows: Row[], p: Period) {
  const [o, h] = F[p], ot = rows.reduce((t, r) => t + (r[o] || 0), 0), hours = rows.reduce((t, r) => t + (r[h] || 0), 0), plain = about(rows.reduce((t, r) => t + (r[o] || 0) * r.rate, 0)), extra = about(rows.reduce((t, r) => t + 0.5 * (r[o] || 0) * r.rate, 0));
  return { ot, hours, plain, extra, pay: plain + extra, stores: rows.filter((r) => (r[o] || 0) > 0).length };
}

// ---- the flag. Tested Jan 2, 2027 on 20 months of Illinois store weeks: after 6 straight weeks of 20 hours or more, 91% of the time at least 9 of the next 12 were like it too.
// Waiting for 12 straight gets that to 93%, misses more stores, and pays six more weeks of overtime first. 4 straight is 89%: worth watching.
export const HEAVY = 20, RUN = 6, WATCH = 4, PART_TIME = 25;
/** How many weeks in a row, up to the last one, had 20 overtime hours or more */
export const running = (w: number[]) => { let n = 0; while (n < w.length && w[w.length - 1 - n] >= HEAVY) n++; return n; };
/** On after 6 straight heavy weeks. One quiet week, such as Christmas, doesn't end it: 3 light weeks of the last 4 do */
export function lasting(w: number[]): boolean {
  let on = false; w.forEach((_, i) => { if (i >= RUN - 1 && w.slice(i - RUN + 1, i + 1).every((x) => x >= HEAVY)) on = true; else if (on && w.slice(Math.max(0, i - 3), i + 1).filter((x) => x < HEAVY).length >= 3) on = false; }); return on;
}
export type Flag = "Worth a hire" | "Trim hours first" | "Ask payroll first" | "Keep an eye on it" | "Now and then" | "Hardly any";
/** Most to do first */
export const FLAGS: Flag[] = ["Worth a hire", "Trim hours first", "Ask payroll first", "Keep an eye on it", "Now and then", "Hardly any"];
/** trim: the store is over on labor, so its page says to trim. unsure: a manager clock nobody has explained. Neither is ever told to hire */
export function flag(r: Row, at: { trim?: boolean; unsure?: boolean }): Flag {
  if (at.unsure) return "Ask payroll first"; if (lasting(r.weekly)) return at.trim ? "Trim hours first" : "Worth a hire";
  return running(r.weekly) >= WATCH ? "Keep an eye on it" : r.ot_per_week < 5 ? "Hardly any" : "Now and then";
}

// ---- the hire
/** Part-timers at 25 hours to fill what is there every week: from the lowest of the last 6 weeks, so nobody is hired for the peak. Never less than one */
export const low = (r: Row) => Math.min(...r.weekly.slice(-RUN));
export const hires = (r: Row) => Math.max(1, Math.floor(low(r) / PART_TIME));
export const weekOf = (r: Row, page?: Page) => page?.ot ?? r.ot_per_week;
export const halfOf = (r: Row, page?: Page) => page?.half ?? r.rate / 2;
/** Our guess at what finding and training one person costs, until somebody types their own: 40 hours at the store's rate */
export const TRAIN = 40;
export const guess = (rates: number[]) => (rates.length ? Math.round((TRAIN * rates.reduce((a, b) => a + b, 0)) / rates.length / 10) * 10 : 0);
/** n part-timers at each store take overtime hours off the others, for a year at today's pace. cost: to find and train one of them */
export function plan(list: { r: Row; page?: Page; n: number }[], cost1: number) {
  let hours = 0, week = 0, people = 0; for (const { r, page, n } of list) { const h = Math.min(n * PART_TIME, weekOf(r, page)); hours += h; week += h * halfOf(r, page); people += n; }
  return { /** hours a week that move */ hours, people, /** dollars a year, at most */ saves: week * 52, /** what each may cost before the first year's saving is gone */ each: people ? (week * 52) / people : 0, /** the half rate over these hours */ half: hours ? week / hours : 0, /** weeks until what the hires cost is back */ weeks: week ? (people * cost1) / week : null };
}
export const inWeeks = (w: number | null) => (w == null ? "Never" : w < 0.5 ? "Right away" : w < 1.5 ? "About a week" : w <= 52 ? "About " + Math.round(w) + " weeks" : "Over a year");
