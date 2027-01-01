// What a page reads for a week, a month or a range: dunkin_period (every store and every day of it, next to the stretch before and a year before), added up for the stores in view.
// The database does the adding; this file only sums stores. Every share and average is a sum over a sum, and every change counts the same stores on the same days, $100 or more on both sides.
// A long stretch is asked for in pieces of about four months at once and put back together here: sums of sums, so nothing changes but the wait.
import { useMemo } from "react";
import { H, STATE, ids, md, useAsk, wd, type View } from "@/dunkin/core";
import { addDays, length, monthEnd, monthStart, weekStart } from "@/dunkin/period";
import type { Pair, WStore } from "@/dunkin/worth";

/** One store in one stretch. net is everything on file; the share_ three count only its days with both hours worked and $100 or more */
export type PRow = { net: number; days: number; checks: number; checks_net: number; comps: number; voids: number; void_count: number; cash: number; cash_days: number; labor: number; hours: number; ot: number; open: number; share_labor: number; share_net: number; share_hours: number; labor_days: number; labor_due: number; food: number; paper: number; bought: number; bills: number };
/** One store's days that are on both sides of a comparison */
export type PSame = { days: number; cur: number; was: number; cur_checks: number; was_checks: number; cur_checks_net: number; was_checks_net: number; labor_days: number; cur_labor: number; cur_labor_net: number; was_labor: number; was_labor_net: number; cur_hours: number; was_hours: number; cur_ot: number; was_ot: number };
export type PDay = { day: string; net: number; stores: number; checks: number; checks_net: number; share_labor: number; share_net: number; share_hours: number; ot: number; year_stores: number; year_cur: number; year_was: number; year_net: number };
export type Against = "year" | "prev";
type Raw = { allowed?: boolean; error?: string; columns: string[]; stores: Record<"cur" | Against, any[][]>; same_columns: string[]; same: Record<Against, any[][]>; day_columns: string[]; days: any[][]; on_file: Record<"cur" | Against, { sales: number; labor: number }>; first: { sales: string | null; labor: string | null; food: string | null } };
export type PData = { v: View; /** the stretch before was left out: it is nearly the same days as a year before */ noPrev: boolean; stores: Record<"cur" | Against, Record<string, PRow>>; same: Record<Against, Record<string, PSame>>; days: PDay[]; on: Raw["on_file"]; first: Raw["first"] };

