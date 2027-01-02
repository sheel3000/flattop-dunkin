// National DCP, from the lines of its invoices: what one store was delivered in the day, week, month or range picked, split into food, paper and other, by category and by item,
// with what it paid next to today's list price. One store at a time (dunkin_dcp_store_between). Only the stores whose invoices have been read line by line are on file; the page says which.
// Dollars only: food cost as a share of sales is on Food cost and is not worked out here.
import * as React from "react";
import { BLUE } from "@/components/charts";
import { Tips } from "@/components/hover";
import { Big, Card, Info, Key, Pager, Tag } from "@/components/kit";
import { Share } from "@/components/look";
import { lead } from "@/components/takeaway";
import { k } from "@/lib/format";
import { Moves } from "@/dunkin/buyparts";
import { Button } from "@/components/ui/button";
import { soft } from "@/components/ui/chart-kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { H, chg, count, fmtD, md, mdY, set, wd, money, num, useAsk, usePeriod, useS, street } from "@/dunkin/core";
import { Find, None, NotLoaded, Pending, Ranked, SortTable, type TC } from "@/dunkin/parts";
import { Facts, TableCard, Tags } from "@/dunkin/parts2";
import { PeriodTags, barL, barL2, barName, byOf, datesOf, openBar, pctOf, type By } from "@/dunkin/between";
import type { View } from "@/dunkin/core";

type PStore = { code: string; name: string | null; from: string | null; to: string | null; deliveries: number };
type Sums = { deliveries: number; food: number; paper: number; other: number; delivered: number; direct: number; credits: number; returns: number; charges: number };
type Item = { item: string; name: string | null; category: string | null; qty: number; total: number; paid_each: number | null; list_price: number | null };
type Ans = { store: string | null; first: string | null; last: string | null; stores: PStore[] | null; total: Sums | null; prev: Sums | null; year: Sums | null; bars: [string, number, number, number, number][]; categories: { category: string; basket: string; lines: number; cases: number; total: number }[]; items: Item[] };

