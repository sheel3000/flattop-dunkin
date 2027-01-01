// Month by month: each month of the latest year next to the same month a year before, from Oracle's monthly totals by store
// (dunkin_orc_store_months: one row a store and month, 24 whole months). It is here to tell a real change from a seasonal one.
// The group lines count only stores with sales in EVERY month on file, worked out here from the rows, so a store that opened
// part way through cannot lift a month. Nothing is judged: gray and blue only.
import * as React from "react";
import { BLUE, Trend } from "@/components/charts";
import { Card, Key, Seg, Tile } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { k } from "@/lib/format";
import { H, S, cents, fmtD, go, ids, money, num, scopeLabel, useAsk, useS, where } from "@/dunkin/core";
import { None, SortTable, type TC } from "@/dunkin/parts";

export type SM = { source?: string | null; read_at?: string | null; store?: string | null; period_columns?: string[]; periods?: any[][]; columns?: string[]; rows?: any[][] };
type Cell = { net: number; checks: number };
const GRAY = "var(--fu-normal)", MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const long = (p: string) => fmtD(p + "-01", { month: "long" }), longY = (p: string) => fmtD(p + "-01", { month: "long", year: "numeric" });
const sg = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1)), sgp = (v: number) => sg(v) + "%";
const pct = (a: number, b: number) => (b > 0 ? (a / b - 1) * 100 : null);
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const daysIn = (p: string) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).getUTCDate();
/** The answer's rows by store and month */
export function read(d: SM | null) {
  const C = d?.columns || [], ix = (n: string) => C.indexOf(n), is = ix("store"), ip = ix("period"), inet = ix("net"), ic = ix("checks"), by = new Map<string, Map<string, Cell>>();
  if (is >= 0 && ip >= 0 && inet >= 0 && ic >= 0) for (const r of d?.rows || []) { const s = String(r[is]); let m = by.get(s); if (!m) by.set(s, (m = new Map())); m.set(String(r[ip]), { net: Number(r[inet]) || 0, checks: Number(r[ic]) || 0 }); }
  const PC = d?.period_columns || [], pi = (n: string) => PC.indexOf(n), periods = (d?.periods || []).map((r) => ({ p: String(r[pi("period")]), days: Number(r[pi("days")]) || daysIn(String(r[pi("period")])), stores: Number(r[pi("stores_with_sales")]) || 0, unchecked: Number(r[pi("unchecked_days")]) || 0 })).sort((a, b) => a.p.localeCompare(b.p));
  return { by, periods };
}
type View = "Sales" | "Checks" | "Average check";
const of = (c: Cell | undefined, v: View) => (!c ? null : v === "Sales" ? c.net : v === "Checks" ? c.checks : c.checks > 0 ? c.net / c.checks : null);

