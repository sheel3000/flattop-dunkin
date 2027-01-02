// Worth a look: what dunkin_worth, dunkin_worth_more and dunkin_food answered, turned into rows a person can read.
// Every number comes from the database. This file only picks the words, adds up the stores in view, ranks and sorts.
// No target is used except the one the owner gave: food cost at 28% of sales, and until he says whether that counts paper
// both figures sit next to the line and neither is colored.
import { H, S, addD, between, cents, hrs, md, mdY, money, num, p1, street, useAsk, wd } from "@/dunkin/core";

export type Hol = { day: string; name: string };
export type Cmp = { from: string; to: string; was_from: string; was_to: string; stores: number; days: number; cur: number | null; prev: number | null; cur_tx: number | null; prev_tx: number | null; tx_stores: number; holidays: Hol[]; was_holidays: Hol[] };
export type Pair = { days: number; cur: number; prev: number; cur_tx: number | null; prev_tx: number | null; cur_tx_net: number | null; prev_tx_net: number | null };
export type WStore = {
  code: string; name: string; city: string | null; state: string | null; days: number; net: number | null; tx: number | null; tx_net: number | null; voids: number | null; comps: number | null;
  labor: { days: number; cost: number; net: number; ot: number; hours: number } | null; year: Pair | null; year7: Pair | null; before7: Pair | null;
  week: { days: number; net: number; voids: number; comps: number; labor_cost: number | null; labor_net: number | null; labor_hours: number | null; ot: number | null; labor_usual: number | null } | null;
  over_short: { keyed_days: number; days: number; total: number | null; short_days: number } | null;
};
export type Item = { kind: string; code: string | null; usd: number | null; usd_week: number | null; span: number; from: string; to: string; x: any };
export type Worth = {
  allowed: boolean; day: string | null; last: string | null; week: { from: string; to: string }; before: { from: string; to: string }; month: { from: string; to: string };
  head: { day: { net: number; stores: number; tx: number | null; tx_net: number | null; labor_cost: number | null; labor_net: number | null; labor_stores: number }; week: { net: number; stores: number; days: number; labor_cost: number | null; labor_net: number | null; ot: number | null; ot_stores: number }; before: { days: number; labor_cost: number | null; labor_net: number | null }; cmp: Record<string, Cmp> };
  items: Item[]; missing: { kind: string; code: string; x: any }[]; stores: WStore[]; kinds: Record<string, any>;
};
export type DonutStore = { donut_pct: number | null; munchkin_pct: number | null; days: number; donuts_delivered: number | null; donuts_left: number | null; donut_left_cost: number | null; munchkins_delivered: number | null; munchkins_left: number | null; munchkin_left_cost: number | null };
export type DonutsMore = { allowed: boolean; error?: string; from?: string; to?: string; judged?: number; donut_middle?: number; donut_low?: number; munchkin_middle?: number; munchkin_low?: number; items?: Item[]; stores?: Record<string, DonutStore> };
/** One product whose price stepped and stayed, from dunkin_prices: at how many of the stores that buy it, and what it is worth a month if it holds */
export type PStep = { vendor: string; item: string; product: string | null; pack: string | null; was: number; now: number; pct: number; stores: number; stores_buying: number; step_day: string | null; step_from: string | null; step_to: string | null; month_cost: number; month_cost_if_all: number };
export type PList = { vendor: string; item: string; product: string | null; pack: string | null; lists: { price: number; stores: number; states: string; qty: number }[]; gap_pct: number; stores: number; month_gap: number };
export type Prices = { allowed: boolean; window?: { from: string; to: string; earlier_from: string; earlier_to: string; recent_from: string; recent_to: string }; steps?: { rises: PStep[]; falls: PStep[]; totals: { rises: number; falls: number; rises_month_cost: number; falls_month_cost: number } }; basket?: { vendor: string; day: string; stores: number; lines: number; index_pct: number | null }[]; lists?: { products: PList[]; totals: { products: number; month_gap: number } } };
export type FoodMonth = { month: string; stores: number; stores_with_bills: number; stores_with_sales: number; net: number | null; purchases: number | null; purchases_pct: number | null; distributor: number | null; donut_kitchen: number | null; other_vendors: number | null; food: number | null; paper: number | null; premium: number | null; other: number | null; food_pct: number | null; paper_pct: number | null; food_paper_pct: number | null; used: null | { stores: number; net: number; open_day: string; close_day: string; food_pct: number | null; paper_pct: number | null; food_paper_pct: number | null } };
export type FoodStore = { code: string; name: string; city: string | null; state: string | null; open: boolean; net: (number | null)[]; purchases: (number | null)[]; purchases_pct: (number | null)[]; food_pct: (number | null)[]; paper_pct: (number | null)[]; food_paper_pct: (number | null)[]; /** not read by the pages: see BOOK */ used_food_paper_pct?: unknown };
export type Food = { allowed: boolean; target: number; /** the function's own words on why nothing "used" is given: shown where food cost is, in place of BOOK when present */ used_note?: string | null; loaded?: { first_month: string | null; last_month: string | null; count_days: number; first_count: string | null; last_count: string | null }; months?: FoodMonth[]; stores?: FoodStore[]; store_months?: string[] };

