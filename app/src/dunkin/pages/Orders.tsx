// Orders: what is on file from Crunchtime for the last week, by day, vendor, state and store.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, Tag, Wide } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, STATE, codesArg, count, md, money, num, scopeLabel, useAsk, useS, wd, where } from "@/dunkin/core";
import { None, Pending, Ranked, Stats } from "@/dunkin/parts";

type D = { orders: number | null; total: number | null; stores: number | null; auto: number | null; from: string | null; to: string | null; no_date: number | null; days?: { day: string; orders: number; total: number; stores: number }[]; vendors?: { vendor: string; orders: number; stores: number; total: number }[]; by_store?: { code: string; orders: number; total: number }[] };
type W = { from: string | null; to: string | null; days?: { day: string; orders: number; total: number }[] };
export function Orders() {
  useS(); const all = S.scope.type === "all", { d, err, again } = useAsk<D>("dunkin_orders", { p_codes: codesArg() }), wq = useAsk<W>("dunkin_more", all ? { p_what: "orders_week" } : null), [by, setBy] = React.useState("Delivered"), pre = all ? "" : scopeLabel() + ". ";
  if (!d) return <Page title="Orders" sub={pre || undefined}><Pending err={err} again={again} /></Page>;
  const when = d.from ? "Placed " + wd(d.from) + ", " + md(d.from) + (d.to && d.to !== d.from ? " to " + wd(d.to) + ", " + md(d.to) : "") : "";
  const st = (d.by_store || []).filter((r) => H.by[r.code]).map((r) => ({ ...r, s: H.by[r.code] })), states = Array.from(new Set(st.map((r) => r.s.state || "No state"))).map((s) => { const a = st.filter((r) => (r.s.state || "No state") === s); return { s, n: a.length, o: a.reduce((t, r) => t + Number(r.orders || 0), 0), total: a.reduce((t, r) => t + Number(r.total || 0), 0) }; }).sort((a, b) => b.total - a.total);
  const placed = wq.d?.days || [], canPlaced = all && placed.length > 0, mode = canPlaced ? by : "Delivered", days: { day: string; orders: number; total: number; stores?: number }[] = mode === "Placed" ? placed : d.days || [];
  return <Page title="Orders" sub={pre + when || undefined} info={["Read from Crunchtime: the orders on file for the last week.", ["Auto orders", "The share of orders that Crunchtime marks as auto orders."]]}>
    <Stats items={[["Orders", num(d.orders)], ["Order dollars", money(d.total)], ["Stores ordering", num(d.stores)], ["Auto orders", d.orders ? Math.round((100 * Number(d.auto || 0)) / d.orders) + "%" : "Not in"]]} />
    <Card title="The week by day" sub={mode === "Placed" ? "Dollars by the day placed" : "Dollars by the day delivered"} tags={mode !== "Placed" && d.no_date ? <Tag icon="truck">{count(d.no_date, "order")} without a delivery date</Tag> : null} info={[mode === "Placed" ? "Order dollars on the day each order was placed." : "Order dollars on the day each order was delivered.", mode !== "Placed" && d.no_date ? count(d.no_date, "order") + " without a delivery date yet, shown on the day expected." : "", "Tap a bar for its orders and stores."]} right={canPlaced ? <Seg o={["Delivered", "Placed"]} v={mode} on={setBy} /> : null}>{days.length ? <Columns height={innerWidth < 640 ? 190 : 220} name="Order dollars" fmt={k} data={days.map((x) => ({ l: wd(x.day).slice(0, innerWidth < 640 ? 2 : 3), l2: String(Number(x.day.slice(8))), t: md(x.day) + ": " + count(x.orders, "order") + (x.stores ? ", " + count(x.stores, "store") : ""), v: Math.max(0, x.total), f: money(x.total) }))} /> : <None t="No orders on file." />}</Card>
    <Wide className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="flex min-w-0 flex-col gap-4"><Card title="By vendor"><Ranked whole={{ n: "All orders" }} word="vendors" empty="No orders on file." rows={(d.vendors || []).map((r) => ({ k: r.vendor, name: r.vendor, sub: count(r.orders, "order") + ", " + count(r.stores, "store"), t: money(r.total), v: r.total }))} /></Card>
        <Card className="flex-1" title="By state"><Ranked whole={{ n: "All orders" }} word="states" empty="No orders on file." rows={states.map((x) => ({ k: x.s, name: STATE[x.s] || x.s, sub: count(x.n, "store") + ", " + count(x.o, "order"), t: money(x.total), v: x.total }))} /></Card></div>
      <Card title="By store" sub="Tap a store to open it"><Ranked first={8} whole={{ n: "All stores" }} word="stores" empty="No orders on file." rows={st.map((r) => ({ k: r.code, name: r.s.short, sub: where(r.s) + ", " + count(r.orders, "order"), t: money(r.total), v: r.total, store: r.code }))} /></Card>
    </Wide>
  </Page>;
}
