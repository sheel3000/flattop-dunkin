// Sales > Items > Add-ons: the arithmetic (dunkin_addons). No screen and no state, so app/test/addons.test.ts reads it as it is.
// An add-on here is a check with a drink that also has food or a donut. Like with like in two steps: the database works out what a store's rate would be if it did what all stores do in
// each hour and way of ordering; this file holds what is left against the 12 stores nearest in visits. Only what a person at the window or counter can ask for is given a worth.

/** [checks with a drink, with food or a donut, expected, with food, expected, with a donut, expected, drinks by cup, large or extra large, expected] */
export type Asked = [number, number, number, number, number, number, number, number, number, number];
/** One way of ordering: [checks, with a drink, drink and food or a donut, drink and food, drink and a donut, pieces, drinks by cup, large or extra large] */
export type LaneS = [number, number, number, number, number, number, number, number];
export type AStore = { code: string; dt: boolean; days: number; visits: number; lanes: Record<string, LaneS>; asked: Asked; app: [number, number, number] | null };
export type Price = { food: number | null; donut: number | null; donut_cost: number | null; cup: number | null };
/** [store, hour, with a drink, any, expected, food, expected, donut, expected], window and counter together */
export type SHour = [string, number, number, number, number, number, number, number, number];
export type Addons = { none?: boolean; picked: number; from: string; to: string; days: number; on_file: [string, string][]; trading: number; some: number; price: Price;
  /** [way, checks, with a drink, any, food, donut, pieces, drinks by cup, large or larger, dollars, dollars of drink-only checks, dollars of checks with an add-on] */ lanes: [string, number, number, number, number, number, number, number, number, number, number, number][];
  /** [way, hour, with a drink, any, food, donut, drinks by cup, large or larger] */ hours: [string, number, number, number, number, number, number, number][]; stores: AStore[]; by_hour: SHour[] };

/** What one sale keeps after the food itself. Food other than donuts: the owner's 28% line, an assumption. Donuts: the kitchen's own price */
export const FOOD_COST = 0.28, NEAR = 12, FEW = 8, WIDE = 3;
export const LANE: Record<string, string> = { dt: "Drive-thru", in: "Counter", adt: "App, drive-thru", awi: "App, walk-in", kio: "Kiosk", del: "Delivery apps", oth: "Other" };
export const median = (v: number[]) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const pc = (a: number, b: number) => (b > 0 ? (100 * a) / b : 0);

export type Kept = { food: number; donut: number; foodKeep: number; donutKeep: number };
/** Dollars one more food item or one more donut brings in, and keeps. null until both prices are on file */
export function kept(p: Price): Kept | null { return p.food && p.donut && p.donut_cost != null ? { food: p.food, donut: p.donut, foodKeep: p.food * (1 - FOOD_COST), donutKeep: p.donut - p.donut_cost } : null; }

export type Ask = { /** first hour, and the hour it ends */ from: number; to: number; what: "food" | "a donut"; /** of 100 drinks in those hours, with it */ rate: number; /** and at stores like it */ like: number; /** drinks sold with nothing in those hours, a day */ alone: number };
export type Line = { code: string; dt: boolean; visits: number; days: number; drinks: number; /** share of drinks with food or a donut, %, at the window and counter */ rate: number; /** what the same hours and ways come to at stores like it */ like: number | null; /** rate less like, in points */ gap: number | null; food: number | null; donut: number | null; cup: number; cupGap: number | null; items: number;
  /** the guests who order in the app add less here too, so part of it is who comes, not what is asked */ appToo: boolean; /** more add-ons a day it would take to reach stores like it */ more: number; /** a year, sales and what is kept after the food */ sales: number; keep: number; ask: Ask | null };

const g = (s: AStore, i: number, e: number) => pc(s.asked[i] - s.asked[e], s.asked[0]), cupG = (s: AStore) => pc(s.asked[8] - s.asked[9], s.asked[7]), appG = (s: AStore) => (s.app && s.app[0] >= 200 ? pc(s.app[1] - s.app[2], s.app[0]) : null);
/** The stores nearest in visits, a drive-thru store only against drive-thru stores. Fewer than 8 alike is too few to say */
export function alike(s: AStore, all: AStore[]): AStore[] { const L = all.filter((x) => x.dt === s.dt && x.code !== s.code && x.visits > 0).sort((a, b) => Math.abs(Math.log(a.visits / s.visits)) - Math.abs(Math.log(b.visits / s.visits))).slice(0, NEAR); return L.length >= FEW ? L : []; }

/** The three hours in a row with the most to gain, and what to ask for. mid: the gap of stores like it, in points, for food and for donuts */
export function askOf(rows: SHour[], days: number, mid: { food: number; donut: number }, k: Kept): Ask | null {
  const H = new Map(rows.map((r) => [r[1], r])), sh = (r: SHour, what: "food" | "a donut") => (what === "food" ? r[6] + (mid.food / 100) * r[2] - r[5] : r[8] + (mid.donut / 100) * r[2] - r[7]); let best: { u: number; h: number; w: "food" | "a donut" } | null = null;
  for (const w of ["food", "a donut"] as const) for (let h = 0; h <= 24 - WIDE; h++) { const R = Array.from({ length: WIDE }, (_, i) => H.get(h + i)); if (R.some((r) => !r)) continue; const u = (R as SHour[]).reduce((t, r) => t + sh(r, w), 0) * (w === "food" ? k.foodKeep : k.donutKeep); if (u > 0 && (!best || u > best.u)) best = { u, h, w }; }
  if (!best) return null; const b = best, R = Array.from({ length: WIDE }, (_, i) => H.get(b.h + i)!), dr = R.reduce((t, r) => t + r[2], 0), i = b.w === "food" ? 5 : 7, has = R.reduce((t, r) => t + r[i], 0);
  return { from: b.h, to: b.h + WIDE, what: b.w, rate: pc(has, dr), like: pc(has + R.reduce((t, r) => t + sh(r, b.w), 0), dr), alone: R.reduce((t, r) => t + r[2] - r[3], 0) / days };
}

