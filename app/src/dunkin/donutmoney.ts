// What a donut, a fancy or a Munchkin costs, sells for and keeps: the arithmetic behind Donuts > Prices and fees > What they earn. Sums come from dunkin_donut_money();
// every price and share here is one sum over another, never an average of averages. No imports that run, so app/test/donutmoney.test.ts can read it as it is.
export type MStore = { code: string; name: string | null; state: string | null; /** kitchen: Supplyit's orders. bills: Crunchtime's copy of the kitchen's bills */ src: string; /** days counted */ n: number; dd: number; dc: number; fd: number; fc: number; md: number; mc: number; dr: number; da: number; fq: number; fa: number; mr: number; ma: number; /** pieces and dollars in tins and special boxes */ mxp: number; mxa: number;
  ofd: number; ofda: number; ofm: number; ofma: number; apd: number | null; apdn: number | null; apm: number | null; apmn: number | null; ck: number | null; ckd: number | null; ckdd: number | null; /** times rung and dollars: 1, 6, 12 donuts, specialty, other counts (pieces), the specialty extra (dollars only), then 1, 3, 5, 10, 25, 50 Munchkins */ ways: number[]; /** the kitchen's fees a week */ fee: number | null };
export type Cost = { name: string; kind: "donut" | "fancy" | "munchkin"; il: number | null; ilu: number | null; in: number | null; inu: number | null };
export type What = "Donuts" | "Fancies" | "Munchkins";
export type Earn = { /** pieces that came */ came: number; /** what the kitchen charged for all of them */ paid: number; /** pieces rung up, tins and free ones in it */ rung: number; /** of those, pieces with a price of their own (tins out) */ sold: number; /** dollars after free offers */ money: number; /** one piece: the kitchen's price */ cost: number; /** rung up before free offers, and after */ menu: number; price: number;
  /** kept on one sold, and on one that came */ keep: number; keepCame: number; /** all of it */ kept: number; /** percent of what came that was rung up */ share: number; left: number; leftCost: number; leftSell: number; free: number; freeUsd: number; /** one missed sale against one left over */ ratio: number; /** the share of extra pieces that has to sell to pay for them */ need: number; /** days of stores counted */ days: number; stores: number };

