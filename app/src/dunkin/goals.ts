// A month's goals: what dunkin_goals() answers, where each store is heading, and whether that is ahead, on pace or behind. How a suggestion is made is in supabase/migrations/20270103002000_store_goals.sql.
// No imports that run, so app/test/goals.test.ts can read this file as it is.

export type What = "sales" | "visits" | "labor" | "food";
export type Why = { g?: number; r?: number; un?: number; uv?: number; l?: number; o?: number; n?: number };
/** In the order goals_make() lists: see the note above it */
export type Raw = [string, number, number, number, number, number, number, number, number, number, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, Why | null];
/** [store, what, goal, taken as suggested, who, when] */
export type Set = [string, What, number, boolean, string | null, string];
export type GAns = { none?: boolean; month: string; end?: string; owner: boolean; food: number; goals: Set[]; months: string[]; made?: string; last?: string; stores: Raw[] | null };
export type Pace = "ahead" | "on" | "behind" | "early" | "paper";
export type Head = { /** where the month is heading */ v: number; lo: number; hi: number; /** food only: with paper */ both?: number; /** part of the month that is in, 0 to 1 */ part: number };
export const WHATS: What[] = ["sales", "visits", "labor", "food"];
export const NAME: Record<What, string> = { sales: "Sales", visits: "Visits", labor: "Labor %", food: "Food %" };
export const PACE: Record<Pace, string> = { ahead: "Ahead", on: "On pace", behind: "Behind", early: "Too early", paper: "Depends on paper" };
/** Days that have to be in before a pace is called. Food comes by the truck, so it needs two weeks */
export const DAYS: Record<What, number> = { sales: 7, visits: 7, labor: 7, food: 14 };
/** How far off a whole month of labor was guessed, in points of sales, when it was tried on three months */
const LABOR_MISS = 1.2;

