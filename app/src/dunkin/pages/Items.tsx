import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg } from "@/components/kit";
import { k } from "@/lib/format";
import { count, dayName, hour, money, num } from "@/dunkin/core";
import { None, Pending, Ranked, Stats, useTab } from "@/dunkin/parts";

type D = { day: string | null; stores: number | null; hours?: { hour: number; amount: number; checks: number }[]; items?: { item: string; qty: number; amount: number; stores: number }[]; parts?: { item: string; qty: number; amount: number }[] };
export function Items() {
  const { d, err } = useTab<D>("items"), [by, setBy] = React.useState("Dollars");
  if (!d) return <Page title="Items" sub="Read from Crunchtime"><Pending err={err} t="items" /></Page>;
  const hrs = d.hours || [], checks = hrs.reduce((t, h) => t + Number(h.checks || 0), 0), amt = hrs.reduce((t, h) => t + Number(h.amount || 0), 0), busy = hrs.slice().sort((a, b) => b.amount - a.amount)[0], items = (d.items || []).slice().sort((a, b) => (by === "Dollars" ? b.amount - a.amount : b.qty - a.qty)), parts = d.parts || [];
  return <Page title="Items" sub={dayName(d.day) + ", read from Crunchtime"}>
    <Stats items={[["Checks", hrs.length ? num(checks) : "Not in"], ["Average check", checks ? "$" + (amt / checks).toFixed(2) : "Not in"], ["Busiest hour", busy && busy.amount > 0 ? hour(busy.hour) : "Not in"], ["Stores read", num(d.stores)]]} />
    <Card title="Sales by hour" sub="All stores together, net sales. Tap a bar for its number">{hrs.length ? <Columns height={innerWidth < 640 ? 200 : 240} name="Net sales" values={false} fmt={k} data={hrs.map((h) => ({ l: hour(h.hour, false), t: hour(h.hour) + " to " + hour((h.hour + 1) % 24), v: Math.max(0, Number(h.amount) || 0), f: money(h.amount) + ", " + num(h.checks) + " checks" }))} /> : <None t="Nothing loaded yet." />}</Card>
    <Card title="Top items" sub={by === "Dollars" ? "By dollars sold" : "By how many were sold"} right={<Seg o={["Dollars", "Count"]} v={by} on={setBy} />}><Ranked wide key={by} word="items" rows={items.map((r) => ({ k: r.item, name: r.item, sub: by === "Dollars" ? num(r.qty) + " sold, " + count(r.stores, "store") : money(r.amount) + ", " + count(r.stores, "store"), t: by === "Dollars" ? money(r.amount) : num(r.qty), v: by === "Dollars" ? r.amount : r.qty }))} /></Card>
    {parts.length ? <Card title="Most-used add-ons" sub="Lines rung under another item: flavors, sizes, extras"><Ranked wide word="add-ons" rows={parts.map((r) => ({ k: r.item, name: r.item, sub: Number(r.amount) ? money(r.amount) : "No charge", t: num(r.qty), v: r.qty }))} /></Card> : null}
  </Page>;
}
