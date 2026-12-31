import { Card, Page, Wide } from "@/components/kit";
import { count, dayName, money, num, place } from "@/dunkin/core";
import { Pending, Ranked, Stats, useTab } from "@/dunkin/parts";

type D = { orders: number | null; total: number | null; stores: number | null; auto: number | null; from: string | null; to: string | null; vendors?: { vendor: string; orders: number; stores: number; total: number }[]; by_store?: { name: string; city: string | null; state: string | null; orders: number; total: number }[] };
export function Orders() {
  const { d, err } = useTab<D>("orders");
  if (!d) return <Page title="Orders" sub="Read from Crunchtime"><Pending err={err} t="orders" /></Page>;
  const when = d.from ? "Orders created " + dayName(d.from) + (d.to && d.to !== d.from ? " to " + dayName(d.to) : "") + ", read once" : "Read from Crunchtime";
  const st = d.by_store || [], states = Array.from(new Set(st.map((r) => r.state || "No state"))).map((s) => { const a = st.filter((r) => (r.state || "No state") === s); return { s, n: a.length, o: a.reduce((t, r) => t + Number(r.orders || 0), 0), total: a.reduce((t, r) => t + Number(r.total || 0), 0) }; }).sort((a, b) => b.total - a.total);
  return <Page title="Orders" sub={when}>
    <Stats items={[["Orders", num(d.orders)], ["Order dollars", money(d.total)], ["Stores ordering", num(d.stores)], ["Auto orders", d.orders ? Math.round((100 * Number(d.auto || 0)) / d.orders) + "%" : "Not in"]]} />
    <Wide className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="flex min-w-0 flex-col gap-4"><Card title="By vendor" sub={when}><Ranked word="vendors" rows={(d.vendors || []).map((r) => ({ k: r.vendor, name: r.vendor, sub: count(r.orders, "order") + ", " + count(r.stores, "store"), t: money(r.total), v: r.total }))} /></Card>
        <Card className="flex-1" title="By state" sub="Order dollars, and how many stores ordered"><Ranked word="states" rows={states.map((x) => ({ k: x.s, name: x.s, sub: count(x.n, "store") + " ordering, " + count(x.o, "order"), t: money(x.total), v: x.total }))} /></Card></div>
      <Card title="By store" sub="Order dollars at each store"><Ranked first={8} word="stores" rows={(d.by_store || []).map((r) => ({ k: r.name, name: r.name, sub: place(r) + ", " + count(r.orders, "order"), t: money(r.total), v: r.total, store: r.name }))} /></Card>
    </Wide>
  </Page>;
}