/** The owner's one target. Everything else is a store against its own history or against the middle store */
export const LINE = 28;
/** Rows under this many dollars a week are counted in one quiet line. The list's own cut to stay short, not a target */
export const FLOOR = 100;

/**
 * Food cost for every store at once. OFF for now: with 18 months of bills on file the all-store read ran past the time the app is allowed,
 * so no page asks for it and each place it would show says "Food cost is being prepared" instead. One store's own food cost (a store's page)
 * is a small read and is not affected. Turn this on again when the summary table the function will read is in.
 */
export const FOOD_ALL = true;
/** What was last read this visit, so a part that is not asked for on this screen still shows once it has been opened */
const KEPT: { stores: Food | null; prices: Prices | null } = { stores: null, prices: null };
const settled = (q: { d: unknown; err: string }) => !!q.d || !!q.err;
/**
 * The answers Home reads. The short list comes first (dunkin_worth: sales, labor, cash, nothing from the bills). The heavier
 * ones are asked one at a time, each only after the one before it has answered, and only when the screen asks for them:
 * donuts, then the food cost months, then food cost by store, then vendor prices. Never all at once.
 */
export function useWorth(o: { months?: boolean; stores?: boolean; prices?: boolean; /** a month or a range is picked: the 7-day list isn't asked for, and the bills don't wait for it */ off?: boolean } = {}) {
  const day = o.off ? "" : S.day, latest = !!day && day === H.LATEST;
  const w = useAsk<Worth>("dunkin_worth", day ? { p_day: day } : null);
  const dn = useAsk<DonutsMore>("dunkin_worth_more", latest && settled(w) ? { p_what: "donuts", p_day: null } : null), s1 = !!o.off || (settled(w) && (!latest || settled(dn)));
  const om = FOOD_ALL && !!o.months, os = FOOD_ALL && !!o.stores;
  const fm = useAsk<Food>("dunkin_food", om && s1 ? { p_what: "months", p_store: null } : null), s2 = s1 && (!om || settled(fm));
  const fs = useAsk<Food>("dunkin_food", os && s2 ? { p_what: "stores", p_store: null } : null), s3 = s2 && (!os || settled(fs));
  // vendor prices have one source, the Prices page's own function, so Home and that page can never show two numbers for one thing.
  // Asked a part at a time, exactly as the Prices page asks (so an answer read on one page is not read again on the other): the steps, then the basket, then the price lists. Never "all", which is the heavy form
  const pa = (what: string) => ({ p_what: what, p_vendor: null, p_store: null, p_item: null }), op = !!o.prices && s3;
  const p1 = useAsk<Prices>("dunkin_prices", op ? pa("steps") : null), t1 = settled(p1), p2 = useAsk<Prices>("dunkin_prices", op && t1 ? pa("basket") : null), t2 = settled(p2), p3 = useAsk<Prices>("dunkin_prices", op && t1 && t2 ? pa("lists") : null), t3 = settled(p3), pDone = t1 && t2 && t3;
  const prAll: Prices | null = pDone && (p1.d || p2.d || p3.d) ? { allowed: true, window: p1.d?.window || p2.d?.window || p3.d?.window, steps: p1.d?.steps, basket: p2.d?.basket, lists: p3.d?.lists } : null;
  const pr = { d: prAll, err: pDone && !prAll ? p1.err || p2.err || p3.err : "", again: () => { if (p1.err) p1.again(); if (p2.err) p2.again(); if (p3.err) p3.again(); } };
  if (fs.d) KEPT.stores = fs.d; if (pr.d) KEPT.prices = pr.d;
  const st = fs.d || KEPT.stores, base = fm.d || st, fd: Food | null = base ? { ...base, months: fm.d?.months, stores: st?.stores, store_months: st?.store_months } : null;
  /** every answer this screen asked for is in, or failed: the list can be drawn once and will not grow under a finger */
  const ready = settled(w) && s1 && (!om || settled(fm)) && (!os || settled(fs)) && (!o.prices || pDone);
  return { w, dn, pr: { d: pr.d || KEPT.prices, err: pr.err, again: pr.again }, fd: { d: fd, err: fm.err || fs.err, again: () => { fm.again(); fs.again(); } }, latest, ready, asked: { stores: !!o.stores || !!KEPT.stores, prices: !!o.prices || !!KEPT.prices } };
}
/** One store's answers, one after another: the short list, donuts, then this store's own food cost and price steps (both small) */
export function useStoreWorth(id: string | null, /** a week, a month or a range is picked: the short list isn't asked for */ off = false) {
  const day = S.day, latest = !!day && day === H.LATEST;
  const w = useAsk<Worth>("dunkin_worth", day && id && !off ? { p_day: day } : null), s0 = off || settled(w);
  const dn = useAsk<DonutsMore>("dunkin_worth_more", id && latest && s0 ? { p_what: "donuts", p_day: null } : null), s1 = s0 && (!latest || settled(dn));
  const fd = useAsk<Food>("dunkin_food", id && s1 ? { p_what: "all", p_store: id } : null), s2 = s1 && settled(fd);
  const sq = useAsk<Prices>("dunkin_prices", id && s2 ? { p_what: "steps", p_vendor: null, p_store: id, p_item: null } : null), s3 = s2 && settled(sq);
  return { w, dn, fd, sq, latest, next: s3 };
}