const PIECE = 125, MOST = 9;
const args = (v: View, codes: string[] | null, i: number, n: number) => {
  const a = addDays(v.from, i * PIECE), z = i === n - 1 ? v.to : addDays(a, PIECE - 1), back = (s: { from: string; to: string }, k: string) => { const from = addDays(s.from, i * PIECE), to = i === n - 1 ? s.to : addDays(from, length(a, z) - 1); return { ["p_" + k + "_from"]: from, ["p_" + k + "_to"]: to }; };
  return { p_from: a, p_to: z, ...back(v.year, "year"), ...(v.days > 330 ? { p_prev_from: null, p_prev_to: null } : back(v.prev, "prev")), p_codes: codes };
};
const add = (to: any, x: any) => { for (const k in x) to[k] = (to[k] || 0) + x[k]; };
/** The pieces put together, by store and by day */
export function gather(v: View, raws: Raw[]): PData {
  const o: PData = { v, noPrev: v.days > 330, stores: { cur: {}, year: {}, prev: {} }, same: { year: {}, prev: {} }, days: [], on: { cur: { sales: 0, labor: 0 }, year: { sales: 0, labor: 0 }, prev: { sales: 0, labor: 0 } }, first: raws[0].first };
  const read = (C: string[], r: any[]) => { const x: any = {}; for (let i = 1; i < C.length; i++) x[C[i]] = Number(r[i]) || 0; return x; };
  for (const r of raws) {
    for (const k of ["cur", "year", "prev"] as const) { for (const q of r.stores?.[k] || []) { const at = (o.stores[k][q[0]] ||= {} as PRow); add(at, read(r.columns, q)); } if (r.on_file?.[k]) add(o.on[k], r.on_file[k]); }
    for (const k of ["year", "prev"] as const) for (const q of r.same?.[k] || []) add((o.same[k][q[0]] ||= {} as PSame), read(r.same_columns, q));
    for (const q of r.days || []) o.days.push({ ...read(r.day_columns, q), day: q[0] });
  }
  o.days.sort((a, b) => a.day.localeCompare(b.day)); return o;
}
/** The stretch picked, for every store or for some. null asks nothing. Give codes only where the day rows must be those stores' own: the store rows can be picked out of the whole answer */
export function usePeriodData(v: View | null, codes: string[] | null = null): { d: PData | null; err: string; again: () => void } {
  const n = v && v.have.length ? Math.min(MOST, Math.max(1, Math.ceil(v.days / PIECE))) : 0, q = Array.from({ length: MOST }, (_, i) => useAsk<Raw>("dunkin_period", v && i < n ? args(v, codes, i, n) : null)).slice(0, n); // eslint-disable-line react-hooks/rules-of-hooks
  const all = n > 0 && q.every((x) => x.d && x.d.stores), key = v ? v.k + v.from + v.to + (codes || []).join() : "";
  const d = useMemo(() => (all && v ? gather(v, q.map((x) => x.d!)) : null), [all, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = q.find((x) => x.err || (x.d && x.d.error));
  return { d, err: n && !all && bad ? bad.err || "Those dates can't be added up." : "", again: () => q.forEach((x) => { if (x.err) x.again(); }) };
}

// ---- added up for some stores
const ZR: (keyof PRow)[] = ["net", "checks", "checks_net", "comps", "voids", "void_count", "cash", "cash_days", "labor", "hours", "ot", "open", "share_labor", "share_net", "share_hours", "labor_days", "labor_due", "food", "paper", "bought", "bills"];
export const NEED_FOOD = 28;
/** Share and average of sums. A part with nothing on file is null, never zero */
export type Tot = PRow & { stores: number; laborStores: number; pct: number | null; ticket: number | null; perHour: number | null; pay: number | null; compPct: number | null; voidPct: number | null; otHours: number | null; /** overtime hours out of all hours, at stores whose state reports it */ otStores: number;
  /** food bought over sales, at stores whose days are whole; only from 28 days up, because one delivery more or less tilts a short stretch */ foodPct: number | null; bothPct: number | null; billsPct: number | null; foodStores: number; foodNet: number };
/** The states with any overtime in this stretch, the one before or the year before. Crunchtime sends none for some states, which is not the same as none worked */
const OT = new WeakMap<PData, Set<string>>();
export function otStatesOf(d: PData): Set<string> { let s = OT.get(d); if (!s) { s = new Set(); for (const k of ["cur", "year", "prev"] as const) for (const c in d.stores[k]) if (d.stores[k][c].ot > 0) s.add(H.by[c]?.state || "No state"); OT.set(d, s); } return s; }
export const hasOtIn = (d: PData, c: string) => otStatesOf(d).has(H.by[c]?.state || "No state");
/** "" when every store sends overtime, "Illinois only", or "None on file" */
export function otWords(d: PData, codes: string[]): string { const all = new Set(codes.map((c) => H.by[c]?.state || "No state")), on = [...all].filter((s) => otStatesOf(d).has(s)).sort(); return !on.length ? "None on file" : on.length === all.size ? "" : on.map((s) => STATE[s] || s).join(" and ") + " only"; }
/** A store's food share counts when its sales are whole (at most two days short), the food cost page's own rule */
export const foodWhole = (d: PData, k: "cur" | Against, r: PRow) => { const s = k === "cur" ? d.v : d.v[k], n = length(s.from, s.to); return n >= NEED_FOOD && !!d.first.food && s.from >= d.first.food && r.bought > 0 && r.net > 0 && r.days >= n - 2; };
export function total(d: PData, codes: string[], k: "cur" | Against = "cur"): Tot | null {
  const o: any = Object.fromEntries(ZR.map((z) => [z, 0])); let n = 0, ln = 0, ot = 0, otS = 0, fn = 0, fs = 0, ff = 0, fb = 0, fp = 0, days = 0;
  for (const c of codes) { const r = d.stores[k][c]; if (!r) continue; for (const z of ZR) o[z] += r[z]; if (r.days) n++; days += r.days; if (r.hours > 0) ln++; if (hasOtIn(d, c)) { ot += r.ot; if (r.ot > 0) otS++; } if (foodWhole(d, k, r)) { fs++; fn += r.net; ff += r.food; fp += r.paper; fb += r.bought; } }
  if (!n && !ln) return null; const any = codes.some((c) => d.stores[k][c] && hasOtIn(d, c));
  return { ...o, days, stores: n, laborStores: ln, pct: o.share_net > 0 ? (100 * o.share_labor) / o.share_net : null, ticket: o.checks > 0 ? o.checks_net / o.checks : null, perHour: o.share_hours > 0 ? o.share_net / o.share_hours : null, pay: o.hours > 0 ? o.labor / o.hours : null, compPct: o.net > 0 ? (100 * o.comps) / o.net : null, voidPct: o.net > 0 ? (100 * o.voids) / o.net : null, otHours: ln && any ? ot : null, otStores: otS, foodPct: fn > 0 ? (100 * ff) / fn : null, bothPct: fn > 0 ? (100 * (ff + fp)) / fn : null, billsPct: fn > 0 ? (100 * fb) / fn : null, foodStores: fs, foodNet: fn };
}
/** The change on the stretch before or on a year before: the same stores on the same days on both sides. null where nothing is on both */
export type Chg = { stores: number; days: number; cur: number; was: number; net: number; checks: number | null; ticket: number | null; /** points */ pct: number | null; hours: number | null; perHour: number | null; /** overtime hours, now and then, at stores whose state sends any */ ot: [number, number] | null };
export function change(d: PData, codes: string[], k: Against): Chg | null {
  const o: any = {}; let n = 0, ot = 0, was = 0, any = false; for (const c of codes) { const r = d.same[k][c]; if (!r || !(r.was > 0)) continue; n++; add(o, r); if (r.labor_days && hasOtIn(d, c)) { any = true; ot += r.cur_ot; was += r.was_ot; } } if (!n) return null;
  const up = (a: number, b: number) => (b > 0 && a > 0 ? (a / b - 1) * 100 : null), l = o.cur_labor_net > 0 && o.was_labor_net > 0;
  return { stores: n, days: o.days, cur: o.cur, was: o.was, net: (o.cur / o.was - 1) * 100, checks: up(o.cur_checks, o.was_checks), ticket: o.cur_checks && o.was_checks ? up(o.cur_checks_net / o.cur_checks, o.was_checks_net / o.was_checks) : null, pct: l ? (100 * o.cur_labor) / o.cur_labor_net - (100 * o.was_labor) / o.was_labor_net : null, hours: l ? up(o.cur_hours, o.was_hours) : null, perHour: l && o.cur_hours && o.was_hours ? up(o.cur_labor_net / o.cur_hours, o.was_labor_net / o.was_hours) : null, ot: any ? [ot, was] : null };
}
/** Food share, now and then, at the stores whose food share counts on both sides */
export function foodChange(d: PData, codes: string[], k: Against): { now: number; was: number; stores: number } | null { let f = 0, n = 0, g = 0, m = 0, s = 0; for (const c of codes) { const a = d.stores.cur[c], b = d.stores[k][c]; if (!a || !b || !foodWhole(d, "cur", a) || !foodWhole(d, k, b)) continue; s++; f += a.food; n += a.net; g += b.food; m += b.net; } return s ? { now: (100 * f) / n, was: (100 * g) / m, stores: s } : null; }
/** The stores in view with anything on file in it */
export const inView = (d: PData, codes: string[] = ids()) => codes.filter((c) => d.stores.cur[c] && (d.stores.cur[c].days || d.stores.cur[c].hours));
const pair = (s: PSame | undefined): Pair | null => (s && s.was > 0 ? { days: s.days, cur: s.cur, prev: s.was, cur_tx: s.cur_checks || null, prev_tx: s.was_checks || null, cur_tx_net: s.cur_checks_net || null, prev_tx_net: s.was_checks_net || null } : null);
/** The stores in the shape the ranks, the movers and a store's page read, so one stretch goes through the same cards as 28 days do */
export const asStores = (d: PData): WStore[] => Object.keys(d.stores.cur).filter((c) => H.by[c]).map((c) => { const r = d.stores.cur[c], s = H.by[c]; return { code: c, name: s.name, city: s.city, state: s.state, days: r.days, net: r.days ? r.net : null, tx: r.checks || null, tx_net: r.checks_net || null, voids: r.days ? r.voids : null, comps: r.days ? r.comps : null, labor: r.share_net > 0 ? { days: r.labor_days, cost: r.share_labor, net: r.share_net, ot: r.ot, hours: r.share_hours } : null, year: pair(d.same.year[c]), year7: null, before7: pair(d.same.prev[c]), week: null, over_short: { keyed_days: r.cash_days, days: r.days, total: r.cash_days ? r.cash : null, short_days: 0 } }; });
/** How many shared days a store needs before its change is shown: half the days on file */
export const enough = (d: PData) => Math.max(1, Math.ceil(d.on.cur.sales / 2));

// ---- by day, week or month
export type Grain = "day" | "week" | "month";
export const grainOf = (days: number): Grain => (days <= 31 ? "day" : days <= 200 ? "week" : "month");
export const grains = (days: number): Grain[] => (["day", "week", "month"] as Grain[]).filter((g) => (g === "day" ? days <= 62 : g === "week" ? days >= 14 && days <= 371 : days > 31));
export const GRAIN: Record<Grain, string> = { day: "Days", week: "Weeks", month: "Months" };
export type Bit = { k: string; from: string; to: string; /** days on file, of how many */ n: number; of: number; net: number; checks: number; ticket: number | null; pct: number | null; /** the same stores on the same days, a year before and now */ was: number | null; cur: number | null };
/** The days of a stretch added up by week or month. The first and the last can be part of one: they say how many days they hold */
export function byGrain(d: PData, g: Grain): Bit[] {
  const at = new Map<string, PDay[]>(); for (const x of d.days) { const k = g === "day" ? x.day : g === "week" ? weekStart(x.day) : monthStart(x.day); at.set(k, (at.get(k) || []).concat([x])); }
  return [...at].map(([k, L]) => { const s = (f: (x: PDay) => number) => L.reduce((t, x) => t + f(x), 0), ln = s((x) => x.share_net), tx = s((x) => x.checks), y = L.filter((x) => x.year_was > 0), whole = y.length === L.length; return { k, from: L[0].day, to: L[L.length - 1].day, n: L.length, of: g === "day" ? 1 : g === "week" ? 7 : length(k, monthEnd(k)), net: s((x) => x.net), checks: tx, ticket: tx ? s((x) => x.checks_net) / tx : null, pct: ln > 0 ? (100 * s((x) => x.share_labor)) / ln : null, was: whole ? s((x) => x.year_was) : null, cur: whole ? s((x) => x.year_cur) : null }; });
}
/** A bar's name on the axis, and in full for its card */
export const bitName = (g: Grain, b: { from: string; to: string; k: string; n: number; of: number }): { l: string; l2: string; t: string } => { const mo = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" }), part = b.n < b.of ? ": " + b.n + " of " + b.of + " days" : ""; return g === "day" ? { l: wd(b.k).slice(0, 2), l2: String(Number(b.k.slice(8))), t: wd(b.k) + ", " + md(b.k) } : g === "week" ? { l: md(b.from), l2: "", t: md(b.from) + " to " + md(b.to) + part } : { l: mo(b.k, { month: "short" }), l2: "'" + b.k.slice(2, 4), t: mo(b.k, { month: "long", year: "numeric" }) + part }; };

// ---- what isn't on file, by name
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const runs = (L: string[]): string => { const out: [string, string][] = []; for (const d of L) { const p = out[out.length - 1]; if (p && addDays(p[1], 1) === d) p[1] = d; else out.push([d, d]); } const t = out.slice(0, 4).map(([a, z]) => (a === z ? md(a) : md(a) + " to " + md(z))); return list(t) + (out.length > 4 ? " and " + (out.length - 4) + " more stretches" : ""); };
/** The days of the stretch with nothing on file, up to the latest day on file. "" when none */
export const daysOut = (v: View) => { const on = new Set(v.have), L: string[] = []; for (let d = v.from; d <= v.to; d = addDays(d, 1)) if (!on.has(d)) L.push(d); return L.length ? runs(L) : ""; };
/** Days with sales and no labor on file at any store */
export const laborOut = (d: PData) => { const L = d.days.filter((x) => x.stores > 0 && !(x.share_hours > 0)).map((x) => x.day); return L.length ? runs(L) : ""; };
/** "through Dec 14" for a stretch that isn't over, or "29 of 30 days" when a day in the middle is missing */
export const partOf = (v: View) => (v.partial ? v.partial + (v.to < (v.k === "month" ? monthEnd(v.from) : v.k === "week" ? addDays(v.from, 6) : v.to) ? ", through " + md(v.last) : "") : "");
