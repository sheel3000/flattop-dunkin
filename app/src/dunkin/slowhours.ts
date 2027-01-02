// The arithmetic behind Find money > Slow hours (pages/SlowHours.tsx). The database hands over facts (dunkin_slow_hours); what may be said of them is worked out here, so
// app/test/slowhours.test.ts can check it on made-up stores. No imports that run. Nothing here is money found: every dollar is an "if".

/** [hour, visits, sales, app orders, app sales], every store and day of the window together */
export type HRow = [number, number, number, number, number];
/** [hour, stores, sales, checks, labor cost, people on at a store], Oracle's quarter hours */
export type LRow = [number, number, number, number, number, number];
/** [code, state, days, app orders, after 2 PM, the first half: app orders, after 2 PM, counter visits 5 to 11 AM, 2 to 6 PM, a year before: both, earliest close, open all night, first day] */
export type Store = [string, string, number, number, number, number, number, number, number, number | null, number | null, number | null, boolean, string | null];
/** pm: 2 to 6 PM. am: before 2. A 0 is the usual: the same weekday at the same stores */
export type Event = { day: string; base: string[]; stores: number; pm: number; pm0: number; am: number; am0: number; usd: number; usd0: number; all: number; all0: number; up: number; uses: number; given: number; cost: number; hours: number; hours0: number; pay: number; pay0: number; /** afternoon visits for 1,000 morning ones, two weeks before and two after */ before: number; after: number };
/** [day, DoorDash orders at the stores on file all along, at every store on file, their sales, stores on file, DoorDash offers used, $6 off $20 used] */
export type DRow = [string, number, number, number, number, number, number];
/** [month, DoorDash orders, Uber Eats orders, store days, DoorDash offers used] */
export type MRow = [string, number, number, number, number | null];
export type Slow = { none?: boolean; made: string; from: string; to: string; days: number; stores_n: number; store_days: number; skipped: [string, string][]; hours: HRow[]; pm: { drink: number; drink_only: number; drink_donut: number; checks: number; am_checks: number; am_drink_only: number };
  labor: { days: number; from: string; to: string; hours: LRow[] }; food: { month: string; share: number }; keep: number; latte: { price: number; cost: number }; donut: { price: number; cost: number }; events: Event[]; dd_months: MRow[]; dd_days: DRow[]; chill: { from: string; to: string; days: number; uses: number }; stores: Store[]; /** [counter or apps, pair, gets it, left alone] */ pairs: ["counter" | "apps", number, string, string][]; pairs_on: string | null };

const sum = <T,>(L: T[], f: (x: T) => number) => L.reduce((t, x) => t + f(x), 0);
/** An average store's afternoon: 2 to 6 PM, and 2 to 5 for the apps, the hours DoorDash's own happy hour runs */
export function afternoon(d: Slow) {
  const n = d.store_days, P = d.hours.filter((h) => h[0] >= 14 && h[0] < 18), Q = P.filter((h) => h[0] < 17), v = sum(P, (h) => h[1]), usd = sum(P, (h) => h[2]), a = sum(P, (h) => h[3]), au = sum(P, (h) => h[4]), q = sum(Q, (h) => h[3]), apps = sum(d.hours, (h) => h[3]);
  return { visits: v / n, day: sum(d.hours, (h) => h[1]) / n, usd: usd / n, check: usd / v, app: a / n, appShare: a / apps, appVisit: au / a, app25: q / n, app25Check: sum(Q, (h) => h[4]) / q, counter: (v - a) / n, counterCheck: (usd - au) / (v - a), donuts: d.pm.drink_donut / n, drinkOnly: d.pm.drink_only / d.pm.checks, drinkOnlyAm: d.pm.am_drink_only / d.pm.am_checks };
}
/** People on and how busy they are, 2 to 6 PM against 8 AM. share: labor out of sales */
export function crew(d: Slow) {
  const n = d.labor.days, P = d.labor.hours.filter((h) => h[0] >= 14 && h[0] < 18), at = (h: LRow[]) => ({ people: sum(h, (x) => x[5]) / h.length, each: sum(h, (x) => x[3]) / sum(h, (x) => x[5] * x[1] * n), share: sum(h, (x) => x[4]) / sum(h, (x) => x[2]), cost: sum(h, (x) => x[4]) / (Math.max(...h.map((x) => x[1])) * n) });
  const am = d.labor.hours.filter((h) => h[0] === 8); return P.length === 4 && am.length ? { pm: at(P), am: at(am) } : null;
}
/** What one more visit would leave after food and paper, and over every store for a year. after: with royalty, ad fund and card fees at the app's own assumption */
export function oneMore(d: Slow) { const c = afternoon(d).check, each = c * (1 - d.food.share), after = c * d.keep; return { each, after, year: each * d.stores_n * 365, yearAfter: after * d.stores_n * 365 }; }

