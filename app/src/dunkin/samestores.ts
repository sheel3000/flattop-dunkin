// The sums behind "Same stores and new stores" (dunkin_same_stores) and behind every number read for one store. No imports that run, so test/samestores.test.ts can read it as it is.
export type NewStore = [code: string, opened: string, net: number];
export type SMonth = { month: string; whole: boolean; through: string | null; net: number; ly_net: number; change: number; stores: number; ly_stores: number; store_days: number; ly_store_days: number;
  same: { stores: number; days: number; net: number; ly_net: number; change: number }; new: { count: number; net: number; stores: NewStore[] }; closed: { count: number; ly_net: number }; other: { net: number; ly_net: number; change: number }; /** open between 52 and 78 weeks: not in the same stores yet. Absent on an older answer */ settling?: { count: number; net: number; ly_net: number; change: number } };
export type SameAns = { allowed?: boolean; state?: string | null; first?: string; last?: string; months?: SMonth[] };
/** Whole months only, oldest first: a month still running would read as a drop */
export const wholeOf = (d: SameAns | null): SMonth[] => (d?.months || []).filter((m) => m.whole && m.same.ly_net > 0 && m.ly_net > 0).sort((a, b) => a.month.localeCompare(b.month));
/** The same stores against their own sales a year before, in percent */
export const samePct = (m: SMonth) => (100 * m.same.change) / m.same.ly_net;
export const allPct = (m: SMonth) => (100 * m.change) / m.ly_net;
export type PartRow = { k: "same" | "settling" | "new" | "closed" | "other"; usd: number; /** its share of the all-store change, in points of last year's sales */ pts: number };
/** What the all-store change is made of. The dollars add up to it to the cent, and the points to its percent. A part that is nothing is left out, apart from the first two */
export function partsOf(m: SMonth): PartRow[] {
  const L: [PartRow["k"], number][] = [["same", m.same.change], ["settling", m.settling?.change || 0], ["new", m.new.net], ["closed", -m.closed.ly_net], ["other", m.other.change]];
  return L.filter(([k, v]) => k === "same" || k === "new" || Math.abs(v) >= 0.005).map(([k, usd]) => ({ k, usd, pts: (100 * usd) / m.ly_net }));
}
/** The rest of a sentence on the all-store change: how much of a rise is only new stores. Nothing to add when the month is down or new stores are the smaller part */
export const fromNew = (m: SMonth): string => (m.change <= 0 || m.new.net <= 0 ? "" : m.new.net >= m.change ? ", all of it from new stores" : m.new.net > m.change / 2 ? ", most of it from new stores" : "");
/** Dollars with a sign and cents: "+$116,356.60". Cents, because the parts are shown adding up */
export const exact = (v: number) => (v < 0 ? "\u2212$" : "+$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** A month's total for one store on one day: over the days of trading added up over stores. Missing when those days aren't known */
export const perStore = (total: number | null | undefined, storeDays: number | null | undefined) => (total == null || !storeDays ? null : total / storeDays);
/** The change of a total for one store, in percent, when both sides have their store days */
export function perChange(now: number, nowDays: number | null | undefined, was: number, wasDays: number | null | undefined): number | null { const a = perStore(now, nowDays), b = perStore(was, wasDays); return a == null || !b ? null : 100 * (a / b - 1); }
/** "37 to 47 stores" when the number of stores moved over a chart, else nothing */
export const grew = (a: number | null | undefined, z: number | null | undefined) => (a && z && a !== z ? a + " to " + z + " stores" : "");
/** One store's change on a year before beside the other same stores', month by month. The store's own dollars come out of the others' first, so it isn't held against itself.
 *  own: [month, days, sales, a year before, ...] as dunkin_streaks gives them. Only months both have */
export function beside(own: readonly (readonly [string, number, number, number, ...unknown[]])[], all: SMonth[]): { month: string; own: number; rest: number; n: number }[] {
  const by = new Map(all.map((m) => [m.month, m]));
  return own.flatMap(([day, , a, b]) => { const m = by.get(day.slice(0, 7)), ly = m ? m.same.ly_net - b : 0; return m && b > 0 && ly > 0 && m.same.stores > 1 ? [{ month: m.month, own: 100 * (a / b - 1), rest: (100 * (m.same.change - (a - b))) / ly, n: m.same.stores - 1 }] : []; });
}
