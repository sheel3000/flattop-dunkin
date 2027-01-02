// Sign-in, the database reads the pages use, the days and stores added up for them, and the little bit of state the shell keeps. Nothing in this file writes anything.
// What the app writes is not written from here: a store's week (dunkin_schedule_save), bags typed in on Donuts > Money back (dunkin_moneyback_save), questions and answers (dunkin_question_save), royalty, rent and taxes (dunkin_profit_number_save), payout files. Everything else is read-only.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { createClient } from "@supabase/supabase-js";
import { host } from "@/lib/host";
import { moved } from "@/dunkin/nav";
import { holding, lastIn, read as readWhen, step, view, write as writeWhen, type Kind, type Period, type View } from "@/dunkin/period";
import { slowAt, stretchOf, type Slow } from "@/dunkin/slow";
export type { Kind, Period, View };

export const db = createClient("https://aivtwfnbawtiprbtsgma.supabase.co", "sb_publishable_jfJnn7N7ROwQ2KJCtqU4ag_K7zyGvAA");

export type Store = { code: string; name: string; city: string | null; state: string | null; /** the street part of the name */ short: string; /** the store number in front of it */ no: string; /** false until it rings up its first sale */ sold?: boolean };
export type Feed = { feed: string; works: boolean; note: string | null; fields: string[] | null };
export type History = { allowed: boolean; stores?: { code: string; name: string; city: string | null; state: string | null }[]; in_crunchtime?: { all: number; active: number }; sales?: any[][]; labor?: any[][]; checks?: any[][]; item_days?: { day: string; stores: number }[]; feeds?: Feed[]; pulled?: string | null; /** every day on file: [day, stores with sales, stores with labor]. Absent on the older function */ days?: [string, number, number][]; /** the first day the store rows cover */ from?: string };
export type Scope = { type: "all" | "state"; value: string | null };

/** What came back from the database. Nothing is made up here: a number that is not loaded stays missing */
export const R = { ready: false, user: null as { email: string } | null, over: null as History | null, err: "", busy: 0, /** a day further back whose store rows are being read right now */ dayWait: "" };
type State = { page: string; sub: string; peek: string | null; dark: boolean; info: { t: string; b: (string | [string, string])[] } | null; /** the last day of per that is on file: a page that only knows a day reads this */ day: string; /** the day, week, month or range picked in the top bar. Read it with usePeriod, change it with setPeriod */ per: Period; scope: Scope; /** one quiet line under the top bar, such as the days a step skipped */ note: string | null };
const parse = () => { const m = /^#\/([a-z]+)(?:\/([^/?#]+))?/.exec(location.hash); const [page, sub] = m ? moved(m[1], m[2] ? decodeURIComponent(m[2]) : "") : ["today", ""]; return { page, sub }; };
export const S: State = { ...parse(), peek: null, dark: false, info: null, day: "", per: holding("day", "2026-01-01"), scope: { type: "all", value: null }, note: null };
try { S.dark = localStorage.getItem("ft-dark") === "1"; } catch { /* starts light */ }

let v = 0; const subs = new Set<() => void>();
const notify = () => { v++; subs.forEach((f) => f()); };
export const useS = () => { useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => v); return S; };
/** A day on its own (a tap on a chart, an arrow) makes that day the period */
export const set = (p: Partial<State>) => { const to = p.day != null && !p.per, moved = p.day != null && p.day !== S.day; if (moved && p.note === undefined) S.note = null; Object.assign(S, p); if (to) { S.per = holding("day", S.day); address(); } if (moved) wantDay(S.day); notify(); };

