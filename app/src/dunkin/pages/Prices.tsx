// Prices: what the vendors' prices did, read from the lines of every store's bills (dunkin_prices). Each store is held against its own earlier price,
// because a vendor can bill stores on different price lists. Nothing here is judged: a rise and a fall are both plain numbers, and every estimate says it is one.
// The parts are asked for one after another, and only on this page: each takes a couple of seconds in the database.
import * as React from "react";
import { Trend } from "@/components/charts";
import { Card, Drawer, Page, Seg, Stat } from "@/components/kit";
import { H, S, STATE, fmtD, md, money, num, useAsk, useS, wd } from "@/dunkin/core";
import { Find, None, Note, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { priceOf } from "@/dunkin/worth";

type Win = { from: string; to: string; earlier_from: string; earlier_to: string; recent_from: string; recent_to: string };
type BRow = { vendor: string; day: string; stores: number; lines: number; index_pct: number };   // a day with no index is left out when the rows are read
type Step = { vendor: string; item: string; product: string | null; pack: string | null; step_day: string | null; step_from: string | null; step_to: string | null; was: number; now: number; pct: number; stores: number; stores_buying: number; month_cost: number; month_cost_if_all: number };
type Steps = { rises?: Step[]; falls?: Step[]; totals?: { rises: number; falls: number; rises_month_cost: number; falls_month_cost: number } };
type List = { price: number; stores: number; states: string | null; qty: number };
type Listed = { vendor: string; item: string; product: string | null; pack: string | null; lists?: List[]; gap_pct: number; stores: number; month_gap: number };
type IDay = { day: string; stores: number; price: number; low: number; high: number; qty: number };
type Ans = { window?: Win; basket?: BRow[]; steps?: Steps; lists?: { products?: Listed[]; totals?: { products: number; month_gap: number } }; days?: IDay[]; product?: string | null; pack?: string | null; first_day?: string | null; last_day?: string | null };

/** The vendors by the names people use for them */
const VENDOR: Record<string, string> = { NDCP: "The distributor (National DCP)", SUP: "The donut kitchen", DEAN1: "Dean Foods" };
const vname = (v: string) => VENDOR[v] || v, VSHORT: Record<string, string> = { NDCP: "Distributor", SUP: "Donut kitchen" }, vshort = (v: string) => VSHORT[v] || VENDOR[v] || v;
/** What one pack is, as the vendor bills it */
const pack = (p?: string | null) => (!p ? "" : /^ea$/i.test(p) ? "each" : p.replace(/^Case \((\d+)\)$/i, "case of $1"));
/** A price for one pack, written as Home writes it: a fraction of a cent shows for a piece, dollars and cents for a case */
const price = priceOf;
const dY = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" });
const pct1 = (v: number) => (Math.abs(v) < 0.05 ? "0.0%" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%");
const more = (v: number) => (v >= 0 ? money(v) + " more" : money(Math.abs(v)) + " less");
const ask = (what: string, vendor: string | null = null, item: string | null = null) => ({ p_what: what, p_vendor: vendor, p_store: null, p_item: item });
const states = (s?: string | null) => { const L = String(s || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => STATE[x] || x); return !L.length ? "" : L.length === 1 ? L[0] : L.slice(0, -1).join(", ") + " and " + L[L.length - 1]; };

/** One vendor's line: what each delivery day's packs cost against the same packs at each store's own earlier price. The bars under it are how many stores had a delivery that day, so a thin day reads as thin */
function Basket({ v, rows, win, est }: { v: string; rows: BRow[]; win: Win; /** what the listed steps of this vendor come to a month, and whether the list holds all of them */ est?: { up: number; nUp: number; down: number; nDown: number; whole: boolean } | null }) {
  const top = Math.max(1, ...rows.map((r) => r.stores)), full = rows.map((r, i) => ({ r, i })).filter((x) => x.r.stores >= Math.max(2, top * 0.25)), last = full[full.length - 1] || { r: rows[rows.length - 1], i: rows.length - 1 };
  // the jump: the biggest move between two delivery days with a fair number of stores
  let jump: { a: BRow; z: BRow; i: number } | null = null; for (let k = 1; k < full.length; k++) { const d = Math.abs(full[k].r.index_pct - full[k - 1].r.index_pct); if (d >= 0.2 && (!jump || d > Math.abs(jump.z.index_pct - jump.a.index_pct))) jump = { a: full[k - 1].r, z: full[k].r, i: full[k].i }; }
  const now = last.r.index_pct, flat = rows.every((r) => Math.abs(r.index_pct) < 0.05), what = v === "SUP" ? "pieces" : "cases", early = md(win.earlier_from) + " to " + md(win.earlier_to);
  if (flat) return <Card title={vname(v)} sub={"The same " + what + " cost the same as at each store's own price of " + early + ": no change on " + rows.length + " delivery " + (rows.length === 1 ? "day" : "days") + ", " + md(rows[0].day) + " to " + dY(rows[rows.length - 1].day) + ", at " + (top === 1 ? "1 store" : "up to " + top + " stores") + "."}>{null}</Card>;
  return <Card title={vname(v)} sub={<>The same {what} against each store's own earlier price. On {wd(last.r.day)}, {md(last.r.day)} the {what} delivered cost <b className="font-medium text-foreground">{Math.abs(now) < 0.05 ? "the same as" : Math.abs(now).toFixed(1) + "% " + (now > 0 ? "more than" : "less than")}</b> the same {what} at each store's own price of {early} ({num(last.r.stores)} stores had a delivery that day).{jump ? " The biggest move came between " + md(jump.a.day) + " and " + md(jump.z.day) + ": from " + pct1(jump.a.index_pct) + " to " + pct1(jump.z.index_pct) + "." : ""}{est && est.nUp ? <> An estimate, if it holds: {est.whole ? "the " + num(est.nUp) + (est.nUp === 1 ? " price that rose comes" : " prices that rose come") : "its " + num(est.nUp) + " biggest rises come"} to about <b className="font-medium text-foreground">{money(est.up)} more a month</b>{est.nDown ? <>, and the {num(est.nDown)} that fell to about {money(Math.abs(est.down))} less</> : null}.</> : est && est.nDown ? <> An estimate, if it holds: the {num(est.nDown)} that fell come to about {money(Math.abs(est.down))} less a month.</> : null}</>}>
    <Trend height={innerWidth < 640 ? 200 : 240} zero fmt={(x) => x.toFixed(1) + "%"} exact={(x) => pct1(x)} labels={rows.map((r) => md(r.day))} titles={rows.map((r) => wd(r.day) + ", " + md(r.day) + ": " + num(r.stores) + (r.stores === 1 ? " store, " : " stores, ") + num(r.lines) + " lines")} marks={jump ? [{ i: jump.i, t: "" }] : undefined} series={[{ n: "Against its earlier price", v: rows.map((r) => r.index_pct), area: true }]} />
    <div aria-hidden="true" className="relative mt-1 h-7" style={{ marginLeft: 56, marginRight: 10 }}>{rows.map((r, i) => <i key={r.day} className="absolute bottom-0 w-[3px] -translate-x-1/2 rounded-sm" style={{ left: (rows.length < 2 ? 0 : (i / (rows.length - 1)) * 100) + "%", height: Math.max(2, (r.stores / top) * 28), background: "var(--fu-allowed)" }} />)}</div>
    <p className="pt-2 text-[14px] text-muted-foreground">The line is each delivery day, {md(rows[0].day)} to {dY(rows[rows.length - 1].day)}. The gray bars are how many stores had a delivery that day (the most was {num(top)}): a day with a short bar is a few stores, so read it lightly. Touch the line for a day's stores and lines.</p></Card>;
}

type SRow = Step & { k: string };
const SCOLS: TC<SRow>[] = [{ k: "was", l: "Was", get: (r) => r.was, fmt: (x) => price(x) }, { k: "now", l: "Now", get: (r) => r.now, fmt: (x) => price(x) }, { k: "pct", l: "Change", get: (r) => r.pct, fmt: (x) => pct1(x), phone: true },
  { k: "reach", l: "Stores it has reached", get: (r) => (r.stores_buying ? r.stores / r.stores_buying : null), fmt: (_, r) => num(r.stores) + " of " + num(r.stores_buying) }, { k: "cost", l: "A month, if it holds", s: "A month", get: (r) => r.month_cost, fmt: (x) => (x < 0 ? "−" : "") + money(Math.abs(x)), phone: true }, { k: "all", l: "If it reaches every store", get: (r) => (r.stores < r.stores_buying ? r.month_cost_if_all : null), fmt: (x) => (x < 0 ? "−" : "") + money(Math.abs(x)) }];
/** One product on every delivery on file: the middle price across stores that day, with the lowest and the highest store */
function ItemSheet({ it, close }: { it: SRow | Listed | null; close: () => void }) {
  const q = useAsk<Ans>("dunkin_prices", it ? ask("item", it.vendor, it.item) : null), d = q.d, days = (d?.days || []).filter((x) => x.price != null), last = days[days.length - 1], first = days[0], step = it && "was" in it ? it : null;
  if (!it) return <Drawer open={false} onClose={close} title="">{null}</Drawer>;
  const n = innerWidth < 640 ? 3 : 5, names = days.length ? Array.from(new Set(Array.from({ length: n }, (_, i) => Math.round((i * (days.length - 1)) / (n - 1))))) : [];
  return <Drawer wide open onClose={close} title={it.product || "Item " + it.item} sub={[vname(it.vendor), pack(it.pack), "item " + it.item].filter(Boolean).join(", ")}>
    {step ? <p className="text-[15px] leading-snug text-fu-body">Went from {price(step.was)} to {price(step.now)} ({pct1(step.pct)}){step.step_day ? " around " + dY(step.step_day) : ""}{step.step_from && step.step_to && step.step_from !== step.step_to ? ", first seen " + md(step.step_from) + " and at the last store " + md(step.step_to) : ""}. It has reached {num(step.stores)} of the {num(step.stores_buying)} stores that buy it. An estimate, if it holds: about {more(step.month_cost)} a month{step.stores < step.stores_buying ? ", and about " + more(step.month_cost_if_all) + " a month if it reaches every store" : ""}.</p> : null}
    {!d ? <p className="py-8 text-center text-[15px] text-muted-foreground">{q.err || "Loading"}</p> : !days.length ? <p className="py-8 text-center text-[15px] text-muted-foreground">No deliveries of this item are on file.</p> : <>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4"><Stat l={"Latest, " + md(last.day)} v={price(last.price)} d={num(last.stores) + (last.stores === 1 ? " store" : " stores") + " that day"} /><Stat l={"First on file, " + dY(first.day)} v={price(first.price)} d={num(first.stores) + (first.stores === 1 ? " store" : " stores") + " that day"} /><Stat l="Delivery days on file" v={num(days.length)} /><Stat l="Lowest and highest store, latest day" v={Math.abs(last.high - last.low) < 0.00005 ? "All the same" : price(last.low) + " to " + price(last.high)} /></div>
      <section><h3 className="mb-2 text-[15px] font-medium text-foreground">Price on every delivery day</h3>
        <Trend height={230} fmt={(x) => price(x)} names={names} labels={days.map((x) => md(x.day))} titles={days.map((x) => wd(x.day) + ", " + dY(x.day) + ": " + num(x.stores) + (x.stores === 1 ? " store, " : " stores, ") + num(x.qty) + " " + (/^ea$/i.test(it.pack || "") ? "pieces" : "packs"))} band={{ n: "Lowest to highest store", lo: days.map((x) => x.low), hi: days.map((x) => x.high) }} series={[{ n: "Middle price", v: days.map((x) => x.price) }]} />
        <p className="pt-2 text-[14px] leading-snug text-muted-foreground">The line is the middle price across the stores with a delivery that day; the gray band runs from the lowest store to the highest. Where the band is wide, stores were on different prices that day. Touch the line for a day.</p></section></>}
  </Drawer>;
}
/** Prices that stepped and stayed: at a store, 1% or more away from that store's earlier price on every delivery since */
function StepsCard({ st, win, onPick }: { st: Steps; win: Win; onPick: (r: SRow) => void }) {
  const [side, setSide] = React.useState("Rose"), [find, setFind] = React.useState(""), T = { rises: st.totals?.rises ?? (st.rises || []).length, falls: st.totals?.falls ?? (st.falls || []).length, up: st.totals?.rises_month_cost ?? 0, down: st.totals?.falls_month_cost ?? 0 };
  const rows: SRow[] = ((side === "Rose" ? st.rises : st.falls) || []).map((r) => ({ ...r, k: r.vendor + "|" + r.item })), t = find.trim().toLowerCase(), list = rows.filter((r) => !t || ((r.product || "") + " " + r.item + " " + vname(r.vendor)).toLowerCase().includes(t)), of = side === "Rose" ? T.rises : T.falls;
  return <>
    <Stats items={[["Prices that rose", num(T.rises), "and stayed up"], ["The rises, a month", money(T.up), "an estimate, if they hold"], ["Prices that fell", num(T.falls), "and stayed down"], ["The falls, a month", (T.down < 0 ? "−" : "") + money(Math.abs(T.down)), "an estimate, if they hold"]]} />
    <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0 flex-1 basis-[300px]"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">Prices that stepped and stayed</h2>
        <p className="text-[14px] leading-snug text-muted-foreground">A product whose price at a store is 1% or more away from that store's own price of {md(win.earlier_from)} to {md(win.earlier_to)} on every delivery since, up to {dY(win.to)}. {rows.length < of ? "The " + rows.length + " biggest of " + num(of) + ", by dollars a month. " : "Biggest dollars a month first. "}The dollars are estimates: the step times what those stores bought from {md(win.recent_from)} to {md(win.recent_to)}, as a month. They hold only if price and volume hold. Tap a product for its price on every delivery.</p></div><Seg o={["Rose", "Fell"]} v={side} on={setSide} /></div><Find v={find} on={setFind} t="Find a product" /></div>
      {rows.length ? <SortTable key={side + t} rows={list} cols={SCOLS} id={(r) => r.k} name={(r) => r.product || "Item " + r.item} sub={(r) => [vshort(r.vendor), pack(r.pack), r.step_day ? "since " + md(r.step_day) : "", r.stores < r.stores_buying ? "at " + num(r.stores) + " of " + num(r.stores_buying) + " stores so far" : ""].filter(Boolean).join(", ")} nameL="Product" first="cost" up={side === "Fell"} show={12} word="products" onPick={onPick} /> : <p className="border-t border-border px-5 py-10 text-center text-[15px] text-muted-foreground">{side === "Rose" ? "No price rose and stayed up in these 90 days." : "No price fell and stayed down in these 90 days."}</p>}</Card>
  </>;
}
/** Products one vendor billed at clearly different prices to groups of stores. Said as what the bills show, and no more */
function Lists({ d, win, onPick }: { d: NonNullable<Ans["lists"]>; win: Win; onPick: (r: Listed) => void }) {
  const [n, setN] = React.useState(8), P = (d.products || []).slice().sort((a, b) => b.month_gap - a.month_gap), T = d.totals;
  if (!P.length) return <Card title="Two price lists"><None t={"No product was billed at prices more than 3% apart to groups of five or more stores, " + md(win.recent_from) + " to " + dY(win.recent_to) + "."} /></Card>;
  return <Card title="Two price lists" sub={<>{num(T?.products ?? P.length)} products were billed at prices more than 3% apart to groups of five or more stores, {md(win.recent_from)} to {dY(win.recent_to)}. This is what the bills show and no more: it may simply be two kitchens or two warehouses. The dollars are an estimate of what the gap to the lower price comes to in a month at what those stores bought{T ? ": about " + money(T.month_gap) + " for all " + num(T.products) + " together" : ""}.</>}>
    <div className="-mx-2">{P.slice(0, n).map((p) => <button key={p.vendor + p.item} type="button" onClick={() => onPick(p)} className="flex w-full items-start justify-between gap-3 rounded-md border-b border-border px-2 py-3 text-left last:border-b-0 hover:bg-accent"><span className="min-w-0"><b className="block text-[15px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{p.product || "Item " + p.item}</b><span className="block text-[14px] leading-snug text-muted-foreground">{[vshort(p.vendor), pack(p.pack)].filter(Boolean).join(", ")}</span>
        <span className="mt-1 block text-[14px] leading-snug text-fu-body">{(p.lists || []).map((l) => price(l.price) + " at " + num(l.stores) + (l.stores === 1 ? " store" : " stores") + (states(l.states) ? " in " + states(l.states) : "")).join("; ")}</span></span>
      <span className="shrink-0 text-right"><b className="block text-[15px] font-medium tabular-nums text-foreground">{p.gap_pct.toFixed(1)}% apart</b><span className="block text-[14px] tabular-nums text-muted-foreground">about {money(p.month_gap)} a month</span></span></button>)}</div>
    {P.length > 8 ? <button type="button" onClick={() => setN(n >= P.length ? 8 : P.length)} className="h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{n >= P.length ? "Show fewer" : "Show all " + P.length + " products"}</button> : null}</Card>;
}
const NotIn = ({ t, what, err, again }: { t: string; what: string; err?: string; again?: () => void }) => <Card title={t}><div className="flex flex-col items-center gap-1.5 py-8 text-center"><p className="text-[15px] font-medium text-foreground">Not in yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">{what}</p>{err && again ? <button type="button" onClick={again} className="mt-1 h-10 rounded-full border border-input px-4 text-[15px] font-medium text-foreground hover:bg-accent">Try again</button> : null}</div></Card>;

export function Prices() {
  useS(); const [open, setOpen] = React.useState<SRow | Listed | null>(null);
  // one after another: the basket, then the steps (one read for every vendor, the same one Home makes, so the two pages say the same), then the price lists
  const b = useAsk<Ans>("dunkin_prices", ask("basket")), rows = (b.d?.basket || []).filter((r) => r.index_pct != null).sort((x, y) => x.day.localeCompare(y.day)), flatV = (v: string) => rows.filter((r) => r.vendor === v).every((r) => Math.abs(r.index_pct) < 0.05), vendors = Array.from(new Set(rows.map((r) => r.vendor))).sort((x, y) => Number(flatV(x)) - Number(flatV(y)) || (x === "NDCP" ? -1 : y === "NDCP" ? 1 : x.localeCompare(y))), bDone = !!b.d || !!b.err;
  const sq = useAsk<Ans>("dunkin_prices", bDone ? ask("steps") : null), sDone = !!sq.d || !!sq.err, l = useAsk<Ans>("dunkin_prices", bDone && sDone ? ask("lists") : null), win = b.d?.window || sq.d?.window || l.d?.window, st = sq.d?.steps || null;
  const estOf = (v: string) => { if (!st) return null; const up = (st.rises || []).filter((x) => x.vendor === v), dn = (st.falls || []).filter((x) => x.vendor === v); return { up: up.reduce((t, x) => t + Number(x.month_cost || 0), 0), nUp: up.length, down: dn.reduce((t, x) => t + Number(x.month_cost || 0), 0), nDown: dn.length, whole: (st.rises || []).length >= (st.totals?.rises ?? 0) }; };
  const head = "What the vendors' prices did, from the lines of every store's bills" + (S.scope.type === "all" ? "" : ". All stores together: this isn't split by state");
  return <Page title="Prices" sub={head}>
    {!b.d ? (b.err ? <NotIn t="Prices from the bills" what="The price numbers couldn't be read just now. They come from the lines of every store's vendor bills and fill in by themselves once that reading answers." err={b.err} again={b.again} /> : <><Wait h={90} /><Wait h={300} /></>) : !rows.length || !win ? <NotIn t="Prices from the bills" what="No bill lines are on file for the last 90 days yet. This page fills in by itself once they are." /> : <>
      <Note>From every store's vendor bills, {md(win.from)} to {dY(win.to)} (the last 90 days with bills on file). Each store is held against its own middle price in the first 21 days, {md(win.earlier_from)} to {md(win.earlier_to)}, so a vendor that bills stores on different price lists doesn't blur it. Nothing is judged: a rise and a fall are shown the same way, and every dollar figure here is an estimate that holds only if prices and volume hold.</Note>
      {vendors.map((v) => <Basket key={v} v={v} rows={rows.filter((r) => r.vendor === v)} win={win} est={estOf(v)} />)}
      {st ? <StepsCard st={st} win={sq.d?.window || win} onPick={setOpen} /> : sq.err ? <NotIn t="Prices that stepped and stayed" what="The list of prices that moved couldn't be read just now." err={sq.err} again={sq.again} /> : <Wait h={320} />}
      {l.d?.lists ? <Lists d={l.d.lists} win={l.d.window || win} onPick={setOpen} /> : l.err ? <NotIn t="Two price lists" what="The price lists couldn't be read just now." err={l.err} again={l.again} /> : <Wait h={240} />}
    </>}
    <ItemSheet it={open} close={() => setOpen(null)} />
  </Page>;
}
void H;
