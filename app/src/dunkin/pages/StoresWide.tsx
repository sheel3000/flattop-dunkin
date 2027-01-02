// Stores > Table, the wide one: a row a store with more than sales and labor. Sales, labor, food cost, donuts delivered, cash and how
// people order, each with its own period in the heading, from one light read (dunkin_stores_table). The owner picks the columns;
// the middle store is pinned under the headings; the row number is the store's place on the column sorted.
// Nothing is judged and nothing is colored: a blank is a dash, never a zero.
import * as React from "react";
import { Tips, standing, type Say } from "@/components/hover";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardHead, Drawer, Tag, type Why } from "@/components/kit";
import { None } from "@/dunkin/parts";
import { BLUE } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { H, S, STATE, cents, chg, fmtD, hrs, ids, md, money, num, p1, set, useAsk, useS, wd, where } from "@/dunkin/core";
import { BOOK } from "@/dunkin/worth";
import { read as readMonths, type SM } from "@/dunkin/pages/Months";
import { Part, prevWord, rowOf, why } from "@/dunkin/PeriodCards";
import { hasOtIn, total, type PData } from "@/dunkin/periodData";
import type { View } from "@/dunkin/core";
import { onGoal } from "@/dunkin/goals";
import { useSetGoals } from "@/dunkin/goalparts";

type Span = { from: string; to: string };
type Periods = { /** set (and empty) when the days picked aren't one day: every column but the monthly ones stands on them, so only those say their period */ label?: string; d28?: Span; d7?: Span; year?: Span; prior7?: Span; cash?: Span; donuts?: Span; month?: { month: string; through: string | null; stores: number }; oracle_month?: string | null; oracle_stores?: number | null; voids?: Span };
export type Wide = { allowed?: boolean; day?: string | null; periods?: Periods; columns?: string[]; rows?: any[][]; middle?: any[]; notes?: { overtime?: { none_on_file?: string[]; on_file?: string[] } } };

