// Cases a week, for the Over-ordered pages and What to order: what a store bought and what its sales used, each as an average week, from what dunkin_use already has.
// What to try instead is never worked out here. It is the move dunkin_store_read() made for that store and product, in the words of storeread.ts, so a store has one number everywhere.
// Nothing that runs comes from outside storeread.ts, so app/test/caserate.test.ts can run it.
import { amounts, type Act, type SRead } from "./storeread";

export type Rate = { buy: number; use: number };
/** from is the day before the first day, as dunkin_use hands it back */
export const weeksOf = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 6048e5;
export function rate(x: { /** over the whole stretch, in pieces */ bought: number; used: number; /** pieces in a case */ pack: number | null }, weeks: number, stores = 1): Rate | null {
  const pack = x.pack || 1; if (!(weeks > 0) || !(stores > 0)) return null; const by = pack * weeks * stores; return { buy: x.bought / by, use: Math.max(0, x.used) / by };
}
/** One decimal. Something too small to show says so and doesn't turn into nothing */
export const c1 = (v: number) => (v > 0 && v < 0.05 ? "under 0.1" : v.toFixed(1));
/** What the numbers count: cases, or the thing itself when it isn't billed by the case */
export const unitOf = (pack: number | null, many: string) => (pack && pack > 1 ? "cases" : many);

/** A store's order moves, by product number */
export const orders = (s: SRead | null | undefined): Map<string, Act> => new Map((s?.acts || []).filter((a) => a.kind === "order" && a.p).map((a) => [a.p!, a]));
/** "We'd try 3.4 a week, down from 5.2". Null where the move is to find out how it is rung up: it has no number to try */
export function tryLine(a: Act): string | null { const m = amounts(a); if (m.next == null) return null; const week = m.per === "a week" || a.now_usd != null; return "We'd try " + m.next + (week ? "" : a.unit ? " " + a.unit : m.next === "1" ? " case" : " cases") + " " + m.per + ", down from " + m.now.replace(/ \D+$/, ""); }
/** The same share of one truck's usual, rounded up to a whole case. Null when that is no less than the usual */
export function lower(a: Act, usual: number): number | null { const now = a.now_usd ?? a.now, t = a.target_usd ?? a.target; if (a.mix || !now || t == null) return null; const q = Math.ceil((usual * t) / now - 1e-6); return q < usual ? q : null; }