// ---- words
const usd0 = (n: number) => money(Math.round(n));
export const pc1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1) + "%";
export const signed = (n: number) => (Math.abs(n) < 0.05 ? "0.0%" : (n > 0 ? "+" : "−") + Math.abs(n).toFixed(1) + "%");
export const upDown = (n: number, what = "") => (Math.abs(n) < 0.05 ? "level" + (what ? " " + what : "") : Math.abs(n).toFixed(1) + "% " + (n > 0 ? "over" : "under") + (what ? " " + what : ""));
export const span = (a: string, z: string) => (a === z ? wd(a) + ", " + mdY(a) : md(a) + " to " + mdY(z));
export const monthName = (m: string, long = true) => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: long ? "long" : "short", year: "numeric", timeZone: "UTC" });
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const uniq = (h: Hol[]) => { const n = Array.from(new Set((h || []).map((x) => x.name))); return n.includes("Thanksgiving") ? n.filter((x) => x !== "Thanksgiving week") : n; };
export const chgOf = (c: { cur: number | null; prev: number | null } | null | undefined) => (c && c.cur != null && c.prev ? (c.cur / c.prev - 1) * 100 : null);
export const txChg = (c: { cur_tx: number | null; prev_tx: number | null } | null | undefined) => (c && c.cur_tx != null && c.prev_tx ? (c.cur_tx / c.prev_tx - 1) * 100 : null);
/** The holidays on either side of a comparison, in words. Empty when neither side touches one */
export function holNote(c: Cmp | null | undefined, one: boolean, then = "a year ago"): string {
  if (!c) return ""; const a = uniq(c.holidays), b = uniq(c.was_holidays); if (!a.length && !b.length) return "";
  if (one) return [a.length ? "This day is " + list(a) + "." : "", b.length ? wd(c.was_to) + ", " + mdY(c.was_to) + " was " + list(b) + "." : ""].filter(Boolean).join(" ");
  return [a.length ? "These days hold " + list(a) + "." : "No holiday falls in these days.", b.length ? "The days " + then + " held " + list(b) + "." : "No holiday fell in the days " + then + "."].filter(Boolean).join(" ");
}
export const holIn = (w: Worth | null, k = "week_before") => (w ? uniq(w.head.cmp[k]?.holidays || []) : []);