export function lines(d: Addons): Line[] {
  const k = kept(d.price), by = new Map<string, SHour[]>(); for (const r of d.by_hour) by.set(r[0], [...(by.get(r[0]) || []), r]);
  return d.stores.map((s) => {
    const A = s.asked, P = alike(s, d.stores), mid = (f: (x: AStore) => number) => median(P.map(f)), any = g(s, 1, 2), rate = pc(A[1], A[0]), gap = P.length ? any - mid((x) => g(x, 1, 2)) : null, mf = P.length ? mid((x) => g(x, 3, 4)) : 0, md = P.length ? mid((x) => g(x, 5, 6)) : 0, drinks = A[0] / s.days;
    const ag = appG(s), ap = P.map(appG).filter((x): x is number => x != null), more = gap != null && gap < 0 ? (-gap / 100) * drinks : 0, wf = A[4] + A[6] > 0 ? A[4] / (A[4] + A[6]) : 0.5, L = Object.values(s.lanes), ck = L.reduce((t, x) => t + x[0], 0);
    return { code: s.code, dt: s.dt, visits: s.visits, days: s.days, drinks, rate, like: gap == null ? null : rate - gap, gap, food: P.length ? g(s, 3, 4) - mf : null, donut: P.length ? g(s, 5, 6) - md : null, cup: pc(A[8], A[7]), cupGap: P.length ? cupG(s) - mid(cupG) : null, items: ck ? L.reduce((t, x) => t + x[5], 0) / ck : 0, appToo: ag != null && ap.length >= FEW && ag - median(ap) <= -2, more,
      sales: k ? more * 365 * (wf * k.food + (1 - wf) * k.donut) : 0, keep: k ? more * 365 * (wf * k.foodKeep + (1 - wf) * k.donutKeep) : 0, ask: k && gap != null && gap <= -1 ? askOf(by.get(s.code) || [], s.days, { food: mf, donut: md }, k) : null };
  });
}
/** Every store below stores like it brought up to them */
export const worth = (L: Line[]) => { const B = L.filter((x) => x.more > 0); return { stores: B.length, more: B.reduce((t, x) => t + x.more, 0), sales: B.reduce((t, x) => t + x.sales, 0), keep: B.reduce((t, x) => t + x.keep, 0) }; };
export type HourRow = { h: number; drinks: number; alone: number; rate: number; food: number; donut: number; /** all stores only */ cup: number | null };
/** Window and counter together, one store's day on average, for the stores in view */
export function hourRows(d: Addons, codes: string[] | null = null): HourRow[] {
  const st = d.stores.filter((s) => !codes || codes.includes(s.code)), on = new Set(st.map((s) => s.code)), days = st.reduce((t, s) => t + s.days, 0), out: HourRow[] = []; if (!days) return out;
  for (let h = 0; h < 24; h++) { const R = d.by_hour.filter((r) => r[1] === h && on.has(r[0])), s = (i: 2 | 3 | 5 | 7) => R.reduce((t, r) => t + Number(r[i]), 0), dr = s(2); if (dr / days < 0.5) continue; const C = codes ? [] : d.hours.filter((r) => r[1] === h), cu = C.reduce((t, r) => t + r[6], 0); out.push({ h, drinks: dr / days, alone: (dr - s(3)) / days, rate: pc(s(3), dr), food: pc(s(5), dr), donut: pc(s(7), dr), cup: cu ? pc(C.reduce((t, r) => t + r[7], 0), cu) : null }); }
  return out;
}
/** Every way of ordering added up over the stores in view: [checks, with a drink, any, food, donut, pieces, drinks by cup, large or larger] */
export function laneRows(d: Addons, codes: string[] | null = null): { k: string; v: LaneS }[] { const m = new Map<string, LaneS>(); for (const s of d.stores) if (!codes || codes.includes(s.code)) for (const [k, v] of Object.entries(s.lanes)) { const x = m.get(k) || ([0, 0, 0, 0, 0, 0, 0, 0] as LaneS); v.forEach((n, i) => { x[i] += Number(n); }); m.set(k, x); } return [...m].map(([k, v]) => ({ k, v })).sort((a, b) => b.v[0] - a.v[0]); }
export const sumLanes = (R: { v: LaneS }[]): LaneS => R.reduce((t, r) => t.map((n, i) => n + r.v[i]) as LaneS, [0, 0, 0, 0, 0, 0, 0, 0] as LaneS);
/** If one in so many of the guests who buy only a drink at the window or counter said yes, a store a year */
export function oneIn(d: Addons, n: number, codes: string[] | null = null): { a_day: number; sales: number; keep: number } | null { const k = kept(d.price), al = hourRows(d, codes).reduce((t, x) => t + x.alone, 0); if (!k || !al) return null; const f = d.lanes.filter((x) => x[0] === "dt" || x[0] === "in"), fo = f.reduce((t, x) => t + x[4], 0), dn = f.reduce((t, x) => t + x[5], 0), w = fo / Math.max(1, fo + dn), a = al / n; return { a_day: a, sales: a * 365 * (w * k.food + (1 - w) * k.donut), keep: a * 365 * (w * k.foodKeep + (1 - w) * k.donutKeep) }; }
/** Dollars an estimate deserves: to the nearest hundred, or thousand from ten thousand on */
export const about = (v: number) => { const s = Math.abs(v) >= 10000 ? 1000 : 100; return Math.round(v / s) * s; };
