// How much of a product to order, from what the "Should have used" pages already have: cases a store bought over the weeks, and cases its sales used by the recipes, each as an average week.
// The middle store is brought in as what it would have bought for the same sales: its share never rung up, on this store's own sales. No imports, so app/test/caserate.test.ts can run it.
export type Bought = { /** over the whole stretch, in pieces */ bought: number; used: number; /** the middle store's share of what was bought that was never rung up */ mid: number; /** pieces in a case */ pack: number | null };
/** Cases a week. mid: null when the sales used none of it, or the middle store rings up next to none: its share says nothing then */
export type Rate = { buy: number; use: number; mid: number | null };
/** from is the day before the first day, as dunkin_use hands it back */
export const weeksOf = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 6048e5;
export function rate(x: Bought, weeks: number, stores = 1): Rate | null {
  const pack = x.pack || 1; if (!(weeks > 0) || !(stores > 0)) return null; const by = pack * weeks * stores, use = Math.max(0, x.used) / by;
  return { buy: x.bought / by, use, mid: use > 0 && x.mid < 0.95 ? use / (1 - Math.max(0, x.mid)) : null };
}
/** One decimal. Something too small to show says so and doesn't turn into nothing */
export const c1 = (v: number) => (v > 0 && v < 0.05 ? "under 0.1" : v.toFixed(1));
/** What the numbers count: cases, or the thing itself when it isn't billed by the case */
export const unitOf = (pack: number | null, many: string) => (pack && pack > 1 ? "cases" : many);
