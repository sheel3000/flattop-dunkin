// Orders: what came to the stores in the day, week, month or range picked, by day, vendor, state and store. Added up in the database (dunkin_orders_between).
// Orders land on delivery days, so a stretch is held against another over its whole length, on the stores that traded both, and never a day against a day.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Info, Page, Seg, Tag, Wide } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, STATE, chg, count, mdY, money, num, scopeLabel, useAsk, usePeriod, useS, wd, where } from "@/dunkin/core";
import { None, Pending, Ranked, Stats } from "@/dunkin/parts";
import { Tags } from "@/dunkin/parts2";
import { Held, PeriodTags, barL, barL2, barName, byOf, heldWhy, openBar, pctOf, scopedOf } from "@/dunkin/between";

type Two = Partial<Record<"prev" | "year", [number, number]>> | null;
type D = { first: string | null; last: string | null; total: { orders: number; total: number | null; stores: number; no_date: number }; held: Partial<Record<"prev" | "year", { stores: number; total: number | null; total0: number | null; orders: number | null; orders0: number | null }>> | null; vendors: { code: string; vendor: string; orders: number; stores: number; total: number; held: Two }[]; bars: [string, number, number, number][]; stores: { code: string; orders: number; total: number; held: Two }[] };
/** The vendors by the names people use for them */
const VENDOR: Record<string, string> = { NDCP: "National DCP", SUP: "The donut kitchen" };
const moved = (h: Two) => { const y = pctOf(h?.year?.[0], h?.year?.[1]), b = pctOf(h?.prev?.[0], h?.prev?.[1]); return y != null ? chg(y) + " on a year ago" : b != null ? chg(b) + " on before" : ""; };
export function Orders() {
  useS(); const p = usePeriod(), [how, setHow] = React.useState("Delivered"), by = byOf(p), all = S.scope.type === "all", pre = all ? "" : scopeLabel() + ". ", { d, err, again } = useAsk<D>("dunkin_orders_between", p.have.length ? { ...scopedOf(p), p_by: by, p_placed: how === "Placed" } : null), pick = <Seg o={["Delivered", "Placed"]} v={how} on={setHow} />;
  const head = { title: "Orders", sub: pre + p.label, right: pick, info: ["Read from Crunchtime: every vendor's orders.", ["Delivered or placed", "Delivered counts an order on the day it came, or the day it is expected while it has no delivery date. Placed counts it on the day it was made."]] as any };
  if (!d) return <Page {...head}><Pending err={err} again={again} /></Page>;
  const T = d.total, hp = d.held?.prev, hy = d.held?.year, st = d.stores.filter((r) => H.by[r.code]), states = Array.from(new Set(st.map((r) => H.by[r.code].state || "No state"))).map((s) => { const a = st.filter((r) => (H.by[r.code].state || "No state") === s); return { s, n: a.length, o: a.reduce((t, r) => t + r.orders, 0), total: a.reduce((t, r) => t + Number(r.total || 0), 0) }; }).sort((a, b) => b.total - a.total), word = how === "Placed" ? "placed" : "delivered";
  return <Page {...head}>
    <Tags><PeriodTags p={p}>{how !== "Placed" && T.no_date ? <Tag icon="truck">{count(T.no_date, "order")} on the day expected</Tag> : null}<Tag icon="store">{count(T.stores, "store")}</Tag></PeriodTags><Info t="what is counted" className="-my-1" b={[heldWhy(p, "Deliveries land on set days of the week, so the whole stretch is held against the whole stretch, on the stores that traded both, and a year ago only on stores open 78 weeks or more" + (hy ? " (" + hy.stores + " a year ago" + (hp ? ", " + hp.stores + " before" : "") + ")" : "") + "."), p.days < 28 ? ["A short stretch", "One delivery more or less moves it a lot. Four weeks or more evens that out."] : "", T.no_date ? ["No delivery date", count(T.no_date, "order") + " without a delivery date yet, counted on the day expected."] : "", d.first ? ["How far back", "Orders are on file from " + mdY(d.first) + "."] : ""]} /></Tags>
    {!T.orders ? <Card><None icon="truck" t={"No orders " + word + " on " + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} s={d.first && p.to < d.first ? "They are on file from " + mdY(d.first) + "." : undefined} /></Card> : <>
      <Stats items={[["Order dollars", money(T.total), <Held key="a" p={p} prev={pctOf(hp?.total, hp?.total0)} year={pctOf(hy?.total, hy?.total0)} />], ["Orders", num(T.orders), <Held key="b" p={p} prev={pctOf(hp?.orders, hp?.orders0)} year={pctOf(hy?.orders, hy?.orders0)} />], ["Stores ordering", num(T.stores), all ? undefined : scopeLabel()], ["A store, on average", money(T.stores ? Number(T.total) / T.stores : null), p.days > 1 ? money(T.stores ? Number(T.total) / T.stores / p.days : null) + " a day" : undefined]]} />
      {d.bars.length > 1 ? <Card title={"Order dollars by " + by} sub={"By the day " + word + ". Tap a bar to go into it"} info={["Every " + by + " in " + p.label + " with an order " + word + "."]}><Columns height={innerWidth < 640 ? 190 : 220} name="Order dollars" fmt={k} onSel={(i) => openBar(by, d.bars[i][0])} data={d.bars.map(([b, n, t, s]) => ({ l: barL(by, b, p), l2: barL2(by, b), t: barName(by, b, p) + ": " + count(n, "order") + ", " + count(s, "store"), v: Math.max(0, t), f: money(t) }))} /></Card> : null}
      <Wide className="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex min-w-0 flex-col gap-4"><Card title="By vendor"><Ranked whole={{ n: "All orders" }} word="vendors" rows={d.vendors.map((r) => ({ k: r.code || r.vendor, name: VENDOR[r.code] || r.vendor, sub: [count(r.orders, "order") + ", " + count(r.stores, "store"), moved(r.held)].filter(Boolean).join(". "), t: money(r.total), v: r.total }))} /></Card>
          <Card className="flex-1" title="By state"><Ranked whole={{ n: "All orders" }} word="states" rows={states.map((x) => ({ k: x.s, name: STATE[x.s] || x.s, sub: count(x.n, "store") + ", " + count(x.o, "order"), t: money(x.total), v: x.total }))} /></Card></div>
        <Card title="By store" sub="Tap a store to open it"><Ranked first={8} whole={{ n: "All stores" }} word="stores" rows={st.map((r) => ({ k: r.code, name: H.by[r.code].short, sub: [where(H.by[r.code]), moved(r.held)].filter(Boolean).join(". "), side: count(r.orders, "order"), t: money(r.total), v: r.total, store: r.code }))} /></Card>
      </Wide></>}
  </Page>;
}
