// Labor for the day, week, month or range picked: what it cost, overtime by store, and when the checks come in. Store totals only: no names or employee numbers are kept.
// Everything here is added up in the database (dunkin_labor_between, dunkin_hours_between); the card over time underneath (LaborTime) keeps its own stretches and ends on the last day picked.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Big, Card, Fold, Info, Key, Page, Seg, SubTabs, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { few, lead, moved } from "@/components/takeaway";
import { BLUE } from "@/lib/palette";
import { H, S, STATE, cents, count, hour, hrs, md, mdY, money, num, p1, scopeLabel, set, useAsk, usePeriod, useS, wd, where, type Store, type View } from "@/dunkin/core";
import { None, Pending, Ranked, SortTable, type TC } from "@/dunkin/parts";
import { Tags, WeekRows } from "@/dunkin/parts2";
import { HourHeat, type DayHours } from "@/dunkin/heat";
import { LaborTime } from "@/dunkin/LaborTime";
import { Held, PeriodTags, barL as barL0, barL2 as barL20, barName, byOf, countRuns, heldWhy, openBar, pctOf, per, prevName, ptsOf, scopedOf, type By, type Runs } from "@/dunkin/between";
import { weekStart } from "@/dunkin/period";
import { ClockTag } from "@/dunkin/clock";
import { OvertimeCost } from "@/dunkin/OvertimeCost";
import { Icon } from "@/components/ui/icons";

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

/** The bar the sentence is about, so it can be picked out on the chart */
const peak = (v: (number | null)[]) => v.reduce<number>((t, x, i) => (x != null && (t < 0 || x > (v[t] ?? -1)) ? i : t), -1);
const phone = () => innerWidth < 640;
/** Under a bar: on a phone a month of days is named by its dates ("Dec 1"), since weekday letters there skip and run together */
const dated = (by: By, p: View) => by === "day" && p.days > 14 && phone(), barL = (by: By, b: string, p: View) => (dated(by, p) ? md(b) : barL0(by, b, p)), barL2 = (by: By, b: string, p: View) => (dated(by, p) ? undefined : barL20(by, b));
const town = (s?: Store) => (s ? [s.city, s.state].filter(Boolean).join(", ") : "");
/** Said once for the whole tab when the stretch before can't be held against this one, instead of under every number. Christmas: most stores have nothing that day */
const NoBefore = ({ p, some }: { p: View; /** a few stores do have it */ some: boolean }) => <Tag icon="clock">{p.k === "range" || p.k === "week" ? (p.k === "week" ? "The week before" : "The days before") + (some ? " can't be compared: too few stores on file" : " aren't on file") : some ? p.prev.label + ": too few stores to compare" : p.prev.label + " isn't on file"}</Tag>;
/** The number a tab is about, big, with its sentence on top, and the ones that go with it in small boxes beside it */
function Top({ title, say, v, d, info, tiles }: { title: string; say?: string | null; v: React.ReactNode; d: React.ReactNode; info?: Why[]; tiles: [string, React.ReactNode, React.ReactNode?][] }) {
  return <Card title={title} say={say} info={info}><div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] lg:items-start"><Big v={v} d={d} /><Tiles n={tiles.length as 2 | 3}>{tiles.map(([l, x, y]) => <Tile key={l} l={l} v={x} d={y} />)}</Tiles></div></Card>;
}