// ---- what is picked lives in the address: #/home?when=2026-12. No "when" is the latest day, so a link written before there was one still works and the default rolls on by itself
const asked = () => readWhen(new URLSearchParams(location.hash.split("?")[1] || "").get("when"));
/** An address with the period in it, for a page that keeps something of its own after the "?" */
export const withWhen = (h: string) => { const [path, q] = h.split("?"), t = new URLSearchParams(q || ""); t.delete("when"); if (H.LATEST && !(S.per.k === "day" && S.per.to === H.LATEST)) t.set("when", writeWhen(S.per)); const x = t.toString(); return path + (x ? "?" + x : ""); };
/** Each address the app has written or read is marked, so going back to one is told from a link that was just followed */
const mark = (h: string) => history.replaceState({ ...(history.state || {}), ft: 1 }, "", h);
function address(push = false) { if (!/^#\/[a-z]/.test(location.hash)) Object.assign(S, { page: "home", sub: "" }); const h = withWhen(/^#\/[a-z]/.test(location.hash) ? location.hash : "#/home"); if (push && h !== location.hash) history.pushState({ ft: 1 }, "", h); else mark(h); }
/** The period in the address when it has one with a day on file, or the latest day */
function resolve(): Partial<State> { const p = asked(), d = p ? lastIn(p, H.all) : ""; return p && d ? { per: p, day: d } : { per: holding("day", H.LATEST), day: H.LATEST, note: p ? "Nothing is on file for the dates in that link. Showing the latest day." : null }; }
window.addEventListener("hashchange", () => {
  const back = !!history.state?.ft, at = { ...parse(), peek: null, note: null }, when = H.LATEST && (back || asked()) ? resolve() : {};
  set({ ...at, ...when }); if (H.LATEST) mark(withWhen(location.hash)); document.getElementById("main")?.scrollTo(0, 0);
});
/** Pick a day, a week, a month or a range. The pick stays as the page changes; step is true for an arrow, which doesn't add to what Back goes through */
export function setPeriod(p: Period, arrow = false) { const d = lastIn(p, H.all); if (!d) return; set({ per: p, day: d, note: null }); address(!arrow); }
/** One step of what this page shows, with an arrow */
export function stepPeriod(v: Period, by: 1 | -1) { const p = stepTo(v, by); if (p && p.k === "day") pickDay(p.to); else if (p) setPeriod(p, true); }
export const stepTo = (v: Period, by: 1 | -1) => step(v.k === "month" || v.k === "week" ? holding(v.k, v.from) : { k: v.k, from: v.from, to: v.to }, by, H.all);

// ---- what each page can do with it. A page that never asks is taken to know one day
const live = new Map<object, { at: string; can: Kind[] }>(), last: Record<string, Kind[]> = {}, here = () => S.page + "/" + S.sub;
/** The kinds the page on screen can show, or null when nothing on it asks */
export function canNow(): Kind[] | null { const L = [...live.values()].filter((x) => x.at === here()); return L.length ? (["day", "week", "month", "range"] as Kind[]).filter((k) => L.some((x) => x.can.includes(k))) : last[here()] || null; }
/** What the page on screen shows, for a piece that is on every page (a store's panel): it asks for nothing and doesn't touch the picker */
export const shown = (): View => view(S.per, H.all, canNow() || ["day"]);
/** What is picked, as this page can show it. can: the kinds it knows; leave it out when it knows them all. Calling it also puts the picker in the top bar.
 *  from and to never run past the latest day on file. prev and year are what to hold it against; instead says so when the page shows something near the pick, not the pick */
export function usePeriod(can?: Kind[]): View {
  useS(); const id = useRef({}), key = (can || ["day", "week", "month", "range"]).join(), at = here();
  useLayoutEffect(() => { const me = id.current; live.set(me, { at, can: key.split(",") as Kind[] }); last[at] = canNow()!; notify(); return () => { live.delete(me); }; }, [key, at]);
  return view(key.includes("range") ? slowed() : S.per, H.all, key.split(",") as Kind[]);
}
// ---- a screen whose numbers need weeks: one day picked at the top means the weeks or months that end on it (slow.ts)
let slowPick: { at: string; n: number } | null = null;
/** What the screen shown does about one day, and how many days it shows now. null when it isn't such a screen or something longer is picked */
export function slowNow(): (Slow & { n: number }) | null { const s = S.per.k === "day" && H.LATEST ? slowAt(S.page, S.sub) : null; return s ? { ...s, n: slowPick && slowPick.at === S.page + (S.page === "reviews" ? "" : "/" + S.sub) ? slowPick.n : s.start } : null; }
export function setSlow(n: number) { slowPick = { at: S.page + (S.page === "reviews" ? "" : "/" + S.sub), n }; notify(); }
const slowed = (): Period => { const s = slowNow(); return s ? stretchOf(S.per.to, s.n, H.all[0] || S.per.to) : S.per; };
export const go = (page: string, sub?: string) => { const h = withWhen("#/" + page + (sub ? "/" + encodeURIComponent(sub) : "")); if (location.hash === h) set({ peek: null }); else location.hash = h; };
export const setDark = (d: boolean) => { try { localStorage.setItem("ft-dark", d ? "1" : "0"); } catch { /* only this visit */ } set({ dark: d }); };
Object.assign(host, { go, set, dark: () => S.dark });

// ---- days
const DT = (d: string) => new Date(d + "T12:00:00Z");
export const addD = (d: string, n: number) => { const x = DT(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const monday = (d: string) => addD(d, -((DT(d).getUTCDay() + 6) % 7));
export const range = (a: string, n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => addD(a, i));
export const between = (a: string, z: string) => range(a, Math.round((DT(z).getTime() - DT(a).getTime()) / 864e5) + 1);
export const fmtD = (d: string, o: Intl.DateTimeFormatOptions) => DT(d).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const wd = (d: string, l: "short" | "long" = "short") => fmtD(d, { weekday: l }), md = (d: string) => fmtD(d, { month: "short", day: "numeric" });

/** The street part of a vendor's store name: "345176 - 1401Illinois Route 59" is "1401 Illinois Route 59". The space the vendor left out after the house number
 *  is put back for the screen only; the stored name is never touched. "17W460 22nd St" stays as it is */
export const street = (n: string | null | undefined) => String(n || "").replace(/^\s*\d+\s*-\s*/, "").trim().replace(/^(\d+)([A-Z][a-z]{2,})/, "$1 $2");

// ---- every store and every loaded day, kept so any day, week or group of stores can be added up here
type Day<T> = Record<string, Record<string, T>>;
export const H = { stores: [] as Store[], by: {} as Record<string, Store>, /** [net, gross, voids, void count, comps] */ sales: {} as Day<number[]>, /** [hours, overtime hours, dollars, people, punches still open] */ labor: {} as Day<number[]>, /** [checks, dollars] */ checks: {} as Day<number[]>, /** the days whose store rows have been read, oldest first */ days: [] as string[], /** every day with sales on file, read or not: the days that can be picked */ all: [] as string[], /** the stretches whose store rows have been read */ win: [] as [string, string][], itemDays: [] as string[], /** stores whose labor is shown without a manager clock that never stops (clock.tsx) */ adjusted: new Set<string>(), /** the first and the latest day on file */ FROM: "", LATEST: "" };
type Rows = { sales?: any[][]; labor?: any[][]; checks?: any[][] };
/** Store rows into what is kept, for the stores on file */
function put(d: Rows) { const one = (o: Day<number[]>, rows: any[][] | undefined) => { for (const r of rows || []) if (H.by[r[0]]) (o[r[1]] ||= {})[r[0]] = r.slice(2).map((x) => Number(x) || 0); }; one(H.sales, d.sales); one(H.labor, d.labor); one(H.checks, d.checks); otFor = null; H.days = Object.keys(H.sales).sort(); }
function build(d: History) {
  H.stores = (d.stores || []).map((s) => { const m = /^\s*(\d+)\s*-\s*(.+)$/.exec(s.name || ""); return { ...s, name: s.name || s.code, short: street(m ? m[2] : s.name) || s.code, no: m ? m[1] : "" }; });
  H.by = Object.fromEntries(H.stores.map((s) => [s.code, s]));
  // a store that has never rung up a sale keeps its name here (a list of stores not open yet can say it) and stays out of every menu, list and count until it does
  const sold = H.stores.filter((s) => s.sold !== false); if (sold.length) H.stores = sold;
  H.sales = {}; H.labor = {}; H.checks = {}; put(d);
  // the first read carries the latest weeks of store rows and, on the newer function, the list of every day on file. Older days are read when one is picked
  const listed = Array.isArray(d.days) ? d.days.filter((x) => Number(x[1]) > 0).map((x) => String(x[0])) : [];
  H.all = Array.from(new Set(listed.concat(H.days))).sort(); H.FROM = H.all[0] || ""; H.LATEST = H.days[H.days.length - 1] || H.all[H.all.length - 1] || "";
  H.win = H.days.length ? [[d.from && d.from < H.days[0] ? d.from : H.days[0], H.days[H.days.length - 1]]] : [];
  H.itemDays = (d.item_days || []).map((x) => x.day).sort();
  if (!S.day || asked() || !H.sales[S.day]) Object.assign(S, resolve());
  if (H.LATEST && /^#\/[a-z]/.test(location.hash)) mark(location.hash); wantDay(S.day);
}
/** "Dec 10", and "Dec 10, 2025" when the day is in another year than the latest day on file: two Decembers can be on file at once */
export const mdY = (d: string) => md(d) + (H.LATEST && d.slice(0, 4) !== H.LATEST.slice(0, 4) ? ", " + d.slice(0, 4) : "");
/** The store rows for this day have been read */
export const dayIn = (d: string) => H.win.some(([a, z]) => d >= a && d <= z);
/** A day on file further back than what has been read: read the four weeks before it and the week after, and keep them. Every page then adds up as it does for a recent day */
export function wantDay(d: string) {
  if (!d || dayIn(d) || !H.all.includes(d) || R.dayWait === d) return;
  const a = addD(d, -27), z = addD(d, 7), back = (why: string) => { if (S.day === d && S.per.k === "day") { set({ day: H.LATEST, note: why }); } };
  R.dayWait = d; R.busy++;
  db.rpc("dunkin_history_days", { p_from: a, p_to: z }).then(({ data, error }) => {
    const x = data as (Rows & { allowed?: boolean; from?: string; to?: string }) | null;
    if (error || !x || x.allowed === false || !Array.isArray(x.sales)) back("Couldn't load " + wd(d) + ", " + md(d) + " just now. Showing the latest day.");
    else { put(x); H.win.push([x.from || a, x.to || z]); }
  }, () => back("Couldn't load " + wd(d) + ", " + md(d) + ". Check your connection. Showing the latest day.")).then(() => { R.busy--; if (R.dayWait === d) R.dayWait = ""; notify(); });
}
const lastOf = (d: string) => { const x = DT(d.slice(0, 7) + "-01"); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return x.toISOString().slice(0, 10); };
/** A stretch of days in words: "January to November 2026" when it is whole months, "Jan 1 to Dec 16, 2026" when it isn't */
export function stretch(a: string, z: string): string {
  const ya = a.slice(0, 4), yz = z.slice(0, 4);
  if (a.slice(8) === "01" && z === lastOf(z)) { const ma = fmtD(a, { month: "long" }), mz = fmtD(z, { month: "long" }); return a.slice(0, 7) === z.slice(0, 7) ? ma + " " + ya : ya === yz ? ma + " to " + mz + " " + yz : ma + " " + ya + " to " + mz + " " + yz; }
  return a === z ? md(a) + ", " + ya : md(a) + (ya === yz ? "" : ", " + ya) + " to " + md(z) + ", " + yz;
}
/** Stretches of a week or more with no day on file, between the first day on file and the latest */
export function gaps(): [string, string][] { const out: [string, string][] = []; for (let i = 1; i < H.all.length; i++) { const a = addD(H.all[i - 1], 1), z = addD(H.all[i], -1); if (z >= addD(a, 6)) out.push([a, z]); } return out; }
/** "Not on file yet: January to November 2026. Past days are still loading." Nothing when there is no such stretch */
export function gapLine(): string { const g = gaps().reverse(); return g.length ? "Not on file yet: " + g.slice(0, 2).map(([a, z]) => stretch(a, z)).join(", and ") + (g.length > 2 ? ", and " + (g.length - 2) + " more " + (g.length === 3 ? "stretch" : "stretches") : "") + ". Past days are still loading." : ""; }
/** One step with an arrow. A step that passes over days that aren't on file says which */
export function pickDay(d: string) { const a = S.day < d ? S.day : d, z = S.day < d ? d : S.day, over = gaps().find(([p, q]) => p > a && q < z); set({ day: d, note: over ? "Skipped " + stretch(over[0], over[1]) + ": not on file yet. Past days are still loading." : null }); }
export type Agg = { /** days in the stretch with sales on file */ days: number; /** stores with sales on file in it */ stores: number; net: number; gross: number; comps: number; voids: number; voidN: number; /** labor, when every one of those days has clock-ins on file */ cost: number | null; hours: number | null; ot: number | null; people: number | null; open: number | null; pct: number | null; /** sales for each labor hour */ perHour: number | null; laborStores: number; /** checks, when every one of those days has them on file */ tx: number | null; ticket: number | null; compPct: number | null };
/** Labor as a share of sales, and sales an hour worked, count a store's day only when it has both hours worked and $100 or more in sales: the same rule as
 *  dunkin_labor_time. A store with sales and no hours clocked (or a closed day) would otherwise tilt the share */
const LABOR_FLOOR = 100;
/** The states with any overtime on the days that are loaded (35 or more). Crunchtime sends none at all for some states, which is not the same as none worked:
 *  a store there is left out of every overtime share and count. It joins by itself once its state has any. The database goes by state too (ot_states, notes.overtime) */
let otFor: unknown = null, otIn = new Set<string>();
export function otStates(): Set<string> { if (otFor !== H.labor) { otFor = H.labor; otIn = new Set(); for (const d in H.labor) for (const c in H.labor[d]) if (H.labor[d][c][1] > 0) otIn.add(H.by[c]?.state || "No state"); } return otIn; }
export const hasOt = (code: string) => otStates().has(H.by[code]?.state || "No state");
/** What to say beside an overtime number for these stores: "" when all of them report it, "Illinois only" when some do, "None on file" when none does */
export function otOnly(codes: string[] = ids()): string { const all = new Set(codes.map((c) => H.by[c]?.state || "No state")), on = [...all].filter((s) => otStates().has(s)).sort(); return !on.length ? "None on file" : on.length === all.size ? "" : on.map((s) => STATE[s] || s).join(" and ") + " only"; }
/** The states among these stores with no overtime on file, by name */
export const otNone = (codes: string[] = ids()) => [...new Set(codes.map((c) => H.by[c]?.state || "No state"))].filter((s) => !otStates().has(s)).sort().map((s) => STATE[s] || s);
/** Why a store or a state is missing from an overtime number, for behind an "i" */
export const otWhy = (codes: string[] = ids()): [string, string] | "" => { const n = otNone(codes); return n.length ? ["Overtime", "Crunchtime sends no overtime hours for the stores in " + (n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0]) + ", so they are left out of every overtime number, share and count. None on file is not the same as none worked. They join by themselves once any comes in."] : ""; };
/** One stretch of days for some stores. A part that isn't on file for the whole stretch comes back missing, never as a smaller number */
export function agg(codes: string[], a: string, z = a): Agg {
  let net = 0, gross = 0, comps = 0, voids = 0, voidN = 0, days = 0, cost = 0, hours = 0, ot = 0, people = 0, open = 0, lnet = 0, lcost = 0, lhours = 0, tx = 0, txAmt = 0, lOk = true, cOk = true; const seen = new Set<string>(), lSeen = new Set<string>();
  for (const d of between(a, z)) { const s = H.sales[d]; if (!s) continue; days++; const l = H.labor[d], c = H.checks[d]; if (!l) lOk = false; if (!c) cOk = false;
    for (const id of codes) { const x = s[id]; if (x) { net += x[0]; gross += x[1]; voids += x[2]; voidN += x[3]; comps += x[4]; seen.add(id); } const y = l && l[id]; if (y) { hours += y[0]; ot += y[1]; cost += y[2]; people += y[3]; open += y[4]; lSeen.add(id); if (x && y[0] > 0 && x[0] >= LABOR_FLOOR) { lnet += x[0]; lcost += y[2]; lhours += y[0]; } } const q = c && c[id]; if (q) { tx += q[0]; txAmt += q[1]; } } }
  const L = days > 0 && lOk, C = days > 0 && cOk && tx > 0;
  return { days, stores: seen.size, net, gross, comps, voids, voidN, cost: L ? cost : null, hours: L ? hours : null, ot: L && codes.some(hasOt) ? ot : null, people: L ? people : null, open: L ? open : null, pct: L && lnet > 0 ? (100 * lcost) / lnet : null, perHour: L && lhours > 0 ? lnet / lhours : null, laborStores: lSeen.size, tx: C ? tx : null, ticket: C ? txAmt / tx : null, compPct: net > 0 ? (100 * comps) / net : null };
}
/** Percent up or down on the same days a week before, counting only stores that took $100 or more on both days, the same rule as every other comparison. A store shut for a holiday that rang a few dollars isn't a day to hold another against. Missing unless both sides are on file */
export function versus(codes: string[], a: string, z = a, what: "net" | "tx" = "net", back = 7): number | null {
  const T = what === "net" ? H.sales : H.checks; let now = 0, was = 0, any = false;
  for (const d of between(a, z)) { const s = T[d]; if (!s) { if (H.sales[d]) return null; continue; } const p = T[addD(d, -back)]; if (!p) return null; any = true; const sn = H.sales[d], sp = H.sales[addD(d, -back)]; for (const id of codes) if (s[id] && p[id] && sn?.[id]?.[0] >= 100 && sp?.[id]?.[0] >= 100) { now += s[id][0]; was += p[id][0]; } }
  return any && was > 0 ? (now / was - 1) * 100 : null;
}
/** The same stretch a week before, only when all of it is on file */
export function before(codes: string[], a: string, z = a, back = 7): Agg | null { const A = addD(a, -back), Z = addD(z, -back); return between(a, z).every((d) => !H.sales[d] || !!H.sales[addD(d, -back)]) && between(A, Z).some((d) => !!H.sales[d]) ? agg(codes, A, Z) : null; }
export const scoped = (): Store[] => (S.scope.type === "state" ? H.stores.filter((s) => (s.state || "No state") === S.scope.value) : H.stores);
export const ids = () => scoped().map((s) => s.code);
/** What a database read is told: nothing for every store, or the stores in view */
export const codesArg = (): string[] | null => (S.scope.type === "all" ? null : ids());
export const states = () => Array.from(new Set(H.stores.map((s) => s.state || "No state"))).sort();
export const STATE: Record<string, string> = { IL: "Illinois", IN: "Indiana", MI: "Michigan", WI: "Wisconsin", MO: "Missouri", OH: "Ohio", IA: "Iowa", KY: "Kentucky" };
export const scopeLabel = (s: Scope = S.scope) => (s.type === "all" ? "All stores" : STATE[s.value || ""] || s.value || "");

const forget = () => { R.over = null; R.err = ""; got = {}; bad = {}; sent = {}; };
async function load() {
  R.busy++; R.err = ""; notify();
  try { const { data, error } = await db.rpc("dunkin_history"); if (error || !data) R.err = "Couldn't load. Try again in a minute."; else { if ((data as History).allowed) build(data as History); R.over = data as History; } }
  catch { R.err = "Couldn't load. Check your connection and try again."; }
  R.busy--; notify();
}
let got: Record<string, any> = {}, bad: Record<string, string> = {}, sent: Record<string, boolean> = {};
/** One read per question, the first time it is on screen. The answer is kept for the visit */
function fetchOnce(key: string, fn: string, args: Record<string, any>) {
  if (sent[key] || !R.over?.allowed) return; sent[key] = true; R.busy++; delete bad[key]; notify();
  // a read that failed may be asked again after a while, so a source that lands later fills in without a reload
  const fail = () => { bad[key] = "Couldn't load this. Try again in a minute."; setTimeout(() => { if (bad[key]) sent[key] = false; }, 45000); };
  db.rpc(fn, args).then(({ data, error }) => { if (error || !data || (data as any).allowed === false) fail(); else got[key] = data; }, fail).then(() => { R.busy--; notify(); });
}
/** Ask the database a question from a page. No args means nothing to ask yet */
export function useAsk<T = any>(fn: string, args: Record<string, any> | null): { d: T | null; err: string; again: () => void } {
  useS(); const key = args ? fn + JSON.stringify(args) : "";
  useEffect(() => { if (args) fetchOnce(key, fn, args); });
  return { d: (key && (got[key] as T)) || null, err: (key && bad[key]) || "", again: () => { sent[key] = false; if (args) fetchOnce(key, fn, args); } };
}
/** After something was saved: read every answer of this function again. What is on screen stays until the new one is in */
export const reread = (fn: string) => { for (const key of Object.keys(got)) if (key.startsWith(fn + "{")) { sent[key] = false; fetchOnce(key, fn, JSON.parse(key.slice(fn.length))); } };
export function boot() {
  db.auth.getSession().then(({ data }) => { const u = data.session?.user; if (u && !R.user) { R.user = { email: u.email || "" }; load(); } R.ready = true; notify(); }, () => { R.ready = true; notify(); });
  // a sign-in from the confirmation link in the email arrives here
  db.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") { R.user = null; forget(); notify(); } else if (e === "SIGNED_IN" && s?.user && !R.user) { R.user = { email: s.user.email || "" }; notify(); setTimeout(load, 0); } });
}
/** The words to show when it didn't work, or nothing when it did */
export async function signIn(email: string, password: string): Promise<string> {
  const { data, error } = await db.auth.signInWithPassword({ email, password }); if (error || !data.user) return "That email and password didn't work.";
  if (!R.user) { R.user = { email: data.user.email || email }; notify(); load(); } return "";
}
export async function signUp(email: string, password: string): Promise<{ ok: boolean; t: string }> {
  if (!email || password.length < 10) return { ok: false, t: "Type your email and a password of 10 or more characters, then tap this again." };
  const { error } = await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
  return error ? { ok: false, t: "Couldn't create it. Try again in a minute." } : { ok: true, t: "Check your email for a confirmation link, then sign in here." };
}
export async function signOut() { try { await db.auth.signOut(); } catch { /* signed out here either way */ } R.user = null; forget(); set({ peek: null }); }
export const reload = () => { forget(); load(); };

// how things are written
export const money = (n: number | null | undefined) => (n == null ? "Not in" : (n < 0 ? "−$" : "$") + Math.abs(Math.round(Number(n))).toLocaleString("en-US"));
export const num = (n: number | null | undefined) => (n == null ? "Not in" : Math.round(Number(n)).toLocaleString("en-US"));
const at = (d: string) => new Date(d + "T12:00:00");
export const dayName = (d?: string | null) => (d ? at(d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) : "No day loaded yet");
export const dayShort = (d?: string | null) => (d ? at(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "No day loaded yet");
export const hour = (h: number, long = true) => (h % 12 || 12) + (long ? (h < 12 ? " AM" : " PM") : h < 12 ? "a" : "p");
/** "1 order", "2 orders" */
export const count = (n: number | null | undefined, w: string) => num(n) + " " + w + (Number(n) === 1 ? "" : "s");
export const place = (r: { city?: string | null; state?: string | null }) => [r.city, r.state].filter(Boolean).join(", ");
export const p1 = (n: number | null | undefined) => (n == null ? "Not in" : Number(n).toFixed(1) + "%");
export const hrs = (n: number | null | undefined) => (n == null ? "Not in" : Number(n) >= 100 ? Math.round(Number(n)).toLocaleString("en-US") : (Math.round(Number(n) * 10) / 10).toLocaleString("en-US"));
export const cents = (n: number | null | undefined) => (n == null ? "Not in" : "$" + Number(n).toFixed(2));
/** "+4.2%" */
export const chg = (n: number) => (Math.abs(n) < 0.05 ? "0.0%" : (n > 0 ? "+" : "−") + Math.abs(n).toFixed(1) + "%");
/** "Naperville, IL", then the store number when there is one */
export const where = (s: Store) => [place(s), s.no ? "#" + s.no : ""].filter(Boolean).join(", ");
