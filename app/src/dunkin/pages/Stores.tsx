// Stores: every store in one table, stores against each other, and the page for one store.
import * as React from "react";
import { BLUE, Bubbles, Columns, Trend } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Card, Empty, Key, Page, Pager, Seg, SubTabs, Tile, Two } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, agg, before, cents, chg, count, go, hour, hrs, ids, md, money, num, p1, range, scoped, set, useAsk, useS, versus, wd, where, type Agg } from "@/dunkin/core";
import { Move, None, Note, Ranked, StoreTable } from "@/dunkin/parts";
import { open } from "@/dunkin/pages/Today";

const TABS = [{ k: "table", l: "Table" }, { k: "compare", l: "Compare" }];
export function Stores() {
  useS(); const sub = S.sub; if (H.by[sub]) return <StoreView id={sub} />;
  const cur = sub === "compare" ? sub : "table";
  return <Page title="Stores" sub="Read from Crunchtime" tabs={<SubTabs page="stores" cur={cur} tabs={TABS} />}>{cur === "compare" ? <Compare /> : <StoreTable start="Day" />}</Page>;
}

/** The two stretches compared here: the last 7 days, and the 7 before them */
const spans = () => ({ a: addD(S.day, -6), z: S.day, pa: addD(S.day, -13), pz: addD(S.day, -7) });
const perDay = (x: Agg | null) => (x && x.days ? x.net / x.days : null);
function Days({ id }: { id: string }) {
  const { pa, a, z } = spans(), D = range(pa, 14).filter((d) => d >= H.FROM).map((d) => ({ d, v: H.sales[d]?.[id]?.[0] ?? null })), M = Math.max(1, ...D.map((x) => x.v || 0));
  return <div><div className="flex h-16 items-end gap-[3px]" role="img" aria-label="Sales by day">{D.map((x) => <i key={x.d} title={wd(x.d) + ", " + md(x.d) + ", " + (x.v == null ? "nothing on file" : money(x.v))} className="min-w-0 flex-1 rounded-[3px]" style={{ height: Math.max(3, ((x.v || 0) / M) * 100) + "%", background: x.d >= a ? BLUE : "var(--fu-line-strong)" }} />)}</div><div className="mt-1.5 flex justify-between text-[13px] text-muted-foreground"><span>{md(D[0] ? D[0].d : pa)}</span><span>{md(z)}</span></div></div>;
}
function Now({ id, at, of, step }: { id: string; at: number; of: number; step: (n: number) => void }) {
  const s = H.by[id], { a, z, pa, pz } = spans(), w = agg([id], a, z), b = before([id], a, z) ? agg([id], pa, pz) : null, g = versus([id], a, z), dash = "–";
  const R: [string, string, string][] = [["Sales a day", perDay(w) == null ? dash : money(perDay(w)), perDay(b) == null ? dash : money(perDay(b))], ["Labor of net sales", w.pct == null ? dash : p1(w.pct), !b || b.pct == null ? dash : p1(b.pct)], ["Overtime hours", w.ot == null ? dash : hrs(w.ot), !b || b.ot == null ? dash : hrs(b.ot)], ["Sales per labor hour", w.perHour == null ? dash : cents(w.perHour), !b || b.perHour == null ? dash : cents(b.perHour)]];
  return <section aria-live="polite" aria-label={s.short} className="flex flex-col rounded-xl bg-fu-sunken p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-[17px] font-medium leading-tight tracking-[-0.015em] text-foreground [overflow-wrap:anywhere]">{s.short}</h3><p className="mt-0.5 text-[14px] leading-snug text-muted-foreground">{where(s)}</p></div><Pager at={at} of={of} what="store" on={step} /></div>
    <div className="mt-4 grid grid-cols-3 gap-3">{([["Sales, 7 days", money(w.net)], ["On week before", g == null ? dash : chg(g)], ["Labor", w.pct == null ? dash : p1(w.pct)]] as [string, string][]).map(([l, v]) => <div key={l} className="min-w-0"><p className="text-[14px] text-muted-foreground">{l}</p><p className="text-[21px] font-medium leading-tight tracking-[-0.02em] tabular-nums text-foreground max-sm:text-[17px]">{v}</p></div>)}</div>
    <div className="mt-4 border-t border-border pt-4"><Days id={id} /></div>
    <table className="mt-3 w-full text-[15px] tabular-nums"><thead><tr className="text-[13px] text-muted-foreground"><th scope="col" /><th scope="col" className="pb-1 text-right font-normal"><i className="mr-1.5 inline-block size-2.5 rounded-[3px]" style={{ background: BLUE }} />7 days</th><th scope="col" className="pb-1 text-right font-normal"><i className="mr-1.5 inline-block size-2.5 rounded-[3px]" style={{ background: "var(--fu-line-strong)" }} />7 before</th></tr></thead><tbody>{R.map(([l, n, p]) => <tr key={l} className="border-t border-border"><th scope="row" className="py-1.5 text-left font-normal text-muted-foreground">{l}</th><td className="text-right font-medium text-foreground">{n}</td><td className="text-right text-muted-foreground">{p}</td></tr>)}</tbody></table>
    <Button variant="outline" className="mt-4 self-start" onClick={() => go("stores", id)}>Open store</Button></section>;
}
/** A dot for each store: right is up on the week before, higher is more labor for each sales dollar */
function Compare() {
  const [pick, setPick] = React.useState(""), { a, z } = spans(), L = scoped().map((s) => ({ s, x: agg([s.code], a, z), g: versus([s.code], a, z) })).filter((q) => q.g != null && q.x.pct != null && q.x.net > 0).sort((p, q) => q.x.net - p.x.net), cur = L.find((q) => q.s.code === pick) || L[0], at = cur ? L.indexOf(cur) : 0;
  if (!L.length) return <Card><Empty icon="store" t="Nothing to compare yet" s={"This needs sales and labor for " + md(a) + " to " + md(z) + " and for the 7 days before"} /></Card>;
  return <Card title="Sales change against labor" sub={md(a) + " to " + md(z) + ", against the 7 days before. Right is sales up, higher is more labor for each sales dollar. Tap a dot to see that store"} info={["Each dot is a store. The size is its sales over the 7 days.", "Right means sales are up on the 7 days before. Left means down.", "Higher means labor took a bigger share of sales.", "Nothing is judged: no targets are set yet, so no dot is marked."]}>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"><Bubbles plain xn="On week before" height={innerWidth < 640 ? 360 : 520} sel={cur.s.code} onPick={setPick} fx={(v) => chg(v)} fy={(v) => v.toFixed(1) + "%"} xl={["Down on week before", "Up"]} yl={["Less", "More"]} pts={L.map((q) => ({ id: q.s.code, n: q.s.short, x: q.g!, y: q.x.pct!, r: q.x.net, bad: false }))} />
      <Now id={cur.s.code} at={at} of={L.length} step={(n) => setPick(L[(at + n + L.length) % L.length].s.code)} /></div>
    {scoped().length > L.length ? <p className="text-[14px] text-muted-foreground">{scoped().length - L.length} stores are left out: they don't have sales and labor on file for both weeks.</p> : null}</Card>;
}

type HourRows = { rows?: [string, string, number, number, number][] };
type ItemsD = { days?: string[]; items?: { item: string; qty: number; amount: number }[]; all?: { amount: number } };
type StockD = { value: number | null; lines: number | null; below: number | null; pulled?: string | null; categories?: { category: string; products: number; value: number }[] };
type OrdersD = { orders: number | null; total: number | null; list?: { vendor: string; total: number; created: string | null; expected: string | null; delivered: string | null; auto: boolean }[] };
/** One store: its day, its two weeks, its hours, what it sells, what is on the shelf and what is on order */
export function StoreView({ id }: { id: string }) {
  useS(); const s = H.by[id], [m, setM] = React.useState("Sales"), [hm, setHm] = React.useState("Sales"), day = S.day, wkAgo = addD(day, -7);
  const hrsQ = useAsk<HourRows>("dunkin_hours", H.checks[day] ? { p_from: wkAgo, p_to: day, p_code: id } : null), itQ = useAsk<ItemsD>("dunkin_items", { p_from: addD(day, -6), p_to: day, p_codes: [id] }), stQ = useAsk<StockD>("dunkin_stock", { p_codes: [id] }), odQ = useAsk<OrdersD>("dunkin_orders", { p_codes: [id] });
  const list = scoped().some((x) => x.code === id) ? scoped() : H.stores, at = list.findIndex((x) => x.code === id), next = (n: number) => go("stores", list[(at + n + list.length) % list.length].code);
  const a = agg([id], day), g = versus([id], day), was = before([id], day), rank = (() => { const all = H.stores.map((x) => ({ c: x.code, v: H.sales[day]?.[x.code]?.[0] ?? null })).filter((x) => x.v != null).sort((p, q) => q.v! - p.v!), i = all.findIndex((x) => x.c === id); return i < 0 ? null : [i + 1, all.length]; })();
  const ds = H.days.filter((d) => d > addD(day, -14) && d <= addD(day, 6)).slice(-14), val = (d: string): number | null => { const x = agg([id], d); return m === "Sales" ? (H.sales[d]?.[id] ? x.net : null) : m === "Labor" ? x.pct : x.tx; }, fm = (v: number) => (m === "Sales" ? k(v) : m === "Labor" ? v.toFixed(1) + "%" : num(v)), shown = ds.filter((d) => val(d) != null);
  const hour1 = (d: string) => { if (!hrsQ.d) return null; const o = Array(24).fill(0); let any = false; for (const r of hrsQ.d.rows || []) if (r[1] === d) { o[r[2]] += Number(r[hm === "Sales" ? 4 : 3]) || 0; any = true; } return any ? o : null; }, hn = hour1(day), hp = hour1(wkAgo), hs = hn ? open(hn, hp) : [];
  const it = itQ.d, st = stQ.d, od = odQ.d, pt = (v: number) => (Math.abs(v) < 0.05 ? "0.0 pts" : Math.abs(v).toFixed(1) + " pts"), dl = a.pct != null && was?.pct != null ? a.pct - was.pct : null;
  if (!s) return <Page title="Store"><Card><Empty icon="store" t="That store isn't on file" /></Card></Page>;
  return <Page title={<span className="flex items-center gap-2"><IconButton icon="arrow-left" label="All stores" onClick={() => go("stores")} className="mr-1 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{s.short}</span></span>} sub={where(s) + ". " + wd(day, "long") + ", " + md(day)} right={list.length > 1 ? <Pager at={at} of={list.length} what="store" on={next} /> : null}>
    <Card title={wd(day, "long") + ", " + md(day)} sub={was ? "The small number is the change on the " + wd(day, "long") + " before. Shown, not judged" : "Read from Crunchtime"}>{a.days && (a.stores || a.laborStores) ? <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      <Tile l="Net sales" v={a.stores ? money(a.net) : "Not in"} d={g == null ? (rank ? "No. " + rank[0] + " of " + rank[1] + " stores" : null) : <><Move v={g} />{rank ? <span className="ml-2 max-sm:hidden">No. {rank[0]} of {rank[1]}</span> : null}</>} /><Tile l="Checks" v={num(a.tx)} d={<Move v={versus([id], day, day, "tx")} />} /><Tile l="Average check" v={cents(a.ticket)} d={a.ticket != null && was?.ticket ? <Move v={(a.ticket / was.ticket - 1) * 100} /> : null} /><Tile l="Labor of net sales" v={p1(a.pct)} d={dl == null ? null : <Move v={dl} t={pt(dl)} />} />
      <Tile l="Labor dollars" v={money(a.cost)} d={a.perHour != null ? cents(a.perHour) + " sales per labor hour" : null} /><Tile l="Hours worked" v={hrs(a.hours)} d={a.people != null ? num(a.people) + (a.people === 1 ? " person" : " people") : null} /><Tile l="Overtime hours" v={hrs(a.ot)} d={a.open ? count(a.open, "punch").replace("punchs", "punches") + " with no clock-out" : null} /><Tile l="Comps and discounts" v={a.stores ? money(a.comps) : "Not in"} d={a.stores ? p1(a.compPct) + " of sales, " + count(a.voidN, "void") : null} /></div> : <None t="Nothing in Crunchtime for this store on this day" />}</Card>
    <Two>
      <Card title="Day by day" sub="Tap a bar to move to that day" right={<Seg o={["Sales", "Labor", "Checks"]} v={m} on={setM} />}>{shown.length ? <Columns height={230} name={m === "Labor" ? "Labor of net sales" : m} fmt={fm} sel={shown.indexOf(day)} onSel={(i) => { if (shown[i]) set({ day: shown[i] }); }} values={innerWidth >= 640 && shown.length <= 8} data={shown.map((d) => ({ l: wd(d).slice(0, 2), l2: String(Number(d.slice(8))), t: wd(d) + ", " + md(d), v: val(d)!, f: m === "Sales" ? money(val(d)) : fm(val(d)!) }))} /> : <None t={m + " isn't on file for this store"} />}</Card>
      <Card title="By hour" sub={wd(day, "long") + ", " + md(day)} right={<Seg o={["Sales", "Checks"]} v={hm} on={setHm} />}>{!H.checks[day] ? <None t="Sales by hour aren't on file for this day" /> : !hrsQ.d ? <None t={hrsQ.err || "Loading"} /> : hn && hs.length > 2 ? <><Trend exact={hm === "Sales" ? money : num} height={206} labels={hs.map((h) => hour(h, false))} titles={hs.map((h) => hour(h) + " to " + hour((h + 1) % 24))} fmt={hm === "Sales" ? k : num} series={[{ n: wd(day, "long"), v: hs.map((h) => hn[h]), area: true }].concat(hp ? [{ n: "The " + wd(day, "long") + " before", v: hs.map((h) => hp[h]), dash: true, thin: true, color: "#a6a6a6" } as any] : [])} /><Key items={([[BLUE, wd(day, "long")]] as [string, string, ("line" | "dash" | "dots" | "box")?][]).concat(hp ? [["var(--fu-axis)", "The " + wd(day, "long") + " before", "dash"]] : [])} /></> : <None t="No sales by hour for this store on this day" />}</Card>
    </Two>
    <Two>
      <Card title="Top items" sub={it && (it.days || []).length ? "By dollars sold, " + md(it.days![0]) + (it.days!.length > 1 ? " to " + md(it.days![it.days!.length - 1]) + ", " + it.days!.length + " days on file" : "") : "By dollars sold"}>{!it ? <None t={itQ.err || "Loading"} /> : <Ranked first={10} word="items" empty={"No items on file for this store, " + md(addD(day, -6)) + " to " + md(day) + "."} rows={(it.items || []).slice(0, 40).map((r) => ({ k: r.item, name: r.item, sub: num(r.qty) + " sold" + (it.all?.amount ? ", " + ((100 * r.amount) / it.all.amount).toFixed(1) + "% of item sales" : ""), t: money(r.amount), v: r.amount }))} />}</Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Stock on hand" sub={st && st.value != null ? money(st.value) + " across " + num(st.lines) + " lines. Running stock, not a count" : "Crunchtime's running stock, not a count"}>{!st ? <None t={stQ.err || "Loading"} /> : <><Ranked first={5} word="categories" empty="No stock on file for this store." rows={(st.categories || []).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} />{st.below ? <p className="pt-2 text-[14px] text-muted-foreground">{count(st.below, "line")} sit below zero, so treat the totals as rough until counts are in.</p> : null}</>}</Card>
        <Card className="flex-1" title="Orders" sub={od && od.orders ? count(od.orders, "order") + " on file, " + money(od.total) : "Orders on file"}>{!od ? <None t={odQ.err || "Loading"} /> : (od.list || []).length ? <div className="-mx-2">{(od.list || []).slice(0, 8).map((o, i) => <div key={i} className="flex items-start justify-between gap-3 border-b border-border px-2 py-2.5 text-[15px] last:border-b-0"><span className="min-w-0"><b className="block font-medium text-foreground">{o.vendor}</b><span className="block text-[14px] text-muted-foreground">{o.delivered ? "Delivered " + wd(o.delivered) + ", " + md(o.delivered) : o.expected ? "Expected " + wd(o.expected) + ", " + md(o.expected) + ", no delivery date on file" : "No delivery date on file"}</span></span><b className="shrink-0 font-medium tabular-nums text-foreground">{money(o.total)}</b></div>)}</div> : <None t="No orders on file for this store." />}</Card>
      </div>
    </Two>
    <Note>Everything here is read from Crunchtime and nothing is judged yet: no targets are set. Labor is store totals only, with no names kept.</Note>
  </Page>;
}
void ids;