export const suggested = (r: Raw, w: What, food = 28): number | null => (w === "sales" ? r[19] : w === "visits" ? r[20] : w === "labor" ? r[21] : food);
/** Month to date plus the forecast for the rest */
export function heading(r: Raw, w: What): Head | null {
  const days = r[5] + r[8], part = days ? r[5] / days : 0;
  if (w === "sales" || w === "visits") { const got = w === "sales" ? r[3] : r[4], rest = w === "sales" ? r[6] : r[7]; return got + rest > 0 ? { v: got + rest, lo: got + rest * (1 - r[9]), hi: got + rest * (1 + r[9]), part } : null; }
  if (w === "labor") { const net = (r[13] || 0) + r[6]; if (r[14] == null && r[8] > 0 || net <= 0) return null; const v = (100 * ((r[12] || 0) + (r[14] || 0))) / net, m = LABOR_MISS * (1 - part); return { v, lo: v - m, hi: v + m, part }; }
  const net = r[3] + r[6]; if (net <= 0 || (r[17] == null && r[8] > 0)) return null; const v = (100 * ((r[15] || 0) + (r[17] || 0) * r[6])) / net, both = v + (100 * ((r[16] || 0) + (r[18] || 0) * r[6])) / net; return { v, lo: v, hi: v, both, part };
}
/** Ahead or behind only when the goal is outside where the month can still land */
export function pace(r: Raw, w: What, goal: number | null, h = heading(r, w)): Pace | null {
  if (goal == null || !h) return null;
  if (r[5] < DAYS[w]) return "early";
  if (w === "food") return h.both! <= goal ? "ahead" : h.v > goal ? "behind" : "paper";
  const tight = w === "labor" ? 0.1 : goal * 0.005; // a finished month still gets a hair of room
  if (w === "labor") return goal < h.lo - tight ? "behind" : goal > h.hi + tight ? "ahead" : "on";
  return goal > h.hi + tight ? "behind" : goal < h.lo - tight ? "ahead" : "on";
}
const usd = (v: number) => "$" + Math.round(v).toLocaleString("en-US"), pc = (v: number) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(1) + "%";
export const write = (w: What, v: number | null | undefined) => (v == null ? "None" : w === "sales" ? usd(v) : w === "visits" ? Math.round(v).toLocaleString("en-US") : v.toFixed(1) + "%");
/** One line on why this is what is suggested */
export function because(r: Raw, w: What, food = 28): string {
  const y = r[22] || {};
  if (w === "food") return food + "% is the owner's target for every store.";
  if (w === "labor") {
    if (r[21] == null || y.l == null) return "Too few weeks of labor on file to suggest one.";
    return y.o != null && y.o > 0 ? "Heading for " + y.l.toFixed(1) + "%. It runs " + usd(y.o) + " a day over stores with the same visits, and this closes half of that." : "Heading for " + y.l.toFixed(1) + "%, no more than stores with the same visits. This holds it.";
  }
  const up = w === "sales" ? y.un : y.uv, more = "asks for " + (up ?? 1).toFixed(1).replace(".0", "") + "% more";
  if (w === "visits") return "The forecast is " + write(w, r[2]) + ". This " + more + ", the same step up as sales.";
  const F = "The forecast is " + write(w, r[1]);
  if (y.g == null || y.r == null) return F + ". Too new for a year ago, so this " + more + ".";
  return F + ", " + pc(y.g) + " on a year ago. " + (up! > 1 ? "The top third of " + (y.n || 12) + " similar stores is heading for " + pc(y.r) + ", so this " + more + "." : "That is already about where the top third of " + (y.n || 12) + " similar stores is heading, so this " + more + ".");
}
/** store > what > what was set */
export const setOf = (d: GAns): Record<string, Partial<Record<What, Set>>> => { const o: Record<string, Partial<Record<What, Set>>> = {}; for (const s of d.goals) (o[s[0]] ||= {})[s[1]] = s; return o; };
export type Goal = { v: number | null; /** set by somebody, the owner's 28%, or only suggested */ how: "set" | "given" | "suggested" | "none"; s?: Set };
export function goalOf(d: GAns, set: ReturnType<typeof setOf>, r: Raw, w: What): Goal { const s = set[r[0]]?.[w]; if (s) return { v: s[2], how: "set", s }; if (w === "food") return { v: d.food, how: "given" }; const v = suggested(r, w); return v == null ? { v: null, how: "none" } : { v, how: "suggested" }; }
/** The stores added up: where they head, and what the goals come to, over the stores that have both. real: only goals somebody set (or was given) count */
export function group(d: GAns, rows: Raw[], w: What, real = false): { n: number; v: number; goal: number; both?: number } | null {
  const set = setOf(d); let n = 0, v = 0, goal = 0, net = 0, both = 0;
  for (const r of rows) { const g = goalOf(d, set, r, w), h = heading(r, w); if (!h || g.v == null || (real && g.how === "suggested")) continue; n++; if (w === "sales" || w === "visits") { v += h.v; goal += g.v; } else { const s = r[3] + r[6]; net += s; v += h.v * s; goal += g.v * s; both += (h.both || 0) * s; } }
  return !n ? null : w === "sales" || w === "visits" ? { n, v, goal } : net > 0 ? { n, v: v / net, goal: goal / net, both: w === "food" ? both / net : undefined } : null;
}
/** For the Stores table: percent over or under the sales goal set for the store, or nothing when none is */
export function onGoal(d: GAns, r: Raw): number | null { const g = d.goals.find((s) => s[0] === r[0] && s[1] === "sales"), h = heading(r, "sales"); return g && h ? (h.v / g[2] - 1) * 100 : null; }
export const FAIL: Record<string, string> = { owner: "Only an owner can set goals.", month: "Goals can be set for this month and the next.", range: "That number is out of range for a month.", nothing: "There is no suggestion on file for one of those stores.", shape: "It didn't save. Check what you typed." };
