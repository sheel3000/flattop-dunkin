// The sums behind the Reviews pages for the days picked: what dunkin_reviews_span hands back, added up for any group of stores. Counts only: no words from any review are in here.
import type { Stars } from "./model.ts";
type N = number;
/** which: c the days picked; p and y the same days before and a year before; cp and cy the days of c that match those, there only when that is fewer days (31 against 30) */
export type RSpan = { from: string; to: string; grain: "day" | "week" | "month"; read_to: string | null; /** [store, its reviews on file cover the days, fair beside the days before, fair beside the year before, last read on] */ stores: [string, boolean, boolean, boolean, string | null][];
  /** [store, which, one star .. five stars, answered, 1 to 3 stars answered] */ rows: [string, string, N, N, N, N, N, N, N][]; /** [store, topic, in low reviews: c, cp, p, cy, y; in good ones: the same] */ topics: [string, string, N, N, N, N, N, N, N, N, N, N][]; /** [start, store, one star .. five stars] */ series: [string, string, N, N, N, N, N][] };
export type Side = "prev" | "year";
export type Sum = Stars & { /** with a reply on Google */ done: N; low3: N; lowDone: N };
export const fold = (rows: any[][], at = 2): Sum => { let n = 0, sum = 0, low = 0, three = 0, high = 0, done = 0, lowDone = 0; for (const r of rows) { const s = [0, 1, 2, 3, 4].map((i) => Number(r[at + i]) || 0); n += s[0] + s[1] + s[2] + s[3] + s[4]; sum += s[0] + 2 * s[1] + 3 * s[2] + 4 * s[3] + 5 * s[4]; low += s[0] + s[1]; three += s[2]; high += s[3] + s[4]; done += Number(r[at + 5]) || 0; lowDone += Number(r[at + 6]) || 0; } return { n, sum, low, three, high, avg: n ? sum / n : null, lowPct: n ? (100 * low) / n : null, done, low3: low + three, lowDone }; };
/** Everything in the days picked */
export const picked = (d: RSpan, on: Set<string>) => fold(d.rows.filter((r) => r[1] === "c" && on.has(r[0])));
/** The stores that can be held against the other side: their reviews are on file for both, and they traded in both */
export const sameStores = (d: RSpan, on: Set<string>, side: Side) => new Set(d.stores.filter((s) => on.has(s[0]) && s[side === "prev" ? 2 : 3]).map((s) => s[0]));
const nowKey = (side: Side, short: boolean) => (short ? (side === "prev" ? "cp" : "cy") : "c"), thenKey = (side: Side) => (side === "prev" ? "p" : "y");
/** The same stores on matching days, now and then. short: the other side has fewer days. null when under half of the stores can be compared */
export function against(d: RSpan, on: Set<string>, side: Side, short: boolean): { now: Sum; was: Sum; stores: N } | null {
  const S = sameStores(d, on, side), all = d.stores.filter((s) => on.has(s[0])).length; if (!S.size || S.size * 2 < all) return null;
  return { now: fold(d.rows.filter((r) => r[1] === nowKey(side, short) && S.has(r[0]))), was: fold(d.rows.filter((r) => r[1] === thenKey(side) && S.has(r[0]))), stores: S.size };
}
export type SpanRow = Sum & { code: string; /** the other side, null when this store can't be held against it */ was: Sum | null; chg: N | null };
/** Store by store. A change in the average needs 10 reviews on both sides */
export function byStore(d: RSpan, on: Set<string>, side: Side | null, short: boolean, enough = 10): SpanRow[] {
  const S = side ? sameStores(d, on, side) : new Set<string>(), of = (c: string, k: string) => d.rows.filter((r) => r[0] === c && r[1] === k);
  return d.stores.filter((s) => on.has(s[0])).map(([code]) => { const now = fold(of(code, "c")), was = side && S.has(code) ? fold(of(code, thenKey(side))) : null, m = was ? fold(of(code, nowKey(side!, short))) : null; return { ...now, code, was, chg: was && m && m.n >= enough && was.n >= enough ? m.avg! - was.avg! : null }; });
}
export type SpanTopic = { k: string; /** reviews that mention it in the days picked */ n: N; /** the same stores on matching days, now and then */ now: N; was: N; stores: { code: string; n: N }[] };
/** How often each topic comes up, most often first */
export function topicsIn(d: RSpan, on: Set<string>, mood: "low" | "high", side: Side | null, short: boolean): SpanTopic[] {
  const at = mood === "low" ? 2 : 7, S = side ? sameStores(d, on, side) : new Set<string>(), iNow = at + (short ? (side === "year" ? 3 : 1) : 0), iWas = at + (side === "year" ? 4 : 2), T = new Map<string, SpanTopic>();
  for (const r of d.topics) { if (!on.has(r[0])) continue; const n = Number(r[at]) || 0, same = S.has(r[0]), t = T.get(r[1]) || { k: r[1], n: 0, now: 0, was: 0, stores: [] }; t.n += n; if (same) { t.now += Number(r[iNow]) || 0; t.was += Number(r[iWas]) || 0; } if (n) t.stores.push({ code: r[0], n }); T.set(r[1], t); }
  return [...T.values()].filter((t) => t.n || t.was).map((t) => ({ ...t, stores: t.stores.sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)) })).sort((a, b) => b.n - a.n || b.was - a.was || a.k.localeCompare(b.k));
}
/** One entry a day, week or month, oldest first, those with no review included. from and to are the days picked */
export function series(d: RSpan, on: Set<string>): { b: string; s: Sum }[] {
  const add = (x: string, n: N) => { const q = new Date(x + "T12:00:00Z"); q.setUTCDate(q.getUTCDate() + n); return q.toISOString().slice(0, 10); }, first = d.grain === "month" ? d.from.slice(0, 7) + "-01" : d.grain === "week" ? add(d.from, -((new Date(d.from + "T12:00:00Z").getUTCDay() + 6) % 7)) : d.from, next = (x: string) => (d.grain === "day" ? add(x, 1) : d.grain === "week" ? add(x, 7) : add(x.slice(0, 7) + "-28", 4).slice(0, 7) + "-01"), out: { b: string; s: Sum }[] = [];
  for (let b = first; b <= d.to && out.length < 200; b = next(b)) out.push({ b, s: fold(d.series.filter((r) => r[0] === b && on.has(r[1]))) }); return out;
}
