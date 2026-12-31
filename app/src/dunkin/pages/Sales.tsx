import { Card, Page, Wide } from "@/components/kit";
import { R, count, dayName, money, place, useS } from "@/dunkin/core";
import { Ranked, Stats } from "@/dunkin/parts";

export function Sales() {
  useS(); const d = R.over!, rows = d.by_store || [], got = rows.filter((r) => r.net != null), net = got.reduce((t, r) => t + Number(r.net), 0), comps = got.reduce((t, r) => t + Number(r.comps || 0), 0), none = rows.length - got.length;
  const states = Array.from(new Set(rows.map((r) => r.state || "No state"))).map((s) => { const all = rows.filter((r) => (r.state || "No state") === s), g = all.filter((r) => r.net != null); return { s, n: all.length, g: g.length, net: g.reduce((t, r) => t + Number(r.net), 0) }; }).sort((a, b) => b.net - a.net);
  const byComps = got.filter((r) => Number(r.comps) > 0).sort((a, b) => Number(b.comps) - Number(a.comps));
  return <Page title="Sales" sub={dayName(d.day) + ", read from Crunchtime"}>
    <Stats items={[["Net sales", got.length ? money(net) : "Not in"], ["Stores reporting", got.length + " of " + rows.length], ["Average store", got.length ? money(net / got.length) : "Not in"], ["Comps and discounts", got.length ? money(comps) : "Not in"]]} />
    <Wide>
      <Card title="Net sales by store" sub={none + (none === 1 ? " open store" : " open stores") + " had no sales in Crunchtime for this day"}><Ranked word="stores" rows={rows.map((r) => ({ k: r.code + r.name, name: r.name || r.code, sub: place(r), t: r.net == null ? "No sales in yet" : money(r.net), v: r.net, store: r.name }))} /></Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="By state" sub="Net sales, and how many stores reported"><Ranked word="states" rows={states.map((x) => ({ k: x.s, name: x.s, sub: x.g + " of " + count(x.n, "store") + " reporting", t: x.g ? money(x.net) : "No sales in yet", v: x.net }))} /></Card>
        <Card className="flex-1" title="Comps and discounts by store" sub="Largest first. Shown, not judged"><Ranked first={5} word="stores" empty="No comps or discounts on file for this day." rows={byComps.map((r) => ({ k: r.code + r.name, name: r.name || r.code, sub: place(r) + (r.net ? ", " + ((100 * Number(r.comps)) / Number(r.net)).toFixed(1) + "% of net sales" : ""), t: money(r.comps), v: r.comps, store: r.name }))} /></Card>
      </div>
    </Wide>
  </Page>;
}
