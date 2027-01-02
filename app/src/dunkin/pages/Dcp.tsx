// National DCP: what was invoiced, what came back as credits, what is still open (read every morning), and the price list (read on request).
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Chip, Info, Insight, Page, SubTabs, Tag } from "@/components/kit";
import { k } from "@/lib/format";
import { BLUE } from "@/lib/palette";
import { H, S, chg, count, md, mdY, money, num, set, useAsk, usePeriod, useS, wd, street } from "@/dunkin/core";
import { Find, None, NotLoaded, Pending, Ranked, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { Facts, SOFT, Stack, TableCard, Tags } from "@/dunkin/parts2";
import { StoreBought } from "@/dunkin/pages/DcpSpend";
import { Fixed, Held, PeriodTags, barL, barL2, barName, byOf, heldWhy, openBar, pctOf, prevName, scopedOf } from "@/dunkin/between";

type Dcp = { from: string | null; to: string | null; stores: number | null; stores_all: number | null; read_at: string | null; last30?: { invoiced: number; credits: number; debits: number; invoices: number; credit_count: number }; open?: { count: number; amount: number; past_due: number | null; past_due_count: number | null }; types?: { type: string; kind: string; count: number; amount: number }[]; weeks?: { week: string; invoiced: number; credits: number }[]; by_store?: { code: string; name: string; city: string | null; state: string | null; invoiced: number; credits: number; credit_count: number; open: number | null; past_due: number | null }[]; open_list?: { store: string; city: string | null; invoice: string; type: string; kind: string; date: string | null; due: string | null; amount: number; late?: boolean }[] };
export type DcpStatus = { allowed?: boolean; switched_on?: boolean; late?: boolean; read_at?: string | null; newest?: string | null; last?: { day: string; how: string; started_at: string | null; finished_at: string | null; state: string; why: string | null; stores: number | null; stores_in: number | null; new: number | null; missed: string[] } | null };
type Catalog = { items: number | null; read_at: string | null; categories?: { category: string; items: number }[]; list?: { item: string; category: string | null; description: string | null; price: number | null }[] };
const TABS = [{ k: "", l: "Invoices" }, { k: "open", l: "Still open" }, { k: "bought", l: "What a store bought" }, { k: "prices", l: "Price list" }];
export const readAt = (t?: string | null) => (t ? new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const short = street;
/** What National DCP's own words for a line mean */
const MEAN: Record<string, string> = { "OS&D Credit": "over, short and damaged", "Debit Memo Request": "bills such as equipment repair", "Std Order Shipment": "regular truck orders", "Credit Memo Request": "credits asked for" };
type Two = Partial<Record<"prev" | "year", [number, number]>> | null;
type Inv = { first: string | null; last: string | null; stores: number; stores_all: number; read_at: string | null; total: { invoiced: number | null; credits: number | null; debits: number | null; invoices: number; credit_count: number; debit_count: number; stores: number }; held: Partial<Record<"prev" | "year", { stores: number; invoiced: number; invoiced0: number; credits: number; credits0: number }>> | null; types: { type: string; kind: string; count: number; amount: number }[]; bars: [string, number, number, number][]; by_store: { code: string; name: string; city: string | null; state: string | null; invoiced: number | null; credits: number | null; invoices: number; held: Two }[] };
type By = Inv["by_store"][number];
const SCOLS: TC<By>[] = [{ k: "inv", l: "Invoiced", get: (r) => r.invoiced, fmt: (v) => money(v), phone: true, bar: true, adds: true }, { k: "p", l: "vs before", get: (r) => pctOf(r.held?.prev?.[0], r.held?.prev?.[1]), fmt: (v) => chg(v) }, { k: "y", l: "vs a year ago", s: "vs year", get: (r) => pctOf(r.held?.year?.[0], r.held?.year?.[1]), fmt: (v) => chg(v), phone: true }, { k: "n", l: "Invoices", get: (r) => r.invoices, fmt: (v) => num(v) }, { k: "cr", l: "Credits", get: (r) => r.credits || null, fmt: (v) => money(v), phone: true }];
/** What National DCP invoiced in the day, week, month or range picked, by the date on the invoice, at the stores read */
function Invoices() {
  const p = usePeriod(), by = byOf(p), { d, err, again } = useAsk<Inv>("dunkin_dcp_between", p.have.length ? { ...scopedOf(p), p_by: by } : null); if (!d) return <Pending err={err} again={again} />;
  const T = d.total, a = d.held?.prev, y = d.held?.year, none = !T.invoices && !T.credit_count && !T.debit_count;
  return <>
    <Tags><PeriodTags p={p}><Tag icon="store">{num(d.stores)} of {num(d.stores_all)} stores read</Tag>{d.last && d.last < p.to ? <Tag icon="clock">Read through {md(d.last)}</Tag> : null}</PeriodTags><Info t="the invoices" className="-my-1" b={[num(d.stores) + " of " + num(d.stores_all) + " stores are read" + (d.read_at ? ", last on " + readAt(d.read_at) : "") + ". The totals cover only those.", heldWhy(p, "The same stores over the whole stretch: a store that started ordering later isn't in it. Invoices come on delivery days, so under four weeks one delivery moves it a lot."), d.first ? ["How far back", "Invoices are on file from " + mdY(d.first) + " to " + mdY(d.last || d.first) + "."] : "", "What is still unpaid is on its own tab, as of the last read."]} /></Tags>
    {none ? <Card><None icon="truck" t={"No National DCP invoice dated " + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} /></Card> : <>
      <Stats items={[["Invoiced", money(T.invoiced), <Held key="a" p={p} more={count(T.invoices, "invoice")} prev={a ? pctOf(a.invoiced, a.invoiced0) : null} year={y ? pctOf(y.invoiced, y.invoiced0) : null} />], ["Credits received", money(T.credits || 0), <span key="b" className="flex flex-col"><span>{count(T.credit_count, "credit")}</span>{a ? <span>{money(a.credits0)} in {p.k === "range" ? "the " : ""}{prevName(p)}</span> : null}{y ? <span>{money(y.credits0)} a year ago</span> : null}</span>], ["Debit memos", money(T.debits || 0), count(T.debit_count, "memo") + ", such as equipment repair"], ["Stores invoiced", num(T.stores), "of " + num(d.stores) + " read"]]} />
      {d.bars.length > 1 ? <Card title={"Invoiced by " + by} sub="Tap a bar to go into it" info={["Each bar is what National DCP invoiced, by the date on the invoice, at the stores read."]}><Columns height={innerWidth < 640 ? 200 : 240} name="Invoiced" fmt={k} onSel={(i) => openBar(by, d.bars[i][0])} data={d.bars.map(([b, v, c, n]) => ({ l: barL(by, b, p), l2: barL2(by, b), t: barName(by, b, p) + ": " + count(n, "invoice") + ", " + money(c) + " in credits", v: Math.max(0, v), f: money(v) }))} /></Card> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <Card title="By kind" info={["National DCP's own names for its documents. Tap one for how many."]}><Ranked word="kinds" rows={d.types.map((t) => ({ k: t.kind + t.type, name: t.type, sub: MEAN[t.type] || t.kind, more: [["Kind", t.kind], ["Documents", num(t.count)]] as [string, string][], t: money(t.amount), v: t.amount }))} /></Card>
        <TableCard title="By store" sub={p.label} info={["Invoiced in the days picked, with what came back as credits. A dash means none, or nothing to hold it against.", "Tap a heading to sort, a store to open it."]}><SortTable key={p.from + p.to} rows={d.by_store} cols={SCOLS} id={(r) => r.code} name={(r) => short(r.name)} sub={(r) => [r.city, r.state].filter(Boolean).join(", ")} nameL="Store" first="inv" show={10} word="stores" onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></TableCard>
      </div></>}
  </>;
}
/** One line when the morning read of the bills didn't work, so old numbers aren't taken for today's */
function DcpTrouble() {
  const s = useAsk<DcpStatus>("dunkin_dcp_status", {}).d, l = s?.last; if (!s || s.allowed === false || !(s.late || l?.state === "stopped")) return null;
  return <p className="mb-4 text-[14px] leading-snug text-fu-negative-text [overflow-wrap:anywhere]">{s.late ? "This morning's read hasn't started. These are the bills as last read." : "Today's bills aren't in. " + (l?.why || "The read stopped") + ". These are the bills as last read."}</p>;
}
function Open({ d }: { d: Dcp }) {
  const [all, setAll] = React.useState(false), today = (d.read_at || new Date().toISOString()).slice(0, 10), o = d.open, list = (d.open_list || []).slice().sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9"))), shown = all ? list : list.slice(0, 20), day = (x: string | null) => (x ? md(x) + (x.slice(0, 4) !== today.slice(0, 4) ? ", " + x.slice(0, 4) : "") : "no date");
  return <>
    <Card title="Still open" tags={<><Fixed t={"Latest" + (d.read_at ? ", read " + readAt(d.read_at) : "")} /><Tag icon="store">{num(d.stores)} of {num(d.stores_all)} stores read</Tag></>} info={["What National DCP has invoiced and not been paid for, at the stores read so far" + (d.read_at ? ". Read " + readAt(d.read_at) : "") + ".", "Past due counts bills whose due date had passed when they were last read. One that came due since then isn't counted until the next read, because it may have been paid.", "Past due is labeled, not judged."]}>
      <DcpTrouble />
      <p className="mb-4 flex flex-wrap items-baseline gap-x-2.5"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{money(o?.amount)}</b>{o ? <span className="text-[14px] text-muted-foreground">{count(o.count, "invoice")}</span> : null}</p>
      {o && o.past_due != null ? <Stack label="Still open" parts={[{ k: "Past its due date", v: o.past_due, t: money(o.past_due), s: o.past_due_count != null ? count(o.past_due_count, "invoice") : undefined, color: BLUE }, { k: "Not due yet", v: Math.max(0, o.amount - o.past_due), t: money(o.amount - o.past_due), s: o.past_due_count != null ? count(o.count - o.past_due_count, "invoice") : undefined, color: SOFT }]} /> : <p className="text-[14px] text-muted-foreground">Past its due date: not in</p>}</Card>
    <Card title="Open invoices" sub="Oldest due date first. Tap one for its details">{shown.length ? <div>{shown.map((x) => <Insight key={x.invoice + x.type} t={short(x.store)} sub={"Due " + day(x.due)} tag={(x.late ?? (x.due && x.due < today)) ? "Past due" : undefined} v={money(x.amount)}><Facts items={[["City", x.city || "Not on file"], ["Kind", x.type], ["Invoice", x.invoice], ["Dated", day(x.date)]]} /></Insight>)}</div> : <None t="Nothing open in the stores read so far" />}
      {list.length > 20 ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + list.length}</button> : null}</Card>
  </>;
}
type CRow = NonNullable<Catalog["list"]>[number];
const PCOLS: TC<CRow>[] = [{ k: "price", l: "List price", get: (r) => r.price, fmt: (v) => "$" + Number(v).toFixed(2), phone: true }];
function Prices() {
  const { d, err, again } = useAsk<Catalog>("dunkin_more", { p_what: "catalog" }), [q, setQ] = React.useState(""), [cat, setCat] = React.useState("");
  if (!d) return <Pending err={err} again={again} />;
  const t = q.trim().toLowerCase(), list = (d.list || []).filter((x) => (!cat || (x.category || "Other") === cat) && (!t || ((x.description || "") + " " + x.item + " " + (x.category || "")).toLowerCase().includes(t)));
  if (!(d.list || []).length) return <Card><None icon="clock" t="National DCP's price list hasn't been read yet" s="Reload this page in a few minutes." /></Card>;
  return <TableCard title="Price list" sub={count(d.items ?? (d.list || []).length, "item")} tags={<Fixed t={"Latest" + (d.read_at ? ", read " + readAt(d.read_at) : "")} />} info={["National DCP's own price list" + (d.read_at ? ", read " + readAt(d.read_at) : "") + ". A dash means no price is listed.", "Tap a heading to sort."]} tools={<><Find v={q} on={setQ} t="Find an item" />
    <div role="group" aria-label="Category" className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1">{[{ category: "", items: (d.list || []).length }].concat(d.categories || []).map((c) => <Chip key={c.category} on={cat === c.category} n={c.items} onClick={() => setCat(c.category)}>{c.category || "All"}</Chip>)}</div></>}>
    <SortTable key={cat + t} rows={list} cols={PCOLS} id={(x) => x.item} name={(x) => x.description || x.item} sub={(x) => [cat ? "" : x.category, "item " + x.item].filter(Boolean).join(", ")} nameL="Item" first="name" show={40} word="items" /></TableCard>;
}
export function Dcp() {
  useS(); const sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", { d, err, again } = useAsk<Dcp>("dunkin_more", sub === "open" ? { p_what: "dcp" } : null), head = "Everything the stores order except donuts";
  return <Page title="National DCP" sub={head} info={["Bills and credits are read from National DCP's site every morning. The price list is read on request.", sub !== "open" || S.scope.type === "all" ? "" : "All stores together: this isn't split by state."]} tags={sub !== "open" || S.scope.type === "all" ? null : <Tags><Tag icon="store">All stores together</Tag></Tags>} tabs={<SubTabs page="dcp" tabs={TABS} cur={sub} />}>{sub === "prices" ? <Prices /> : sub === "bought" ? <StoreBought /> : sub !== "open" ? <Invoices /> : !d ? <Pending err={err} again={again} /> : !d.stores ? <Card><None icon="clock" t="No stores have been read from National DCP yet" s="Reload this page in a few minutes." /></Card> : <Open d={d} />}</Page>;
}
