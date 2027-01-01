// Labor for the day, week, month or range picked: what it cost, overtime by store, and when the checks come in. Store totals only: no names or employee numbers are kept.
// Everything here is added up in the database (dunkin_labor_between, dunkin_hours_between); the card over time underneath (LaborTime) keeps its own stretches and ends on the last day picked.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Info, Key, Page, Seg, SubTabs, Tag, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { H, S, STATE, cents, count, hrs, md, mdY, money, num, p1, scopeLabel, set, useAsk, usePeriod, useS, wd, where, type View } from "@/dunkin/core";
import { None, Pending, SortTable, Stats, type TC } from "@/dunkin/parts";
import { TableCard, Tags, WeekRows } from "@/dunkin/parts2";
import { HourHeat, type DayHours } from "@/dunkin/heat";
import { LaborTime } from "@/dunkin/LaborTime";
import { Held, PeriodTags, barL, barL2, barName, byOf, countRuns, heldWhy, openBar, pctOf, per, ptsOf, scopedOf, type By, type Runs } from "@/dunkin/between";
import { weekStart } from "@/dunkin/period";
import { ClockTag } from "@/dunkin/clock";

const TABS = [{ k: "week", l: "Overview" }, { k: "overtime", l: "Overtime" }, { k: "hours", l: "Busy hours" }];
const MINE: Why[] = ["Read from Crunchtime.", ["No names", "Store totals only. No names or employee numbers are kept."], ["Not judged", "No labor targets are set, so nothing here is red or green."]];
const SAME = "The same stores on the same days, where somebody clocked in on both. A share of sales also wants $100 or more in sales on both days.";

/** [store days, hours, hours then, overtime, then, cost, then, share cost, then, share net, then, share hours, then] */
type Pair = number[];
type Row = [code: string, days: number, h: number, ot: number, cost: number, lc: number | null, ln: number | null, lh: number | null, net: number | null, prev: Pair | null, year: Pair | null];
type Bar = [b: string, stores: number, days: number, h: number, ot: number, cost: number, lc: number | null, ln: number | null, lh: number | null, h0: number | null, ot0: number | null, cost0: number | null, lc0: number | null, ln0: number | null, lh0: number | null];
type Ans = { by: By; first: string | null; last: string | null; on_file: Record<"cur" | "prev" | "year", { days: number | null; store_days: number | null; matched: number | null; since: string | null }>; missing: Runs; ot_states: string[]; stores: Row[]; bars: Bar[]; ot: [string, string, number][] };
const add = (R: Row[], i: number) => R.reduce((t, r) => t + (Number(r[i]) || 0), 0);
/** The sums of one side for some stores. null when hardly any of this stretch has a match there, so a few days never stand for all of it */
function side(R: Row[], i: 9 | 10) { const L = R.map((r) => r[i] as Pair | null).filter((x): x is Pair => !!x), n = L.reduce((t, x) => t + x[0], 0); return n < 0.5 * add(R, 1) ? null : L.reduce((t, x) => t.map((v, j) => v + (Number(x[j]) || 0)), Array(13).fill(0) as number[]); }
const state = (c: string) => H.by[c]?.state || "No state", names = (a: string[]) => a.map((s) => STATE[s] || s).join(" and ");

/** The read every labor tab makes, the answer before it kept and dimmed while the next one is on its way */
function useLabor(p: View) { return useAsk<Ans>("dunkin_labor_between", p.have.length ? { ...scopedOf(p), p_by: byOf(p) } : null); }
const Empty = ({ p, d }: { p: View; d: Ans }) => <Card><None icon="clock" t={"No clock-ins on file for " + p.label} s={d.first ? "They start on " + wd(d.first) + ", " + mdY(d.first) + ". Older days are still loading." : undefined} /></Card>;
/** A year ago is only part on file: say from when, since every comparison then covers only those days */
const Since = ({ d, p }: { d: Ans; p: View }) => { const y = d.on_file.year, c = d.on_file.cur; return y.matched && c.store_days && y.matched < 0.9 * c.store_days && y.since && y.since > p.from ? <Tag icon="clock">A year ago is on file for the days since {md(y.since)}</Tag> : null; };

