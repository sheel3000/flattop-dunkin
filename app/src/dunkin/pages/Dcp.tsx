// National DCP: what was invoiced, what came back as credits, what is still open, and the price list. Read on request from National DCP's site.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, Chip, Page, SubTabs } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, count, md, money, num, useAsk, useS, wd } from "@/dunkin/core";
import { Find, None, NotLoaded, Note, Pending, Ranked, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";

type Dcp = { from: string | null; to: string | null; stores: number | null; stores_all: number | null; read_at: string | null; last30?: { invoiced: number; credits: number; debits: number; invoices: number; credit_count: number }; open?: { count: number; amount: number; past_due: number | null; past_due_count: number | null }; types?: { type: string; kind: string; count: number; amount: number }[]; weeks?: { week: string; invoiced: number; credits: number }[]; by_store?: { code: string; name: string; city: string | null; state: string | null; invoiced: number; credits: number; credit_count: number; open: number | null; past_due: number | null }[]; open_list?: { store: string; city: string | null; invoice: string; type: string; kind: string; date: string | null; due: string | null; amount: number }[] };
type Catalog = { items: number | null; read_at: string | null; categories?: { category: string; items: number }[]; list?: { item: string; category: string | null; description: string | null; price: number | null }[] };
const TABS = [{ k: "", l: "Invoices" }, { k: "open", l: "Still open" }, { k: "bought", l: "What a store bought" }, { k: "prices", l: "Price list" }];
export const readAt = (t?: string | null) => (t ? new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const short = (n: string) => n.replace(/^\s*\d+\s*-\s*/, "");
/** What National DCP's own words for a line mean */
const MEAN: Record<string, string> = { "OS&D Credit": "over, short and damaged", "Debit Memo Request": "bills such as equipment repair", "Std Order Shipment": "regular truck orders", "Credit Memo Request": "credits asked for" };
function Invoices({ d }: { d: Dcp }) {
  const L = d.last30, o = d.open, weeks = (d.weeks || []).slice(-13), types = d.types || [];
  return <>
    <Stats items={[["Invoiced, last 30 days", money(L?.invoiced), L ? count(L.invoices, "invoice") : undefined], ["Credits received", money(L?.credits), L ? count(L.credit_count, "credit") : undefined], ["Debit memos", money(L?.debits), "bills such as equipment repair"], ["Still open", money(o?.amount), o ? count(o.count, "invoice") + (o.past_due_count ? ", " + money(o.past_due) + " past its due date" : "") : undefined]]} />
    <Note>{num(d.stores)} of {num(d.stores_all)} stores read so far{d.read_at ? ", read from National DCP " + readAt(d.read_at) : ""}. The totals cover only the stores read. Nothing is judged: past due is labeled, not marked.</Note>
    <Card title="Invoiced by week" sub="Week starting each Monday. Tap a bar for its number and that week's credits">{weeks.length ? <Columns height={innerWidth < 640 ? 200 : 240} name="Invoiced" values={false} fmt={k} data={weeks.map((w) => ({ l: md(w.week).replace(/ /, "\u00a0"), t: "Week of " + md(w.week), v: Math.max(0, w.invoiced), f: money(w.invoiced) + " invoiced, " + money(w.credits) + " in credits" }))} /> : <None t="No invoices read yet." />}</Card>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card title="By kind" sub="Last 30 days">{<Ranked word="kinds" empty="No invoices read yet." rows={types.map((t) => ({ k: t.kind + t.type, name: t.type, sub: [t.kind, count(t.count, "document"), MEAN[t.type] || ""].filter(Boolean).join(", "), t: money(t.amount), v: t.amount }))} />}</Card>
      <Card title="By store" sub="Invoiced in the last 30 days, stores read so far"><Ranked first={8} word="stores" empty="No stores read yet." rows={(d.by_store || []).map((r) => ({ k: r.code, name: short(r.name), sub: [[r.city, r.state].filter(Boolean).join(", "), r.credits ? money(r.credits) + " in credits" : "", r.open ? money(r.open) + " open" : "", r.past_due ? money(r.past_due) + " past its due date" : ""].filter(Boolean).join(", "), t: money(r.invoiced), v: r.invoiced, store: H.by[r.code] ? r.code : undefined }))} /></Card>
    </div>
  </>;
}
function Open({ d }: { d: Dcp }) {
  const [all, setAll] = React.useState(false), today = (d.read_at || new Date().toISOString()).slice(0, 10), o = d.open, list = (d.open_list || []).slice().sort((a, b) => String(a.due || "9").localeCompare(String(b.due || "9"))), shown = all ? list : list.slice(0, 20), day = (x: string | null) => (x ? md(x) + (x.slice(0, 4) !== today.slice(0, 4) ? ", " + x.slice(0, 4) : "") : "no date");
  return <>
    <Stats items={[["Still open", money(o?.amount), o ? count(o.count, "invoice") : undefined], ["Past its due date", o && o.past_due != null ? money(o.past_due) : "Not in", o && o.past_due_count != null ? count(o.past_due_count, "invoice") : undefined], ["Stores read", num(d.stores), "of " + num(d.stores_all)], ["Read", d.read_at ? readAt(d.read_at) : "Not in"]]} />
    <Card title="Open invoices" sub="Oldest due date first. Past due is labeled, not judged">{shown.length ? <div className="-mx-2">{shown.map((x) => <div key={x.invoice + x.type} className="flex items-start justify-between gap-3 border-b border-border px-2 py-2.5 text-[15px] last:border-b-0"><span className="min-w-0"><b className="block font-medium text-foreground [overflow-wrap:anywhere]">{short(x.store)}</b><span className="block text-[14px] leading-snug text-muted-foreground">{[x.city, x.type, "invoice " + x.invoice, "dated " + day(x.date)].filter(Boolean).join(", ")}</span><span className="mt-1 flex flex-wrap items-center gap-2 text-[14px] text-muted-foreground">Due {day(x.due)}{x.due && x.due < today ? <Badge>Past due</Badge> : null}</span></span><b className="shrink-0 font-medium tabular-nums text-foreground">{money(x.amount)}</b></div>)}</div> : <None t="Nothing open in the stores read so far." />}
      {list.length > 20 ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + list.length}</button> : null}</Card>
  </>;
}
function Prices() {
  const { d, err, again } = useAsk<Catalog>("dunkin_more", { p_what: "catalog" }), [q, setQ] = React.useState(""), [cat, setCat] = React.useState(""), [n, setN] = React.useState(60);
  if (!d) return <Pending err={err} again={again} />;
  const t = q.trim().toLowerCase(), list = (d.list || []).filter((x) => (!cat || (x.category || "Other") === cat) && (!t || ((x.description || "") + " " + x.item + " " + (x.category || "")).toLowerCase().includes(t)));
  if (!(d.list || []).length) return <Card><None t="National DCP's price list hasn't been read yet. It fills in when the next read finishes; reload this page in a few minutes." /></Card>;
  return <Card title="Price list" sub={count(d.items ?? (d.list || []).length, "item") + (d.read_at ? ", read from National DCP " + readAt(d.read_at) : "")}>
    <Input value={q} onChange={(e) => { setQ(e.target.value); setN(60); }} placeholder="Find an item" aria-label="Find an item" className="max-w-[420px]" />
    <div role="group" aria-label="Category" className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-3">{[{ category: "", items: (d.list || []).length }].concat(d.categories || []).map((c) => <Chip key={c.category} on={cat === c.category} n={c.items} onClick={() => { setCat(c.category); setN(60); }}>{c.category || "All"}</Chip>)}</div>
    {list.length ? <div className="-mx-2">{list.slice(0, n).map((x) => <div key={x.item} className="flex items-start justify-between gap-3 border-b border-border px-2 py-2.5 text-[15px] last:border-b-0"><span className="min-w-0"><b className="block font-medium text-foreground [overflow-wrap:anywhere]">{x.description || x.item}</b><span className="block text-[14px] text-muted-foreground">{[x.category, "item " + x.item].filter(Boolean).join(", ")}</span></span><b className="shrink-0 font-medium tabular-nums text-foreground">{x.price == null ? "No price listed" : "$" + Number(x.price).toFixed(2)}</b></div>)}</div> : <None t="Nothing matches that" />}
    {list.length > n ? <button type="button" onClick={() => setN(n + 200)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">Show more of {list.length}</button> : null}</Card>;
}
type Hist = { store: string; item: string; name: string | null; category: string | null; qty: number | null; total: number | null; paid_each: number | null; list_price: number | null };
type Bought = { stores?: { code: string; name: string | null; from: string | null; to: string | null; items: number; total: number }[]; categories?: { name: string | null; items: number; qty: number; total: number }[]; items?: Hist[] };
const each = (v: number) => "$" + v.toFixed(2), gap = (r: Hist) => (r.paid_each != null && r.list_price != null ? Math.round((r.paid_each - r.list_price) * 100) / 100 : null);
const BCOLS: TC<Hist>[] = [{ k: "qty", l: "Shipped", get: (r) => r.qty, fmt: (v) => num(v) }, { k: "total", l: "Total", get: (r) => r.total, fmt: (v) => money(v) }, { k: "paid", l: "Paid each", get: (r) => r.paid_each, fmt: each, phone: true }, { k: "list", l: "List price", s: "List", get: (r) => r.list_price, fmt: each, phone: true }, { k: "gap", l: "Paid against list", get: gap, fmt: (v) => <span className="text-muted-foreground">{Math.abs(v) < 0.005 ? "Same" : (v > 0 ? "+" : "−") + "$" + Math.abs(v).toFixed(2)}</span> }];
/** What one store was shipped, by item, with what it paid for each next to today's list price. One store has been read so far */
function BoughtTab() {
  const q = useAsk<Bought>("dunkin_orc", { p_what: "dcp_items" }), [find, setFind] = React.useState(""), [pick, setPick] = React.useState(""), d = q.d;
  if (!d && !q.err) return <Wait h={320} />;
  const stores = d?.stores || [];
  if (!d || !stores.length || !(d.items || []).length) return <NotLoaded title="What a store bought" what="This comes from National DCP's item history: every item a store was shipped, how many and what it paid, next to the price list. It will show here by itself once that reading is in the database." />;
  const st = stores.find((x) => x.code === pick) || stores[0], one = stores.length === 1, mine = (d.items || []).filter((x) => x.store === st.code), t = find.trim().toLowerCase(), items = mine.filter((x) => !t || ((x.name || "") + " " + x.item + " " + (x.category || "")).toLowerCase().includes(t)), name = H.by[st.code] ? H.by[st.code].short : short(st.name || st.code), span = st.from && st.to ? md(st.from) + " to " + md(st.to) : "";
  const cats = one ? (d.categories || []).map((c) => ({ name: c.name || "Other", items: c.items, total: c.total })) : Object.values(mine.reduce((o, x) => { const n = x.category || "Other"; (o[n] ||= { name: n, items: 0, total: 0 }); o[n].items++; o[n].total += Number(x.total || 0); return o; }, {} as Record<string, { name: string; items: number; total: number }>)), T = mine.reduce((s, x) => s + Number(x.total || 0), 0), withList = mine.filter((x) => gap(x) != null);
  return <>
    <Stats items={[["Store", name, H.by[st.code] ? [H.by[st.code].city, H.by[st.code].state].filter(Boolean).join(", ") : undefined], ["Dates", span || "Not in"], ["Items bought", num(mine.length)], ["Total", money(T)]]} />
    <Note>{one ? "One store has been read so far: " + name + (span ? ", " + span : "") + "." : stores.length + " stores have been read so far."} The other stores fill in as they are read. Paid each is the total divided by how many were shipped; list price is National DCP's price list today. The difference is shown in gray, not judged: a price can differ because it changed during these dates.</Note>
    {one ? null : <div role="group" aria-label="Store" className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1">{stores.map((x) => <button key={x.code} type="button" aria-pressed={x.code === st.code} onClick={() => setPick(x.code)} className={"flex h-9 items-center whitespace-nowrap rounded-full border px-3 text-[14px] font-medium " + (x.code === st.code ? "border-foreground bg-foreground text-card" : "border-input bg-card text-fu-body hover:bg-accent")}>{H.by[x.code] ? H.by[x.code].short : short(x.name || x.code)}</button>)}</div>}
    <Card title="By category" sub={name + (span ? ", " + span : "")}><Ranked wide first={10} word="categories" rows={cats.sort((a, b) => b.total - a.total).map((c) => ({ k: c.name, name: c.name, sub: count(c.items, "item") + (T ? ", " + ((100 * c.total) / T).toFixed(1) + "% of the total" : ""), t: money(c.total), v: c.total }))} /></Card>
    <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">Every item</h2><p className="text-[14px] text-muted-foreground">{name}{span ? ", " + span : ""}. {withList.length} of {mine.length} items are on today's price list. Tap a heading to sort</p></div><Find v={find} on={setFind} t="Find an item" /></div>
      <SortTable key={st.code + t} rows={items} cols={BCOLS} id={(r) => r.store + r.item} name={(r) => r.name || "Item " + r.item} sub={(r) => [r.category, "item " + r.item, r.total != null ? money(r.total) + " in all" : "", r.qty != null ? num(r.qty) + " shipped" : ""].filter(Boolean).join(", ")} first="total" word="items" /></Card>
  </>;
}
export function Dcp() {
  useS(); const sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", { d, err, again } = useAsk<Dcp>("dunkin_more", { p_what: "dcp" }), head = "National DCP: everything except donuts. Invoices, credits and prices" + (S.scope.type === "all" ? "" : ". All stores together: this isn't split by state");
  return <Page title="National DCP" sub={head} tabs={<SubTabs page="dcp" tabs={TABS} cur={sub} />}>{sub === "prices" ? <Prices /> : sub === "bought" ? <BoughtTab /> : !d ? <Pending err={err} again={again} /> : !d.stores ? <Card><None t="No stores have been read from National DCP yet. Reload this page in a few minutes." /></Card> : sub === "open" ? <Open d={d} /> : <Invoices d={d} />}</Page>;
}
void wd;