// ---- will it pay?
export type Offer = { k: string; l: string; /** dollars off, or a share of the order */ off?: number; pct?: number; /** one thing at its own price and cost, not the whole order */ item?: "latte" | "donut"; at?: number };
export const COUNTER: Offer[] = [{ k: "1", l: "$1 off", off: 1 }, { k: "2", l: "$2 off", off: 2 }, { k: "25", l: "25% off", pct: 0.25 }, { k: "d", l: "$1 donut with a drink", item: "donut", at: 1 }, { k: "l", l: "$3 medium latte", item: "latte", at: 3 }];
export const APPS: Offer[] = [{ k: "20", l: "20% off", pct: 0.2 }, { k: "25", l: "25% off", pct: 0.25 }, { k: "30", l: "30% off", pct: 0.3 }, { k: "4", l: "$4 off", off: 4 }];
/** DoorDash's listed rates, and the fee its page for Canada gives. Ours are not on file */
export const RATES = [0.15, 0.25, 0.3], FEES = [0, 0.99];
export type Terms = { price: number; off: number; /** food and paper, dollars */ cost: number; /** the app's share of what the guest pays */ rate?: number; /** the app's flat charge on an order that uses the offer */ fee?: number; /** royalty, ad fund and card fees, a share of what the guest pays */ roy?: number };
/** new: what an order that would not have come leaves. lost: what the offer costs on one that was coming anyway. share: of all who use it, how many must be new. null when a new one leaves nothing */
export function terms({ price, off, cost, rate = 0, fee = 0, roy = 0 }: Terms) { const left = 1 - rate - roy, fresh = (price - off) * left - cost - fee, lost = off * left + fee; return { fresh, lost, share: fresh > 0 ? lost / (lost + fresh) : null }; }
export type Answer = { /** lowest and highest, as far as the rate and the fee aren't known */ fresh: [number, number]; lost: [number, number]; share: [number, number] | null; /** extra a day to break even. null when nobody knows how many come for it now, or regulars don't get it */ need: [number, number] | null; now: number | null };
export function pays(d: Slow, where: "counter" | "apps", o: Offer, all: boolean, rate: number | null, fee: number | null, roy = 0): Answer {
  const a = afternoon(d), app = where === "apps", it = o.item ? d[o.item] : null, price = it ? it.price : app ? a.app25Check : a.counterCheck, off = it ? it.price - o.at! : o.off ?? price * o.pct!, cost = it ? it.cost : price * d.food.share;
  const T = (app ? (rate == null ? [RATES[0], RATES[RATES.length - 1]] : [rate]) : [0]).flatMap((r) => (app ? (fee == null ? FEES : [fee]) : [0]).map((f) => terms({ price, off, cost, rate: r, fee: f, roy }))), two = (v: number[]): [number, number] => [Math.min(...v), Math.max(...v)];
  const now = app ? a.app25 : o.item === "donut" ? a.donuts : o.item === "latte" ? null : a.counter, ok = T.every((t) => t.fresh > 0);
  return { fresh: two(T.map((t) => t.fresh)), lost: two(T.map((t) => t.lost)), share: ok ? two(T.map((t) => t.share!)) : null, need: ok && all && now != null ? two(T.map((t) => (now * t.lost) / t.fresh)) : null, now };
}

