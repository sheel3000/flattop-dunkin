// Menu items sold today so far, from Oracle's sales mix: all stores together, one reading.
import * as React from "react";
import { Card, Chip, Tag } from "@/components/kit";
import { lead } from "@/components/takeaway";
import { cents, count, money, num, useAsk } from "@/dunkin/core";
import { Find, NotLoaded, Ranked, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { TableCard, Tags } from "@/dunkin/parts2";
import { clock, dateAt, today, weekday } from "@/dunkin/oracle";

type Item = { group: string; family: string; name: string; net: number; discounts: number; qty: number; price: number | null };
type Mix = { day: string | null; read_at: string | null; total?: { net: number; gross: number; discounts: number; qty: number; items: number }; groups?: { name: string; net: number; discounts: number; qty: number }[]; families?: { group: string; name: string; net: number; discounts: number; qty: number }[]; items?: Item[] };
const share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in"), nm = (s: string) => String(s || "").trim() || "Not named";
const COLS: TC<Item>[] = [{ k: "qty", l: "Sold", get: (r) => r.qty, fmt: (v) => num(v), phone: true }, { k: "net", l: "Net sales", s: "Net", get: (r) => r.net, fmt: (v) => money(v), phone: true, bar: true, adds: true }, { k: "price", l: "Average price", get: (r) => r.price, fmt: (v) => cents(v) }, { k: "discounts", l: "Discounts", get: (r) => r.discounts, fmt: (v) => money(v) }];
export function MenuToday() {
  const q = useAsk<Mix>("dunkin_orc", { p_what: "mix" }), [find, setFind] = React.useState(""), [g, setG] = React.useState(""), d = q.d;
  if (!d && !q.err) return <Wait h={320} />;
  if (!d || !d.day || !(d.items || []).length) return <NotLoaded title="Menu items today" what="This comes from Oracle's sales mix report: every menu item sold today, with its family and group. It will show here by itself once that reading is in the database." />;
  const whole = dateAt(d.read_at) > d.day, old = d.day !== today(), T = d.total, net = T?.net || 0, fams = (d.families || []).filter((x) => Number(x.net)), G = d.groups || [], groups = G.filter((x) => Number(x.net)).map((x) => nm(x.name)), free = G.filter((x) => !Number(x.net) && Number(x.qty)), t = find.trim().toLowerCase(), items = (d.items || []).filter((x) => (!g || nm(x.group) === g) && (!t || (x.name + " " + x.family + " " + x.group).toLowerCase().includes(t)));
  return <>
    <Tags><Tag icon="clock">{old ? (whole ? "All of " : "") + weekday(d.day) + ", read " : "One reading, "}{clock(d.read_at)}</Tag><Tag icon="store">All stores together</Tag></Tags>
    <Stats items={[[whole ? weekday(d.day) + " net sales" : "Net sales so far", money(T?.net)], ["Items sold", num(T?.qty), count(T?.items, "menu item") + " rung"], ["Discounts", money(T?.discounts), undefined], ["Before discounts", money(T?.gross)]]} />
    <Card title="By family" say={lead(fams.map((x) => ({ k: nm(x.name), v: Number(x.net) })), (t) => t.k + " brought in the most")} sub="Tap one for what it sold and its discounts" info={["Net sales by Oracle's menu families, with the group each belongs to. The gray percent is the share of net sales.", "Discounts are as Oracle has them, negative.", free.length ? ["No sales value, so not in the bars", free.map((x) => nm(x.name) + " (" + num(x.qty) + " rung)").join(", ") + ". These are lines rung with no price, such as add-ons and placeholders."] : "", "Nothing is judged."]}><Ranked wide first={innerWidth < 640 ? 6 : 10} whole={{ n: "All net sales", v: net }} word="families" empty="No families in this reading." rows={fams.map((x) => ({ k: x.group + x.name, name: nm(x.name), sub: nm(x.group), side: share(x.net, net), more: [["Share of net sales", share(x.net, net)], ["Sold", num(x.qty)], ["Discounts", Number(x.discounts) ? money(x.discounts) : "None"], ["Group", nm(x.group)]] as [string, string][], t: money(x.net), v: x.net }))} /></Card>
    <TableCard title="Menu items" sub={(d.items || []).length >= 400 ? "The 400 biggest by net sales" : count((d.items || []).length, "menu item")} info={["Tap a heading to sort.", "Average price is sales before discounts for each one sold."]} tools={<><Find v={find} on={setFind} t="Find a menu item" />
      <div role="group" aria-label="Group" className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1">{[""].concat(groups).map((x) => <Chip key={x} on={g === x} onClick={() => setG(x)}>{x || "All"}</Chip>)}</div></>}>
      <SortTable key={g + t} rows={items} cols={COLS} id={(r) => r.group + "|" + r.family + "|" + r.name} name={(r) => nm(r.name)} sub={(r) => nm(r.family) + ", " + nm(r.group)} nameL="Menu item" first="net" show={innerWidth < 640 ? 10 : 20} word="items" turn /></TableCard>
  </>;
}
