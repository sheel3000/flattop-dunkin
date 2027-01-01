// What a day was like, in words: the holiday, the weather at the stores in view, and the days ahead. From dunkin_weather().
// Weather is the US government's own: NOAA's daily record, the Weather Service's report for the newest days, its forecast for the week ahead.
// Words say what a day was, never that it caused anything. No imports that run, so app/test/weather.test.ts can read this file as it is.

/** One day for the stores in view. snow and rain: [stores, least, most] in inches, from half an inch */
export type WDay = { day: string; holiday?: string; part?: "day" | "near" | "brand"; /** a free-item day or a menu start Dunkin' announced */ brand?: string; /** stores with weather on file */ n?: number; /** a forecast, not a reading */ ahead?: boolean; hi?: number; hi0?: number; lo?: number; lo1?: number; snow?: [number, number, number]; rain?: [number, number, number]; /** stores the day after 3 in. or more of snow */ after?: number; /** stores with a low under 10 */ cold?: number; /** stores with a high of 90 or more */ hot?: number; chance?: number; sky?: "snow" | "ice" | "storm" | "rain"; sky_n?: number };
export type Weather = { from?: string; to?: string; today?: string; days?: WDay[]; station?: { name: string; miles: number } | null };
export type WIcon = "snow" | "rain" | "sun" | "cold" | "calendar";
/** A forecast of rain or snow is worth a word from this chance up */
export const LIKELY = 50;

const inch = (v: number) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10)), deg = (v: number) => (v < 0 ? "\u2212" : "") + Math.abs(Math.round(v)) + "\u00B0";
export const degrees = deg;
/** "4 in." or "1 to 4 in." */
const inches = (a: number, z: number) => (inch(a) === inch(z) ? inch(z) : inch(a) + " to " + inch(z)) + " in.";
const at = (k: number, n: number | undefined) => (n === 1 ? "" : n && k >= n ? ", at every store" : ", at " + k + (k === 1 ? " store" : " stores"));
/** The one thing about the day's weather worth saying, or null on an ordinary day. Snow first, then the day after a big one, cold, rain, heat */
export function sky(d: WDay | undefined): { i: WIcon; t: string; /** how many stores it was at, when more than one is in view */ n: number } | null {
  if (!d || !d.n) return null; const n = d.n, far = d.ahead && !d.snow && !d.rain && (d.chance ?? 0) >= LIKELY && !!d.sky;
  if (d.snow) return { i: "snow", t: "Snow, " + inches(d.snow[1], d.snow[2]) + at(d.snow[0], n), n: d.snow[0] };
  if (far && (d.sky === "snow" || d.sky === "ice")) return { i: "snow", t: (d.sky === "snow" ? "Snow" : "Ice") + " likely, " + d.chance + "%", n: d.sky_n || n };
  if (d.after) return { i: "snow", t: "Day after heavy snow" + at(d.after, n), n: d.after };
  if (d.cold && d.lo != null) return { i: "cold", t: "Low of " + deg(d.lo) + at(d.cold, n), n: d.cold };
  if (d.rain) return { i: "rain", t: "Rain, " + inches(d.rain[1], d.rain[2]) + at(d.rain[0], n), n: d.rain[0] };
  if (far) return { i: "rain", t: (d.sky === "storm" ? "Storms" : "Rain") + " likely, " + d.chance + "%", n: d.sky_n || n };
  if (d.hot && d.hi != null) return { i: "sun", t: "High of " + deg(d.hi) + at(d.hot, n), n: d.hot };
  return null;
}
/** The names a day goes by: the holiday, then what Dunkin' ran */
export const names = (d: WDay | undefined): string[] => (d ? [d.holiday, d.brand].filter((x): x is string => !!x) : []);
/** Everything worth saying about a day, in one line: "Black Friday. Snow, 1 to 4 in., at 31 stores". Empty on an ordinary day */
export function dayWords(d: WDay | undefined): string { const s = sky(d); return [...names(d), s?.t].filter(Boolean).join(". "); }
/** The same, short enough for a chart's card */
export function cardWords(d: WDay | undefined): string { const s = sky(d), h = d?.holiday || d?.brand; return [h, s?.t].filter(Boolean).join(". "); }
export const iconOf = (d: WDay | undefined): WIcon => (names(d).length ? "calendar" : sky(d)?.i || "sun");
/** "31° to 45°" across the day, at one store or over all of them */
export const span = (d: WDay | undefined) => (d?.lo == null && d?.hi == null ? "" : d.lo == null ? "High " + deg(d.hi!) : d.hi == null ? "Low " + deg(d.lo) : deg(d.lo) + " to " + deg(d.hi));

/** From dunkin_weather_effects(): what days of one kind moved with, in percent of a store's usual visits and sales */
export type Effect = { k: string; ord: number; name: string; visits: number; v_lo: number; v_hi: number; sales: number; s_lo: number; s_hi: number; store_days: number; days: number; clear: boolean; from_day: string; to_day: string };
export type Holiday = { name: string; part: string; day: string; visits: number; sales: number; v_lo: number; v_hi: number; stores: number; shut: number; before?: { day: string; visits: number; sales: number } | null };
export type Effects = { weather?: Effect[] | null; holidays?: Holiday[] | null; stores?: number; last_record?: string | null };
/** Holidays that moved visits by 5% or more in the latest year, the biggest drop first */
export const bigDays = (L: Holiday[], what: "visits" | "sales", floor = 5) => L.filter((h) => Math.abs(h[what]) >= floor).sort((a, b) => a[what] - b[what]);
