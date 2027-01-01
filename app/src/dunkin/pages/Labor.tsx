// Labor: the week so far by day and by store, and overtime hours by store. Store totals only: no names or employee numbers are kept.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, SubTabs, Tag, type Why } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, useAsk, addD, agg, before, cents, count, hrs, ids, md, mdY, monday, money, num, p1, range, scopeLabel, scoped, set, useS, wd, where, type Agg } from "@/dunkin/core";
import { Move, None, Stats, StoreTable } from "@/dunkin/parts";
import { WeekRows } from "@/dunkin/parts2";
import { HourHeat, hoursOf } from "@/dunkin/heat";

const TABS = [{ k: "week", l: "This week" }, { k: "overtime", l: "Overtime" }, { k: "hours", l: "Busy hours" }];
const scopeSub = () => (S.scope.type === "all" ? "" : scopeLabel() + ". ");
const MINE: Why[] = ["Read from Crunchtime.", ["No names", "Store totals only. No names or employee numbers are kept."], ["Not judged", "No labor targets are set, so nothing here is red or green."]];
/** The last two weeks of one labor number, for the tiny line in a tile */
const run = (I: string[], get: (a: Agg) => number | null) => range(addD(S.day, -13), 14).filter((d) => H.labor[d]).map((d) => get(agg(I, d)));
function Week() {
  const [m, setM] = React.useState("% of sales"), I = ids(), mon = monday(S.day), w = agg(I, mon, S.day), b = before(I, mon, S.day), dl = w.pct != null && b && b.pct != null ? w.pct - b.pct : null;
  const get = (a: Agg) => (m === "% of sales" ? a.pct : m === "Dollars" ? a.cost : a.hours), fmt = (v: number) => (m === "% of sales" ? v.toFixed(1) + "%" : m === "Dollars" ? k(v) : num(v)), ds = H.days.filter((d) => d > addD(S.day, -14) && d <= addD(S.day, 6)).slice(-14).filter((d) => get(agg(I, d)) != null);
  return <>
    <Stats items={[["Labor of net sales", p1(w.pct), dl == null ? "Week to date" : <Move className="h-auto whitespace-normal" v={dl} t={Math.abs(dl).toFixed(1) + " pts on the week before"} />, run(I, (a) => a.pct)], ["Labor dollars", money(w.cost), "since " + wd(mon) + ", " + md(mon), run(I, (a) => a.cost)], ["Hours worked", hrs(w.hours), w.ot != null ? hrs(w.ot) + " overtime" : undefined, run(I, (a) => a.hours)], ["Sales per labor hour", cents(w.perHour), count(w.laborStores, "store"), run(I, (a) => a.perHour)]]} />
    <Card title="Day by day" sub="Tap a bar to pick that day" info={["Every day on file in the two weeks around the day picked. The darker bar is the day picked, " + wd(S.day) + " " + mdY(S.day) + ".", "The tiny lines in the boxes above are the 14 days up to the day picked, day by day.", ["Sales per labor hour", "Counts " + count(w.laborStores, "store") + " with clock-ins."]]} right={<Seg o={["% of sales", "Dollars", "Hours"]} v={m} on={setM} />}>{ds.length ? <Columns height={innerWidth < 640 ? 200 : 240} name={m === "% of sales" ? "Labor of net sales" : m === "Dollars" ? "Labor dollars" : "Hours worked"} fmt={fmt} values={innerWidth >= 640} sel={ds.indexOf(S.day)} onSel={(i) => { if (ds[i]) set({ day: ds[i] }); }} data={ds.map((d) => ({ l: wd(d).slice(0, 2), l2: String(Number(d.slice(8))), t: wd(d) + ", " + md(d), v: get(agg(I, d))!, f: m === "Dollars" ? money(get(agg(I, d))) : fmt(get(agg(I, d))!) }))} /> : <None t="No clock-ins on file for these days" />}</Card>
    <StoreTable title="Labor by store" start="This week" kind="labor" />
  </>;
}
function Overtime() {
  const [wk, setWk] = React.useState("This week"), I = ids(), mon0 = monday(S.day), mon = wk === "This week" ? mon0 : addD(mon0, -7), end = wk === "This week" ? S.day : addD(mon0, -1), days = range(mon, 7).filter((d) => d <= end && H.labor[d]), w = agg(I, mon, end), b = before(I, mon, end);
  const L = scoped().map((s) => ({ s, by: days.map((d) => ({ d, v: H.labor[d]?.[s.code]?.[1] || 0 })) })).map((x) => ({ ...x, t: x.by.reduce((a, q) => a + q.v, 0) })).filter((x) => x.t > 0).sort((p, q) => q.t - p.t), ds = H.days.filter((d) => H.labor[d] && d <= addD(S.day, 6)).slice(-14), span = days.length ? md(days[0]) + " to " + md(days[days.length - 1]) : "";
  return <>
    <Seg o={["This week", "Last week"]} v={wk} on={setWk} />
    <Stats items={[["Overtime hours", hrs(w.ot), span || "No clock-ins on file", run(I, (a) => a.ot)], ["Stores with overtime", w.ot == null ? "Not in" : L.length + " of " + w.laborStores], ["Share of all hours", w.ot != null && w.hours ? ((100 * w.ot) / w.hours).toFixed(1) + "%" : "Not in"], ["The week before", b && b.ot != null ? hrs(b.ot) : "Not in", b && b.ot != null ? "same days" : "not on file"]]} />
    <Card title="Overtime by store" sub="Hours each day, most first" info={["Overtime hours for each store on each day, " + (span || "no days on file") + ". A darker box is more hours; an empty box is none. Tap a store to open it.", ["Hours, not pay", "Crunchtime gives overtime in hours for each store and day. Overtime pay isn't split out from labor dollars, so it isn't shown."], "Shown, not judged. No names are kept."]}>{L.length ? <WeekRows cols={days.map((d) => wd(d))} fmt={hrs} rows={L.map((x) => ({ k: x.s.code, name: x.s.short, sub: where(x.s), t: hrs(x.t) + " hrs", v: x.by.map((q) => q.v), run: () => set({ peek: x.s.code }) }))} /> : <None t="No overtime hours on file for these days" />}</Card>
    <Card title="Overtime hours by day" sub="Tap a bar to pick that day" info={["Every day on file, the last 14. The darker bar is the day picked, " + wd(S.day) + " " + mdY(S.day) + "."]}>{ds.length ? <Columns height={innerWidth < 640 ? 190 : 220} name="Overtime hours" fmt={(v) => num(v)} values={innerWidth >= 640} sel={ds.indexOf(S.day)} onSel={(i) => { if (ds[i]) set({ day: ds[i] }); }} data={ds.map((d) => ({ l: wd(d).slice(0, 2), l2: String(Number(d.slice(8))), t: wd(d) + ", " + md(d), v: agg(I, d).ot || 0, f: hrs(agg(I, d).ot) + " hours" }))} /> : <None t="No clock-ins on file" />}</Card>
  </>;
}
type HR = { rows?: [string, string, number, number, number][] };
/** When the sales and checks come in, hour by hour, for the 7 days ending on the day picked: what a schedule is built from */
function BusyHours() {
  const days = range(addD(S.day, -6), 7), on = new Set(ids()), q = days.map((d) => useAsk<HR>("dunkin_hours", H.checks[d] ? { p_from: d } : null)), w = agg(ids(), days[0], S.day);
  return <>
    <Stats items={[["Hours worked, 7 days", hrs(w.hours)], ["Checks, 7 days", num(w.tx)], ["Checks per labor hour", w.tx != null && w.hours ? (w.tx / w.hours).toFixed(1) : "Not in"], ["Sales per labor hour", cents(w.perHour)]]} />
    <Card title="Busy hours" tags={<Tag>Checks and sales, not hours worked</Tag>} info={["The stores in view, hour by hour, " + md(days[0]) + " to " + mdY(S.day) + ".", ["Hours worked by hour", "They aren't on file: Crunchtime gives one labor total for each store and day. This shows when the checks and the sales come in, which is what a schedule is built from."], "Nothing is judged."]}><HourHeat days={days.filter((d) => H.sales[d])} get={(d) => { const i = days.indexOf(d); return !H.checks[d] ? null : q[i].d ? hoursOf(q[i].d!.rows, d, on) : q[i].err ? null : undefined; }} /></Card>
  </>;
}
export function Labor() {
  useS(); const cur = S.sub === "overtime" || S.sub === "hours" ? S.sub : "week", mon = monday(S.day);
  return <Page title="Labor" info={MINE} sub={scopeSub() + (cur === "week" ? "Week of " + md(mon) + ", through " + wd(S.day) + ", " + md(S.day) : cur === "hours" ? "7 days ending " + wd(S.day) + ", " + md(S.day) : "Overtime, week of " + md(mon) + " or the one before")} tabs={<SubTabs page="labor" cur={cur} tabs={TABS} />}>{!Object.keys(H.labor).length ? <Card><None t="No clock-ins are on file yet" /></Card> : cur === "overtime" ? <Overtime /> : cur === "hours" ? <BusyHours /> : <Week />}</Page>;
}
