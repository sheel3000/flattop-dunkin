// Stores > Years, on top: how much of a month's change came from the stores that were open a year before, and how much from newly opened ones.
// One read (dunkin_same_stores): its parts add up to the all-store change to the cent, and its same-store figure is dunkin_years' own.
// Gray and blue only: shown, not judged.
import * as React from "react";
import { BLUE, Trend } from "@/components/charts";
import { Big, Card, Fold, Insight, Key } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sk } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, chg, count, fmtD, set, useAsk, useS } from "@/dunkin/core";
import { None, Oops, Wait } from "@/dunkin/parts";
import { allPct, exact, fromNew, partsOf, samePct, wholeOf, type SMonth, type SameAns } from "@/dunkin/samestores";

const GRAY = "var(--fu-normal)", long = (m: string) => fmtD(m + "-15", { month: "long", year: "numeric" }), mon = (m: string) => fmtD(m + "-15", { month: "short" }), year = (m: string) => Number(m.slice(0, 4)) - 1 + m.slice(4);
const pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1)) + " pts", days = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" });

export function SameStores() {
  useS(); const state = S.scope.type === "state" ? S.scope.value : null, q = useAsk<SameAns>("dunkin_same_stores", { p_state: state }), [pick, setPick] = React.useState(""), L = wholeOf(q.d), title = "Same stores and new stores";
  if (!q.d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={330} />;
  if (!L.length) return <Card title={title}><None icon="clock" t="Not in yet" s="It needs a whole month on file in both years." /></Card>;
  const m = L.find((x) => x.month === pick) || L[L.length - 1], at = L.indexOf(m), P = partsOf(m), news = m.new.stores.filter((s) => Math.abs(s[2]) >= 0.005), name = (c: string) => H.by[c]?.short || c, half = news.filter((s) => s[1].slice(0, 7) === year(m.month));
  const row = (p: (typeof P)[number]) => p.k === "same" ? <Insight key={p.k} t={"Same " + count(m.same.stores, "store")} sub="Open 78 weeks or more" v={exact(p.usd)} vsub={pts(p.pts)} />
    : p.k === "settling" ? <Insight key={p.k} t={count(m.settling!.count, "store") + " still settling"} sub="Open 52 to 78 weeks" v={exact(p.usd)} vsub={pts(p.pts)} />
    : p.k === "new" ? (news.length ? <Insight key={p.k} t={count(m.new.count, "new store")} sub="Open less than a year" v={exact(p.usd)} vsub={pts(p.pts)}>
        <ul data-new-stores className="rounded-lg bg-fu-track px-3 py-1">{news.map(([c, a, v]) => <li key={c} className="border-t border-border first:border-t-0"><button type="button" disabled={!H.by[c]} onClick={() => set({ peek: c })} className="flex w-full items-baseline justify-between gap-3 py-2 text-left text-[14px]"><span className="min-w-0"><b className="block font-medium text-foreground">{name(c)}</b><span className="block text-[13px] text-muted-foreground">{a > m.month + "-31" ? "Opens " : "Opened "}{days(a)}{half.some((s) => s[0] === c) ? ", new until then" : ""}</span></span><span className="shrink-0 tabular-nums text-foreground">{exact(v)}</span></button></li>)}</ul></Insight>
      : <Insight key={p.k} t="New stores" sub="None that month" v={exact(0)} vsub={pts(0)} />)
    : p.k === "closed" ? <Insight key={p.k} t={count(m.closed.count, "closed store")} sub="Traded a year before" v={exact(p.usd)} vsub={pts(p.pts)} />
    : <Insight key={p.k} t="Other days" sub="Open in only one of the two years" v={exact(p.usd)} vsub={pts(p.pts)} />;
  const th = "py-2 pl-2 text-right font-medium", td = "whitespace-nowrap py-2.5 pl-2 text-right tabular-nums", table = L.slice().reverse(), anyClosed = L.some((x) => x.closed.ly_net), rest = (x: SMonth) => x.other.change - x.closed.ly_net + (x.settling?.change || 0);
  return <Card title={title} data-same-stores sub={long(m.month) + " against " + long(year(m.month))} info={[
      ["Same stores", "Stores open 78 weeks or more that sold $100 or more on a day and on the same date a year before. Christmas is held against Christmas."],
      ["Still settling", "From its 52nd to its 78th week a store has a year ago, but that was its opening weeks. Its change is on its own line, and it joins the same stores by itself after that. Stores already open when the numbers start, January 1, 2025, count."],
      ["New stores", "Everything a store sold before it had been open a year."],
      ["Other days", "Days a store sold on in only one of the two years, such as a holiday it was shut for, or a repair."],
      ["Points", "Each part's share of the all-store change, in percent of every store's sales a year before. The parts add up to the cent."],
      "Whole months only, from Crunchtime: a month still running would read as a drop. Shown, not judged."]}
    right={L.length > 1 ? <Select value={m.month} onValueChange={setPick}><SelectTrigger aria-label="Month"><SelectValue>{long(m.month)}</SelectValue></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{table.map((x) => <SelectItem key={x.month} value={x.month}>{long(x.month)}</SelectItem>)}</SelectContent></Select> : undefined}>
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <div className="min-w-0"><Big l={"Same " + count(m.same.stores, "store")} v={chg(samePct(m))} d={"Every store together: " + chg(allPct(m)) + fromNew(m)} />
        <div className="mt-3">{P.map(row)}<div data-all-stores className="flex items-baseline justify-between gap-3 border-t-2 border-border py-3 text-[15px] font-medium text-foreground"><span>All {m.stores} stores</span><span className="text-right"><b className="block font-medium tabular-nums">{exact(m.change)}</b><span className="block text-[13px] font-normal text-muted-foreground">{chg(allPct(m))}</span></span></div></div></div>
      {L.length > 2 ? <div className="min-w-0"><p className="mb-1 text-[14px] text-muted-foreground">Change on a year before, by month</p>
        <Trend height={innerWidth < 640 ? 230 : 300} zero fmt={(v) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(0) + "%"} exact={chg} opens="Show this month" onPick={(i) => { if (L[i]) setPick(L[i].month); }} marks={[{ i: at, t: "" }]} labels={L.map((x, i) => mon(x.month) + (!i || x.month.endsWith("-01") ? " " + x.month.slice(2, 4) : ""))} titles={L.map((x) => long(x.month))} series={[{ n: "Same stores", v: L.map(samePct) }, { n: "All stores", v: L.map(allPct), color: GRAY, dash: true, thin: true }]} />
        <div className="pt-2"><Key items={[[BLUE, "Same stores"], [GRAY, "All stores", "dash"]]} /></div></div> : null}</div>
    {L.length > 1 ? <div className="mt-3"><Fold l="Every month in dollars" n={L.length}><table className="w-full text-[15px] max-sm:text-[14px]"><thead className="border-b border-border text-[14px] text-muted-foreground max-sm:text-[13px]"><tr><th scope="col" className="py-2 text-left font-medium">Month</th><th scope="col" className={th}>Same</th><th scope="col" className={th}>New</th><th scope="col" className={th}>{anyClosed ? "Settling, closed, other" : "Settling, other"}</th><th scope="col" className={th}>All</th></tr></thead>
      <tbody>{table.map((x) => <tr key={x.month} className={cn("border-b border-border text-foreground last:border-b-0", x === m && "bg-fu-track-soft")}><td className="py-1"><button type="button" aria-pressed={x === m} onClick={() => setPick(x.month)} className="-my-1 min-h-11 text-left font-medium hover:underline">{fmtD(x.month + "-15", { month: "short", year: "numeric" })}</button></td>{[x.same.change, x.new.net, rest(x), x.change].map((v, i) => <td key={i} className={cn(td, i === 3 && "font-medium")}>{innerWidth < 640 ? sk(v) : exact(v)}{i === 0 || i === 3 ? <span className="block text-[13px] font-normal leading-tight text-muted-foreground">{chg(i ? allPct(x) : samePct(x))}</span> : null}</td>)}</tr>)}</tbody></table></Fold></div> : null}</Card>;
}