const sum = (L: MStore[], f: (s: MStore) => number | null) => L.reduce((t, s) => t + (Number(f(s)) || 0), 0);
export function earn(L: MStore[], w: What): Earn | null {
  const D = w === "Donuts", M = w === "Munchkins", came = sum(L, (s) => (D ? s.dd : M ? s.md : s.fd)), paid = sum(L, (s) => (D ? s.dc : M ? s.mc : s.fc)), sold = sum(L, (s) => (D ? s.dr : M ? s.mr : s.fq)), gross = sum(L, (s) => (D ? s.da : M ? s.ma : s.fa)), freeUsd = D ? sum(L, (s) => s.ofda) : M ? sum(L, (s) => s.ofma) : 0, free = D ? sum(L, (s) => s.ofd) : M ? sum(L, (s) => s.ofm) : 0, rung = sold + (M ? sum(L, (s) => s.mxp) : 0);
  if (!(came > 0) || !(sold > 0) || !(paid > 0) || !(gross > freeUsd)) return null;
  const cost = paid / came, money = gross - freeUsd, price = money / sold, left = came - rung;
  return { came, paid, rung, sold, money, cost, menu: gross / sold, price, keep: price - cost, keepCame: (money - paid) / came, kept: money - paid, share: (100 * rung) / came, left, leftCost: left * cost, leftSell: left * price, free, freeUsd, ratio: (price - cost) / cost, need: cost / price, days: sum(L, (s) => s.n), stores: L.length };
}
/** The kitchen's smallest pack */
export const PACK: Record<What, number> = { Donuts: 12, Fancies: 6, Munchkins: 120 };
/** How many of a pack have to sell before it has paid for itself */
export const payBack = (e: Earn, w: What) => Math.ceil(PACK[w] * e.need - 1e-9);
/** 33.0¢ under a dollar, $1.54 above it */
export const coin = (v: number) => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a < 0.9995 ? s + (a * 100).toFixed(1) + "¢" : s + "$" + a.toFixed(2); };
/** The delivery apps' price: a quarter above the menu, the half cent dropped, as the register shows it ($1.70 is $2.12 there) */
export const appPrice = (v: number) => Math.floor(v * 125 + 1e-6) / 100;
/** Illinois pays one price list, Indiana and Michigan another */
export const listOf = (s: { state: string | null }) => (s.state === "IL" ? "Illinois" : "Indiana and Michigan");
export type Way = { k: string; name: string; /** times rung up */ times: number | null; pieces: number; usd: number; each: number };
const D_WAYS: [string, number, number][] = [["One at a time", 0, 1], ["Half dozen", 2, 6], ["Dozen", 4, 12], ["Specialty, one", 6, 1], ["Other counts", 8, 1]], M_WAYS: [string, number, number][] = [["1 Munchkin", 11, 1], ["3 Munchkins", 13, 3], ["5 Munchkins", 15, 5], ["Box of 10", 17, 10], ["Box of 25", 19, 25], ["Box of 50", 21, 50]];
/** Every way they were bought, before free offers. The tins are last: their price holds a container */
export function ways(L: MStore[], w: What): Way[] {
  if (w === "Fancies") { const e = earn(L, w); return e ? [{ k: "f", name: "One at a time", times: e.sold, pieces: e.sold, usd: e.money, each: e.menu }] : []; }
  const out = (w === "Donuts" ? D_WAYS : M_WAYS).map(([name, i, n]): Way => { const times = sum(L, (s) => s.ways[i]), usd = sum(L, (s) => s.ways[i + 1]); return { k: name, name, times: name === "Other counts" ? null : times, pieces: times * n, usd, each: times ? usd / (times * n) : 0 }; });
  if (w === "Munchkins") { const p = sum(L, (s) => s.mxp), u = sum(L, (s) => s.mxa); out.push({ k: "tin", name: "Tins and special boxes", times: null, pieces: p, usd: u, each: p ? u / p : 0 }); }
  return out.filter((x) => x.pieces > 0);
}
/** The kitchen's fees over the days counted: the weekly fee spread over its seven days. Stores with no fee on file are not in it */
export const fees = (L: MStore[]) => { const on = L.filter((s) => s.fee != null); return { usd: sum(on, (s) => (Number(s.fee) / 7) * s.n), week: sum(on, (s) => s.fee), stores: on.length, none: L.length - on.length }; };
/** "Donut, CML Maple Frosted" is Crunchtime's way of writing Maple Frosted */
export const clean = (n: string) => n.replace(/^(donut|munchkin|fancy),\s*(CML\s+)?/i, "").replace(/\s*\(deplete\)$/i, "").trim();
/** One row a flavor, the same flavor under two item numbers put together */
export function costs(C: Cost[], w: What): Cost[] {
  const kind = w === "Donuts" ? "donut" : w === "Munchkins" ? "munchkin" : "fancy", by = new Map<string, Cost>();
  for (const c of C) { if (c.kind !== kind) continue; const name = clean(c.name).replace(/\s+Munchkins?$/i, ""), a = by.get(name.toLowerCase()); if (!a) { by.set(name.toLowerCase(), { ...c, name }); continue; }
    for (const [p, u] of [["il", "ilu"], ["in", "inu"]] as ["il" | "in", "ilu" | "inu"][]) { const q = (a[u] || 0) + (c[u] || 0), t = (a[p] || 0) * (a[u] || 0) + (c[p] || 0) * (c[u] || 0); a[u] = q || null; a[p] = q ? t / q : null; } }
  return Array.from(by.values()).sort((a, b) => (b.ilu || 0) + (b.inu || 0) - (a.ilu || 0) - (a.inu || 0));
}
