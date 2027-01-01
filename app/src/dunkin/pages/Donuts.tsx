// Donuts: what the central kitchen invoiced each store, week by week. Read on request from Supplyit.
import * as React from "react";
import { Columns, Heat } from "@/components/charts";
import { Card, Page } from "@/components/kit";
import { k } from "@/lib/format";
import { H, count, fmtD, md, money, num, set, useAsk, useS, where } from "@/dunkin/core";
import { NotLoaded, Note, Only, Shade, SortTable, Stats, Wait, shade, tiny, type TC } from "@/dunkin/parts";
import { readAt } from "@/dunkin/pages/Dcp";

type St = { code: string; name: string | null; total: number; invoices?: { invoice_date: string; total: number }[] };
type D = { read_at: string | null; weeks?: { invoice_date: string; total: number; stores: number }[]; stores?: St[] };
const SUB = "Donuts: orders from the central kitchen, through Supplyit";
const short = (s: St) => (H.by[s.code] ? H.by[s.code].short : String(s.name || s.code).replace(/^\s*\d+\s*-\s*/, "")), day = (d: string) => String(d).slice(0, 10), wk = (d: string) => fmtD(day(d), { month: "short", day: "numeric" });
export function Donuts() {
  useS(); const q = useAsk<D>("dunkin_donuts", { p_what: "overview" }), [all, setAll] = React.useState(false), d = q.d;
  if (!d && !q.err) return <Page title="Donuts" sub={SUB}><Wait h={320} /></Page>;
  const weeks = (d?.weeks || []).slice().sort((a, b) => day(a.invoice_date).localeCompare(day(b.invoice_date))), stores = (d?.stores || []).slice().sort((a, b) => b.total - a.total);
  if (!d || !weeks.length || !stores.length) return <Page title="Donuts" sub={SUB}><NotLoaded title="Weekly donut invoices" what="This comes from Supplyit, where the stores order donuts from the central kitchen: each store's invoice total for each week. It will show here by itself once that reading is in the database." /></Page>;
  const W = weeks.map((w) => day(w.invoice_date)), of = (s: St, w: string) => { const x = (s.invoices || []).filter((i) => day(i.invoice_date) === w); return x.length ? x.reduce((t, i) => t + Number(i.total || 0), 0) : null; }, T = weeks.reduce((t, w) => t + Number(w.total || 0), 0), last = weeks[weeks.length - 1], vals = stores.flatMap((s) => W.map((w) => of(s, w))).filter((v): v is number => v != null), hi = Math.max(1, ...vals), lo = Math.min(hi, ...vals), show = all ? stores : stores.slice(0, 15), wide = innerWidth >= 640;
  const cols: TC<St>[] = [{ k: "total", l: "All " + W.length + " weeks", s: "Total", get: (s) => s.total, fmt: (v) => money(v), phone: true } as TC<St>].concat(W.map((w, i) => ({ k: w, l: "Week of " + wk(w), s: wk(w), get: (s: St) => of(s, w), fmt: (v: number) => money(v), phone: i === W.length - 1 })));
  return <Page title="Donuts" sub={SUB} right={<Only t="By invoice week, not by day" />}>
    <Stats items={[["Invoiced, " + count(W.length, "week"), money(T), wk(W[0]) + " to " + wk(W[W.length - 1])], ["Stores on Supplyit", num(stores.length), "of " + num(H.stores.length) + " stores"], ["Latest week", money(last.total), "invoiced " + wk(last.invoice_date) + ", " + count(last.stores, "store")], ["Average store a week", money(T / Math.max(1, weeks.reduce((t, w) => t + Number(w.stores || 0), 0)))]]} />
    <Note>Supplyit is where the stores order donuts from the central kitchen; National DCP is for everything else. These are Supplyit's weekly invoice totals{d.read_at ? ", read " + readAt(d.read_at) : ""}. Only the stores on Supplyit are here. Nothing is judged.</Note>
    <Card title="Invoiced by week" sub="All stores on Supplyit together. Tap a bar for its number"><Columns height={innerWidth < 640 ? 200 : 240} name="Invoiced" fmt={k} data={weeks.map((w) => ({ l: wk(w.invoice_date), t: "Invoiced " + wk(w.invoice_date), v: Math.max(0, Number(w.total) || 0), f: money(w.total) + " across " + count(w.stores, "store") }))} /></Card>
    <Card title="Store by week" sub={"Each store's invoice for each week, in dollars (K is thousands). Biggest stores first"} right={<Shade lo="Less" hi="More" />}>
      <Heat top h={wide ? 34 : 32} head={wide ? 190 : 118} rows={show.map((s) => ({ k: s.code, l: short(s) }))} cols={W.map((w) => wk(w))} onPick={(r) => { if (show[r] && H.by[show[r].code]) set({ peek: show[r].code }); }} cell={(r, c) => { const v = of(show[r], W[c]); return v == null ? { t: 0, plain: true, dim: true, s: "–", tip: "No invoice on file for the week of " + wk(W[c]) } : { t: shade(v, lo, hi), s: tiny(v), tip: short(show[r]) + ", invoiced " + wk(W[c]) + ": " + money(v) }; }} />
      {stores.length > 15 ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + stores.length + " stores"}</button> : null}
      <p className="pt-2 text-[14px] text-muted-foreground">A darker box is a bigger invoice. A dash means no invoice on file for that week. Shown, not judged.</p></Card>
    <Card className="overflow-hidden p-0 sm:p-0"><div className="p-4 sm:px-5"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">By store</h2><p className="text-[14px] text-muted-foreground">{count(stores.length, "store")}. Tap a heading to sort, tap a store to open it</p></div>
      <SortTable rows={stores} cols={cols} id={(s) => s.code} name={short} sub={(s) => (H.by[s.code] ? where(H.by[s.code]) : "#" + s.code)} nameL="Store" first="total" show={15} word="stores" onPick={(s) => { if (H.by[s.code]) set({ peek: s.code }); }} /></Card>
  </Page>;
}
void md;