// ---- what past promos did
/** A free-latte afternoon. left: extra sales, less the lattes, the food in the rest, and the extra crew. whole: the same with the day's sales over that morning's forecast, when it is given */
export function event(e: Event, food: number, over?: number | null) {
  const sales = e.usd - e.usd0, latte = e.uses * e.cost, pay = e.pay - e.pay0, left = (s: number) => s - latte - Math.max(0, s) * food - pay;
  return { more: e.pm - e.pm0, times: e.pm / e.pm0, sales, latte, rest: sales * food, pay, left: left(sales), each: left(sales) / e.stores, whole: over == null ? null : left(over) / e.stores, perUse: (e.pm - e.pm0) / e.uses };
}
/** Days a big DoorDash offer ran, or that are no ordinary day, so they are never what another day is held against */
const ODD = ["2026-11-05", "2026-11-06", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"];
const add = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** DoorDash orders on some days against the same weekdays one and two weeks either side, at the stores on file all along. band: how far ordinary weeks miss, 95 in 100 */
export function burst(D: DRow[], days: string[]) {
  const M = new Map(D.filter((r) => r[0] < "2026-12-24").map((r) => [r[0], r])), six = new Set(D.filter((r) => r[6] > 20).map((r) => r[0])), bad = (x: string) => six.has(x) || ODD.includes(x);
  const gap = (L: string[]) => { let c = 0, e = 0; for (const x of L) { const v = [-14, -7, 7, 14].map((n) => add(x, n)).filter((y) => M.has(y) && !bad(y) && !L.includes(y)).map((y) => M.get(y)![1]); if (!M.has(x) || !v.length) return null; c += M.get(x)![1]; e += sum(v, (q) => q) / v.length; } return { c, e, g: c / e - 1 }; };
  const it = gap(days); if (!it) return null;
  const R = [...M.keys()].map((x) => days.map((_, i) => add(x, i))).filter((L) => L.every((x) => M.has(x) && !bad(x))).map(gap).filter((x): x is { c: number; e: number; g: number } => !!x).map((x) => x.g), m = sum(R, (x) => x) / R.length, sd = Math.sqrt(sum(R, (x) => (x - m) ** 2) / Math.max(1, R.length - 1));
  const U = D.filter((r) => days.includes(r[0])); return { orders: it.c, expected: it.e, g: it.g, band: 2 * sd, tries: R.length, uses: sum(U, (r) => r[5]), six: sum(U, (r) => r[6]), all: sum(U, (r) => r[2]), check: sum(U, (r) => r[3]) / sum(U, (r) => r[2]) };
}
/** DoorDash orders a store a day, month by month, and the month an offer began against the month before */
export function began(M: MRow[], month: string) {
  const per = M.map((m) => ({ m: m[0], dd: m[1] / m[3], ue: m[2] / m[3] })), i = per.findIndex((x) => x.m === month); if (i < 1) return null;
  const mv = per.slice(1).map((x, n) => Math.abs(x.dd / per[n].dd - 1)).filter((_, n) => n + 1 !== i).sort((a, b) => a - b); return { per, dd: per[i].dd / per[i - 1].dd - 1, ue: per[i].ue / per[i - 1].ue - 1, /** the biggest move between any other two months */ wide: mv[mv.length - 1], uses: M[i][4] == null ? null : M[i][4]! / M[i][1] };
}

// ---- which stores first
export type Room = { code: string; /** a day */ busy: number; now: number; usual: number; gap: number; /** apps: past luck, and in both halves of the days. counter: as quiet a year before */ sure: boolean };
const group = (s: string) => (s === "IL" ? "IL" : "Other"), fair = (s: Store, days: number) => s[2] >= 0.75 * days && !s[12] && (s[11] ?? 0) >= 18;
const mid = (v: number[]) => { const q = v.slice().sort((a, b) => a - b), n = q.length; return n ? (n % 2 ? q[(n - 1) / 2] : (q[n / 2 - 1] + q[n / 2]) / 2) : 0; };
/** Busy on the apps, quiet on them after 2 PM: orders a day short of the share the stores of its own state do. Most short first */
export function roomApps(S: Store[], days: number): Room[] {
  const on = S.filter((s) => fair(s, days)), sh = new Map(["IL", "Other"].map((g) => { const L = on.filter((s) => group(s[1]) === g); return [g, sum(L, (s) => s[4]) / Math.max(1, sum(L, (s) => s[3]))]; }));
  return on.map((s) => { const p = sh.get(group(s[1]))!, e = p * s[3]; return { code: s[0], busy: s[3] / s[2], now: s[4] / s[2], usual: e / s[2], gap: (e - s[4]) / s[2], sure: e > 0 && (s[4] - e) / Math.sqrt(e) <= -2 && s[6] < p * s[5] && s[4] - s[6] < p * (s[3] - s[5]) }; }).filter((x) => x.gap > 0).sort((a, b) => b.gap - a.gap);
}
/** Strong mornings, weak afternoons: visits a day short of what the middle store of its state does for the same morning */
export function roomCounter(S: Store[], days: number): Room[] {
  const on = S.filter((s) => fair(s, days) && s[7] > 0), M = new Map(["IL", "Other"].map((g) => { const L = on.filter((s) => group(s[1]) === g); return [g, [mid(L.map((s) => s[8] / s[7])), mid(L.filter((s) => s[9]).map((s) => s[10]! / s[9]!))]]; }));
  return on.map((s) => { const [m, y] = M.get(group(s[1]))!, e = m * s[7]; return { code: s[0], busy: s[7] / s[2], now: s[8] / s[2], usual: e / s[2], gap: (e - s[8]) / s[2], sure: !!s[9] && s[10]! / s[9] < y }; }).filter((x) => x.gap > 0).sort((a, b) => b.gap - a.gap);
}

/** Worked out once, on January 2, 2027, from these pairs' own weeks since October with nothing different between them: how far the two sides drift over four weeks, 95 times in 100.
 *  Visits and sales: 2 to 6 PM, ten pairs, three stretches, sides swapped by lot. Apps: nine pairs at 11.6 orders a day a side from 2 to 5 PM, from the count alone, four weeks before and four after */
export const DRIFT = { visits: 0.07, sales: 0.09, apps: 0.22 };
export const TEST = { from: "2027-02-07", to: "2027-03-06" };