const PAPER = soft(BLUE, 0.55), OTHER = "var(--fu-allowed)", PAPER_IS = "cups and lids, boxes and trays, bags, paper and plastic, liners, register tape", OTHER_IS = "janitorial, chemicals, signs, uniforms, equipment, retail merchandise, office supplies, service fees";
const sname = (s: { code: string; name?: string | null }) => (H.by[s.code] ? H.by[s.code].short : street(s.name) || s.code), mY = (m: string) => fmtD(m.slice(0, 7) + "-01", { month: "long", year: "numeric" }), share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "");
/** "On file: 19 stores. 1201 S. Naper Blvd has July 2025 to December 2026. 18 stores have December 2026 only." */
export function onFile(stores: PStore[]): string {
  const G = new Map<string, PStore[]>(); for (const s of stores) { if (!s.from || !s.to) continue; const k = s.from.slice(0, 7) + "|" + s.to.slice(0, 7); G.set(k, (G.get(k) || []).concat([s])); }
  const parts = [...G.entries()].sort((a, b) => a[1].length - b[1].length).map(([k, L]) => { const [a, z] = k.split("|"), span = a === z ? mY(a) + " only" : mY(a) + " to " + mY(z); return (L.length <= 2 ? L.map(sname).join(" and ") + (L.length === 1 ? " has " : " have ") : L.length + " stores have ") + span + "."; });
  return "On file: " + (stores.length === 1 ? "1 store" : stores.length + " stores") + ". " + parts.join(" ");
}
/** Three stacked shades a bar: food, paper, other. A tap goes into the bar */
function Stacks({ bars, by, p }: { bars: Ans["bars"]; by: By; p: View }) {
  const top = Math.max(1, ...bars.map((b) => b[1] + b[2] + b[3])), every = Math.ceil(bars.length / (innerWidth < 640 ? 7 : 16));
  return <Tips mode="x" role="group" aria-label="Deliveries" get={(k) => { const b = bars.find((x) => x[0] === k); return b ? { t: barName(by, b[0], p), tv: money(b[1] + b[2] + b[3]), rows: [{ k: "Other", v: money(b[3]), c: OTHER }, { k: "Paper", v: money(b[2]), c: PAPER }, { k: "Food", v: money(b[1]), c: BLUE }], s: [b[4] === 1 ? "1 delivery" : b[4] + " deliveries"], open: "Show this " + by } : null; }} className="flex items-end gap-[3px] sm:gap-1.5">{bars.map((b, i) => { const all = b[1] + b[2] + b[3], h = (v: number) => Math.max(0, (v / top) * 100) + "%"; return <button key={b[0]} type="button" data-i={b[0]} aria-label={barName(by, b[0], p) + ": " + money(all) + " delivered, " + money(b[1]) + " food, " + money(b[2]) + " paper, " + money(b[3]) + " other"} onClick={() => openBar(by, b[0])} className="flex min-w-0 flex-1 flex-col items-stretch gap-1 rounded-md pt-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
    {bars.length <= (innerWidth < 640 ? 6 : 14) ? <span aria-hidden="true" className="block text-center text-[13px] font-medium leading-tight tabular-nums text-fu-body">{k(all)}</span> : null}<span data-b className="mx-auto flex h-[170px] w-full max-w-[64px] flex-col justify-end overflow-hidden rounded-[5px]"><i className="block" style={{ height: h(b[3]), background: OTHER }} /><i className="block" style={{ height: h(b[2]), background: PAPER }} /><i className="block" style={{ height: h(b[1]), background: BLUE }} /></span>
    <span className="block whitespace-nowrap text-center text-[12px] leading-tight text-muted-foreground">{i % every ? "\u00a0" : by === "day" ? (bars.length <= 8 ? md(b[0]) : barL2(by, b[0])) : barL(by, b[0], p)}</span></button>; })}</Tips>;
}
const each = (v: number) => "$" + v.toFixed(2), gap = (r: Item) => (r.paid_each != null && r.list_price != null ? Math.round((r.paid_each - r.list_price) * 100) / 100 : null);
const COLS: TC<Item>[] = [{ k: "qty", l: "Shipped", get: (r) => r.qty, fmt: (v) => num(v) }, { k: "total", l: "Total", get: (r) => r.total, fmt: (v) => money(v), phone: true, bar: true, adds: true }, { k: "paid", l: "Paid each", get: (r) => r.paid_each, fmt: each }, { k: "list", l: "List price today", get: (r) => r.list_price, fmt: each }, { k: "gap", l: "Paid against list", get: gap, fmt: (v) => <span className="text-muted-foreground">{Math.abs(v) < 0.005 ? "Same" : (v > 0 ? "+" : "−") + "$" + Math.abs(v).toFixed(2)}</span> }];
let PICK = "";
export function StoreBought() {
  useS(); const p = usePeriod(), by = byOf(p), [pick, setPick] = React.useState(PICK), [find, setFind] = React.useState(""), { d, err, again } = useAsk<Ans>("dunkin_dcp_store_between", p.have.length ? { p_store: pick || null, ...datesOf(p), p_by: by } : null);
  if (!d) return <Pending err={err} again={again} />;
  const stores = (d.stores || []).slice().sort((a, b) => b.deliveries - a.deliveries || sname(a).localeCompare(sname(b))), cur = stores.find((s) => s.code === d.store); if (!cur) return <NotLoaded title="What a store bought" what="No National DCP invoices have been read line by line." />;
  const T = d.total, t = find.trim().toLowerCase(), items = d.items.filter((x) => !t || ((x.name || "") + " " + x.item + " " + (x.category || "")).toLowerCase().includes(t)), withList = d.items.filter((x) => gap(x) != null).length, name = sname(cur), also = T ? ([T.direct ? ["Shipped by someone else", money(T.direct)] : null, T.charges ? ["Charges", money(T.charges)] : null, T.credits ? ["Credits", money(T.credits)] : null, T.returns ? ["Returns", money(T.returns)] : null].filter(Boolean) as [string, string][]) : [];
  const to = (c: string) => { PICK = c; setPick(c); }, at = stores.indexOf(cur), chooser = stores.length > 1 ? <><Select value={cur.code} onValueChange={to}><SelectTrigger aria-label="Store" className="min-w-0 max-w-full sm:max-w-[280px] [&>span]:block [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{stores.map((s) => <SelectItem key={s.code} value={s.code}>{sname(s)}</SelectItem>)}</SelectContent></Select><Pager at={at} of={stores.length} what="store" on={(n) => to(stores[(at + n + stores.length) % stores.length].code)} /></> : null;
  const held = (f: (x: Sums) => number) => ({ prev: d.prev && T ? pctOf(f(T), f(d.prev)) : null, year: d.year && T ? pctOf(f(T), f(d.year)) : null });
  return <>
    <Tags><PeriodTags p={p}><Tag icon="store">{stores.length === 1 ? "1 store on file" : stores.length + " stores on file, one at a time"}</Tag>{d.first && d.first > p.from ? <Tag icon="clock">This store is on file from {mdY(d.first)}</Tag> : null}</PeriodTags><Info t="which stores are on file" className="-my-1" b={[onFile(stores), "Only the stores whose National DCP invoices were read line by line are here. Food cost for every store comes from Crunchtime's bills, on Food cost."]} /></Tags>
    <Card title={name + ", delivered"} right={chooser} sub={p.label + ", by ship date"} info={["What National DCP delivered to " + name + ", from the lines of its invoices, by ship date. Dollars only: nothing here is held against sales.", ["Shipped by someone else", "Billed through National DCP and shipped by someone else."], "Paper is " + PAPER_IS + ".", "Other is " + OTHER_IS + ".", "Food is everything else.", "Delivered is food plus paper plus other on delivery invoices. Credits, returns and charges are listed beside it and are not in it.", p.days < 28 ? ["A short stretch", "A store gets one or two deliveries a week, so a few days can hold none."] : ""]}>
      {!T || !T.deliveries ? <><None icon="truck" t={"No delivery to " + name + " in these days"} s={d.first && d.last ? "On file from " + mdY(d.first) + " to " + mdY(d.last) + "." : undefined} />{d.last && d.last < p.from ? <Button variant="outline" className="mb-4 min-h-11 self-center" onClick={() => set({ day: d.last! })}>Open {wd(d.last)}, {md(d.last)}</Button> : null}</> : <>
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2"><div className="flex min-w-0 flex-col gap-3"><Big l="Delivered" v={money(T.delivered)} d={T.deliveries === 1 ? "1 delivery" : num(T.deliveries) + " deliveries"} />
          <Share label="Delivered, by kind" parts={[{ k: "Food", v: T.food, t: money(T.food), p: share(T.food, T.delivered) }, { k: "Paper", v: T.paper, t: money(T.paper), p: share(T.paper, T.delivered) }, { k: "Other", v: T.other, t: money(T.other), p: share(T.other, T.delivered), rest: true }]} /></div>
          <div className="min-w-0"><Moves p={p} t={(v) => chg(v).replace(/^[+−]/, "")} rows={([["Delivered", (x) => x.delivered], ["Food", (x) => x.food], ["Paper", (x) => x.paper], ["Other", (x) => x.other]] as [string, (x: Sums) => number][]).map(([l, f]) => ({ l, ...held(f) }))} /></div></div>
        {d.bars.length > 1 ? <div className="mt-5"><Stacks bars={d.bars} by={by} p={p} /><div className="pt-2"><Key items={[[BLUE, "Food"], [PAPER, "Paper"], [OTHER, "Other"]]} /></div></div> : null}
        {also.length ? <><h3 className="pb-2 pt-4 text-[14px] text-muted-foreground">Also on the invoices</h3><Facts items={also.concat([["All together", money(T.delivered + T.direct + T.charges - T.credits - T.returns)]])} /></> : null}</>}</Card>
    {d.categories.length && T ? <Card title="By category" say={lead(d.categories.map((c) => ({ k: c.category, v: c.total })), (t) => t.k + " cost the most")} sub={p.label}><Ranked turn wide first={5} whole={{ n: "All delivered", v: T.delivered }} word="categories" rows={d.categories.map((c) => ({ k: c.category, name: c.category, sub: c.basket ? c.basket.charAt(0).toUpperCase() + c.basket.slice(1) : undefined, more: [["Cases", num(c.cases)], ["Invoice lines", num(c.lines)], ["Share of delivered", share(c.total, T.delivered) || "Not in"]] as [string, string][], t: money(c.total), v: c.total }))} /></Card> : null}
    {d.items.length ? <TableCard title="Every item" sub={count(d.items.length, "item") + ", " + withList + " on today's price list"} info={[name + ", " + p.label + ".", ["Paid each", "The total divided by how many were shipped. When a price changed in these days, it is a blend."], ["List price", "National DCP's price list as last read, today's prices. The difference is gray, not judged: a price can differ because it changed since."], "Tap a heading to sort. A dash under list price means the item isn't on today's price list."]} tools={<Find v={find} on={setFind} t="Find an item" />}>
      <SortTable key={cur.code + t + p.from + p.to} rows={items} cols={COLS} id={(r) => r.item} name={(r) => r.name || "Item " + r.item} sub={(r) => [r.category, innerWidth < 640 && r.qty != null ? num(r.qty) + " shipped" : "", "item " + r.item].filter(Boolean).join(", ")} note={(r) => (innerWidth < 640 && r.paid_each != null ? "Paid " + each(r.paid_each) + " each, " + (r.list_price == null ? "not on the list" : "list " + each(r.list_price)) : "")} first="total" turn show={innerWidth < 640 ? 8 : 25} word="items" /></TableCard> : null}
  </>;
}