// ---- stores in view
export const nameOf = (code: string, w?: Worth | null) => H.by[code]?.short || street(w?.stores.find((s) => s.code === code)?.name) || code;
export const placeOf = (code: string) => { const s = H.by[code]; return s ? [s.city, s.state].filter(Boolean).join(", ") : ""; };
export const laborPct = (s: WStore) => (s.labor && s.labor.net > 0 ? (100 * s.labor.cost) / s.labor.net : null);
export const laborPct7 = (s: WStore) => (s.week && s.week.labor_cost != null && s.week.labor_net ? (100 * s.week.labor_cost) / s.week.labor_net : null);
export const checkOf = (s: WStore) => (s.tx && s.tx_net ? s.tx_net / s.tx : null);
export const voidPct = (s: WStore) => (s.net && s.voids != null ? (100 * s.voids) / s.net : null);
export const compPct = (s: WStore) => (s.net && s.comps != null ? (100 * s.comps) / s.net : null);
export const yearChg = (p: Pair | null, min: number) => (p && p.days >= min && p.prev > 0 ? (p.cur / p.prev - 1) * 100 : null);
export const checkChg = (p: Pair | null) => (p && p.cur_tx && p.prev_tx && p.cur_tx_net && p.prev_tx_net ? (p.cur_tx_net / p.cur_tx / (p.prev_tx_net / p.prev_tx) - 1) * 100 : null);
/** The extra half-time on a store's overtime in the seven days: an estimate from its own straight-time cost an hour */
export const otPremium = (s: WStore) => { const k = s.week; if (!k || !k.ot || k.labor_cost == null || !k.labor_hours) return null; const rate = k.labor_cost / (k.labor_hours + 0.5 * k.ot); return { rate, usd: 0.5 * k.ot * rate }; };
export const middle = (v: (number | null | undefined)[]) => { const a = v.filter((x): x is number => x != null && isFinite(x)).sort((p, q) => p - q); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };
/** Place among the stores that have the number: 1 is the biggest when high is first */
export function rankIn(stores: WStore[], get: (s: WStore) => number | null, code: string, highFirst = true): { at: number; of: number } | null {
  const L = stores.map((s) => ({ c: s.code, v: get(s) })).filter((x) => x.v != null).sort((a, b) => (highFirst ? b.v! - a.v! : a.v! - b.v!)), i = L.findIndex((x) => x.c === code);
  return i < 0 ? null : { at: i + 1, of: L.length };
}
/** Why a store's sales moved against a year ago, in one line: checks or the average check */
export function whySales(p: Pair | null): string {
  const t = txChg(p), c = checkChg(p); if (t == null || c == null) return "";
  const a = "checks " + (Math.abs(t) < 0.05 ? "level" : (t > 0 ? "up " : "down ") + Math.abs(t).toFixed(1) + "%"), b = "average check " + (Math.abs(c) < 0.05 ? "level" : (c > 0 ? "up " : "down ") + Math.abs(c).toFixed(1) + "%");
  return Math.abs(t) >= Math.abs(c) ? a + ", " + b : b + ", " + a;
}

// ---- the day and the week, for the stores in view
export type Side = { cur: number; prev: number; stores: number; tx: number | null; from: string; to: string; wasFrom: string; wasTo: string; note: string } | null;
const fromCmp = (c: Cmp | undefined, one: boolean, then?: string): Side => (c && c.cur != null && c.prev ? { cur: c.cur, prev: c.prev, stores: c.stores, tx: txChg(c), from: c.from, to: c.to, wasFrom: c.was_from, wasTo: c.was_to, note: holNote(c, one, then) } : null);
const fromPairs = (L: (Pair | null)[], c: Cmp | undefined, then?: string): Side => { const P = L.filter((p): p is Pair => !!p && p.prev > 0); if (!P.length || !c) return null; const cur = P.reduce((t, p) => t + p.cur, 0), prev = P.reduce((t, p) => t + p.prev, 0), ct = P.reduce((t, p) => t + (p.cur_tx || 0), 0), pt = P.reduce((t, p) => t + (p.prev_tx || 0), 0); return prev > 0 ? { cur, prev, stores: P.length, tx: ct && pt ? (ct / pt - 1) * 100 : null, from: c.from, to: c.to, wasFrom: c.was_from, wasTo: c.was_to, note: holNote(c, false, then) } : null; };
/** The same stores on the same days, from the days kept in the browser. For a state on a single day against a week before */
function fromDays(codes: string[], a: string, z: string, back: number): Side {
  let cur = 0, prev = 0; const seen = new Set<string>();
  for (const d of between(a, z)) { const s = H.sales[d], p = H.sales[addD(d, -back)]; if (!s || !p) continue; for (const id of codes) if (s[id] && p[id] && s[id][0] >= 100 && p[id][0] >= 100) { cur += s[id][0]; prev += p[id][0]; seen.add(id); } }
  return prev > 0 ? { cur, prev, stores: seen.size, tx: null, from: a, to: z, wasFrom: addD(a, -back), wasTo: addD(z, -back), note: "" } : null;
}
export type Head = { day: string; net: number | null; stores: number; tx: number | null; week: { from: string; to: string; net: number | null; stores: number; days: number }; dayWeek: Side; dayYear: Side; dayDate: Side; weekBefore: Side; weekYear: Side; weekDate: Side; /** a state on a single day: the year-ago figure is only worked out for all stores */ dayYearAll: boolean; laborDay: number | null; labor7: number | null; laborUsual: number | null; ot7: number | null; otStores: number };
export function headFor(w: Worth, codes: string[], all: boolean): Head {
  const c = w.head.cmp, day = w.day!, on = new Set(codes), L = w.stores.filter((s) => on.has(s.code));
  if (all) { const d = w.head.day, k = w.head.week, b = w.head.before;
    return { day, net: d.stores ? d.net : null, stores: d.stores, tx: d.tx, week: { from: w.week.from, to: w.week.to, net: k.net, stores: k.stores, days: k.days }, dayWeek: fromCmp(c.day_week, true), dayYear: fromCmp(c.day_year, true), dayDate: fromCmp(c.day_date, true), weekBefore: fromCmp(c.week_before, false, "before"), weekYear: fromCmp(c.week_year, false), weekDate: fromCmp(c.week_date, false), dayYearAll: false,
      laborDay: d.labor_cost != null && d.labor_net ? (100 * d.labor_cost) / d.labor_net : null, labor7: k.labor_cost != null && k.labor_net ? (100 * k.labor_cost) / k.labor_net : null, laborUsual: b.labor_cost != null && b.labor_net ? (100 * b.labor_cost) / b.labor_net : null, ot7: k.ot, otStores: k.ot_stores }; }
  const s = H.sales[day] || {}, l = H.labor[day] || {}, ck = H.checks[day] || {}; let net = 0, n = 0, tx = 0, lc = 0, ln = 0;
  for (const id of codes) { if (s[id] && s[id][0] >= 100) { net += s[id][0]; n++; if (l[id] && l[id][0] > 0) { lc += l[id][2]; ln += s[id][0]; } } if (ck[id]) tx += ck[id][0]; }
  const wk = L.filter((x) => x.week), wl = wk.filter((x) => x.week!.labor_cost != null && x.week!.labor_net), cost7 = wl.reduce((t, x) => t + x.week!.labor_cost!, 0), net7 = wl.reduce((t, x) => t + x.week!.labor_net!, 0), us = wl.filter((x) => x.week!.labor_usual != null), usual = us.reduce((t, x) => t + x.week!.labor_usual! * x.week!.labor_net!, 0), un = us.reduce((t, x) => t + x.week!.labor_net!, 0);
  return { day, net: n ? net : null, stores: n, tx: tx || null, week: { from: w.week.from, to: w.week.to, net: wk.length ? wk.reduce((t, x) => t + x.week!.net, 0) : null, stores: wk.length, days: w.head.week.days }, dayWeek: fromDays(codes, day, day, 7), dayYear: null, dayDate: null, weekBefore: fromPairs(L.map((x) => x.before7), c.week_before, "before"), weekYear: fromPairs(L.map((x) => x.year7), c.week_year), weekDate: null, dayYearAll: true,
    laborDay: ln > 0 ? (100 * lc) / ln : null, labor7: net7 > 0 ? (100 * cost7) / net7 : null, laborUsual: un > 0 ? usual / un : null, ot7: wk.length ? wk.reduce((t, x) => t + (x.week!.ot || 0), 0) : null, otStores: wk.filter((x) => (x.week!.ot || 0) >= 1).length };
}

