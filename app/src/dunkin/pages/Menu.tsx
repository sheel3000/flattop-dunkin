// Menu items sold today so far, from Oracle's sales mix: all stores together, one reading.
import * as React from "react";
import { Card, Chip } from "@/components/kit";
import { cents, count, md, money, num, useAsk, wd } from "@/dunkin/core";
import { Find, NotLoaded, Note, Only, Ranked, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { clock } from "@/dunkin/pages/SoFar";

type Item = { group: string; family: string; name: string; net: number; discounts: number; qty: number; price: number | null };
type Mix = { day: string | null; read_at: string | null; total?: { net: number; gross: number; discounts: number; qty: number; items: number }; groups?: { name: string; net: number; discounts: number; qty: number }[]; families?: { group: string; name: string; net: number; discounts: number; qty: number }[]; items?: Item[] };
const share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in"), nm = (s: string) => String(s || "").trim() || "Not named";
const COLS: TC<Item>[] = [{ k: "qty", l: "Sold", get: (r) => r.qty, fmt: (v) => num(v), phone: true }, { k: "net", l: "Net sales", s: "Net", get: (r) => r.net, fmt: (v) => money(v), phone: true }, { k: "price", l: "Average price", get: (r) => r.price, fmt: (v) => cents(v) }, { k: "discounts", l: "Discounts", get: (r) => r.discounts, fmt: (v) => money(v) }];
export function MenuToday() {
  const q = useAsk<Mix>("dunkin_orc", { p_what: "mix" }), [find, setFind] = React.useState(""), [g, setG] = React.useState(""), d = q.d;
  if (!d && !q.err) return <Wait h={320} />;
  if (!d || !d.day || !(d.items || []).length) return <NotLoaded title="Menu items today" what="This comes from Oracle's sales mix report: every menu item sold today, with its family and group. It will show here by itself once that reading is in the database." />;
  const T = d.total, net = T?.net || 0, fams = (d.families || []).filter((x) => Number(x.net)), G = d.groups || [], groups = G.filter((x) => Number(x.net)).map((x) => nm(x.name)), free = G.filter((x) => !Number(x.net) && Number(x.qty)), t = find.trim().toLowerCase(), items = (d.items || []).filter((x) => (!g || nm(x.group) === g) && (!t || (x.name + " " + x.family + " " + x.group).toLowerCase().includes(t)));
  return <>
    <div className="flex flex-wrap items-center gap-2"><Only t={"Only has " + wd(d.day) + ", " + md(d.day)} /><span className="text-[14px] text-muted-foreground">Read from Oracle at {clock(d.read_at)}. One reading, not a running count</span></div>
    <Stats items={[["Net sales so far", money(T?.net)], ["Items sold", num(T?.qty), count(T?.items, "menu item") + " rung"], ["Discounts", money(T?.discounts), "as Oracle has them, negative"], ["Before discounts", money(T?.gross)]]} />
    <Note>All stores together: Oracle's sales mix isn't split by store in this reading. Nothing is judged.</Note>
    <Card title="By family" sub="Net sales by Oracle's menu families, with the group each belongs to"><Ranked wide first={10} word="families" empty="No families in this reading." rows={fams.map((x) => ({ k: x.group + x.name, name: nm(x.name), sub: [nm(x.group), share(x.net, net) + " of net sales", num(x.qty) + " sold", Number(x.discounts) ? money(x.discounts) + " in discounts" : ""].filter(Boolean).join(", "), t: money(x.net), v: x.net }))} />
      {free.length ? <p className="pt-2 text-[14px] text-muted-foreground">No sales value, so not in the bars: {free.map((x) => nm(x.name) + " (" + num(x.qty) + " rung)").join(", ")}. These are lines rung with no price, such as add-ons and placeholders.</p> : null}</Card>
    <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">Menu items</h2><p className="text-[14px] text-muted-foreground">{(d.items || []).length >= 400 ? "The 400 biggest items by net sales. " : ""}Tap a heading to sort. Average price is sales before discounts for each one sold</p></div>
      <Find v={find} on={setFind} t="Find a menu item" />
      <div role="group" aria-label="Group" className="no-bar -mx-1 flex gap-1.5 overflow-x-auto px-1">{[""].concat(groups).map((x) => <Chip key={x} on={g === x} onClick={() => setG(x)}>{x || "All"}</Chip>)}</div></div>
      <SortTable key={g + t} rows={items} cols={COLS} id={(r) => r.group + "|" + r.family + "|" + r.name} name={(r) => nm(r.name)} sub={(r) => nm(r.family) + ", " + nm(r.group)} nameL="Menu item" first="net" word="items" /></Card>
  </>;
}