type Metric = "Labor %" | "Hours" | "Sales/hour";
/** The stretch a bar at a time, last year as a mark on each */
function Bars({ d, p }: { d: Ans; p: View }) {
  const [m, setM] = React.useState<Metric>("Labor %"), by = byOf(p), B = d.bars, val = (b: Bar) => (m === "Labor %" ? per(b[6], b[7]) : m === "Hours" ? b[3] : b[8] ? Number(b[7]) / b[8] : null), was = (b: Bar) => (m === "Labor %" ? per(b[12], b[13]) : m === "Hours" ? b[9] : b[14] ? Number(b[13]) / b[14] : null), f = (v: number) => (m === "Labor %" ? p1(v) : m === "Hours" ? (v >= 9950 ? Math.round(v / 1000) + "K" : num(v)) : cents(v)), x = (v: number) => (m === "Hours" ? num(v) + " hours" : f(v)), ly = B.some((b) => was(b) != null);
  return <Card title={"Labor by " + by} sub={m === "Labor %" ? "Labor dollars as a share of net sales" : m === "Hours" ? "Hours worked" : "Net sales for each labor hour"} right={<Seg o={["Labor %", "Hours", "Sales/hour"]} v={m} on={(v) => setM(v as Metric)} />} info={["Every " + by + " in " + p.label + ". Tap one to go into it.", ly ? ["Last year", "The same stores on the same days a year before, only where both are on file. A new store makes this year's hours bigger and not last year's."] : "", "Shown, not judged."]}>
    {ly ? <div className="mb-2"><Key items={[[BLUE, m === "Hours" ? "Hours worked" : m], ["var(--fu-ink)", "A year ago", "dots"]]} /></div> : null}
    <Columns height={innerWidth < 640 ? 200 : 240} name={m} markName="A year ago" fmt={f} onSel={(i) => openBar(by, B[i][0])} opens={by === "day" ? "Show this day" : by === "week" ? "Show this week" : "Show this month"} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0]), t: barName(by, b[0], p) + ": " + count(b[1], "store"), v: val(b) || 0, f: val(b) == null ? "Not on file" : x(val(b)!), mark: was(b), mf: was(b) == null ? undefined : x(was(b)!) }))} /></Card>;
}
type T1 = { r: Row; p: number | null; y: number | null };
const COLS: TC<T1>[] = [
  { k: "pct", l: "Labor", get: (x) => per(x.r[5], x.r[6]), fmt: (v) => p1(v), phone: true, bar: true }, { k: "p", l: "vs before", get: (x) => x.p, fmt: (v) => pts(v) }, { k: "y", l: "vs a year ago", s: "vs year", get: (x) => x.y, fmt: (v) => pts(v), phone: true },
  { k: "cost", l: "Labor dollars", get: (x) => x.r[4], fmt: (v) => money(v) }, { k: "h", l: "Hours", get: (x) => x.r[2], fmt: (v) => hrs(v), phone: true }, { k: "ot", l: "Overtime hours", get: (x) => (otIn(x.r[0]) ? x.r[3] : null), fmt: (v) => hrs(v) }, { k: "sph", l: "Sales per labor hour", get: (x) => (x.r[7] ? Number(x.r[6]) / x.r[7] : null), fmt: (v) => cents(v) }, { k: "net", l: "Sales", get: (x) => x.r[8], fmt: (v) => money(v) },
];
const pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1)) + " pts";
let OT: string[] = []; const otIn = (c: string) => OT.includes(state(c));
const shift = (x: Pair | null) => (x ? ptsOf(per(x[7], x[9]), per(x[8], x[10])) : null);