// ---- the month food cost is read for: the month of the day picked when it is on file, else the latest one before it
export function foodAt(fd: Food | null, day: string): { m: FoodMonth; i: number } | null {
  if (!fd || !fd.months) return null; const want = day.slice(0, 7), L = fd.months.filter((m) => m.month <= want && m.stores > 0 && m.food_paper_pct != null); if (!L.length) return null;
  const m = L[L.length - 1], i = (fd.store_months || []).indexOf(m.month); return { m, i };
}
/** Why food cost is what was bought and nothing else. Crunchtime's weekly "counts" turned out to be its own running book quantities, not counts of the shelf
 *  (they rise every week at almost every store and never fall), so a "used" figure worked out from them is too low and is not shown anywhere.
 *  The pages never read the function's used fields, whether they come back empty or not */
export const BOOK = "Crunchtime's weekly counts are its own book quantities, not shelf counts, so food cost here is what was bought.";
export type FoodRow = { code: string; name: string; net: number; food: number | null; paper: number | null; both: number | null; all: number | null };
export function foodRows(fd: Food | null, i: number, on?: Set<string>): FoodRow[] {
  if (!fd || i < 0) return [];
  return (fd.stores || []).filter((s) => (!on || on.has(s.code)) && s.food_paper_pct[i] != null && s.net[i]).map((s) => ({ code: s.code, name: H.by[s.code]?.short || s.name, net: s.net[i]!, food: s.food_pct[i], paper: s.paper_pct[i], both: s.food_paper_pct[i], all: s.purchases_pct[i] }));
}
/** The stores in view added up, each weighted by its sales: what the month row says for all stores, worked out for a state */
export function foodSum(rows: FoodRow[]) { const w = (get: (r: FoodRow) => number | null) => { const L = rows.filter((r) => get(r) != null), n = L.reduce((t, r) => t + r.net, 0); return n > 0 ? L.reduce((t, r) => t + get(r)! * r.net, 0) / n : null; }; return { stores: rows.length, net: rows.reduce((t, r) => t + r.net, 0), food: w((r) => r.food), both: w((r) => r.both), all: w((r) => r.all) }; }
const monthDays = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