const mon = (p?: string | null) => (p ? fmtD(p.slice(0, 7) + "-01", { month: "short" }) : ""), monY = (p?: string | null) => (p ? fmtD(p.slice(0, 7) + "-01", { month: "long", year: "numeric" }) : "");
const dY = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" }), list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), pct = (v: number) => p1(v), shortOver = (v: number) => (Math.abs(v) < 0.5 ? "Even" : money(Math.abs(v)) + (v < 0 ? " short" : " over"));
type Col = { k: string; g: string; l: string; /** a shorter heading for a phone */ s?: string; /** the period, said in the heading */ p: (P: Periods) => string; fmt: (v: number) => string; /** what the number is, for the Columns list */ what: string };
const D28 = (P: Periods) => P.label ?? "28 days", D7 = () => "7 days", FM = (P: Periods) => P.label ?? mon(P.month?.month), OM = (P: Periods) => mon(P.oracle_month);
/** Every column the function gives that the table may show, in the order it reads across. The two donut columns that need the registers' item lines are left out: the Donuts page has them */
const COLS0: Col[] = [
  { k: "net_28", g: "Sales", l: "Net sales", p: D28, fmt: money, what: "Net sales in the 28 days ending on the day picked" },
  { k: "net_vs_year_pct", g: "Sales", l: "On a year ago", s: "On a year ago", p: D28, fmt: chg, what: "Sales against the same weekdays a year ago, only days both years have" },
  { k: "checks_28", g: "Sales", l: "Checks", p: D28, fmt: num, what: "The registers' own count of checks" },
  { k: "avg_check_28", g: "Sales", l: "Average check", s: "Avg check", p: D28, fmt: cents, what: "Net sales for each check" },
  { k: "net_7", g: "Sales", l: "Net sales", p: D7, fmt: money, what: "Net sales in the 7 days ending on the day picked" },
  { k: "net_vs_prior7_pct", g: "Sales", l: "On the 7 days before", s: "On 7 before", p: D7, fmt: chg, what: "Sales against the 7 days before, only days both weeks have" },
  { k: "labor_pct_28", g: "Labor", l: "Labor share", p: D28, fmt: pct, what: "Labor dollars as a share of net sales" },
  { k: "sales_per_labor_hour", g: "Labor", l: "Sales per labor hour", s: "Sales an hour", p: D28, fmt: cents, what: "Net sales for each hour worked" },
  { k: "hours_28", g: "Labor", l: "Hours worked", s: "Hours", p: D28, fmt: hrs, what: "Hours worked, overtime included" },
  { k: "ot_hours_28", g: "Labor", l: "Overtime hours", s: "Overtime", p: D28, fmt: hrs, what: "Overtime hours on file" },
  { k: "pay_per_hour", g: "Labor", l: "Pay per hour", s: "Pay an hour", p: D28, fmt: cents, what: "Labor dollars for each hour worked" },
  { k: "food_pct", g: "Food cost", l: "Food bought", s: "Food bought", p: FM, fmt: pct, what: "Food bought, as a share of the month's net sales" },
  { k: "food_paper_pct", g: "Food cost", l: "Food and paper bought", s: "Food, paper", p: FM, fmt: pct, what: "Food and paper bought, as a share of the month's net sales" },
  { k: "bills_pct", g: "Food cost", l: "All bills", p: FM, fmt: pct, what: "Every vendor bill dated in the month, as a share of its net sales" },
  { k: "donuts_delivered_7", g: "Donuts", l: "Donuts delivered", s: "Donuts", p: D7, fmt: num, what: "Pieces the donut kitchen billed. Munchkins are not counted" },
  { k: "cash_over_short", g: "Cash", l: "Over or short", p: D28, fmt: shortOver, what: "Cash over or short, on days a deposit was keyed" },
  { k: "cash_days_keyed", g: "Cash", l: "Days a deposit was keyed", s: "Days keyed", p: (P) => P.label ?? "of 28", fmt: num, what: "How many of the days had a deposit keyed" },
  { k: "share_drive_thru", g: "How people order", l: "Drive-thru", p: OM, fmt: pct, what: "Share of the month's net sales rung as drive-thru" },
  { k: "share_mobile", g: "How people order", l: "Mobile", p: OM, fmt: pct, what: "Share rung as a mobile order, picked up inside or at the window" },
  { k: "share_delivery", g: "How people order", l: "Delivery apps", s: "Delivery", p: OM, fmt: pct, what: "Share rung through a delivery app" },
  { k: "offers_pct_of_sales", g: "Offers and voids", l: "Given away", p: (P) => mon((P as any).given_month) || "latest month", fmt: pct, what: "Discounts given at the register, as a share of gross sales (net sales plus the discounts). Read from Oracle's months when this column is on" },
  { k: "voids_count", g: "Offers and voids", l: "Voids", p: D28, fmt: num, what: "How many voids, as Crunchtime counts them" },
  { k: "voids_amount", g: "Offers and voids", l: "Void dollars", p: D28, fmt: money, what: "Dollars voided in the 28 days" },
  { k: "sales_goal", g: "Goals", l: "Sales on goal", s: "On goal", p: () => "This month", fmt: chg, what: "Where the month is heading against the sales goal set for the store: sales so far plus the forecast" },
];
/** The columns that exist by the month only, from the table's own read */
const MONTHLY = ["share_drive_thru", "share_mobile", "share_delivery"];
/** A stretch in the shape the table reads: the same columns, every one over the days picked. Donuts delivered is a 7-day number and is left out */
function wideOf(v: View, d: PData, m: Wide | null): Wide {
  const K = ["net_28", "net_vs_year_pct", "net_vs_prior7_pct", "checks_28", "avg_check_28", "labor_pct_28", "sales_per_labor_hour", "hours_28", "ot_hours_28", "pay_per_hour", "food_pct", "food_paper_pct", "bills_pct", "cash_over_short", "cash_days_keyed", "voids_count", "voids_amount"], ix = MONTHLY.map((k) => (m?.columns || []).indexOf(k)), by = new Map((m?.rows || []).map((r) => [String(r[0]), r] as [string, any[]]));
  const rows = Object.keys(d.stores.cur).map((c) => { const t = total(d, [c])!, r = rowOf(d, c), q = by.get(c); return [c, r.net, r.year, r.prev, r.checks, r.ticket, r.pct, r.perHour, r.hours, hasOtIn(d, c) ? r.ot : null, t?.pay ?? null, t?.foodPct ?? null, t?.bothPct ?? null, t?.billsPct ?? null, t?.cash_days ? t.cash : null, t?.days ? t.cash_days : null, t?.days ? t.void_count : null, t?.days ? t.voids : null, ...ix.map((i) => (q && i >= 0 ? q[i] : null))]; });
  const C = ["store", ...K, ...MONTHLY], P = m?.periods || {};
  return { allowed: true, day: v.last, periods: { label: "", oracle_month: P.oracle_month, oracle_stores: P.oracle_stores }, columns: C, rows, middle: C.map((_, i) => (i ? middle(rows.map((r) => r[i]).filter((x) => x != null).map(Number)) : null)) };
}
/** The one column that does not come from the table's own read: discounts by store, from Oracle's store months */
const GK = "offers_pct_of_sales";
/** Where the month is heading against the store's sales goal: dunkin_goals, and only there once a goal is set */
const TK = "sales_goal";
const COLS = COLS0, GROUPS = Array.from(new Set(COLS.map((c) => c.g))), START = ["net_28", "net_vs_year_pct", "checks_28", "avg_check_28", "labor_pct_28", "sales_per_labor_hour", "food_pct", "cash_over_short"], KEY = "ft-stores-cols";
const kept = (): string[] => { try { const a = JSON.parse(localStorage.getItem(KEY) || "null"); return Array.isArray(a) && a.length ? a.filter((k) => COLS.some((c) => c.k === k) || k === "no_" + TK) : START; } catch { return START; } };
/** The middle of the numbers on file: half the stores above, half below */
const middle = (v: number[]) => { if (!v.length) return null; const a = v.slice().sort((x, y) => x - y), m = (a.length - 1) / 2, lo = Math.floor(m), hi = Math.ceil(m); return (a[lo] + a[hi]) / 2; };
type Row = { code: string; name: string; sub: string; v: Record<string, number | null> };