/** Stores > Years > Month by month */
export function MonthsView() {
  useS(); const q = useAsk<SM>("dunkin_orc_store_months", { p_code: null }), d = q.d, [v, setV] = React.useState<View>("Sales"), [pm, setPm] = React.useState(""), R = React.useMemo(() => read(d), [d]);
  if (!d) return <Card title="Month by month">{q.err ? <div className="flex flex-col items-center gap-1.5 py-8 text-center"><p className="text-[15px] font-medium text-foreground">Not in yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">Oracle's monthly totals by store couldn't be read just now. They fill in by themselves once that reading answers.</p></div> : <div role="status" aria-label="Loading" className="h-[360px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  // a month still in progress is never drawn as a drop: it is left out of the lines and named
  const nowM = new Date().toISOString().slice(0, 7), whole = R.periods.filter((x) => x.p < nowM), open = R.periods.filter((x) => x.p >= nowM), Y = whole.length ? Number(whole[whole.length - 1].p.slice(0, 4)) : 0, per = (y: number, m: number) => y + "-" + String(m).padStart(2, "0");
  const months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => whole.some((x) => x.p === per(Y, m)) && whole.some((x) => x.p === per(Y - 1, m)));
  if (!Y || !months.length) return <Card title="Month by month"><None t="Not in yet. Oracle's monthly totals need the same month in two years, and they are still loading." /></Card>;
  // the stores every group number stands on: sales in every whole month on file, and in view
  const on = new Set(ids()), all = S.scope.type === "all", every = [...R.by.keys()].filter((s) => whole.every((x) => (R.by.get(s)!.get(x.p)?.net || 0) > 0)), full = every.filter((s) => all || on.has(s)), n = full.length;
  const sum = (p: string, f: (c: Cell) => number) => full.reduce((t, s) => t + f(R.by.get(s)!.get(p)!), 0), G = months.map((m) => { const a = per(Y, m), b = per(Y - 1, m), n1 = sum(a, (c) => c.net), n0 = sum(b, (c) => c.net), c1 = sum(a, (c) => c.checks), c0 = sum(b, (c) => c.checks); return { m, a, b, n1, n0, c1, c0, sales: pct(n1, n0), checks: pct(c1, c0), avg: c1 > 0 && c0 > 0 ? pct(n1 / c1, n0 / c0) : null }; });
  const nm = (m: number) => long(per(Y, m)), below = G.filter((x) => x.sales != null && x.sales < -0.05).map((x) => nm(x.m)), above = G.filter((x) => x.sales != null && x.sales >= -0.05).length;
  // since which month checks have been below a year before, every month up to the latest
  let since = -1; for (let i = G.length - 1; i >= 0; i--) { if (G[i].checks != null && G[i].checks! < -0.05) since = i; else break; }
  const avgDown = G.filter((x) => x.avg != null && x.avg < -0.05).map((x) => nm(x.m)), said = !n ? "" : (below.length ? "Sales were below " + (Y - 1) + " in " + list(below) + (above ? ", and at or above it in the other " + above + (above === 1 ? " month" : " months") : "") + "." : "Sales were at or above " + (Y - 1) + " in every month.") + " " + (since < 0 ? "Checks were at or above a year before in " + nm(G[G.length - 1].m) + "." : since === 0 ? "Checks have been below a year before in every month of " + Y + "." : "Checks have been below a year before every month since " + nm(G[since].m) + ".") + " " + (avgDown.length ? "Average check was below a year before in " + list(avgDown) + "." : "Average check was above a year before in every month.");
  const T1 = G.reduce((t, x) => t + x.n1, 0), T0 = G.reduce((t, x) => t + x.n0, 0), C1 = G.reduce((t, x) => t + x.c1, 0), C0 = G.reduce((t, x) => t + x.c0, 0), who = num(n) + (all ? "" : " " + scopeLabel()) + (n === 1 ? " store" : " stores") + " open in every month of both years";
  const labels = months.map((m) => MN[m - 1]), last = whole[whole.length - 1], un = R.periods.filter((x) => x.p.slice(0, 4) === String(Y) && x.unchecked > 0 && x.unchecked < x.days && x.p >= per(Y, 10));
  // by store: each month against its own month a year before; blank where the store had no sales that month a year before
  type Row = { code: string; name: string; sub: string; m: (number | null)[]; year: number | null; both: number };
  const stores = [...R.by.keys()].filter((s) => all || on.has(s)), rows: Row[] = stores.map((s) => { const M = R.by.get(s)!, st = H.by[s]; let a1 = 0, a0 = 0, b1 = 0, b0 = 0, both = 0; const m = months.map((mo) => { const x = M.get(per(Y, mo)), y = M.get(per(Y - 1, mo)); if (!x || !y || !(y.net > 0) || !(x.net > 0)) return null; both++; a1 += x.net; a0 += y.net; b1 += x.checks; b0 += y.checks; const p = of(x, v), p0 = of(y, v); return p != null && p0 != null && p0 > 0 ? (p / p0 - 1) * 100 : null; }); const year = !both ? null : v === "Sales" ? pct(a1, a0) : v === "Checks" ? pct(b1, b0) : b1 > 0 && b0 > 0 ? pct(a1 / b1, a0 / b0) : null; return { code: s, name: st ? st.short : s, sub: [st ? where(st) : "", both && both < months.length ? "open in " + both + " of these months in both years" : !both ? "no sales in " + (Y - 1) : ""].filter(Boolean).join(". "), m, year, both }; });
  const phoneM = pm && months.includes(Number(pm)) ? Number(pm) : months[months.length - 1], pi = months.indexOf(phoneM);
  const cols: TC<Row>[] = [{ k: "year", l: Y + ", all months", s: String(Y), get: (r) => r.year, fmt: (x) => sgp(x), phone: true }, ...months.map((mo, i) => ({ k: "m" + mo, l: MN[mo - 1], get: (r: Row) => r.m[i], fmt: (x: number) => sg(x), phone: i === pi }))];
  const total: Row = { code: "", name: who.charAt(0).toUpperCase() + who.slice(1), sub: "", both: months.length, m: G.map((x) => (v === "Sales" ? x.sales : v === "Checks" ? x.checks : x.avg)), year: v === "Sales" ? pct(T1, T0) : v === "Checks" ? pct(C1, C0) : C1 > 0 && C0 > 0 ? pct(T1 / C1, T0 / C0) : null };
  return <>
    <Card title={"Month by month: " + Y + " against " + (Y - 1)} sub={<>Each month of {Y} against the same month of {Y - 1}, as a percent change. {who.charAt(0).toUpperCase() + who.slice(1)}, so a store that opened part way through can't lift a month. From Oracle's monthly totals{last ? ", through " + longY(last.p) : ""}.</>}>
      {!n ? <None t="No store in view has sales in every month of both years." /> : <>
        <p data-months-said className="mb-3 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">{said}</p>
        <div className="mb-3 grid grid-cols-3 gap-2"><Tile l={"Sales, " + Y} v={pct(T1, T0) == null ? "Not in" : sgp(pct(T1, T0)!)} d={"on " + (Y - 1)} /><Tile l="Checks" v={pct(C1, C0) == null ? "Not in" : sgp(pct(C1, C0)!)} d={"on " + (Y - 1)} /><Tile l="Average check" v={C1 > 0 && C0 > 0 ? sgp(pct(T1 / C1, T0 / C0)!) : "Not in"} d={C1 > 0 ? cents(T1 / C1) + " in " + Y : null} /></div>
        <Trend height={innerWidth < 640 ? 240 : 280} zero fmt={(x) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(0) + "%"} exact={(x) => sgp(x)} labels={labels} titles={G.map((x) => long(x.a) + " " + Y + " against " + long(x.b) + " " + (Y - 1) + ": sales " + money(x.n1) + " against " + money(x.n0))} series={[{ n: "Sales", v: G.map((x) => x.sales) }, { n: "Checks", v: G.map((x) => x.checks), color: GRAY }, { n: "Average check", v: G.map((x) => x.avg), dash: true, thin: true }]} />
        <div className="pt-2"><Key items={[[BLUE, "Sales"], [GRAY, "Checks"], [BLUE, "Average check", "dash"]]} /></div>
        <p className="pt-2 text-[14px] leading-snug text-muted-foreground">Above the zero line is up on the same month a year before, below it is down. Touch the chart for a month's numbers.{open.length ? " " + list(open.map((x) => longY(x.p))) + (open.length === 1 ? " is" : " are") + " still in progress and left out until whole." : ""}</p></>}</Card>
    {n ? <Card title="Sales per store per day" sub={"The same " + num(n) + " stores, by month. A month's sales over its stores and its days, so a 28-day month reads fairly next to a 31-day one"}>
      <Trend height={innerWidth < 640 ? 220 : 260} fmt={k} exact={money} labels={labels} titles={months.map((m) => nm(m) + ": a store's day")} series={[{ n: String(Y), v: G.map((x) => x.n1 / n / daysIn(x.a)) }, { n: String(Y - 1), v: G.map((x) => x.n0 / n / daysIn(x.b)), color: GRAY, dash: true, thin: true }]} />
      <div className="pt-2"><Key items={[[BLUE, String(Y)], [GRAY, String(Y - 1), "dash"]]} /></div></Card> : null}
    <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0 flex-1 basis-[280px]"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">By store: each month on its own month a year before</h2><p className="text-[14px] leading-snug text-muted-foreground">{v}, percent change on the same month of {Y - 1}. A dash means the store had no sales that month a year before, so there is nothing to hold it against. Tap a heading to sort, a store to open it</p></div><Seg className="max-sm:[&_button]:px-1 max-sm:[&_button]:text-[13px]" o={["Sales", "Checks", "Average check"]} v={v} on={(x) => setV(x as View)} /></div>
        <div className="flex items-center gap-2 sm:hidden"><span className="text-[14px] text-muted-foreground">Month shown</span><Select value={String(phoneM)} onValueChange={setPm}><SelectTrigger aria-label="Month shown"><SelectValue /></SelectTrigger><SelectContent className="max-h-[60vh]">{months.map((m) => <SelectItem key={m} value={String(m)}>{nm(m)}</SelectItem>)}</SelectContent></Select></div></div>
      {rows.length ? <SortTable key={v + phoneM} rows={rows} cols={cols} id={(r) => r.code} name={(r) => r.name} sub={(r) => r.sub} nameL="Store" first="year" up show={15} word="stores" total={n ? total : undefined} onPick={(r) => { if (H.by[r.code]) go("store", r.code); }} /> : <None t="No store in view is on file." />}</Card>
    <p data-months-foot className="px-1 text-[14px] leading-snug text-muted-foreground">Oracle's monthly totals. They match Crunchtime within 0.02% in the five months both hold. Months before November {Y - 1} are Oracle only so far. Oracle counts checks a little differently from Crunchtime, so read visits for direction.{un.map((x) => " " + longY(x.p) + " holds " + (x.unchecked === 1 ? "one day" : x.unchecked + " days") + " not yet compared with Crunchtime.").join("")}</p>
  </>;
}
/** A store's own months, for its page: sales a day by month in both years, and the year in three numbers */
export function StoreMonths({ id, q }: { id: string; q: { d: SM | null; err: string } }) {
  const d = q.d, R = React.useMemo(() => read(d), [d]), M = R.by.get(id), nowM = new Date().toISOString().slice(0, 7), whole = R.periods.filter((x) => x.p < nowM), Y = whole.length ? Number(whole[whole.length - 1].p.slice(0, 4)) : 0, per = (y: number, m: number) => y + "-" + String(m).padStart(2, "0");
  const title = "Month by month", months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => whole.some((x) => x.p === per(Y, m)));
  if (!d) return <Card title={title} sub="From Oracle's monthly totals">{q.err ? <None t="Not in yet. Oracle's monthly totals couldn't be read just now" /> : <div className="h-[200px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  if (!M || !Y || !months.length) return <Card title={title} sub="From Oracle's monthly totals"><None t="Not in yet. Oracle has no monthly totals for this store" /></Card>;
  const cur = months.map((m) => M.get(per(Y, m))), was = months.map((m) => M.get(per(Y - 1, m))), both = months.map((_, i) => !!cur[i] && !!was[i] && cur[i]!.net > 0 && was[i]!.net > 0), a1 = cur.reduce((t, x, i) => t + (both[i] ? x!.net : 0), 0), a0 = was.reduce((t, x, i) => t + (both[i] ? x!.net : 0), 0), c1 = cur.reduce((t, x, i) => t + (both[i] ? x!.checks : 0), 0), c0 = was.reduce((t, x, i) => t + (both[i] ? x!.checks : 0), 0), nb = both.filter(Boolean).length;
  const below = months.filter((_, i) => both[i] && cur[i]!.net < was[i]!.net).map((m) => long(per(Y, m))), perDay = (c: Cell | undefined, p: string) => (c && c.net > 0 ? c.net / daysIn(p) : null);
  return <Card title={title + ": " + Y + " against " + (Y - 1)} sub={"This store's sales a day by month, from Oracle's monthly totals" + (nb && nb < months.length ? ". It had sales in both years in " + nb + " of " + months.length + " months" : "")} right={<button type="button" onClick={() => go("stores", "years")} className="h-9 rounded-full px-3 text-[14px] font-medium text-foreground hover:bg-accent">All stores</button>}>
    {nb ? <><div className="mb-3 grid grid-cols-3 gap-2"><Tile l={"Sales, " + Y} v={pct(a1, a0) == null ? "Not in yet" : sgp(pct(a1, a0)!)} d={"on " + (Y - 1) + (nb < months.length ? ", " + nb + " months" : "")} /><Tile l="Checks" v={pct(c1, c0) == null ? "Not in yet" : sgp(pct(c1, c0)!)} d={"on " + (Y - 1)} /><Tile l="Average check" v={c1 > 0 && c0 > 0 ? sgp(pct(a1 / c1, a0 / c0)!) : "Not in yet"} d={c1 > 0 ? cents(a1 / c1) + " in " + Y : null} /></div>
      <p className="mb-2 text-[14px] leading-snug text-muted-foreground">{below.length ? "Sales were below the same month of " + (Y - 1) + " in " + list(below) + "." : "Sales were at or above the same month of " + (Y - 1) + " in every month both years have."}</p></> : <p className="mb-2 text-[14px] leading-snug text-muted-foreground">This store had no sales in {Y - 1}, so there is no year before to hold {Y} against.</p>}
    <Trend height={200} fmt={k} exact={money} labels={months.map((m) => MN[m - 1])} titles={months.map((m) => long(per(Y, m)) + ": sales a day")} series={[{ n: String(Y), v: months.map((m, i) => perDay(cur[i], per(Y, m))) }, { n: String(Y - 1), v: months.map((m, i) => perDay(was[i], per(Y - 1, m))), color: GRAY, dash: true, thin: true }]} />
    <div className="pt-2"><Key items={[[BLUE, String(Y)], [GRAY, String(Y - 1), "dash"]]} /></div>
    <p className="pt-2 text-[14px] leading-snug text-muted-foreground">Oracle's monthly totals, which count checks a little differently from Crunchtime. Shown, not judged.</p></Card>;
}
