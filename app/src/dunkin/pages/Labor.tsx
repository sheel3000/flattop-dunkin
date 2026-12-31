// Labor: the week so far by day and by store, and overtime hours by store. Store totals only: no names or employee numbers are kept.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, SubTabs } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, agg, before, cents, count, hrs, ids, md, monday, money, num, p1, range, scopeLabel, scoped, set, useS, wd, where, type Agg } from "@/dunkin/core";
import { Move, None, Note, Ranked, Stats, StoreTable } from "@/dunkin/parts";

const TABS = [{ k: "week", l: "This week" }, { k: "overtime", l: "Overtime" }];
const scopeSub = () => (S.scope.type === "all" ? "" : scopeLabel() + ". ");
function Week() {
  const [m, setM] = React.useState("% of sales"), I = ids(), mon = monday(S.day), w = agg(I, mon, S.day), b = before(I, mon, S.day), dl = w.pct != null && b && b.pct != null ? w.pct - b.pct : null;
  const get = (a: Agg) => (m === "% of sales" ? a.pct : m === "Dollars" ? a.cost : a.hours), fmt = (v: number) => (m === "% of sales" ? v.toFixed(1) + "%" : m === "Dollars" ? k(v) : num(v)), ds = H.days.filter((d) => d > addD(S.day, -14) && d <= addD(S.day, 6)).slice(-14).filter((d) => get(agg(I, d)) != null);
  return <>
    <Stats items={[["Labor of net sales", p1(w.pct), dl == null ? "Week to date" : <Move className="h-auto whitespace-normal" v={dl} t={Math.abs(dl).toFixed(1) + " pts on the week before"} />], ["Labor dollars", money(w.cost), "since " + wd(mon) + ", " + md(mon)], ["Hours worked", hrs(w.hours), w.ot != null ? hrs(w.ot) + " of them overtime" : undefined], ["Sales per labor hour", cents(w.perHour), count(w.laborStores, "store") + " with clock-ins"]]} />
    <Note>Store totals only. No names or employee numbers are kept. Nothing here is judged yet: no labor targets are set.</Note>
    <Card title="Day by day" sub="Tap a bar to move to that day" right={<Seg o={["% of sales", "Dollars", "Hours"]} v={m} on={setM} />}>{ds.length ? <Columns height={innerWidth < 640 ? 200 : 240} name={m === "% of sales" ? "Labor of net sales" : m === "Dollars" ? "Labor dollars" : "Hours worked"} fmt={fmt} values={innerWidth >= 640} sel={ds.indexOf(S.day)} onSel={(i) => { if (ds[i]) set({ day: ds[i] }); }} data={ds.map((d) => ({ l: wd(d).slice(0, 2), l2: String(Number(d.slice(8))), t: wd(d) + ", " + md(d), v: get(agg(I, d))!, f: m === "Dollars" ? money(get(agg(I, d))) : fmt(get(agg(I, d))!) }))} /> : <None t="No clock-ins on file for these days" />}</Card>
    <StoreTable title="Labor by store" start="This week" kind="labor" />
  </>;
}
function Overtime() {
  const [wk, setWk] = React.useState("This week"), I = ids(), mon0 = monday(S.day), mon = wk === "This week" ? mon0 : addD(mon0, -7), end = wk === "This week" ? S.day : addD(mon0, -1), days = range(mon, 7).filter((d) => d <= end && H.labor[d]), w = agg(I, mon, end), b = before(I, mon, end);
  const L = scoped().map((s) => ({ s, by: days.map((d) => ({ d, v: H.labor[d]?.[s.code]?.[1] || 0 })) })).map((x) => ({ ...x, t: x.by.reduce((a, q) => a + q.v, 0) })).filter((x) => x.t > 0).sort((p, q) => q.t - p.t), ds = H.days.filter((d) => H.labor[d]).slice(-14);
  return <>
    <Seg o={["This week", "Last week"]} v={wk} on={setWk} />
    <Stats items={[["Overtime hours", hrs(w.ot), days.length ? md(days[0]) + " to " + md(days[days.length - 1]) : "No clock-ins on file"], ["Stores with overtime", w.ot == null ? "Not in" : L.length + " of " + w.laborStores], ["Share of all hours", w.ot != null && w.hours ? ((100 * w.ot) / w.hours).toFixed(1) + "%" : "Not in"], ["The week before", b && b.ot != null ? hrs(b.ot) : "Not in", b && b.ot != null ? "same days" : "not on file"]]} />
    <Note>Crunchtime gives overtime in hours for each store and day. Overtime pay isn't split out from labor dollars, so it isn't shown. No names are kept.</Note>
    <Card title="Overtime by store" sub={(days.length ? md(days[0]) + " to " + md(days[days.length - 1]) : "") + ". Most hours first. Shown, not judged"}><Ranked wide color="var(--fu-normal)" word="stores" empty="No overtime hours on file for these days." rows={L.map((x) => ({ k: x.s.code, name: x.s.short, sub: where(x.s) + ". " + x.by.filter((q) => q.v > 0).map((q) => wd(q.d) + " " + hrs(q.v)).join(", "), t: hrs(x.t) + " hrs", v: x.t, store: x.s.code }))} /></Card>
    <Card title="Overtime hours by day" sub="Every day on file">{ds.length ? <Columns height={innerWidth < 640 ? 190 : 220} name="Overtime hours" fmt={(v) => num(v)} values={innerWidth >= 640} sel={ds.indexOf(S.day)} onSel={(i) => { if (ds[i]) set({ day: ds[i] }); }} data={ds.map((d) => ({ l: wd(d).slice(0, 2), l2: String(Number(d.slice(8))), t: wd(d) + ", " + md(d), v: agg(I, d).ot || 0, f: hrs(agg(I, d).ot) + " hours" }))} /> : <None t="No clock-ins on file" />}</Card>
  </>;
}
export function Labor() {
  useS(); const cur = S.sub === "overtime" ? "overtime" : "week", mon = monday(S.day);
  return <Page title="Labor" sub={scopeSub() + (cur === "week" ? "Week of " + md(mon) + ", through " + wd(S.day, "long") + " " + md(S.day) : "Overtime hours by store") + ". Read from Crunchtime"} tabs={<SubTabs page="labor" cur={cur} tabs={TABS} />}>{!Object.keys(H.labor).length ? <Card><None t="No clock-ins are on file yet." /></Card> : cur === "overtime" ? <Overtime /> : <Week />}</Page>;
}