export function WideTable({ per }: { per?: { v: View; d: PData } }) {
  useS(); const COLS = React.useMemo(() => (per ? COLS0.filter((c) => c.k !== "net_7" && c.k !== "donuts_delivered_7").map((c) => (c.k === "net_vs_prior7_pct" ? { ...c, l: prevWord(per.v), s: "On before", p: D28, what: "Sales against " + per.v.prev.label + ", only days both have" } : c)) : COLS0), [per]); // eslint-disable-line react-hooks/exhaustive-deps
  const [on, setOn] = React.useState<string[]>(kept), [by, setBy] = React.useState<{ k: string; d: 1 | -1 }>({ k: "net_28", d: -1 }), [pick, setPick] = React.useState(false), [all, setAll] = React.useState(false), [ph, setPh] = React.useState<[string, string]>(["net_28", "labor_pct_28"]);
  // a stretch comes from its own answer; the table's own read is asked only for the columns Oracle has by the month
  const monthly = MONTHLY.some((k) => on.includes(k) || ph.includes(k)), q = useAsk<Wide>("dunkin_stores_table", S.day && (!per || monthly) ? { p_day: S.day } : null), d = React.useMemo(() => (per ? wideOf(per.v, per.d, q.d) : q.d), [per?.d, q.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (a0: string[]) => { /* a column this view doesn't have stays picked for the day view */ const a = a0 === START ? a0 : a0.concat(on.filter((k) => !a0.includes(k) && !COLS.some((c) => c.k === k))); setOn(a); try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* only this visit */ } };
  // given away, by store: from Oracle's store months (a large answer), asked only while that column is on, and after the table itself has answered
  const goals = useSetGoals(!!(q.d || q.err || per)), goalBy = React.useMemo(() => new Map((goals ? goals.stores || [] : []).map((r) => [r[0], onGoal(goals!, r)] as [string, number | null])), [goals]);
  const wantG = on.includes(GK) || ph.includes(GK), gq = useAsk<SM>("dunkin_orc_store_months", wantG && (q.d || q.err) ? { p_code: null } : null), GR = React.useMemo(() => readMonths(gq.d), [gq.d]);
  if (!d) return q.err ? <Card title="Every store"><None icon="alert" t="The wider table couldn't be read just now" s="Day or week, above, still has sales and labor for every store." again={q.again} /></Card> : <Card><div role="status" aria-label="Loading" className="h-[420px] animate-pulse rounded-lg bg-fu-track-soft" /></Card>;
  const P0 = d.periods || {}, ix = new Map((d.columns || []).map((c, i) => [c, i] as [string, number])), view = new Set(ids());
  // the month the given-away column stands on: the latest month on file up to the month of the day shown
  const gMonth = d.day ? GR.periods.filter((x) => x.p <= d.day!.slice(0, 7) && x.disc != null).map((x) => x.p).pop() || "" : "", gOf = (code: string): number | null => { const c = gMonth ? GR.by.get(code)?.get(gMonth) : null; return c && c.disc != null && c.gross != null && c.gross > 0 ? (100 * c.disc) / c.gross : null; }, gStores = gMonth ? [...GR.by.keys()].filter((c) => gOf(c) != null) : [];
  const P = { ...P0, given_month: gMonth } as Periods;
  const every: Row[] = (d.rows || []).filter((r) => view.has(String(r[0]))).map((r) => { const code = String(r[0]), st = H.by[code]; return { code, name: st ? st.short : code, sub: st ? where(st) : "", v: Object.fromEntries(COLS.map((c) => { if (c.k === GK) return [c.k, gOf(code)]; if (c.k === TK) return [c.k, goalBy.get(code) ?? null]; const i = ix.get(c.k), x = i == null ? null : r[i]; return [c.k, x == null ? null : Number(x)]; })) }; });
  const rows = every.filter((r) => COLS.some((c) => r.v[c.k] != null)), none = every.length - rows.length, has = (k: string) => (k === TK ? rows.some((r) => r.v[TK] != null) : false) || k === GK || (!!per && MONTHLY.includes(k)) || (d.rows || []).some((r) => { const i = ix.get(k); return i != null && r[i] != null; });
  const can = COLS.filter((c) => has(c.k)), notIn = COLS.filter((c) => !has(c.k) && c.k !== TK), cols = can.filter((c) => on.includes(c.k) || (c.k === TK && !on.includes("no_" + TK))), shown = cols.length ? cols : can.filter((c) => START.includes(c.k));
  if (!d.day || !rows.length) return <Card title="Every store"><None icon="clock" t="Not in yet" s="Nothing is on file for the stores in view on this day." /></Card>;
  // the middle store: the function's own row for every store; for a state, the middle of the stores in view, worked out the same way
  const mid: Record<string, number | null> = Object.fromEntries(COLS.map((c) => { const i = ix.get(c.k); if (c.k === TK) return [c.k, middle(rows.map((r) => r.v[TK]).filter((x): x is number => x != null))]; if (c.k === GK) return [c.k, middle((S.scope.type === "all" ? gStores.map(gOf) : rows.map((r) => r.v[c.k])).filter((x): x is number => x != null))]; return [c.k, S.scope.type === "all" ? (i == null || d.middle?.[i] == null ? null : Number(d.middle[i])) : middle(rows.map((r) => r.v[c.k]).filter((x): x is number => x != null))]; }));
  const byCol = COLS.find((c) => c.k === by.k), sorted = rows.slice().sort((x, y) => { if (by.k === "name") return x.name.localeCompare(y.name) * by.d; const p = x.v[by.k], z = y.v[by.k]; return p == null ? (z == null ? 0 : 1) : z == null ? -1 : (p - z) * by.d; });
  const rank = new Map<string, number>(); if (byCol) sorted.forEach((r, i) => { if (r.v[by.k] != null) rank.set(r.code, i + 1); });
  const few = innerWidth < 640 ? 10 : 20, some = all ? sorted : sorted.slice(0, few), flip = (k: string) => setBy({ k, d: by.k === k ? (-by.d as 1 | -1) : k === "name" ? 1 : -1 }), top = Math.max(1e-9, ...rows.map((r) => Math.abs(r.v[by.k] || 0))), cell = (c: Col, v: number | null | undefined, code?: string) => (v == null ? "-" : code && c.k === by.k ? <span data-i={code} data-bar-row className="-my-1 inline-flex flex-col items-end gap-1 py-1">{c.fmt(v)}<span aria-hidden="true" className="block h-1 w-14 overflow-hidden rounded-full bg-fu-track-soft"><i data-b className="block h-full rounded-full" style={{ width: (Math.abs(v) / top) * 100 + "%", background: v < 0 ? "var(--fu-axis)" : BLUE }} /></span></span> : c.fmt(v));
  const say = (k: string): Say | null => { const r = rows.find((x) => x.code === k), v = r?.v[by.k], m = mid[by.k]; return r && byCol && v != null ? { t: r.name, rows: [{ k: byCol.l, v: byCol.fmt(v), c: v < 0 ? "var(--fu-axis)" : BLUE }, ...(m != null ? [{ k: "Middle store", v: byCol.fmt(m) }] : [])], s: [standing(v, rows.map((x) => x.v[by.k] ?? null)), byCol.p(P)], open: "Open" } : null; };
  const groups = GROUPS.map((g) => ({ g, n: shown.filter((c) => c.g === g).length })).filter((x) => x.n), arrow = (k: string) => (by.k === k ? <Icon name="chevron-down" size={14} className={cn("shrink-0", by.d > 0 && "rotate-180")} /> : null);
  const ot = d.notes?.overtime?.none_on_file || [], st = (a: string[]) => list(a.map((s) => STATE[s] || s));
  const phone = ph.map((k) => can.find((c) => c.k === k) || can[0]), setP = (i: 0 | 1, k: string) => { const n: [string, string] = [ph[0], ph[1]]; n[i] = k; setPh(n); setBy({ k, d: -1 }); };
  /** a column's own period, after its name */
  const said = (c: Col) => (c.p(P) ? ", " + c.p(P) : "");
  const opt = (i: 0 | 1) => <Select value={phone[i].k} onValueChange={(k) => setP(i, k)}><SelectTrigger aria-label={i ? "Second column" : "First column"} className="min-w-0 flex-1 text-[15px] [&>span]:truncate"><SelectValue>{(phone[i].s || phone[i].l) + said(phone[i])}</SelectValue></SelectTrigger><SelectContent className="max-h-[60vh]">{GROUPS.map((g) => can.some((c) => c.g === g) ? <SelectGroup key={g}><SelectLabel>{g}</SelectLabel>{can.filter((c) => c.g === g).map((c) => <SelectItem key={c.k} value={c.k}>{c.l + said(c)}</SelectItem>)}</SelectGroup> : null)}</SelectContent></Select>;
  const midName = S.scope.type === "all" ? "Middle store" : "Middle store in view";
  const info: Why[] = [
    (per ? "Every column is added up over " + per.v.label + ", except the ones Oracle has by the month, which say so. " : "Each heading says its own period. ") + (byCol ? "The number in front of a store is its place on " + byCol.l.toLowerCase() + said(byCol) + ". " : "") + "Tap a heading to sort, a store to open it. Nothing is judged.",
    !!none && ["Nothing on file", none + (none === 1 ? " store has" : " stores have") + " nothing on file and " + (none === 1 ? "is" : "are") + " left out."],
    ...(per ? why(per.v, per.d, rows.map((r) => r.code)) : []),
    P.d28 && P.d7 && ["Periods", "28 days: " + md(P.d28.from) + " to " + dY(P.d28.to) + ". 7 days: " + md(P.d7.from) + " to " + md(P.d7.to) + (P.prior7 ? ", against " + md(P.prior7.from) + " to " + md(P.prior7.to) : "") + "." + (P.year ? " A year ago: the same weekdays, " + dY(P.year.from) + " to " + dY(P.year.to) + ", counting only days both years have sales, and left blank under 14 such days." : "") + (P.cash ? " Cash: the days a deposit was keyed, " + md(P.cash.from) + " to " + md(P.cash.to) + "; a day with none keyed is left out." : "")],
    P.month?.month && ["Food cost", "Bills dated in " + monY(P.month.month) + (P.month.through ? " (sales through " + md(P.month.through) + ")" : "") + " as a share of that month's net sales, for the " + num(P.month.stores) + " stores whose month is whole. " + BOOK + " It isn't held against the 28% line in this table."],
    ["How people order", P.oracle_month ? "Oracle's order types for " + monY(P.oracle_month) + ", on file for " + num(P.oracle_stores) + " of " + num(H.stores.length) + " stores so far; the rest are loading one store at a time. A mobile order picked up at the window counts as mobile." : "Oracle's order types by month aren't on file yet."],
    !!ot.length && ["Overtime", st(ot) + " stores show no overtime hours on file in these 28 days, so their overtime is left blank, not zero: the hours may simply not be sent." + (d.notes?.overtime?.on_file?.length ? " " + st(d.notes.overtime.on_file) + " stores have them." : "")],
    wantG && ["Given away", gMonth ? "Discounts given at the register in " + monY(gMonth) + " as a share of gross sales (net sales plus the discounts), from Oracle's monthly totals, " + num(gStores.length) + " stores. Meal deals, loyalty rewards and coupons together." + (GR.off.has(gMonth) ? " Oracle's totals for " + monY(gMonth) + " are in question (its sales run high against Crunchtime's), so read this share with care." : "") : gq.err ? "Oracle's discounts by store couldn't be read just now, so this column is blank." : "Reading Oracle's discounts by store."],
    P.voids && shown.concat(phone).some((c) => c.k === "voids_count" || c.k === "voids_amount") && ["Voids", "From Crunchtime, " + md(P.voids.from) + " to " + dY(P.voids.to) + ". Oracle counts more voids for the same dollars, so the count here won't match an Oracle report. Not judged: no target is set for them."],
    !!notIn.length && ["Not in yet", cap(list(notIn.map((c) => c.l.toLowerCase()))) + ". " + (notIn.length === 1 ? "It shows" : "They show") + " here by " + (notIn.length === 1 ? "itself" : "themselves") + " once " + (notIn.length === 1 ? "it is" : "they are") + " on file."],
    ["Where it comes from", "Sales, checks, labor and cash from Crunchtime, store totals only. Food cost from the vendors' bills in Crunchtime. Donuts delivered from the donut kitchen's own bills (Munchkins are not counted). Order types from Oracle."], ["The middle store", "Half the stores are above it and half below, worked out for each column on its own."]];
  const see = phone.concat(shown), part = see.some((c) => c.p === OM && c.g === "How people order") && P.oracle_month && Number(P.oracle_stores) < H.stores.length, gOff = wantG && !!gMonth && GR.off.has(gMonth);
  return <>
    <Card className="overflow-hidden p-0 sm:p-0" data-wide-table>
      <CardHead className="p-4 sm:px-5" title="Every store" sub={num(rows.length) + (rows.length === 1 ? " store" : " stores") + (per ? ", " + per.v.label : ", to " + wd(d.day) + ", " + md(d.day))} tags={per || d.day !== S.day || part || gOff ? <>{per ? <Part v={per.v} d={per.d} labor /> : null}{!per && d.day !== S.day ? <Tag icon="calendar">Latest day with sales</Tag> : null}{part ? <Tag>Order types: {num(P.oracle_stores)} of {num(H.stores.length)} stores</Tag> : null}{gOff ? <Tag>{mon(gMonth)} discounts in question</Tag> : null}</> : undefined} info={info} right={
        <Button variant="outline" size="sm" className="max-sm:hidden" onClick={() => setPick(true)}><Icon name="settings" size={16} />Columns, {shown.length} of {can.length}</Button>} />
      <div className="flex items-center gap-2 px-4 pb-3 sm:hidden">{opt(0)}{opt(1)}</div>
      {/* a phone: the store and the two columns picked */}
      <table className="w-full table-fixed text-[15px] max-[23.4rem]:text-[13px] sm:hidden"><thead className="border-y border-border bg-fu-sunken text-muted-foreground"><tr><th scope="col" className="py-1.5 pl-4 pr-1 text-left font-medium"><button type="button" onClick={() => flip("name")} className={cn("inline-flex h-8 items-center gap-0.5 text-[14px]", by.k === "name" && "font-medium text-foreground")}>Store{arrow("name")}</button></th>
        {phone.map((c, i) => <th key={i} scope="col" aria-sort={by.k === c.k ? (by.d < 0 ? "descending" : "ascending") : undefined} className="w-[25%] px-1 py-1.5 text-right align-bottom font-medium last:pr-4"><button type="button" onClick={() => flip(c.k)} className={cn("inline-flex max-w-full items-end justify-end gap-0.5 text-right text-[14px] leading-tight", by.k === c.k && "text-foreground")}><span>{c.s || c.l}<span className="block text-[12px] font-normal text-muted-foreground">{c.p(P)}</span></span>{arrow(c.k)}</button></th>)}</tr></thead>
        <Tips as="tbody" get={say}><tr className="border-b border-border bg-fu-sunken font-medium text-foreground"><td className="py-2.5 pl-4 pr-1">{midName}</td>{phone.map((c, i) => <td key={i} className="px-1 py-2.5 text-right tabular-nums last:pr-4">{cell(c, mid[c.k])}</td>)}</tr>
          {some.map((r) => <tr key={r.code} onClick={() => set({ peek: r.code })} className="cursor-pointer border-b border-border text-foreground last:border-b-0 active:bg-fu-sunken"><td className="py-2.5 pl-4 pr-1"><span className="flex gap-1.5">{rank.has(r.code) ? <span className="w-[22px] shrink-0 pt-px text-right text-[13px] tabular-nums text-muted-foreground">{rank.get(r.code)}</span> : null}<span className="min-w-0"><button type="button" className="block max-w-full text-left font-medium leading-tight [overflow-wrap:anywhere]">{r.name}</button><span className="block truncate text-[13px] leading-tight text-muted-foreground">{r.sub}</span></span></span></td>{phone.map((c, i) => <td key={i} className="px-1 py-2.5 text-right tabular-nums last:pr-4">{cell(c, r.v[c.k], r.code)}</td>)}</tr>)}</Tips></table>
      {/* wider: every column picked, in its groups; the table scrolls inside its card when many are on */}
      <Tips tabIndex={0} className="overflow-x-auto max-sm:hidden" get={say}><table className="w-full text-[15px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground">
        <tr><th colSpan={2} className="sticky left-0 z-[1] bg-fu-sunken bg-clip-padding" />{groups.map((x) => <th key={x.g} scope="colgroup" colSpan={x.n} className="border-l border-border px-2.5 pb-0 pt-2 text-left text-[13px] font-medium text-muted-foreground">{x.g}</th>)}</tr>
        <tr><th scope="col" className="sticky left-0 z-[1] w-10 bg-fu-sunken bg-clip-padding py-0 pl-4 pr-0 text-right font-normal sm:pl-5" aria-label="Place">#</th><th scope="col" aria-sort={by.k === "name" ? (by.d < 0 ? "descending" : "ascending") : undefined} className="sticky left-10 z-[1] bg-fu-sunken bg-clip-padding px-2 py-0 text-left font-medium"><button type="button" onClick={() => flip("name")} className={cn("inline-flex h-12 items-center gap-0.5 hover:text-foreground", by.k === "name" && "text-foreground")}>Store{arrow("name")}</button></th>
          {shown.map((c, i) => <th key={c.k} scope="col" aria-sort={by.k === c.k ? (by.d < 0 ? "descending" : "ascending") : undefined} className={cn("px-2.5 py-1.5 text-right align-bottom font-medium last:pr-5", (i === 0 || shown[i - 1].g !== c.g) && "border-l border-border")}><button type="button" onClick={() => flip(c.k)} className={cn("inline-flex items-end justify-end gap-0.5 text-right leading-tight hover:text-foreground", by.k === c.k && "text-foreground")}><span className="max-w-[104px]">{c.l}<span className="block whitespace-nowrap text-[12.5px] font-normal text-muted-foreground">{c.p(P)}</span></span>{arrow(c.k)}</button></th>)}</tr></thead>
        <tbody><tr className="border-b border-border bg-fu-sunken font-medium text-foreground"><td className="sticky left-0 z-[1] bg-fu-sunken bg-clip-padding" /><td className="sticky left-10 z-[1] whitespace-nowrap bg-fu-sunken bg-clip-padding px-2 py-3">{midName}</td>{shown.map((c, i) => <td key={c.k} className={cn("whitespace-nowrap px-2.5 text-right tabular-nums last:pr-5", (i === 0 || shown[i - 1].g !== c.g) && "border-l border-border")}>{cell(c, mid[c.k])}</td>)}</tr>
          {some.map((r) => <tr key={r.code} onClick={() => set({ peek: r.code })} className="group cursor-pointer border-b border-border text-foreground last:border-b-0 hover:bg-fu-sunken"><td className="sticky left-0 z-[1] w-10 bg-card bg-clip-padding py-2.5 pl-4 pr-0 text-right text-[13px] tabular-nums text-muted-foreground group-hover:bg-fu-sunken sm:pl-5">{rank.get(r.code) ?? ""}</td><td className="sticky left-10 z-[1] bg-card bg-clip-padding px-2 py-2.5 group-hover:bg-fu-sunken"><button type="button" className="block whitespace-nowrap text-left font-medium text-foreground">{r.name}</button><span className="block whitespace-nowrap text-[13px] text-muted-foreground">{r.sub}</span></td>
            {shown.map((c, i) => <td key={c.k} className={cn("whitespace-nowrap px-2.5 text-right tabular-nums last:pr-5", (i === 0 || shown[i - 1].g !== c.g) && "border-l border-border", by.k === c.k && "font-medium")}>{cell(c, r.v[c.k], r.code)}</td>)}</tr>)}</tbody></table></Tips>
      {sorted.length > few ? <button type="button" onClick={() => setAll(!all)} className="h-12 w-full border-t border-border px-4 text-left text-[15px] font-medium text-muted-foreground hover:text-foreground sm:px-5">{all ? "Show fewer" : "Show all " + sorted.length + " stores"}</button> : null}
    </Card>
    <Drawer open={pick} onClose={() => setPick(false)} title="Columns" sub={shown.length + " of " + can.length + " shown. This device remembers them"} foot={<div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={() => save(START)}>Back to the usual</Button><Button className="flex-1" onClick={() => setPick(false)}>Done</Button></div>}>
      <div className="flex flex-col gap-5">{GROUPS.map((g) => <section key={g}><h3 className="mb-1 text-[13px] font-medium text-muted-foreground">{g === "Goals" && !can.some((c) => c.k === TK) ? "" : g}</h3>
        {COLS.filter((c) => c.g === g && (c.k !== TK || can.includes(c))).map((c) => { const ok = can.includes(c), is = ok && shown.includes(c); return <button key={c.k} type="button" role="checkbox" aria-checked={is} disabled={!ok} onClick={() => { const cur = shown.map((x) => x.k); save(is ? cur.filter((k) => k !== c.k).concat(c.k === TK ? ["no_" + TK] : []) : COLS.filter((x) => cur.includes(x.k) || x.k === c.k).map((x) => x.k)); }} className="flex w-full items-start gap-3 border-b border-border py-2.5 text-left last:border-b-0 disabled:opacity-60">
          <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[6px] border", is ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card")}>{is ? <Icon name="check" size={14} /> : null}</span>
          <span className="min-w-0"><span className="block text-[15px] font-medium text-foreground">{c.l}<span className="font-normal text-muted-foreground">{ok ? said(c) : ", not in yet"}</span></span><span className="block text-[14px] leading-snug text-muted-foreground">{c.what}</span></span></button>; })}</section>)}</div>
    </Drawer>
  </>;
}
