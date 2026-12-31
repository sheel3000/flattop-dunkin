import { Card, Page } from "@/components/kit";
import { count, dayName, money, num, place } from "@/dunkin/core";
import { Note, Pending, Ranked, Stats, useTab } from "@/dunkin/parts";

type Row = { name: string; city: string | null; state: string | null; pct: number | null; cost: number; hours: number; people: number; ot: number };
type D = { day: string | null; net: number | null; total?: { cost: number; hours: number; ot: number; stores: number }; stores?: Row[] };
export function Labor() {
  const { d, err } = useTab<D>("labor");
  if (!d) return <Page title="Labor" sub="Read from Crunchtime"><Pending err={err} t="labor" /></Page>;
  const t = d.total, pct = t && Number(d.net) > 0 ? ((100 * t.cost) / Number(d.net)).toFixed(1) + "%" : "Not in";
  return <Page title="Labor" sub={dayName(d.day) + ", read from Crunchtime"}>
    <Stats items={[["Labor of net sales", pct], ["Labor dollars", money(t?.cost)], ["Hours worked", num(t?.hours)], ["Overtime hours", num(t?.ot)]]} />
    <Note>Store totals only. No names or employee numbers are kept. Nothing here is judged yet: no labor targets are set.</Note>
    <Card title="Labor by store" sub={"Highest share of sales first. " + num(t?.stores) + " stores had clock-ins. Shown, not judged: no targets set yet."}><Ranked wide color="var(--fu-normal)" word="stores" rows={(d.stores || []).map((r) => ({ k: r.name, name: r.name, sub: [place(r), count(r.hours, "hour"), r.people + (r.people === 1 ? " person" : " people"), Number(r.ot) ? r.ot + " overtime hours" : ""].filter(Boolean).join(", "), t: r.pct == null ? money(r.cost) : r.pct + "%", v: r.pct == null ? 0 : r.pct, store: r.name }))} /></Card>
  </Page>;
}
