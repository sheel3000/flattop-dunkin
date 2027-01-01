import * as React from "react";
import { Card, Page, Info, SubTabs, Tag } from "@/components/kit";
import { H, S, addD, codesArg, count, ids, md, money, num, range, scopeLabel, useAsk, useS, wd, where, street } from "@/dunkin/core";
import { None, Pending, Ranked, Stats } from "@/dunkin/parts";
import { Tags } from "@/dunkin/parts2";

type D = { value: number | null; stores: number | null; below: number | null; lines: number | null; below_value: number | null; pulled?: string | null; categories?: { category: string; products: number; value: number }[]; products?: { product: string; category: string; qty: number; unit: string | null; stores: number; low: number | null; high: number | null; value: number }[]; by_store?: { code: string; products: number; value: number }[] };
type C = { day: string | null; prior: string | null; stores: number | null; value: number | null; prior_value: number | null; by_store?: { code: string; name: string; city: string | null; state: string | null; value: number; prior: number | null; lines: number }[]; categories?: { category: string; value: number; products: number }[]; products?: { product: string; category: string | null; unit: string | null; qty: number; value: number; stores: number }[] };
/** The one reason, in the words used where food cost is shown */
const BOOK_STOCK = "Crunchtime's weekly counts are its own book quantities, not shelf counts, so this is Crunchtime's book stock and not a count of what is on the shelf, and a rise or fall from one week to the next is not read as a change in stock.";
const TABS = [{ k: "", l: "Book stock" }, { k: "running", l: "Running stock" }];
/** Crunchtime's book stock: the figures Crunchtime dates each Saturday. They were first read as the stores' own shelf counts. They are Crunchtime's own book
 *  quantities (they rise week after week, nearly every line is filled in by the system, and no store has a typed-in count with a value), so they are shown as
 *  what Crunchtime's books hold and nothing more: not as stock on hand, and never as a change in stock from one week to the next */
