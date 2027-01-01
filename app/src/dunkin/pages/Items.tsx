// Items: what sold, by dollars or by count, for one day or the last seven, with sales by hour.
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, SubTabs } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, agg, cents, codesArg, count, hour, ids, md, mdY, money, num, scopeLabel, useAsk, useS, wd } from "@/dunkin/core";
import { None, Note, Only, Pending, Ranked, Stats } from "@/dunkin/parts";
import { byHour, open } from "@/dunkin/pages/Today";
import { Categories, Paid, useMixDay } from "@/dunkin/pages/Mix";
import { MenuToday } from "@/dunkin/pages/Menu";
import { OffersTab } from "@/dunkin/pages/Offers";

const TABS = [{ k: "", l: "Items" }, { k: "menu", l: "Menu items today" }, { k: "categories", l: "Categories" }, { k: "paid", l: "How it was paid" }, { k: "offers", l: "Offers" }];

type D = { days?: string[]; stores: number | null; all?: { amount: number; qty: number; items: number }; items?: { item: string; qty: number; amount: number; stores: number; by?: number[] }[]; parts?: { item: string; qty: number; amount: number }[] };
export function Items() {
  useS(); const sub = S.sub === "categories" || S.sub === "paid" || S.sub === "menu" ? S.sub : "", tabs = <SubTabs page="items" tabs={TABS} cur={sub} />, mixDay = useMixDay(sub === "categories" || sub === "paid");
  if (S.sub === "offers") return <Page title="Items" sub={"Offers given away at the register" + (S.scope.type === "all" ? "" : ". All stores together: this isn't split by state") + ". Read from Oracle, one business day at a time"} tabs={<SubTabs page="items" tabs={TABS} cur="offers" />}><OffersTab /></Page>;
  if (sub === "menu") return <Page title="Items" sub="Menu items sold today so far, all stores together. Read from Oracle, one reading at a time" tabs={tabs}><MenuToday /></Page>;
  if (sub) return <Page title="Items" sub={sub === "paid" ? "How the day was paid. Read from Crunchtime" : "Sales by menu category. Read from Crunchtime"} right={mixDay ? <Only t={"Only has " + wd(mixDay) + ", " + md(mixDay)} /> : null} tabs={tabs}>{sub === "paid" ? <Paid /> : <Categories />}</Page>;
  return <List tabs={tabs} />;
}
function List({ tabs }: { tabs: React.ReactNode }) {
  useS(); const [per, setPer] = React.useState("Day"), [by, setBy] = React.useState("Dollars"), I = ids(), a = per === "Day" ? S.day : addD(S.day, -6), z = S.day, any = H.itemDays.some((d) => d >= a && d <= z);
  const q = useAsk<D>("dunkin_items", any ? { p_from: a, p_to: z, p_codes: codesArg() } : null), hq = useAsk<{ rows?: [string, string, number, number, number][] }>("dunkin_hours", H.checks[S.day] ? { p_from: S.day } : null), d = q.d;
  const head = (S.scope.type === "all" ? "" : scopeLabel() + ". ") + (per === "Day" ? wd(S.day, "long") + ", " + mdY(S.day) : md(a) + " to " + md(z)) + ". Read from Crunchtime", right = <Seg o={["Day", "7 days"]} v={per} on={setPer} />;
  if (!any) return <Page title="Items" sub={head} right={right} tabs={tabs}><Card><None t={"Items aren't on file for " + (per === "Day" ? "this day" : "these days") + ". They are on file for " + (H.itemDays.length ? md(H.itemDays[0]) + " to " + md(H.itemDays[H.itemDays.length - 1]) : "no days yet") + "."} /></Card></Page>;
  if (!d) return <Page title="Items" sub={head} right={right} tabs={tabs}><Pending err={q.err} again={q.again} /></Page>;
  const days = d.days || [], t = agg(I, a, z), ha = byHour(hq.d, I, 4), hc = byHour(hq.d, I, 3), hs = ha ? open(ha) : [], busy = ha ? hs.slice().sort((x, y) => ha[y] - ha[x])[0] : undefined, tot = d.all?.amount || 0;
  const items = (d.items || []).slice().sort((x, y) => (by === "Dollars" ? y.amount - x.amount : y.qty - x.qty)), best = (r: { by?: number[] }) => { if (per === "Day" || !r.by || days.length < 2) return ""; const i = r.by.indexOf(Math.max(...r.by)); return days[i] ? "most on " + wd(days[i]) + " " + md(days[i]) : ""; };
  return <Page title="Items" sub={head} right={right} tabs={tabs}>
    <Stats items={[["Checks", num(t.tx), per === "Day" ? undefined : days.length + " days"], ["Average check", cents(t.ticket)], ["Busiest hour", busy != null && ha && ha[busy] > 0 ? hour(busy) : "Not in", wd(S.day, "long") + ", " + mdY(S.day)], ["Stores read", num(d.stores), count(d.all?.items, "item") + " rung"]]} />
    {per !== "Day" && days.length < 7 ? <Note>Items are on file for {days.length} of these 7 days ({days.map((x) => md(x)).join(", ")}), so the totals cover only those days.</Note> : null}
    <Card title="Sales by hour" sub={wd(S.day, "long") + ", " + mdY(S.day) + ". Net sales for the stores in view. Tap a bar for its number"}>{!H.checks[S.day] ? <None t="Sales by hour aren't on file for this day" /> : !ha ? <None t={hq.err || "Loading"} /> : hs.length ? <Columns height={innerWidth < 640 ? 200 : 240} name="Net sales" values={false} fmt={k} data={hs.map((h) => ({ l: hour(h, false), t: hour(h) + " to " + hour((h + 1) % 24), v: Math.max(0, ha[h]), f: money(ha[h]) + ", " + num(hc ? hc[h] : 0) + " checks" }))} /> : <None t="No sales by hour for these stores on this day" />}</Card>
    <Card title="Top items" sub={by === "Dollars" ? "By dollars sold" : "By how many were sold"} right={<Seg o={["Dollars", "Count"]} v={by} on={setBy} />}><Ranked wide key={by + per} word="items" rows={items.slice(0, 60).map((r) => ({ k: r.item, name: r.item, sub: [by === "Dollars" ? num(r.qty) + " sold" : money(r.amount), tot ? ((100 * r.amount) / tot).toFixed(1) + "% of item sales" : "", count(r.stores, "store"), best(r)].filter(Boolean).join(", "), t: by === "Dollars" ? money(r.amount) : num(r.qty), v: by === "Dollars" ? r.amount : r.qty }))} /></Card>
    {(d.parts || []).length ? <Card title="Most-used add-ons" sub="Lines rung under another item: flavors, sizes, extras"><Ranked wide word="add-ons" rows={(d.parts || []).map((r) => ({ k: r.item, name: r.item, sub: Number(r.amount) ? money(r.amount) : "No charge", t: num(r.qty), v: r.qty }))} /></Card> : null}
  </Page>;
}
