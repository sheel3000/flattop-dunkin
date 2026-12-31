import { Card, Page, SubTabs } from "@/components/kit";
import { H, S, chg, codesArg, count, ids, md, money, num, scopeLabel, useAsk, useS, wd, where } from "@/dunkin/core";
import { None, Note, Pending, Ranked, Stats } from "@/dunkin/parts";

type D = { value: number | null; stores: number | null; below: number | null; lines: number | null; below_value: number | null; pulled?: string | null; categories?: { category: string; products: number; value: number }[]; products?: { product: string; category: string; qty: number; unit: string | null; stores: number; low: number | null; high: number | null; value: number }[]; by_store?: { code: string; products: number; value: number }[] };
type C = { day: string | null; prior: string | null; stores: number | null; value: number | null; prior_value: number | null; by_store?: { code: string; name: string; city: string | null; state: string | null; value: number; prior: number | null; lines: number }[]; categories?: { category: string; value: number; products: number }[]; products?: { product: string; category: string | null; unit: string | null; qty: number; value: number; stores: number }[] };
const TABS = [{ k: "", l: "Counted" }, { k: "running", l: "Running" }, { k: "products", l: "Running products" }, { k: "stores", l: "Running by store" }];
/** The weekly count: what the stores counted on the latest Saturday, against the Saturday before */
function Counted() {
  const { d, err, again } = useAsk<C>("dunkin_extra", { p_what: "counts" }), all = S.scope.type === "all", on = new Set(ids());
  if (!d) return <Pending err={err} again={again} />;
  const rows = (d.by_store || []).filter((r) => all || on.has(r.code)).sort((a, b) => b.value - a.value), both = rows.filter((r) => r.prior != null), val = all && d.value != null ? d.value : rows.reduce((t, r) => t + Number(r.value || 0), 0), was = all && d.prior_value != null ? d.prior_value : both.reduce((t, r) => t + Number(r.prior || 0), 0), day = d.day ? wd(d.day, "long") + ", " + md(d.day) : "", g = was > 0 && (all || both.length === rows.length) ? (val / was - 1) * 100 : null;
  if (!d.day || !rows.length) return <Card><None t="No stock counts are on file for these stores yet. Counts are taken on Saturdays." /></Card>;
  return <>
    <Stats items={[["Counted, " + md(d.day), money(val), day], ["The Saturday before", d.prior && was ? money(was) : "Not in", d.prior ? md(d.prior) + (g == null ? "" : ", " + chg(g) + " since") : undefined], ["Stores counted", rows.length + " of " + on.size], ["Average store", rows.length ? money(val / rows.length) : "Not in"]]} />
    <Note>These are the stores' own counts from Crunchtime, taken {day}. The other tabs are Crunchtime's running figure (deliveries in, sales out), which is not a count. The total covers everything counted, including equipment, uniforms and janitorial supplies, so it is not a food number. Shown, not judged.</Note>
    <Card title="Counted by store" sub={"Counted " + day + (d.prior ? ", with the count from " + md(d.prior) : "")}><Ranked wide word="stores" rows={rows.map((r) => ({ k: r.code, name: H.by[r.code] ? H.by[r.code].short : r.name, sub: [[r.city, r.state].filter(Boolean).join(", "), count(r.lines, "line") + " counted", r.prior != null ? money(r.prior) + " on " + md(d.prior || "") + (r.prior > 0 ? ", " + chg((r.value / r.prior - 1) * 100) : "") : "no count the Saturday before"].filter(Boolean).join(", "), t: money(r.value), v: r.value, store: H.by[r.code] ? r.code : undefined }))} /></Card>
    {all ? null : <Note>The two lists below are for all stores together: the count by category and by product isn't split by store here.</Note>}
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Counted by category" sub="Crunchtime's own categories, food and non-food, as they are"><Ranked first={8} word="categories" rows={(d.categories || []).filter((r) => Number(r.value)).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} /></Card>
      <Card title="Biggest products counted" sub="By counted value, all stores"><Ranked first={8} word="products" rows={(d.products || []).map((r) => ({ k: r.product + r.category, name: r.product, sub: [r.category, (num(r.qty) + " " + (r.unit || "")).trim(), count(r.stores, "store")].filter(Boolean).join(", "), t: money(r.value), v: r.value }))} /></Card>
    </div>
  </>;
}
const each = (r: { low: number | null; high: number | null }) => (r.low && r.high && r.high > r.low * 1.02 ? "$" + Number(r.low).toFixed(2) + " to $" + Number(r.high).toFixed(2) + " each" : "");
export function Stock() {
  useS(); const sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", pre = S.scope.type === "all" ? "" : scopeLabel() + ". ", { d, err, again } = useAsk<D>("dunkin_stock", sub ? { p_codes: codesArg() } : null), tabs = <SubTabs page="stock" tabs={TABS} cur={sub} />;
  if (!sub) return <Page title="Stock" sub={pre + "The weekly count, taken on Saturdays. Read from Crunchtime"} tabs={tabs}><Counted /></Page>;
  if (!d) return <Page title="Stock" sub={pre + "Crunchtime's running figure. Read from Crunchtime"} tabs={tabs}><Pending err={err} again={again} /></Page>;
  const when = d.pulled ? new Date(d.pulled).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return <Page title="Stock" sub={pre + "Crunchtime's running figure, not a count" + (when ? ". Read from Crunchtime " + when : ". Read from Crunchtime")} tabs={tabs}>
    <Stats items={[[S.scope.type === "all" ? "On hand, all stores" : "On hand", money(d.value)], ["Stores read", num(d.stores)], ["Average store", d.stores && d.value != null ? money(d.value / d.stores) : "Not in"], ["Lines below zero", num(d.below), "of " + num(d.lines) + " lines"]]} />
    <Note>This is Crunchtime's running stock (deliveries in, sales out), not a count. For the stores' own Saturday counts, see the Counted tab. {num(d.below)} lines sit below zero, worth {money(d.below_value)}, so treat the totals as rough until counts are in.</Note>
    {sub === "running" ? <Card title="By category" sub="Dollars on the shelf, from Crunchtime's running stock"><Ranked wide first={14} word="categories" rows={(d.categories || []).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} /></Card>
      : sub === "products" ? <Card title="Biggest products on hand" sub={S.scope.type === "all" ? "Across all stores" : "Across the stores in view"}><Ranked wide word="products" rows={(d.products || []).map((r) => ({ k: r.product + r.category, name: r.product, sub: [r.category, (num(r.qty) + " " + (r.unit || "")).trim(), count(r.stores, "store"), each(r)].filter(Boolean).join(", "), t: money(r.value), v: r.value }))} /></Card>
      : <Card title="By store" sub="Dollars on hand at each store"><Ranked wide word="stores" rows={(d.by_store || []).filter((r) => H.by[r.code]).map((r) => ({ k: r.code, name: H.by[r.code].short, sub: where(H.by[r.code]) + ", " + num(r.products) + " products in stock", t: money(r.value), v: r.value, store: r.code }))} /></Card>}
  </Page>;
}
