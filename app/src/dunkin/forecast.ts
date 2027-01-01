// The days ahead in words: what dunkin_forecast() answers, and how it is said. How the numbers are worked out is in supabase/migrations/20270102140000_forecast.sql and nowhere else.
// No imports that run, so app/test/forecast.test.ts can read this file as it is.

export type Two = [low: number, high: number];
/** What moves a day: the holiday or offer, what the same day did to sales (move) and visits in percent of a usual one, and the stores with snow, the day after it, or a low under 10 */
export type Cause = { name?: string; brand?: string; move?: number; visits?: number; snow?: number; after?: number; cold?: number; shut?: number };
export type ADay = { day: string; net: number; range?: Two; checks: number; checks_range?: Two; /** the same weekday a year before, and this forecast at those same stores */ ly?: number; ly_net?: number; ly_checks?: number; name?: string; was?: string; why?: Cause };
export type Sum = { net: number; range: Two | null; checks: number; checks_range: Two | null; ly: number | null; ly_net: number | null };
export type Month = { start: string; end: string; got: number; got_days: number; net: number; range: Two | null; ly: number | null; ly_net: number | null };
export type Ahead = { none?: boolean; made: string; stores: number; days: ADay[] | null; weeks: Record<"7" | "14", Sum> | null; month: Month | null };
/** [store, next 7 days, low, high, a year before, this forecast on those days, a usual week, days] */
export type SAhead = [string, number, number | null, number | null, number | null, number | null, number | null, number];
export type StoresAhead = { none?: boolean; made: string; from: string; to: string; stores: SAhead[] };
/** [day, expected, low, high, came, checks expected, low, high, came] */
export type Came = [string, number, number | null, number | null, number, number, number | null, number | null, number];
/** [store, expected, low, high, came, checks expected, came] */
export type Far = [string, number, number, number, number, number, number];
export type CameIn = { none?: boolean; day: string; days: Came[]; n: number; outside: number; out: Far[] };
/** [miss, by the average of the last 4, middle miss, all stores' day, the same by the average of 4, lean, share inside the range, all stores' days inside] in percent */
export type Eight = [number, number, number, number, number, number, number | null, number | null];
export type Score = { from: string; to: string; how: "test" | "live"; part_ahead: number; ahead: { h: number; n: number; days: number; net: Eight; checks: Eight }[]; /** [part, store days, sales miss, by 4, checks miss, by 4] */ parts: [string, number, number, number, number, number][]; /** [store, sales miss, by 4, checks miss, by 4, share inside] */ stores: [string, number, number, number, number, number | null][] };
export type Good = { test: Score | null; live: Score | null };

export const change = (now: number | null | undefined, was: number | null | undefined): number | null => (now == null || !was ? null : (now / was - 1) * 100);
export const pc = (v: number) => (Math.abs(v) < 0.05 ? "0.0%" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1) + "%");
const at = (n: number) => " at " + n + (n === 1 ? " store" : " stores");
/** "New Year's Day. Last year it took sales 11% under a usual day", or nothing on an ordinary day */
export function causes(d: ADay, one = false): string[] {
  const w = d.why, out: string[] = []; if (!w) return d.name ? [d.name] : out;
  const name = w.name || d.name, m = w.move;
  if (name) out.push(name + (m == null || Math.abs(m) < 2 ? "" : ", " + Math.abs(m) + "% " + (m > 0 ? "over" : "under") + " a usual day last year"));
  else if (m != null && Math.abs(m) >= 4) out.push("This date ran " + Math.abs(m) + "% " + (m > 0 ? "over" : "under") + " a usual day last year");
  if (w.brand) out.push(w.brand);
  if (w.snow) out.push("Snow of 1 in. or more" + (one ? "" : at(w.snow))); if (w.after) out.push("Day after heavy snow" + (one ? "" : at(w.after))); if (w.cold) out.push("A low under 10\u00B0" + (one ? "" : at(w.cold)));
  return out;
}
/** Holidays that are in only one of the two stretches, so the change on last year reads high or low */
export function uneven(D: ADay[]): string | null {
  const now = D.map((d) => d.name).filter((x): x is string => !!x), was = D.map((d) => d.was).filter((x): x is string => !!x), big = /^(New Year's Day|Easter|Thanksgiving|Christmas|July 4$|Memorial Day|Labor Day|National Coffee Day|Mother's Day)/;
  const a = now.filter((x) => big.test(x) && !was.includes(x)), b = was.filter((x) => big.test(x) && !now.includes(x));
  return a.length ? a[0] + " is in these days and wasn't in last year's" : b.length ? b[0] + " was in last year's days and isn't in these" : null;
}
/** Came in against the range: -1 under, 1 over, 0 inside or no range */
export const side = (came: number, lo: number | null, hi: number | null): -1 | 0 | 1 => (lo != null && came < lo ? -1 : hi != null && came > hi ? 1 : 0);
/** "8% under what was expected", "about what was expected" */
export const against = (came: number, exp: number) => { const g = change(came, exp); return g == null ? "" : Math.abs(g) < 0.5 ? "right on what was expected" : Math.abs(g).toFixed(Math.abs(g) < 9.95 ? 1 : 0) + "% " + (g > 0 ? "over" : "under") + " what was expected"; };
export const PART: Record<string, string> = { d1: "Mondays", d2: "Tuesdays", d3: "Wednesdays", d4: "Thursdays", d5: "Fridays", d6: "Saturdays", d7: "Sundays", ordinary: "All ordinary days", holiday: "Holidays and Christmas weeks", snow: "Snow days" };
