import { Card, Page, SubTabs } from "@/components/kit";
import { H, S, codesArg, count, money, num, scopeLabel, useAsk, useS, where } from "@/dunkin/core";
import { Note, Pending, Ranked, Stats } from "@/dunkin/parts";

type D = { value: number | null; stores: number | null; below: number | null; lines: number | null; below_value: number | null; pulled?: string | null; categories?: { category: string; products: number; value: number }[]; products?: { product: string; category: string; qty: number; unit: string | null; stores: number; low: number | null; high: number | null; value: number }[]; by_store?: { code: string; products: number; value: number }[] };
const TABS = [{ k: "", l: "Categories" }, { k: "products", l: "Products" }, { k: "stores", l: "Stores" }];
const each = (r: { low: number | null; high: number | null }) => (r.low && r.high && r.high > r.low * 1.02 ? "$" + Number(r.low).toFixed(2) + " to $" + Number(r.high).toFixed(2) + " each" : "");
export function Stock() {
  useS(); const { d, err, again } = useAsk<D>("dunkin_stock", { p_codes: codesArg() }), sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", pre = S.scope.type === "all" ? "" : scopeLabel() + ". ";
  if (!d) return <Page title="Stock" sub={pre + "Read from Crunchtime"}><Pending err={err} again={again} /></Page>;
  const when = d.pulled ? new Date(d.pulled).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return <Page title="Stock" sub={pre + "On hand now" + (when ? ", read from Crunchtime " + when : ", read from Crunchtime")} tabs={<SubTabs page="stock" tabs={TABS} cur={sub} />}>
    <Stats items={[[S.scope.type === "all" ? "On hand, all stores" : "On hand", money(d.value)], ["Stores read", num(d.stores)], ["Average store", d.stores && d.value != null ? money(d.value / d.stores) : "Not in"], ["Lines below zero", num(d.below), "of " + num(d.lines) + " lines"]]} />
    <Note>This is Crunchtime's running stock (deliveries in, sales out), not a count. {num(d.below)} lines sit below zero, worth {money(d.below_value)}, so treat the totals as rough until counts are in.</Note>
    {sub === "" ? <Card title="By category" sub="Dollars on the shelf, from Crunchtime's running stock"><Ranked wide first={14} word="categories" rows={(d.categories || []).map((r) => ({ k: r.category, name: r.category, sub: count(r.products, "product"), t: money(r.value), v: r.value }))} /></Card>
      : sub === "products" ? <Card title="Biggest products on hand" sub={S.scope.type === "all" ? "Across all stores" : "Across the stores in view"}><Ranked wide word="products" rows={(d.products || []).map((r) => ({ k: r.product + r.category, name: r.product, sub: [r.category, (num(r.qty) + " " + (r.unit || "")).trim(), count(r.stores, "store"), each(r)].filter(Boolean).join(", "), t: money(r.value), v: r.value }))} /></Card>
      : <Card title="By store" sub="Dollars on hand at each store"><Ranked wide word="stores" rows={(d.by_store || []).filter((r) => H.by[r.code]).map((r) => ({ k: r.code, name: H.by[r.code].short, sub: where(H.by[r.code]) + ", " + num(r.products) + " products in stock", t: money(r.value), v: r.value, store: r.code }))} /></Card>}
  </Page>;
}
