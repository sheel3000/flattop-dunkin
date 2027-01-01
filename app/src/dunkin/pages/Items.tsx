// Items: what sold, by dollars or by count, for one day or the last seven, with sales by hour.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, SubTabs, Tag, Info } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, agg, cents, codesArg, count, hour, ids, md, mdY, money, num, scopeLabel, useAsk, useS, wd } from "@/dunkin/core";
import { None, Only, Pending, Ranked, Stats } from "@/dunkin/parts";
import { Tags } from "@/dunkin/parts2";
import { byHour, open } from "@/dunkin/pages/Today";
import { Categories, Paid, useMixDay } from "@/dunkin/pages/Mix";
import { MenuToday } from "@/dunkin/pages/Menu";
import { OffersTab } from "@/dunkin/pages/Offers";

const TABS = [{ k: "", l: "Items" }, { k: "menu", l: "Menu items today" }, { k: "categories", l: "Categories" }, { k: "paid", l: "How it was paid" }, { k: "offers", l: "Offers" }];

type D = { days?: string[]; stores: number | null; all?: { amount: number; qty: number; items: number }; items?: { item: string; qty: number; amount: number; stores: number; by?: number[] }[]; parts?: { item: string; qty: number; amount: number }[] };
export function Items() {
  useS(); const sub = S.sub === "categories" || S.sub === "paid" || S.sub === "menu" ? S.sub : "", tabs = <SubTabs page="items" tabs={TABS} cur={sub} />, mixDay = useMixDay(sub === "categories" || sub === "paid");
  if (S.sub === "offers") return <Page title="Items" sub="Offers given away at the register" tags={<Tags><Tag icon="store">All stores together</Tag></Tags>} info={["Read from Oracle's Discounts report, one business day at a time.", ["All stores together", "The report isn't split by store or by state here."]]} tabs={<SubTabs page="items" tabs={TABS} cur="offers" />}><OffersTab /></Page>;
  if (sub === "menu") return <Page title="Items" sub="Menu items sold today so far" info={["Read from Oracle, one reading at a time. It is not a running count.", ["All stores together", "Oracle's sales mix isn't split by store in this reading. Nothing is judged."]]} tabs={tabs}><MenuToday /></Page>;
  if (sub) return <Page title="Items" sub={sub === "paid" ? "How the day was paid" : "Sales by menu category"} info={["Read from Crunchtime's accounts for the newest day on file.", S.scope.type === "all" ? "" : ["All stores together", "Crunchtime's account lines aren't split by state here yet."]]} tags={<Tags>{mixDay ? <Only t={"Only has " + wd(mixDay) + ", " + md(mixDay)} /> : null}{S.scope.type === "all" ? null : <Tag icon="store">All stores together</Tag>}</Tags>} tabs={tabs}>{sub === "paid" ? <Paid /> : <Categories />}</Page>;
  return <List tabs={tabs} />;
}
const INFO = ["Read from Crunchtime, for the stores in view."];
function List({ tabs }: { tabs: React.ReactNode }) {
  useS(); const [per, setPer] = React.useState("Day"), [by, setBy] = React.useState("Dollars"), I = ids(), a = per === "Day" ? S.day : addD(S.day, -6), z = S.day, any = H.itemDays.some((d) => d >= a && d <= z);
  const q = useAsk<D>("dunkin_items", any ? { p_from: a, p_to: z, p_codes: codesArg() } : null), hq = useAsk<{ rows?: [string, string, number, number, number][] }>("dunkin_hours", H.checks[S.day] ? { p_from: S.day } : null), d = q.d;
  const head = (S.scope.type === "all" ? "" : scopeLabel() + ". ") + (per === "Day" ? wd(S.day, "long") + ", " + mdY(S.day) : md(a) + " to " + md(z)), right = <Seg o={["Day", "7 days"]} v={per} on={setPer} />;
  if (!any) return <Page title="Items" sub={head} info={INFO} right={right} tabs={tabs}><Card><None icon="calendar" t={"Items aren't on file for " + (per === "Day" ? "this day" : "these days")} s={"They are on file for " + (H.itemDays.length ? md(H.itemDays[0]) + " to " + md(H.itemDays[H.itemDays.length - 1]) : "no days yet") + "."} /></Card></Page>;
  if (!d) return <Page title="Items" sub={head} info={INFO} right={right} tabs={tabs}><Pending err={q.err} again={q.again} /></Page>;
  const days = d.days || [], t = agg(I, a, z), ha = byHour(hq.d, I, 4), hc = byHour(hq.d, I, 3), hs = ha ? open(ha) : [], busy = ha ? hs.slice().sort((x, y) => ha[y] - ha[x])[0] : undefined, tot = d.all?.amount || 0;
  const items = (d.items || []).slice().sort((x, y) => (by === "Dollars" ? y.amount - x.amount : y.qty - x.qty)), best = (r: { by?: number[] }) => { if (per === "Day" || !r.by || days.length < 2) return ""; const i = r.by.indexOf(Math.max(...r.by)); return days[i] ? wd(days[i]) + " " + md(days[i]) : ""; };
  return <Page title="Items" sub={head} info={INFO} right={right} tabs={tabs}>
    <Stats items={[["Checks", num(t.tx), per === "Day" ? undefined : days.length + " days"], ["Average check", cents(t.ticket)], ["Busiest hour", busy != null && ha && ha[busy] > 0 ? hour(busy) : "Not in", wd(S.day, "long") + ", " + mdY(S.day)], ["Stores read", num(d.stores), count(d.all?.items, "item") + " rung"]]} />
    {per !== "Day" && days.length < 7 ? <Tags><Tag icon="calendar">Items on file for {days.length} of these 7 days</Tag><Info t="the days on file" b={["Items are on file for " + days.length + " of these 7 days (" + days.map((x) => md(x)).join(", ") + "), so the totals cover only those days."]} className="-my-1" /></Tags> : null}
    <Card title="Sales by hour" sub={wd(S.day, "long") + ", " + md(S.day)} info={["Net sales for the stores in view, hour by hour. Tap a bar for its dollars and checks."]}>{!H.checks[S.day] ? <None t="Sales by hour aren't on file for this day" /> : !ha ? <None t={hq.err || "Loading"} /> : hs.length ? <Columns height={innerWidth < 640 ? 200 : 240} name="Net sales" latest={false} fmt={k} data={hs.map((h) => ({ l: hour(h, false), t: hour(h) + " to " + hour((h + 1) % 24) + ": " + num(hc ? hc[h] : 0) + " checks", v: Math.max(0, ha[h]), f: money(ha[h]) }))} /> : <None t="No sales by hour for these stores on this day" />}</Card>
    <Card title="Top items" sub={per === "Day" ? "Tap one for the rest of its numbers" : "Tap one for its best day and the rest"} info={[by === "Dollars" ? "Ranked by dollars sold." : "Ranked by how many were sold.", "The gray percent is the item's share of item sales in dollars."]} right={<Seg o={["Dollars", "Count"]} v={by} on={setBy} />}><Ranked wide key={by + per} whole={by === "Dollars" && tot ? { n: "All item sales", v: tot } : undefined} word="items" rows={items.slice(0, 60).map((r) => ({ k: r.item, name: r.item, sub: by === "Dollars" ? num(r.qty) + " sold" : money(r.amount), side: tot ? ((100 * r.amount) / tot).toFixed(1) + "%" : undefined, more: ([["Sold", num(r.qty)], ["Dollars", money(r.amount)], ["Share of item sales", tot ? ((100 * r.amount) / tot).toFixed(1) + "%" : "Not in"], ["Stores", num(r.stores)], best(r) ? ["Best day", best(r)] : null].filter(Boolean) as [string, string][]), t: by === "Dollars" ? money(r.amount) : num(r.qty), v: by === "Dollars" ? r.amount : r.qty }))} /></Card>
    {(d.parts || []).length ? <Card title="Most-used add-ons" sub="Flavors, sizes and extras" info={["Lines rung under another item: flavors, sizes, extras. By how many times each was rung."]}><Ranked wide word="add-ons" rows={(d.parts || []).map((r) => ({ k: r.item, name: r.item, sub: Number(r.amount) ? money(r.amount) : "No charge", t: num(r.qty), v: r.qty }))} /></Card> : null}
  </Page>;
}
