// The rows of dunkin_settling, read and said. No imports that run, so test/settle.test.ts reads this file as it is.
/** [store, opened, counts from, days compared, sales, a year ago, visits, visits a year ago] */
export type SettleRaw = [string, string, string, number, number | null, number | null, number | null, number | null];
export type SettleAns = { allowed?: boolean; from?: string; to?: string; history?: string; stores?: SettleRaw[] };
export type SettleRow = { code: string; opened: string; from: string; days: number; net: number | null; ly: number | null; /** change in sales and in visits, in percent. Missing until seven days have a year ago */ sales: number | null; visits: number | null };
const pct = (a: number | null, b: number | null) => (a != null && b ? 100 * (Number(a) / Number(b) - 1) : null);
export const rowOf = ([code, opened, from, days, net, ly, v, lv]: SettleRaw): SettleRow => ({ code, opened, from, days, net, ly, sales: days >= 7 ? pct(net, ly) : null, visits: days >= 7 ? pct(v, lv) : null });
const sg = (v: number) => (Math.abs(v) < 0.05 ? "0.0%" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1) + "%");
/** Under the sales change: what visits did */
export const settleSay = (r: SettleRow) => (r.visits == null ? "sales" : "checks " + sg(r.visits));