type Metric = "Labor %" | "Hours" | "Sales/hour";
/** The stretch a bar at a time, last year as a mark on each */
function Bars({ d, p }: { d: Ans; p: View }) {
  const [m, setM] = React.useState<Metric>("Labor %"), by = byOf(p), B = d.bars, val = (b: Bar) => (m === "Labor %" ? per(b[6], b[7]) : m === "Hours" ? b[3] : b[8] ? Number(b[7]) / b[8] : null), was = (b: Bar) => (m === "Labor %" ? per(b[12], b[13]) : m === "Hours" ? b[9] : b[14] ? Number(b[13]) / b[14] : null), f = (v: number) => (m === "Labor %" ? p1(v) : m === "Hours" ? (v >= 9950 ? Math.round(v / 1000) + "K" : num(v)) : cents(v)), x = (v: number) => (m === "Hours" ? num(v) + " hours" : f(v)), ly = B.some((b) => was(b) != null), on = (k: string) => (by === "month" ? "in " + k : by === "week" ? "in the w" + k.slice(1) : "on " + k), say = lead(B.map((b) => ({ k: barName(by, b[0], p).replace(/, \d{4}$/, "").replace(/ \(part\)$/, ""), v: val(b) })), (t) => (m === "Labor %" ? "Labor ran highest " : m === "Hours" ? "The most hours were worked " : "A labor hour sold the most ") + on(t.k), { pct: m === "Labor %" });
  return <Card title={"Labor by " + by} say={say} sub={m === "Labor %" ? "Labor dollars as a share of net sales" : m === "Hours" ? "Hours worked" : "Net sales for each labor hour"} right={<Seg o={["Labor %", "Hours", "Sales/hour"]} v={m} on={(v) => setM(v as Metric)} />} info={["Every " + by + " in " + p.label + ". Tap one to go into it.", ly ? ["Last year", "The same stores on the same days a year before, only where both are on file. A new store makes this year's hours bigger and not last year's."] : "", "Shown, not judged."]}>
    {ly ? <div className="mb-2"><Key items={[[BLUE, m === "Hours" ? "Hours worked" : m], ["var(--fu-ink)", "A year ago", "dots"]]} /></div> : null}
    <Columns height={phone() ? 200 : 240} name={m} markName="A year ago" fmt={f} sel={say ? peak(B.map(val)) : undefined} onSel={(i) => openBar(by, B[i][0])} opens={by === "day" ? "Show this day" : by === "week" ? "Show this week" : "Show this month"} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0], p), t: barName(by, b[0], p) + ": " + count(b[1], "store"), v: val(b) || 0, f: val(b) == null ? "Not on file" : x(val(b)!), mark: was(b), mf: was(b) == null ? undefined : x(was(b)!) }))} /></Card>;
}
type T1 = { r: Row; p: number | null; y: number | null };
const colsOf = (p: View): TC<T1>[] => [
  { k: "pct", l: "Labor", get: (x) => per(x.r[5], x.r[6]), fmt: (v) => p1(v), phone: true, bar: true }, { k: "p", l: "vs " + prevName(p), get: (x) => x.p, fmt: (v) => pts(v) }, { k: "y", l: "vs a year ago", s: "vs year", get: (x) => x.y, fmt: (v) => pts(v), phone: true },
  { k: "cost", l: "Labor dollars", get: (x) => x.r[4], fmt: (v) => money(v) }, { k: "h", l: "Hours", get: (x) => x.r[2], fmt: (v) => hrs(v), phone: true }, { k: "ot", l: "Overtime hours", get: (x) => (otIn(x.r[0]) ? x.r[3] : null), fmt: (v) => hrs(v) }, { k: "sph", l: "Sales per labor hour", get: (x) => (x.r[7] ? Number(x.r[6]) / x.r[7] : null), fmt: (v) => cents(v) }, { k: "net", l: "Sales", get: (x) => x.r[8], fmt: (v) => money(v) },
];
const pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1)) + " pts";
let OT: string[] = []; const otIn = (c: string) => OT.includes(state(c));
/** The number most of them share */
const mode = (v: number[]) => { const n = new Map<number, number>(); v.forEach((x) => n.set(x, (n.get(x) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0; };
const shift = (x: Pair | null) => (x ? ptsOf(per(x[7], x[9]), per(x[8], x[10])) : null);

function Week({ p }: { p: View }) {
  const q = useLabor(p), d = q.d; if (!d) return <Pending err={q.err} again={q.again} />; OT = d.ot_states;
  const R = d.stores, a = side(R, 9), y = side(R, 10), o = R.filter((r) => otIn(r[0])), only = new Set(R.map((r) => state(r[0]))).size > new Set(o.map((r) => state(r[0]))).size, pct = per(add(R, 5), add(R, 6)), most = mode(R.map((r) => r[1])), part = (r: Row) => (r[1] < most ? r[1] + " of " + count(p.have.length, "day") : "");
  const say = y && moved(per(y[7], y[9]), per(y[8], y[10]), (up) => "Labor took " + (up ? "more" : "less") + " of each sales dollar than a year ago", { pct: true });
  const rows = R.map((r) => ({ r, p: shift(r[9]), y: shift(r[10]) })), ranked = rows.map((x) => ({ x, v: per(x.r[5], x.r[6]) })).filter((q): q is { x: T1; v: number } => q.v != null).sort((m, n) => n.v - m.v), name = (c: string) => H.by[c]?.short || c;
  const table = <SortTable key={p.from + p.to} rows={rows} cols={colsOf(p)} id={(x) => x.r[0]} name={(x) => name(x.r[0])} sub={(x) => (H.by[x.r[0]] ? where(H.by[x.r[0]]) : "")} note={(x) => part(x.r)} nameL="Store" first="pct" show={phone() ? 15 : 10} word="stores" onPick={(x) => set({ peek: x.r[0] })} />;
  const about: Why[] = ["Tap a store to open it, a heading in the table to sort by it.", ["The line on each bar", "Labor of every store in view added up, over their sales added up. It is the same number as at the top of the page."], ["vs " + prevName(p) + ", vs a year ago", "Points of labor share, each store on its own matching days."], most < p.have.length ? ["Days", "Most stores have " + most + " of the " + count(p.have.length, "day") + " here. A store with fewer says so."] : "", only ? ["Overtime", "Crunchtime sends overtime hours for " + names(d.ot_states) + " stores only. Elsewhere a dash means none on file, not none worked."] : "", "Nothing is judged."], top = lead(ranked.map((q) => ({ k: name(q.x.r[0]), v: q.v })), (t) => t.k + " ran highest", { pct: true });
  return <>{!R.length ? <Empty p={p} d={d} /> : <>
    <Tags><PeriodTags p={p} missing={d.missing}>{a ? null : <NoBefore p={p} some={!!d.on_file.prev.store_days} />}<Since d={d} p={p} /><Tag icon="store">{count(R.length, "store")}</Tag></PeriodTags><Info t="how this is added up" className="-my-1" b={[heldWhy(p, SAME), "Labor % and sales per labor hour are sums over sums, on store days with both hours and $100 or more in sales. Nothing is averaged.", countRuns(d.missing) ? ["Not on file", countRuns(d.missing) + " of these days have sales and no clock-ins on file yet. They are left out, not counted as zero."] : "", "Nothing is judged."]} /></Tags>
    <Top title="Labor of net sales" say={say} v={p1(pct)} d={<Held p={p} pts hush={!a} prev={shift(a)} year={shift(y)} />} tiles={[["Labor dollars", money(add(R, 4)), <Held key="b" p={p} hush={!a} prev={a && pctOf(a[5], a[6])} year={y && pctOf(y[5], y[6])} />], ["Sales per labor hour", cents(add(R, 7) ? add(R, 6) / add(R, 7) : null), <Held key="d" p={p} hush={!a} prev={a && pctOf(a[9] / a[11], a[10] / a[12])} year={y && pctOf(y[9] / y[11], y[10] / y[12])} />], ["Hours worked", hrs(add(R, 2)), <Held key="c" p={p} hush={!a} more={o.length ? hrs(add(o, 3)) + " overtime" + (only ? ", " + names(d.ot_states) + " only" : "") : undefined} prev={a && pctOf(a[1], a[2])} year={y && pctOf(y[1], y[2])} />]]} />
    {d.bars.length > 1 ? <Bars d={d} p={p} /> : null}
    {phone() && ranked.length > 1 ? <Card title="Labor by store" say={top} sub={pct == null ? undefined : "Share of sales. Line on each bar: all stores, " + p1(pct)} info={about}>
      <Ranked word="stores" first={8} mark={pct ?? undefined} markL="All stores" rows={ranked.map(({ x, v }) => ({ k: x.r[0], name: name(x.r[0]), sub: [town(H.by[x.r[0]]), x.y == null ? "" : Math.abs(x.y) < 0.05 ? "Same as a year ago" : (x.y > 0 ? "Up " : "Down ") + Math.abs(x.y).toFixed(1) + " pts in a year", part(x.r)].filter(Boolean).join(". "), t: p1(v), v, run: () => set({ peek: x.r[0] }) }))} />
      <div className="-mx-4 -mb-4 mt-2 [&>div>button]:px-4"><Fold l="Every store in numbers" n={R.length}><div className="-mb-2">{table}</div></Fold></div></Card>
      : <Card className="overflow-hidden p-0 sm:p-0" title="Labor by store" say={top} sub={count(R.length, "store") + ", " + p.label} info={about}>{table}</Card>}
  </>}
    <LaborTime key={p.k === "day" ? "day" : p.k === "week" ? "week" : "month"} store={null} start={p.k === "day" ? "day" : p.k === "week" ? "week" : "month"} /></>;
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
  const store = (c: string) => H.by[c]?.short || c, by7 = by === "day" && B.length >= 14 ? [0, 1, 2, 3, 4, 5, 6].map((w) => { const L7 = B.filter((b) => new Date(b[0] + "T12:00:00Z").getUTCDay() === w); return { k: LONG[(w + 6) % 7], v: L7.reduce((t, b) => t + perBar(b[0]), 0) / L7.length }; }) : null;
  const when = by7 ? lead(by7, (t) => t.k + " run the most overtime") : lead(B.map((b) => ({ k: barName(by, b[0], p).replace(/, \d{4}$/, "").replace(/ \(part\)$/, ""), v: perBar(b[0]) })), (t) => (by === "week" ? "The w" + t.k.slice(1) : t.k) + " ran the most overtime"), most = few(R.map((r) => ({ k: store(r[0]), v: r[3] })), (n, of) => (n === 1 ? "1 of " + of + " stores ran" : n + " of " + of + " stores ran") + " half of it") || lead(L.map((r) => ({ k: store(r[0]), v: r[3] })), (t) => t.k + " ran the most overtime");
  const clock = (c: string) => (H.adjusted.has(c) ? "Clock left out" : ""), how: Why[] = [box === "day" && cols.length < 2 ? "Overtime hours for each store, " + p.label + ", most first. Tap a store to open it." : "Overtime hours for each store, " + p.label + ". A darker box is more hours; an empty box is none. Tap a store to open it.", ["Hours, not pay", "Crunchtime gives overtime in hours for each store and day. Overtime pay isn't split out from labor dollars, so it isn't shown."], box === "day" ? "" : "A " + box + " cut by the start or the end of the days picked counts only the days inside.", "Shown, not judged. No names are kept."];
  return <>
    <Tags><PeriodTags p={p} missing={d.missing}>{a ? null : <NoBefore p={p} some={!!d.on_file.prev.store_days} />}<Since d={d} p={p} />{off.length ? <Tag>{names(d.ot_states)} only</Tag> : null}</PeriodTags><Info t="overtime on file" className="-my-1" b={[why, heldWhy(p, SAME), ["A store a day", hrs(ot / Math.max(1, add(R, 1))) + " hours of overtime, across " + count(R.length, "store") + "."], "No names are kept."]} /></Tags>
    <Top title="Overtime hours" say={y && moved(y[3], y[4], (up) => "Overtime is " + (up ? "up" : "down") + " on a year ago")} v={hrs(ot)} d={<Held p={p} hush={!a} prev={a && pctOf(a[3], a[4])} year={y && pctOf(y[3], y[4])} />} tiles={[["Stores with overtime", L.length + " of " + R.length, "with any in " + (p.k === "day" ? "the day" : "these days")], ["Share of all hours", p1(share), <Held key="c" p={p} pts hush={!a} prev={a && ptsOf(per(a[3], a[1]), per(a[4], a[2]))} year={y && ptsOf(per(y[3], y[1]), per(y[4], y[2]))} />]]} />
    {B.length > 1 ? <Card title={"Overtime hours by " + by} say={when} sub={"Tap a bar to go into that " + by} info={["Every " + by + " in " + p.label + ".", by7 ? ["The days of the week", "Each weekday's hours added up and divided by how many of them are in these days."] : ""]}><Columns height={phone() ? 190 : 220} name="Overtime hours" fmt={(v) => num(v) + " h"} onSel={(i) => openBar(by, B[i][0])} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0], p), t: barName(by, b[0], p), v: perBar(b[0]), f: hrs(perBar(b[0])) + " h" }))} /></Card> : null}
    <Card title="Overtime by store" say={most} sub={cols.length < 2 ? "Hours, most first" : "Hours each " + box + ", most first"} info={how}>{!L.length ? <None t="No overtime hours on file for these days" /> : cols.length < 2 ? <Ranked word="stores" wide whole={{ n: "All overtime" }} rows={L.map((r) => ({ k: r[0], name: store(r[0]), sub: [H.by[r[0]] ? where(H.by[r[0]]) : "", clock(r[0])].filter(Boolean).join(". "), t: hrs(r[3]) + " h", v: r[3], run: () => set({ peek: r[0] }) }))} />
      : <WeekRows cols={cols.map((c) => (box === "day" ? wd(c) : box === "week" ? md(c < p.from ? p.from : c) : barL("month", c, p)))} fmt={hrs} rows={L.map((r) => ({ k: r[0], name: store(r[0]), sub: H.by[r[0]] ? where(H.by[r[0]]) + (clock(r[0]) ? ". " + clock(r[0]) : "") : undefined, t: hrs(r[3]) + " h", v: cols.map((c) => cell[r[0]]?.[c] || 0), run: () => set({ peek: r[0] }) }))} />}</Card>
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
  const none = held("prev", "checks") == null && held("prev", "sales") == null, never = none && held("year", "checks") == null && held("year", "sales") == null, one = d.each_day && cols.length === 1 ? by[cols[0]] : null, sum = Array.from({ length: 24 }, (_, h) => cols.reduce((t, k) => t + (by[k]?.checks[h] || 0), 0));
  const say = (one ? lead(sum.map((v, h) => ({ k: hour(h), v })), (t) => "Busiest at " + t.k) : null) || rush(sum);
  return <>
    <Tags><PeriodTags p={p} missing={d.missing}>{none ? <NoBefore p={p} some={!!d.held?.prev?.store_days} /> : null}{never ? <Tag icon="clock">A year ago isn't on file</Tag> : null}{d.each_day ? null : <Tag>An ordinary day, from {count(d.days, "day")} on file</Tag>}</PeriodTags><Info t="the hours" className="-my-1" b={[heldWhy(p, "The same stores on the same days, with checks by the hour on both."), ["Hours worked by hour", "They aren't on file: Crunchtime gives one labor total for each store and day. This shows when the checks and the sales come in, which is what a schedule is built from."], countRuns(d.missing) ? ["Not on file", "Checks by the hour aren't loaded for " + count(countRuns(d.missing), "day") + " of these. They are left out, not counted as zero."] : "", "Nothing is judged."]} /></Tags>
    <Card title={one ? "Checks by the hour" : "Busy hours"} say={say} tags={<Tag>Checks and sales, not hours worked</Tag>} info={["The stores in view, hour by hour, " + p.label + ".", one ? "" : d.each_day ? "Tap a day's column to go to that day." : ["An ordinary day", "All the Mondays on file in these days added up and divided by how many there are, and so on for each day of the week."], "Nothing is judged."]}>{one ? <OneDay x={one} /> : <HourHeat quiet={!d.each_day} days={cols} get={(k) => by[k] || null} name={d.each_day ? undefined : name} />}</Card>
    <Tiles n={4}>{([["Checks", num(T.checks), !never && <Held key="a" p={p} hush={none} prev={held("prev", "checks")} year={held("year", "checks")} />], ["Sales", money(T.sales), !never && <Held key="b" p={p} hush={none} prev={held("prev", "sales")} year={held("year", "sales")} />], ["Checks per labor hour", W.hours ? (Number(W.checks) / W.hours).toFixed(1) : "Not in", W.hours ? hrs(W.hours) + " hours worked" : "no clock-ins on file"], ["Sales per labor hour", W.hours ? cents(Number(W.sales) / W.hours) : "Not in", W.hours ? "on days with both on file" : undefined]] as [string, React.ReactNode, React.ReactNode?][]).map(([l, v, x]) => <Tile key={l} l={l} v={v} d={x} className="rounded-xl border border-border bg-card px-4 py-3" />)}</Tiles>
  </>;
}
/** "Half the checks come from 7 AM to 11 AM": the shortest run of hours with at least half of them. Nothing when it takes more than 8 hours, or when two runs as short hold as much */
export function rush(v: number[]): string | null {
  const all = v.reduce((t, x) => t + x, 0); if (!(all > 0)) return null;
  for (let n = 1; n <= 8; n++) { let at = -1, best = 0; for (let a = 0; a + n <= 24; a++) { const s = v.slice(a, a + n).reduce((t, x) => t + x, 0); if (s > best) { best = s; at = a; } } if (best >= all / 2) return "Half the checks come from " + hour(at) + " to " + hour((at + n) % 24); }
  return null;
}
/** One day: a column an hour, and the same hours as a list to look one up */
function OneDay({ x }: { x: NonNullable<DayHours> }) {
  const [m, setM] = React.useState("Checks"), V = m === "Checks" ? x.checks : x.amount, f = (v: number) => (m === "Checks" ? num(v) : money(v)), any = (h: number) => x.checks[h] > 0 || x.amount[h] > 0; let a = 0, z = 23; while (a < 23 && !any(a)) a++; while (z > a && !any(z)) z--;
  const hs = Array.from({ length: z - a + 1 }, (_, i) => a + i);
  return <><div className="mb-2"><Seg o={["Checks", "Sales"]} v={m} on={setM} /></div>
    <Columns height={phone() ? 210 : 250} latest={false} name={m} fmt={f} data={hs.map((h) => ({ l: hour(h, false), t: hour(h) + " to " + hour((h + 1) % 24), v: V[h], f: f(V[h]) }))} />
    <div className="mt-2"><Fold l="Every hour in numbers" n={hs.length}><table data-nosort className="w-full text-[15px]"><thead className="border-b border-border text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 text-left font-medium">Hour</th><th scope="col" className="px-2 py-2 text-right font-medium">Checks</th><th scope="col" className="py-2 text-right font-medium">Sales</th></tr></thead><tbody>{hs.map((h) => <tr key={h} className="border-b border-border text-foreground last:border-b-0"><td className="py-2">{hour(h)}</td><td className="px-2 py-2 text-right tabular-nums">{num(x.checks[h])}</td><td className="py-2 text-right tabular-nums">{money(x.amount[h])}</td></tr>)}</tbody></table></Fold></div></>;
}
/** The hours of the day, week or month picked at the top, under what overtime costs: a tap away, and read only once it is opened */
function OtHours({ p }: { p: View }) {
  const [open, setOpen] = React.useState(false);
  return <><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-left hover:bg-accent sm:px-5"><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-foreground">Overtime hours, {p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label}</span><span className="block text-[14px] text-muted-foreground">What is picked at the top, store by store</span></span><Icon name="chevron-down" size={18} className={"shrink-0 text-fu-faint transition-transform" + (open ? " rotate-180" : "")} /></button>{open ? <Overtime key={p.from + p.to} p={p} /> : null}</>;
}
export function Labor() {
  useS(); const p = usePeriod(), cur = S.sub === "overtime" || S.sub === "hours" ? S.sub : "week", key = p.from + p.to;
  return <Page title="Labor" info={MINE} tags={cur === "hours" ? undefined : <ClockTag />} sub={(S.scope.type === "all" ? "" : scopeLabel() + ". ") + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} tabs={<SubTabs page="labor" cur={cur} tabs={TABS} />}>{cur === "overtime" ? <><OvertimeCost /><OtHours p={p} /></> : cur === "hours" ? <BusyHours key={key} p={p} /> : <Week p={p} />}</Page>;
}

