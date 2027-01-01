// Stores > Years: sales by month next to the same month a year before, read from dunkin_years.
// History is still being loaded, so every number says how many days it stands on, and a change is only worked out
// on the dates that are on file in both years, store by store. Nothing is judged: gray and blue only.
import * as React from "react";
import { Card, Seg } from "@/components/kit";
import { cn } from "@/lib/utils";
import { H, S, chg, count, fmtD, md, money, num, scoped, set, useAsk, useS, where } from "@/dunkin/core";
import { NotLoaded, Note, Only, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";

/** One stretch compared with the same dates a year before. Only dates on file in both years count */
type Same = { stores?: number; /** a store counts once for each date it has in both years */ days?: number; net?: number | null; ly_net?: number | null; change?: number | null; change_pct?: number | null; checks?: number | null; ly_checks?: number | null };
type Month = { month: string; days: number; stores: number; net: number | null; ly: { month: string; days: number; stores: number; net: number | null } | null; same: Same | null };
type YStore = { code: string; name: string | null; city: string | null; state: string | null; month?: Same; quarter?: Same; year?: Same };
type Loaded = { first: string | null; last: string | null; days: number };
type Months = { loaded?: Loaded; months?: Month[] };
type ByStore = { loaded?: Loaded; stores?: YStore[]; periods?: Record<string, { from: string; to: string }> };

const first = (m: string) => m + "-01", long = (m: string) => fmtD(first(m), { month: "long", year: "numeric" }), inMonth = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
const full = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" });
const gray = (t: string) => <span className="text-fu-body">{t}</span>, plus = (v: number) => (Math.abs(v) < 0.5 ? "$0" : (v > 0 ? "+" : "−") + money(Math.abs(v)));
const pct = (a: number, b: number) => (b > 0 ? (100 * (a - b)) / b : null);
/** "14 of 31 days" */
const ofDays = (n: number, m: string) => n + " of " + inMonth(m) + " days";

const PERIODS: [string, "month" | "quarter" | "year"][] = [["This month", "month"], ["3 months", "quarter"], ["12 months", "year"]];
type Row = { code: string; name: string; sub: string; p: Same };
const SCOLS: TC<Row>[] = [{ k: "net", l: "Sales, same dates", s: "Sales", get: (r) => r.p.net ?? null, fmt: (v) => money(v), phone: true }, { k: "ly", l: "A year before", get: (r) => r.p.ly_net ?? null, fmt: (v) => money(v) }, { k: "chg", l: "Change", get: (r) => r.p.change ?? null, fmt: (v) => gray(plus(v)) }, { k: "pct", l: "Change in percent", s: "Change", get: (r) => r.p.change_pct ?? null, fmt: (v) => gray(chg(v)), phone: true }, { k: "days", l: "Days compared", get: (r) => r.p.days || null, fmt: (v) => num(v) }];

export function Years() {
  useS(); const qm = useAsk<Months>("dunkin_years", { p_what: "months", p_store: null }), qs = useAsk<ByStore>("dunkin_years", { p_what: "stores", p_store: null }), [per, setPer] = React.useState(PERIODS[0][0]);
  if (!qm.d && !qm.err) return <><Wait h={62} /><Wait h={320} /></>;
  const L = qm.d?.loaded, months = (qm.d?.months || []).filter((m) => m.days > 0 || (m.ly && m.ly.days > 0)).sort((a, b) => b.month.localeCompare(a.month)), blank = (qm.d?.months || []).length - months.length;
  if (!qm.d || !L || !L.days || !months.length) return <NotLoaded title="Years" what="This puts each month's sales next to the same month a year before. It needs past days from Crunchtime, which are still being loaded. It will show here by itself once they are in the database." />;
  const state = S.scope.type === "state", inView = new Set(scoped().map((s) => s.code));
  // by store, for the stretch picked. The totals are added up here from the stores in view, so a state adds up to its own stores
  const key = (PERIODS.find((p) => p[0] === per) || PERIODS[0])[1], P = qs.d?.periods?.[key], stores = (qs.d?.stores || []).filter((s) => !state || inView.has(s.code));
  const rowsOf = (k: "month" | "quarter" | "year"): Row[] => stores.map((s) => { const st = H.by[s.code], p = s[k] || {}; return { code: s.code, name: st ? st.short : (s.name || s.code).replace(/^\s*\d+\s*-\s*/, ""), sub: (st ? where(st) : [s.city, s.state].filter(Boolean).join(", ")) + (p.days ? "" : ". No dates on file in both years"), p }; });
  const add = (list: Row[]) => { const both = list.filter((r) => r.p.days && r.p.net != null && r.p.ly_net != null), net = both.reduce((a, r) => a + Number(r.p.net), 0), ly = both.reduce((a, r) => a + Number(r.p.ly_net), 0), wc = both.filter((r) => r.p.checks != null && r.p.ly_checks != null), tx = wc.reduce((a, r) => a + Number(r.p.checks), 0), lyTx = wc.reduce((a, r) => a + Number(r.p.ly_checks), 0); const dd = both.map((r) => Number(r.p.days)); return { n: both.length, net, ly, tx, lyTx, c: pct(net, ly), ct: pct(tx, lyTx), most: dd.length ? Math.max(...dd) : 0, least: dd.length ? Math.min(...dd) : 0 }; };
  // the four numbers on top are always the latest month so far, on the dates on file in both years; the table below follows the stretch picked
  const rows = rowsOf(key), T = add(rows), M = add(rowsOf("month")), PM = qs.d?.periods?.month, inStretch = PM ? Math.round((Date.parse(PM.to + "T12:00:00Z") - Date.parse(PM.from + "T12:00:00Z")) / 864e5) + 1 : 0;
  const dates = P ? md(P.from) + " to " + full(P.to) : "", total: Row | undefined = T.n ? { code: "", name: count(T.n, "store") + " compared", sub: "", p: { net: T.net, ly_net: T.ly, change: T.net - T.ly, change_pct: T.c } } : undefined;
  const th = "px-2 py-2 text-right font-medium", td = "px-2 py-2.5 text-right tabular-nums", small = "block text-[13px] leading-tight text-muted-foreground";
  return <>
    <div className="flex flex-wrap items-center gap-2"><Only t={"Only has " + count(L.days, "day")} /><span className="text-[14px] text-muted-foreground">{L.first && L.last ? "Between " + full(L.first) + " and " + full(L.last) + ", with gaps. " : ""}Past days are still being loaded from Crunchtime</span></div>
    {qs.d ? <Stats items={[["Sales, same dates", M.c == null ? "Not in yet" : chg(M.c), M.c == null ? undefined : money(M.net) + " against " + money(M.ly) + " a year before"], ["Checks, same dates", M.ct == null ? "Not in yet" : chg(M.ct), M.ct == null ? undefined : num(M.tx) + " against " + num(M.lyTx) + " a year before"], ["Stores compared", num(M.n), "of " + num(rows.length) + (state ? " in view" : " with sales on file")], ["Days compared", M.most ? num(M.most) : "Not in yet", PM && M.most ? "of the " + inStretch + " from " + md(PM.from) + " to " + md(PM.to) + (M.least < M.most ? ", fewer at some stores" : "") : undefined]]} /> : qs.err ? null : <Wait h={62} />}
    <Note>Each month says how many days it has on file, so a month with a few days isn't read as a whole one. A change is only worked out on dates that are on file in both years, store by store. Everything is gray on purpose: a change is shown, not judged.</Note>
    <Card title="Month by month" sub={(state ? "All stores: months aren't split by state. " : "") + "Sales on the days on file, next to the same month a year before"} className="overflow-hidden" body="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5">
      <table className="w-full text-[15px] max-[23.4rem]:text-[13px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-4 pr-2 text-left font-medium sm:pl-5">Month</th><th scope="col" className={th}>Sales</th><th scope="col" className={cn(th, "max-sm:hidden")}>A year before</th><th scope="col" className={cn(th, "max-md:hidden")}>Same dates, this year</th><th scope="col" className={cn(th, "max-md:hidden")}>Same dates, a year before</th><th scope="col" className={cn(th, "pr-4 sm:pr-5")}>Change<span className="md:hidden">, same dates</span></th></tr></thead>
        <tbody>{months.map((m) => { const s = m.same && m.same.ly_net != null && m.same.net != null ? m.same : null; return <tr key={m.month} className="border-b border-border align-top text-foreground last:border-b-0">
          <td className="py-2.5 pl-4 pr-2 sm:pl-5"><b className="block whitespace-nowrap font-medium">{long(m.month)}</b><span className={small}>{m.days ? ofDays(m.days, m.month) + " on file, " + count(m.stores, "store") : "No days on file yet"}</span><span className={cn(small, "sm:hidden")}>A year before: {m.ly && m.ly.days ? money(m.ly.net) + " on " + count(m.ly.days, "day") : "not in yet"}</span></td>
          <td className={cn(td, "whitespace-nowrap font-medium")}>{m.days ? money(m.net) : <span className="font-normal text-muted-foreground">Not in yet</span>}</td>
          <td className={cn(td, "max-sm:hidden")}>{m.ly && m.ly.days ? <><span className="block whitespace-nowrap">{money(m.ly.net)}</span><span className={cn(small, "whitespace-nowrap")}>{ofDays(m.ly.days, m.ly.month)}</span></> : <span className="text-muted-foreground">Not in yet</span>}</td>
          <td className={cn(td, "whitespace-nowrap max-md:hidden")}>{s ? money(s.net) : "-"}</td><td className={cn(td, "whitespace-nowrap max-md:hidden")}>{s ? money(s.ly_net) : "-"}</td>
          <td className={cn(td, "pr-4 sm:pr-5")}>{s && s.change_pct != null ? <><span className="block whitespace-nowrap font-medium text-fu-body">{chg(s.change_pct)}</span><span className={cn(small, "whitespace-nowrap")}>{plus(Number(s.change ?? Number(s.net) - Number(s.ly_net)))}</span>{s.stores ? <span className={cn(small, "whitespace-nowrap")}>{count(s.stores, "store")}</span> : null}</> : "-"}</td></tr>; })}</tbody></table>
      <p className="border-t border-border px-4 py-3 text-[14px] leading-snug text-muted-foreground sm:px-5">Sales are net sales, read from Crunchtime. Same dates means only the dates a store has on file in both years, so the two sides always cover the same days. A dash means one of the two years isn't on file for that month yet.{blank > 0 ? " " + count(blank, "month") + " of the last " + (blank + months.length) + " have no days on file in either year and are left out." : ""}</p></Card>
    {qs.d && rows.length ? <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">By store, same dates</h2><p className="text-[14px] text-muted-foreground">{dates ? dates + ", against the same dates a year before. " : ""}Only dates on file in both years count. Tap a heading to sort</p></div><Seg o={PERIODS.map((p) => p[0])} v={per} on={setPer} /></div></div>
      <SortTable key={key + (state ? S.scope.value : "")} rows={rows} cols={SCOLS} id={(r) => r.code} name={(r) => r.name} sub={(r) => r.sub} nameL="Store" first="net" show={15} word="stores" total={total} onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></Card>
      : qs.err ? <NotLoaded title="By store, same dates" what="Each store's sales against the same dates a year before couldn't be read just now. This page will try again by itself in a minute." /> : <Wait h={320} />}
  </>;
}