function Week({ p }: { p: View }) {
  const q = useLabor(p), d = q.d; if (!d) return <Pending err={q.err} again={q.again} />; OT = d.ot_states;
  const R = d.stores, a = side(R, 9), y = side(R, 10), o = R.filter((r) => otIn(r[0])), only = new Set(R.map((r) => state(r[0]))).size > new Set(o.map((r) => state(r[0]))).size, pct = per(add(R, 5), add(R, 6));
  return <>{!R.length ? <Empty p={p} d={d} /> : <>
    <Tags><PeriodTags p={p} missing={d.missing}><Since d={d} p={p} /><Tag icon="store">{count(R.length, "store")}</Tag></PeriodTags><Info t="how this is added up" className="-my-1" b={[heldWhy(p, SAME), "Labor % and sales per labor hour are sums over sums, on store days with both hours and $100 or more in sales. Nothing is averaged.", countRuns(d.missing) ? ["Not on file", countRuns(d.missing) + " of these days have sales and no clock-ins on file yet. They are left out, not counted as zero."] : "", "Nothing is judged."]} /></Tags>
    <Stats items={[["Labor of net sales", p1(pct), <Held key="a" p={p} pts prev={shift(a)} year={shift(y)} />], ["Labor dollars", money(add(R, 4)), <Held key="b" p={p} prev={a && pctOf(a[5], a[6])} year={y && pctOf(y[5], y[6])} />], ["Hours worked", hrs(add(R, 2)), <Held key="c" p={p} more={o.length ? hrs(add(o, 3)) + " overtime" + (only ? ", " + names(d.ot_states) + " only" : "") : undefined} prev={a && pctOf(a[1], a[2])} year={y && pctOf(y[1], y[2])} />], ["Sales per labor hour", cents(add(R, 7) ? add(R, 6) / add(R, 7) : null), <Held key="d" p={p} prev={a && pctOf(a[9] / a[11], a[10] / a[12])} year={y && pctOf(y[9] / y[11], y[10] / y[12])} />]]} />
    {d.bars.length > 1 ? <Bars d={d} p={p} /> : null}
    <TableCard title="Labor by store" sub={count(R.length, "store") + ", " + p.label} info={["Tap a heading to sort, a store to open it.", ["vs before, vs a year ago", "Points of labor share, each store on its own matching days."], only ? ["Overtime", "Crunchtime sends overtime hours for " + names(d.ot_states) + " stores only. Elsewhere a dash means none on file, not none worked."] : "", "Nothing is judged."]}>
      <SortTable key={p.from + p.to} rows={R.map((r) => ({ r, p: shift(r[9]), y: shift(r[10]) }))} cols={COLS} id={(x) => x.r[0]} name={(x) => H.by[x.r[0]]?.short || x.r[0]} sub={(x) => (H.by[x.r[0]] ? [where(H.by[x.r[0]]), x.r[1] < p.have.length ? x.r[1] + " of " + count(p.have.length, "day") : ""].filter(Boolean).join(", ") : "")} nameL="Store" first="pct" show={15} word="stores" onPick={(x) => set({ peek: x.r[0] })} /></TableCard>
  </>}
    <LaborTime key={p.k === "day" ? "day" : p.k === "week" ? "week" : "month"} store={null} pick start={p.k === "day" ? "day" : p.k === "week" ? "week" : "month"} /></>;
}
function Overtime({ p }: { p: View }) {
  const q = useLabor(p), d = q.d; if (!d) return <Pending err={q.err} again={q.again} />; OT = d.ot_states;
  const all = d.stores, R = all.filter((r) => otIn(r[0])), off = Array.from(new Set(all.map((r) => state(r[0])))).filter((s) => !d.ot_states.includes(s)), why: [string, string] | "" = off.length ? ["Overtime", "Crunchtime sends no overtime hours for the stores in " + names(off) + ", so they are left out of every overtime number, share and count. None on file is not the same as none worked. They join by themselves once any comes in."] : "";
  if (!all.length) return <Empty p={p} d={d} />;
  if (!R.length) return <Card title="Overtime" info={[why]}><None icon="clock" t={"No overtime on file for " + names(off)} s="Crunchtime sends none for these stores" /></Card>;
  const a = side(R, 9), y = side(R, 10), ot = add(R, 3), by = byOf(p), B = d.bars, on = new Set(R.map((r) => r[0])), share = per(ot, add(R, 2));
  // the boxes by store: a day each for a week, a week each up to half a year, then months
  const box: By = p.days <= 7 ? "day" : p.days <= 100 ? "week" : "month", key = (x: string) => (box === "day" ? x : box === "week" ? weekStart(x) : x.slice(0, 7) + "-01"), cols = Array.from(new Set(B.map((b) => key(b[0])))).sort(), cell: Record<string, Record<string, number>> = {};
  for (const [c, b, v] of d.ot) if (on.has(c)) { const k = key(b); (cell[c] ||= {})[k] = (cell[c][k] || 0) + Number(v); }
  const L = R.filter((r) => r[3] > 0).sort((m, n) => n[3] - m[3]), perBar = (b: string) => d.ot.reduce((t, [c, x, v]) => t + (x === b && on.has(c) ? Number(v) : 0), 0);
  return <>
    <Tags><PeriodTags p={p} missing={d.missing}><Since d={d} p={p} />{off.length ? <Tag>{names(d.ot_states)} only</Tag> : null}</PeriodTags><Info t="overtime on file" className="-my-1" b={[why, heldWhy(p, SAME), "No names are kept."]} /></Tags>
    <Stats items={[["Overtime hours", hrs(ot), <Held key="a" p={p} prev={a && pctOf(a[3], a[4])} year={y && pctOf(y[3], y[4])} />], ["Stores with overtime", L.length + " of " + R.length, "with any in " + (p.k === "day" ? "the day" : "these days")], ["Share of all hours", p1(share), <Held key="c" p={p} pts prev={a && ptsOf(per(a[3], a[1]), per(a[4], a[2]))} year={y && ptsOf(per(y[3], y[1]), per(y[4], y[2]))} />], ["A store a day", hrs(ot / Math.max(1, add(R, 1))), "hours, " + count(R.length, "store")]]} />
    <Card title="Overtime by store" sub={"Hours each " + box + ", most first"} info={["Overtime hours for each store, " + p.label + ". A darker box is more hours; an empty box is none. Tap a store to open it.", ["Hours, not pay", "Crunchtime gives overtime in hours for each store and day. Overtime pay isn't split out from labor dollars, so it isn't shown."], box === "day" ? "" : "A " + box + " cut by the start or the end of the days picked counts only the days inside.", "Shown, not judged. No names are kept."]}>{L.length ? <WeekRows cols={cols.map((c) => (box === "day" ? wd(c) : box === "week" ? md(c < p.from ? p.from : c) : barL("month", c, p)))} fmt={hrs} rows={L.map((r) => ({ k: r[0], name: H.by[r[0]]?.short || r[0], sub: H.by[r[0]] ? where(H.by[r[0]]) + (H.adjusted.has(r[0]) ? ". Clock left out" : "") : undefined, t: hrs(r[3]) + " h", v: cols.map((c) => cell[r[0]]?.[c] || 0), run: () => set({ peek: r[0] }) }))} /> : <None t="No overtime hours on file for these days" />}</Card>
    {B.length > 1 ? <Card title={"Overtime hours by " + by} sub={"Tap a bar to go into that " + by} info={["Every " + by + " in " + p.label + "."]}><Columns height={innerWidth < 640 ? 190 : 220} name="Overtime hours" fmt={(v) => num(v) + " h"} onSel={(i) => openBar(by, B[i][0])} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0]), t: barName(by, b[0], p), v: perBar(b[0]), f: hrs(perBar(b[0])) + " h" }))} /></Card> : null}
  </>;
}
type HA = { each_day: boolean; first: string | null; days: number; missing: Runs; of: Record<string, number> | null; total: { checks: number | null; sales: number | null; store_days: number }; worked: { store_days: number; hours: number | null; checks: number | null; sales: number | null }; held: Partial<Record<"prev" | "year", { store_days: number; checks: number; checks0: number; sales: number; sales0: number }>> | null; rows: [string, number, number, number][] };
const LONG = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
/** When the sales and checks come in, hour by hour: what a schedule is built from. Two weeks or less show each day, longer shows an ordinary Monday, Tuesday and so on */
function BusyHours({ p }: { p: View }) {
  const q = useAsk<HA>("dunkin_hours_between", p.have.length ? scopedOf(p) : null), d = q.d; if (!d) return <Pending err={q.err} again={q.again} />;
  const T = d.total, W = d.worked, held = (k: "prev" | "year", f: "checks" | "sales") => { const x = d.held?.[k]; return x && x.store_days >= 0.5 * T.store_days ? pctOf(x[f], x[f === "checks" ? "checks0" : "sales0"]) : null; };
  if (!T.checks) return <Card><None icon="clock" t={"Sales by hour aren't on file for " + p.label} s={d.first ? "They start on " + wd(d.first) + ", " + mdY(d.first) + ", with gaps that are still loading." : undefined} /></Card>;
  const by: Record<string, DayHours> = {}; for (const [k, h, c, a] of d.rows) { const x = (by[k] ||= { checks: Array(24).fill(0), amount: Array(24).fill(0) })!, n = d.each_day ? 1 : d.of?.[k] || 1; x.checks[h] += Number(c) / n; x.amount[h] += Number(a) / n; }
  const cols = d.each_day ? p.have : ["1", "2", "3", "4", "5", "6", "7"], name = (k: string, long?: boolean) => (long ? "an ordinary " + LONG[Number(k) - 1].slice(0, -1) + ", from " + count(d.of?.[k] || 0, "day") : LONG[Number(k) - 1].slice(0, innerWidth < 640 ? 2 : 3));
  return <>
    <Tags><PeriodTags p={p} missing={d.missing}>{d.each_day ? null : <Tag>An ordinary day, from {count(d.days, "day")} on file</Tag>}</PeriodTags><Info t="the hours" className="-my-1" b={[heldWhy(p, "The same stores on the same days, with checks by the hour on both."), ["Hours worked by hour", "They aren't on file: Crunchtime gives one labor total for each store and day. This shows when the checks and the sales come in, which is what a schedule is built from."], countRuns(d.missing) ? ["Not on file", "Checks by the hour aren't loaded for " + count(countRuns(d.missing), "day") + " of these. They are left out, not counted as zero."] : "", "Nothing is judged."]} /></Tags>
    <Stats items={[["Checks", num(T.checks), <Held key="a" p={p} prev={held("prev", "checks")} year={held("year", "checks")} />], ["Sales", money(T.sales), <Held key="b" p={p} prev={held("prev", "sales")} year={held("year", "sales")} />], ["Checks per labor hour", W.hours ? (Number(W.checks) / W.hours).toFixed(1) : "Not in", W.hours ? hrs(W.hours) + " hours worked" : "no clock-ins on file"], ["Sales per labor hour", W.hours ? cents(Number(W.sales) / W.hours) : "Not in", W.hours ? "on days with both on file" : undefined]]} />
    <Card title="Busy hours" tags={<Tag>Checks and sales, not hours worked</Tag>} info={["The stores in view, hour by hour, " + p.label + ".", d.each_day ? "Tap a day's column to go to that day." : ["An ordinary day", "All the Mondays on file in these days added up and divided by how many there are, and so on for each day of the week."], "Nothing is judged."]}><HourHeat quiet={!d.each_day} days={cols} get={(k) => by[k] || null} name={d.each_day ? undefined : name} /></Card>
  </>;
}
export function Labor() {
  useS(); const p = usePeriod(), cur = S.sub === "overtime" || S.sub === "hours" ? S.sub : "week", key = p.from + p.to;
  return <Page title="Labor" info={MINE} tags={cur === "hours" ? undefined : <ClockTag />} sub={(S.scope.type === "all" ? "" : scopeLabel() + ". ") + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} tabs={<SubTabs page="labor" cur={cur} tabs={TABS} />}>{cur === "overtime" ? <Overtime key={key} p={p} /> : cur === "hours" ? <BusyHours key={key} p={p} /> : <Week p={p} />}</Page>;
}

