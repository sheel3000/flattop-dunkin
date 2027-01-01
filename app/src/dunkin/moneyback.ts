// Money back's own arithmetic, with nothing from the rest of the app in it so it can be checked on its own (app/test/moneyback.test.ts):
// how many bags a store could list on a weekday, and what a year of them would bring. Every assumption is a choice on the page; the rest comes from dunkin_moneyback.

/** One weekday at a store, Monday first: donuts left, Munchkins left, the same two after the smallest packs, days behind it, last hour with checks */
export type Wday = [number | null, number | null, number | null, number | null, number, number | null];
export type MStore = { code: string; n: number; dl: number; ml: number; over_cost: number; night: boolean; ev: number | null; evc: number | null; w: Wday[] };
export type MTotal = { stores: number; store_days: number; donuts_delivered: number; donuts_rung: number; donuts_left: number; munchkins_delivered: number; munchkins_rung: number; munchkins_left: number; donuts_left_packs: number; munchkins_left_packs: number; over_cost: number };
export type MAns = { allowed: boolean; stores: MStore[] | null; from?: string; to?: string; days?: string[]; hours_from?: string; hours_to?: string; packs?: Record<string, number>; price?: Record<string, number>; total?: MTotal; evening_check?: number | null; made_at?: string };
export type Real = { days: number; listed: number; sold: number; money: number };

/** What one bag holds. A box is donuts or Munchkins; a mix needs some of each */
export type Bag = { k: string; d: number; m: number; mix: boolean; worth: number };
export const BOX: Bag = { k: "A box", d: 12, m: 50, mix: false, worth: 15 }, MIX: Bag = { k: "A mix", d: 6, m: 10, mix: true, worth: 12 };
/** hand: share of what is left that is really on the shelf near close. cap: bags a store lists in a day, at most. sold: share of them that sell.
 *  lost: share of the bags bought by someone who would have paid full price for something. fee: what the app keeps on each bag */
export type Pick = { hand: number; cap: number; sold: number; lost: number; price: number; fee: number; bag: Bag };
export const YEAR_FEE = 89, WEEKS = 365 / 7, CREW = { min: 10, usd: 15 }, OPEN_AT = 17, LATE = 19, REAL_DAYS = 7;
const base = { price: 4.99, fee: 1.79, bag: BOX };
export const PRESET: Record<string, Pick> = { Low: { ...base, hand: 0.1, cap: 2, sold: 0.6, lost: 0.2 }, Middle: { ...base, hand: 0.25, cap: 3, sold: 0.75, lost: 0.1 }, High: { ...base, hand: 0.5, cap: 5, sold: 0.9, lost: 0.05 } };

/** Bags for one store on one weekday. after: with the orders already down at the smallest packs. None on a day the store doesn't ring at 5 PM: nobody could pick one up after work */
export function bags(w: Wday | undefined, p: Pick, after = false): { n: number; d: number; m: number } {
  const none = { n: 0, d: 0, m: 0 }; if (!w || w[5] == null || w[5] < OPEN_AT) return none;
  const d = Math.floor((Math.max(0, w[after ? 2 : 0] || 0) * p.hand) / p.bag.d + 1e-9), m = Math.floor((Math.max(0, w[after ? 3 : 1] || 0) * p.hand) / p.bag.m + 1e-9);
  if (p.bag.mix) { const n = Math.min(p.cap, d, m); return { n, d: n, m: n }; }
  // over the cap, a bag of each in turn, the kind with more left first
  let nd = 0, nm = 0; while (nd + nm < p.cap && (nd < d || nm < m)) { if (d - nd >= m - nm && nd < d) nd++; else if (nm < m) nm++; else nd++; }
  return { n: nd + nm, d: nd, m: nm };
}
/** What is kept of one bag sold: its price, less the app's fee, less the full-price sales it took away */
export const keep = (p: Pick, check: number) => p.price - p.fee - p.lost * check;
/** A year at one store: bags listed a week, bags sold a year, and dollars. Real money, once a week of days is typed in, takes the place of the estimate */
export function year(s: MStore, p: Pick, check: number, after = false, real?: Real) {
  const week = s.w.reduce((t, w) => t + bags(w, p, after).n, 0);
  if (real && !after && real.days >= REAL_DAYS) return { week, sold: (real.sold / real.days) * 365, usd: (real.money / real.days) * 365 - YEAR_FEE, real: true };
  const sold = week * WEEKS * p.sold; return { week, sold, usd: week ? sold * keep(p, check) - YEAR_FEE : 0, real: false };
}
/** The group. A store that would lose money isn't in it: it would not take part */
export function group(S: MStore[], p: Pick, check: number, after = false, real: Record<string, Real> = {}) {
  const L = S.map((s) => year(s, p, check, after, real[s.code])), on = L.filter((x) => x.usd > 0 || x.real); return { usd: on.reduce((t, x) => t + x.usd, 0), sold: on.reduce((t, x) => t + x.sold, 0), stores: on.length, real: L.filter((x) => x.real).length };
}
/** What ordering less could save in a year, at the kitchen's price, when this share of the extra could be seen coming */
export const less = (t: MTotal, days: number, share: number) => (t.over_cost / days) * 365 * share;
/** Ten minutes a night at every store that takes part */
export const crew = (stores: number) => stores * 365 * (CREW.min / 60) * CREW.usd;
/** When to have people come: the last hour that rings on most days, and never later than 9 PM */
export const windowAt = (w: Wday | undefined) => (w && w[5] != null ? Math.min(21, w[5]) : null);
export const clock = (h: number, half = false) => ((h + 11) % 12) + 1 + (half ? ":30 " : ":00 ") + (h % 24 < 12 ? "AM" : "PM");
/** Stores to try first: they ring at 7 PM or later and have a bag to list on five days of the week or more. Most visits after 5 PM on top; stores open all night go last: they have no closing time to count at */
export const first = (S: MStore[], p: Pick) => S.filter((s) => s.w.filter((w) => (w[5] || 0) >= LATE).length >= 5 && s.w.filter((w) => bags(w, p).n > 0).length >= 5).sort((a, b) => Number(a.night) - Number(b.night) || (b.ev || 0) - (a.ev || 0));
/** The words for the listing. Only what can be stood behind: no brand name or logo, a worth under what the register gets for the same box, and the allergens in Dunkin's own guide */
export function listing(p: Pick, from: number | null): string {
  const b = p.bag; return ["End-of-day donut bag", "", (b.mix ? b.d + " donuts and " + b.m + " donut holes" : "A dozen donuts or " + b.m + " donut holes") + " left at the end of the day. We pick the flavors, and they change daily.", "Worth $" + b.worth + " or more at our menu price. Yours for $" + p.price.toFixed(2) + ".", from == null ? "" : "Pick up " + clock(from) + " to " + clock(from, true) + ".", "", "Allergens: contains eggs, milk, soy and wheat. May have touched peanuts, tree nuts, sesame, fish or shellfish. Ask us for the full list before you pick up."].filter((x, i, a) => x || a[i - 1]).join("\n");
}