function Counted() {
  const { d, err, again } = useAsk<C>("dunkin_extra", { p_what: "counts" }), all = S.scope.type === "all", on = new Set(ids());
  if (!d) return <Pending err={err} again={again} />;
  const rows = (d.by_store || []).filter((r) => all || on.has(r.code)).sort((a, b) => b.value - a.value), val = all && d.value != null ? d.value : rows.reduce((t, r) => t + Number(r.value || 0), 0), day = d.day ? wd(d.day, "long") + ", " + md(d.day) : "";
  // trading stores: the ones in view with a day of $100 or more in sales in the week up to the latest day (the floor the database uses for a day of trading). How many of them have no figure at all
  const week = H.LATEST ? range(addD(H.LATEST, -6), 7) : [], has = new Set(rows.map((r) => r.code)), trading = Array.from(on).filter((c) => week.some((q) => Number((H.sales[q]?.[c] || [0])[0]) >= 100)), none = trading.filter((c) => !has.has(c)).length;
  if (!d.day || !rows.length) return <Card title="Crunchtime's book stock"><None icon="clock" t="Not in yet" s="Crunchtime's weekly book figures are not on file for these stores." /></Card>;
  return <>
    <Tags><span data-book-stock className="inline-flex"><Tag icon="info">Book stock, not a shelf count</Tag></span><Tag>Not a food number</Tag><Tag icon="calendar">Dated {wd(d.day)}, {md(d.day)}</Tag><Info t="Crunchtime's book stock" className="-my-1" b={[["Not a shelf count", BOOK_STOCK], "No store shows a typed-in count with a value" + (trading.length ? "; " + num(none) + " trading " + (none === 1 ? "store has" : "stores have") + " no count at all. A trading store is one with a day of $100 or more in sales in the last week." : "."), ["Not a food number", "The total covers everything on Crunchtime's books, including equipment, uniforms and janitorial supplies."], "Shown, not judged."]} /></Tags>
    <Stats items={[["Crunchtime's book stock", money(val), undefined], ["Stores with a figure", rows.length + " of " + on.size], ["Trading stores with none", trading.length ? num(none) : "Not in yet", trading.length ? "of " + num(trading.length) + " trading" : undefined], ["Average store", rows.length ? money(val / rows.length) : "Not in yet"]]} />
    <Card title="By store" sub="What the books hold for each store" info={["Dated " + day + ". What Crunchtime's books hold for each store, not a count of its shelf. Tap a store to open it."]}><Ranked wide word="stores" rows={rows.map((r) => ({ k: r.code, name: H.by[r.code] ? H.by[r.code].short : street(r.name) || r.code, sub: [[r.city, r.state].filter(Boolean).join(", "), count(r.lines, "line")].filter(Boolean).join(", "), t: money(r.value), v: r.value, store: H.by[r.code] ? r.code : undefined }))} /></Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="By category" sub="Food and non-food" tags={all ? null : <Tag icon="store">All stores together</Tag>} info={["Crunchtime's own categories, food and non-food, as they are.", all ? "" : "The figures by category and by product aren't split by store here, so this is every store, not only the ones in view."]}><Ranked first={8} word="categories" rows={(d.categories || []).filter((r) => Number(r.value)).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} /></Card>
      <Card title="Biggest products" sub="By value, all stores. Tap one for its quantity" tags={all ? null : <Tag icon="store">All stores together</Tag>}><Ranked first={8} word="products" rows={(d.products || []).map((r) => ({ k: r.product + r.category, name: r.product, sub: r.category || undefined, more: [["Quantity on the books", (num(r.qty) + " " + (r.unit || "")).trim()], ["Stores", num(r.stores)]] as [string, string][], t: money(r.value), v: r.value }))} /></Card>
    </div>
  </>;
}
const each = (r: { low: number | null; high: number | null }) => (r.low && r.high && r.high > r.low * 1.02 ? "$" + Number(r.low).toFixed(2) + " to $" + Number(r.high).toFixed(2) + " each" : "");
export function Stock() {
  useS(); const sub = ["running", "products", "stores"].includes(S.sub) ? S.sub : "", pre = S.scope.type === "all" ? "" : scopeLabel() + ". ", { d, err, again } = useAsk<D>("dunkin_stock", sub ? { p_codes: codesArg() } : null), tabs = <SubTabs page="stock" tabs={TABS} cur={sub ? "running" : ""} />;
  if (!sub) return <Page title="Stock" sub={pre + "Crunchtime's book stock, dated Saturdays"} info={["Read from Crunchtime.", ["Not shelf counts", BOOK_STOCK]]} tabs={tabs}><Counted /></Page>;
  if (!d) return <Page title="Stock" sub={pre + "Crunchtime's running figure"} tabs={tabs}><Pending err={err} again={again} /></Page>;
  const when = d.pulled ? new Date(d.pulled).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return <Page title="Stock" sub={pre + "Crunchtime's running figure, not a count"} info={["Read from Crunchtime" + (when ? " " + when : "") + ".", ["Running stock", "Deliveries in, sales out. It is not a count. Book stock holds Crunchtime's weekly book quantities, which are not shelf counts either."], ["Treat the totals as rough", num(d.below) + " lines sit below zero, worth " + money(d.below_value) + "."]]} tabs={tabs}>
    <Tags><Tag icon="info">Rough: {num(d.below)} lines below zero, {money(d.below_value)}</Tag></Tags>
    <Stats items={[[S.scope.type === "all" ? "On hand, all stores" : "On hand", money(d.value)], ["Stores read", num(d.stores)], ["Average store", d.stores && d.value != null ? money(d.value / d.stores) : "Not in"], ["Lines below zero", num(d.below), "of " + num(d.lines) + " lines"]]} />
    {/* one read, three ways to cut it. An old address for one of them (#/stock/products, #/stock/stores) puts that one first */}
    {([["running", <Card title="By category" sub="Dollars from its running stock"><Ranked wide first={14} word="categories" rows={(d.categories || []).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} /></Card>],
      ["products", <Card title="Biggest products on hand" sub="Tap one for its quantity and price" info={[S.scope.type === "all" ? "Across all stores." : "Across the stores in view."]}><Ranked wide word="products" rows={(d.products || []).map((r) => ({ k: r.product + r.category, name: r.product, sub: r.category || undefined, more: [["Quantity", (num(r.qty) + " " + (r.unit || "")).trim()], ["Stores", num(r.stores)], each(r) ? ["Price", each(r)] : null].filter(Boolean) as [string, string][], t: money(r.value), v: r.value }))} /></Card>],
      ["stores", <Card title="By store" sub="Dollars on hand"><Ranked wide word="stores" rows={(d.by_store || []).filter((r) => H.by[r.code]).map((r) => ({ k: r.code, name: H.by[r.code].short, sub: where(H.by[r.code]) + ", " + num(r.products) + " products", t: money(r.value), v: r.value, store: r.code }))} /></Card>]] as [string, React.ReactNode][]).sort((a, b) => Number(b[0] === sub) - Number(a[0] === sub)).map(([k, card]) => <div key={k} data-cut={k}>{card}</div>)}
  </Page>;
}