// ---- one row of the list
export type Look = {
  id: string; kind: string; code: string | null; /** the store, or "All stores" */ where: string; title: string; /** what it is in a few words, where the kind's own words don't fit */ what?: string; /** the dollars, with what they are */ val: string; /** Estimate, Upper limit: said next to the dollars */ tag?: string;
  /** the two numbers that put it on the list, short enough for the row itself: "28.7% of sales, usual 18.4%" */ short?: string; /** the numbers in one line */ line: string; /** how it was worked out, with its dates */ math: string[]; usdWeek: number; usd: number; /** where the page that explains it is */ to?: { page: string; sub?: string; l: string };
};
export const KINDS: Record<string, string> = { labor: "Labor", overtime: "Overtime", voids: "Voids", comps: "Comps", over_short: "Over or short", donuts: "Donuts", prices: "Prices", lists: "Price lists", food: "Food cost" };
const own = "No target is set for this, so the store is held against its own last four weeks and nothing else.";
function one(it: Item, w: Worth, dn: DonutsMore | null): Look | null {
  const x = it.x || {}, code = it.code, where = code ? nameOf(code, w) : "All stores", dates = span(it.from, it.to), hol = holIn(w), holLine = hol.length ? list(hol) + (hol.length === 1 ? " is" : " are") + " in these 7 days, and a slow or closed day pushes a share up." : "";
  const base = { id: it.kind + (code || "all") + it.to, kind: it.kind, code, where, usd: Number(it.usd) || 0, usdWeek: Number(it.usd_week) || 0 };
  if (it.kind === "labor") return { ...base, title: "Labor took more of sales than in any of its last four weeks", short: "Labor " + pc1(x.pct) + " of sales, usual " + pc1(x.usual), val: usd0(it.usd || 0) + " above its usual share", line: pc1(x.pct) + " of sales. Its four weeks before: " + pc1(x.usual) + ", highest week " + pc1(x.high),
    math: ["Labor was " + usd0(x.cost) + " on " + usd0(x.net) + " of sales, " + dates + " (" + x.days + " days with sales): " + pc1(x.pct) + ".", "Over the " + x.weeks + " weeks before, " + span(w.before.from, w.before.to) + ", its share was " + pc1(x.usual) + ". The gap, " + (x.pct - x.usual).toFixed(1) + " points of " + usd0(x.net) + ", is " + usd0(it.usd || 0) + ".", holLine, own].filter(Boolean), to: code ? { page: "store", sub: code, l: "Open store" } : undefined };
  if (it.kind === "overtime") return { ...base, title: "More overtime than in any of its last four weeks", short: "Overtime " + hrs(x.hours) + " h, usual " + hrs(x.usual) + " h", val: it.usd != null ? "about " + usd0(it.usd) + " of extra half-time" : hrs(x.hours) + " overtime hours", tag: it.usd != null ? "Estimate" : undefined, line: hrs(x.hours) + " overtime hours. Its weeks before averaged " + hrs(x.usual) + ", highest " + hrs(x.high),
    math: [hrs(x.hours) + " overtime hours, " + dates + ". Store total only.", it.usd != null ? "Estimate: the extra half-time is " + hrs(x.hours) + " hours times half of " + cents(x.rate) + ", the store's own straight-time cost an hour (labor dollars divided by regular hours plus 1.5 times overtime hours). That is about " + usd0(it.usd) + "." : "", "Payroll would give the real figure. " + own].filter(Boolean), to: code ? { page: "store", sub: code, l: "Open store" } : undefined };
  if (it.kind === "voids" || it.kind === "comps") { const v = it.kind === "voids"; return { ...base, short: (v ? "Voids " : "Comps ") + Number(x.pct).toFixed(2) + "% of sales, usual " + Number(x.usual).toFixed(2) + "%", title: (v ? "Voids" : "Comps and discounts") + " took more of sales than in any of its last four weeks", val: usd0(it.usd || 0) + " above its usual share", line: usd0(x.usd) + (v && x.count ? " in " + num(x.count) + (Number(x.count) === 1 ? " void" : " voids") : "") + ", " + Number(x.pct).toFixed(2) + "% of sales. Its four weeks before: " + Number(x.usual).toFixed(2) + "%",
    math: [(v ? "Voids" : "Comps and discounts") + " were " + usd0(x.usd) + " on " + usd0(x.net) + " of sales, " + dates + ": " + Number(x.pct).toFixed(2) + "%.", "Over the " + x.weeks + " weeks before, " + span(w.before.from, w.before.to) + ", the share was " + Number(x.usual).toFixed(2) + "% and the highest week " + Number(x.high).toFixed(2) + "%. The gap times the sales is " + usd0(it.usd || 0) + ".", own], to: code ? { page: "store", sub: code, l: "Open store" } : undefined }; }
  if (it.kind === "over_short") return { ...base, title: "Short on most days a deposit was keyed", short: "Short on " + x.short_days + " of " + x.keyed_days + " deposit days", val: usd0(it.usd || 0) + " short over " + x.keyed_days + " days", line: "Short on " + x.short_days + " of the " + x.keyed_days + " days with a deposit keyed, " + dates,
    math: ["Over or short as Crunchtime has it, adding up only the " + x.keyed_days + " days a deposit was keyed, out of " + x.days + " days with sales, " + dates + ".", "A day with no deposit keyed is left out. It reads as short by the whole day's cash, and that is not cash missing.", "A deposit keyed late, split in two or keyed on another day would explain this. It is a pattern at the store worth a look, and nothing more than that."], to: code ? { page: "store", sub: code, l: "Open store" } : undefined };
  if (it.kind === "donuts") { const n = dn?.judged || 0, bits = [x.donut_usd > 0 ? Math.round(x.donut_pct) + "% of delivered donuts rung up (middle store " + Math.round(x.donut_middle) + "%)" : "", x.munchkin_usd > 0 ? "Munchkins " + Math.round(x.munchkin_pct) + "% (middle store " + Math.round(x.munchkin_middle) + "%)" : ""].filter(Boolean);
    return { ...base, title: "Fewer delivered donuts rung up than at most stores", val: "about " + usd0(it.usd || 0) + " at the kitchen's price", tag: "Estimate, upper limit", line: bits.join(". "),
      math: [dates + ": " + num(x.donuts_delivered) + " donuts delivered, " + num(x.donuts_left) + " not rung up under any button (" + usd0(x.donut_left_cost) + " at the kitchen's price). Munchkins: " + num(x.munchkins_delivered) + " delivered, " + num(x.munchkins_left) + " not rung up (" + usd0(x.munchkin_left_cost) + ").", "Listed because its share is in the lowest quarter of the " + n + " stores on the donut kitchen's sign-in.", "Estimate: the pieces it would have rung up at the middle store's share, at the kitchen's price" + (x.donut_usd > 0 && x.munchkin_usd > 0 ? ": " + usd0(x.donut_usd) + " for donuts and " + usd0(x.munchkin_usd) + " for Munchkins." : "."), "An upper limit, not a count of anything thrown out. Pieces given away, sampled or rung up some other way are in it."], to: { page: "donuts", sub: "rung", l: "See delivered and rung up" } }; }
  return null;
}
const VENDOR: Record<string, string> = { NDCP: "the distributor", SUP: "the donut kitchen" };
const STATES: Record<string, string> = { IL: "Illinois", IN: "Indiana", MI: "Michigan", WI: "Wisconsin", MO: "Missouri", OH: "Ohio", IA: "Iowa", KY: "Kentucky" };
const vendorOf = (v: string) => VENDOR[v] || v;
const packOf = (p: string | null) => (p ? " (" + (/^ea$/i.test(p) ? "each" : p.toLowerCase()) + ")" : "");
const price = (n: number) => (n < 1 ? "$" + n.toFixed(Math.abs(Math.round(n * 100) - n * 100) > 0.005 ? 3 : 2) : cents(n));
export const priceOf = price;
export const stepLine = (t: PStep) => (t.product || "Item " + t.item) + packOf(t.pack) + ": " + price(t.was) + " to " + price(t.now);
const statesOf = (x: string) => list(x.split(",").map((q) => STATES[q.trim()] || q.trim()));
/** What a delivery day's cases cost against the same cases at each store's own earlier price: the latest day for a vendor */
export function basketNow(pr: Prices | null, vendor = "NDCP") { const L = (pr?.basket || []).filter((b) => b.vendor === vendor && b.index_pct != null); return L.length ? L[L.length - 1] : null; }
/** Month dollars into week dollars, only to put a month row in the same order as the week rows */
const aWeek = (month: number) => (month * 7) / 30.4;
/** Every row for the stores in view, most dollars a week first */
export function looks(w: Worth | null, dn: DonutsMore | null, pr: Prices | null, fd: Food | null, codes: string[], all: boolean): Look[] {
  if (!w || !w.day) return []; const on = new Set(codes), out: Look[] = [];
  for (const it of w.items) if (it.code && on.has(it.code)) { const r = one(it, w, dn); if (r) out.push(r); }
  for (const it of dn?.items || []) if (it.code && on.has(it.code)) { const r = one(it, w, dn); if (r) out.push(r); }
  if (all && pr && pr.steps && pr.window) {
    const T = pr.steps.totals, top = pr.steps.rises || [], b = basketNow(pr), win = pr.window;
    if (T.rises_month_cost > 0) out.push({ id: "prices" + win.to, kind: "prices", code: null, where: "All stores", usd: T.rises_month_cost, usdWeek: aWeek(T.rises_month_cost), title: "Vendor prices stepped up", val: "about " + usd0(T.rises_month_cost) + " a month if it holds", tag: "Estimate",
      line: (b ? "On " + md(b.day) + " the distributor's cases cost " + Number(b.index_pct).toFixed(1) + "% more than the same cases at each store's own earlier price (" + num(b.stores) + " stores delivered that day). " : "") + num(T.rises) + " products up, " + num(T.falls) + " down",
      math: ["From the lines of every store's vendor bills, " + span(win.from, win.to) + ". Each store is held against its own earlier price, " + span(win.earlier_from, win.earlier_to) + ".", "A step is a product's price 1% or more away from that store's earlier price on every delivery since, up to a recent one.", "Estimate: each step times what those stores bought in the latest 28 days, scaled to a month. It holds only if the price and the volume hold.",
        ...top.slice(0, 6).map((t) => stepLine(t) + ", up " + Number(t.pct).toFixed(1) + "%, at " + num(t.stores) + " of the " + num(t.stores_buying) + " stores that buy it so far: about " + usd0(t.month_cost) + " a month" + (t.stores < t.stores_buying && t.month_cost_if_all > t.month_cost ? ", about " + usd0(t.month_cost_if_all) + " if it reaches them all." : ".")),
        T.falls_month_cost < 0 ? "Prices that stepped down take about " + usd0(-T.falls_month_cost) + " a month off." : ""].filter(Boolean), to: { page: "prices", l: "See prices" } });
  }
  if (all && pr && pr.lists && pr.window) {
    const by: Record<string, PList[]> = {}; for (const x of pr.lists.products || []) (by[x.vendor] ||= []).push(x);
    for (const v of Object.keys(by)) { const P = by[v].slice().sort((a, b) => b.month_gap - a.month_gap), gap = P.reduce((t, x) => t + (x.month_gap || 0), 0), a = P[0]; if (gap <= 0 || !a || a.lists.length < 2) continue; const lo = a.lists[0], hi = a.lists[a.lists.length - 1];
      out.push({ id: "lists" + v + pr.window.to, kind: "lists", code: null, where: "All stores", usd: gap, usdWeek: aWeek(gap), title: "The bills show two price lists from " + vendorOf(v), val: "about " + usd0(gap) + " a month between them", tag: "Estimate",
        line: num(P.length) + (P.length === 1 ? " product" : " products") + ". " + num(lo.stores) + " " + statesOf(lo.states) + " stores are billed less than " + num(hi.stores) + " " + statesOf(hi.states) + " stores",
        math: ["What the bills show, " + span(pr.window.recent_from, pr.window.recent_to) + ": the same product billed at clearly different prices, more than 3% apart, to groups of five or more stores.", "Estimate: the gap to the lowest list times what the stores on the higher list bought in those 28 days, scaled to a month.", "It may simply be two kitchens, each with its own costs. It is worth asking about, and nothing more than that.",
          ...P.slice(0, 4).map((x) => (x.product || "Item " + x.item) + packOf(x.pack) + ": " + x.lists.map((q) => price(q.price) + " at " + num(q.stores) + " " + statesOf(q.states) + " stores").join(", ") + ". About " + usd0(x.month_gap) + " a month.")], to: { page: "prices", l: "See prices" } }); }
  }
  const f = foodAt(fd, w.day);
  if (f) for (const r of foodRows(fd, f.i, on)) if (r.food != null && r.food > LINE) { const over = ((r.food - LINE) / 100) * r.net, d = monthDays(f.m.month);
    out.push({ id: "food" + r.code + f.m.month, kind: "food", code: r.code, where: r.name, usd: over, usdWeek: (over * 7) / d, title: "Food bought was over 28% of sales", val: usd0(over) + " over the line in " + monthName(f.m.month, false), tag: "Bought",
      line: "Food " + pc1(r.food) + " of sales" + (r.both != null ? ", " + pc1(r.both) + " with paper" : "") + ". The line is 28%",
      math: ["Bills dated in " + monthName(f.m.month) + " from every vendor, sorted by Crunchtime's category, over that month's net sales of " + usd0(r.net) + ".", "Food alone was " + pc1(r.food) + ". " + (r.food - LINE).toFixed(1) + " points over 28% is " + usd0(over) + ".", "This is what was bought, so a month with one more delivery reads high. " + BOOK, "The owner has not said whether 28% means food alone or food and paper. Both are shown, and neither is judged until he does."], to: { page: "home", sub: "food", l: "See food cost" } }); }
  return out.sort((a, b) => b.usdWeek - a.usdWeek);
}
/** What the row's store page section is */
export const MISSING: Record<string, string> = { no_sales: "No sales on file for this day", never: "Marked open, with no day of sales on file yet", no_labor: "Sales but no clock-ins on file", no_deposit: "No deposit keyed in the 28 days" };
