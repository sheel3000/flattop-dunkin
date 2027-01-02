// Items: what sold, by dollars or by count, for the day, week, month or range picked, beside matching days before, with sales by hour.
// The item lines are on file for some days only, so every total says for how many, and a change counts only days on file on both sides (dunkin_items_span).
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Page, Seg, SubTabs, Tag, Tile, Tiles } from "@/components/kit";
import { lead } from "@/components/takeaway";
import { k } from "@/lib/format";
import { H, S, cents, chg, count, hour, md, mdY, money, num, scopeLabel, set, useAsk, usePeriod, useS, wd } from "@/dunkin/core";
import { None, Pending, Ranked } from "@/dunkin/parts";
import { Tags } from "@/dunkin/parts2";
import { Against, NoDays, OnFile, SidePick, beforeWord, fair, pctUp, stateArg, useSides } from "@/dunkin/spans";
import { open } from "@/dunkin/pages/Today";
import { Categories, Paid } from "@/dunkin/pages/Mix";
import { MenuToday } from "@/dunkin/pages/Menu";
import { OffersTab } from "@/dunkin/pages/Offers";
import { AddOns } from "@/dunkin/pages/AddOns";
import { OffersBring } from "@/dunkin/pages/OffersBring";

const TABS = [{ k: "", l: "Items" }, { k: "menu", l: "Menu items today" }, { k: "categories", l: "Categories" }, { k: "paid", l: "How it was paid" }, { k: "offers", l: "Offers" }, { k: "addons", l: "Add-ons" }, { k: "bring", l: "What they bring" }];

export type Span = { on_file?: { first: string | null; last: string | null; days: number } | null; /** [day, stores with item lines, stores that traded, item dollars] */ days: [string, number, number, number][]; store_days: number; stores: number; sales: { net: number | null; checks: number | null; average: number | null; days: number };
  all: { amount: number; qty: number; items: number }; cmp: { days: number; store_days: number; cmp_store_days: number; same_days: boolean; stores: number; amount: number; was: number } | null;
  /** [item, category, sold, dollars, dollars on matching days, dollars then, sold on matching days, sold then, stores, best day, its dollars a store] */ items: [string, string, number, number, number, number, number, number, number | null, string | null, number | null][];
  /** [category, dollars, sold, dollars on matching days, dollars then, items] */ kinds: [string, number, number, number, number, number][]; parts: [string, number, number][] };
/** What sold over the stretch picked, beside the one before or a year before */
/** About as many stores traded on both sides. Christmas Day had 32 stores open: an average of those against an average of 100 says nothing about what sells */
const alike = (c: Span["cmp"]) => !!c && c.cmp_store_days > 0 && c.store_days / c.cmp_store_days > 0.8 && c.store_days / c.cmp_store_days < 1.25;
export const useSold = () => { const p = usePeriod(), q = useSides<Span>("dunkin_items_span", p, { p_state: stateArg() }, (d) => fair(d.cmp?.days, d.days.length) && alike(d.cmp)); return { p, q }; };
/** The days some stores have no item lines for: "46 of 103 stores on 14 days" */
export const someStores = (d: Span) => { const L = d.days.filter((x) => x[1] < 0.95 * x[2]); if (!L.length) return ""; const a = Math.min(...L.map((x) => x[1])), z = Math.max(...L.map((x) => x[2])); return num(a) + " of " + num(z) + " stores" + (d.days.length > 1 ? " on " + (L.length === d.days.length ? "these days" : count(L.length, "day")) : ""); };
export const SoldTags = ({ d, of }: { d: Span; of: number }) => { const s = someStores(d); return d.days.length < of || s ? <Tags><OnFile n={d.days.length} of={of} />{s ? <Tag icon="store">Items from {s}</Tag> : null}</Tags> : null; };
export const MATCH: [string, string] = ["How a change is worked out", "For one store a day, on matching days only: days with items on file on both sides, for the same groups of stores. It shows when those are at least half of the days on file here."];

/** Menu items today is a live reading of today, so it has no picker. Everything else answers for the days picked */
export function Items() {
  useS(); if (S.sub === "bring") return <Page title="Items" sub="What each offer gave away in a year, and whether more people came" info={["Oracle's offers day by day, beside Crunchtime's visits. All stores together.", "It doesn't follow the days picked: it takes a year to say anything."]} tabs={<SubTabs page="items" tabs={TABS} cur="bring" />}><OffersBring /></Page>;
  if (S.sub !== "menu") return <Dated />;
  return <Page title="Items" sub="Menu items, from the latest reading" info={["Read from Oracle, one reading at a time. It is not a running count.", ["Another day", "Past days, weeks and months are on Items. This reading is only ever for today."], ["All stores together", "Oracle's sales mix isn't split by store in this reading. Nothing is judged."]]} tabs={<SubTabs page="items" tabs={TABS} cur="menu" />}><MenuToday /></Page>;
}
function Dated() {
  const p = usePeriod(), sub = S.sub === "categories" || S.sub === "paid" || S.sub === "offers" || S.sub === "addons" ? S.sub : "", tabs = <SubTabs page="items" tabs={TABS} cur={sub} />, mine = S.scope.type === "all" ? "" : scopeLabel() + ". ", all = <Tags><Tag icon="store">All stores together</Tag></Tags>, to = p.partial && p.k !== "day" ? ", through " + md(p.last || p.to) : "";
  if (sub === "offers") return <Page title="Items" sub={"Offers given away at the register, " + p.label + to} tags={all} info={["Read from Oracle's Discounts report, one business day at a time.", ["All stores together", "The report isn't split by store or by state here."]]} tabs={tabs}><OffersTab /></Page>;
  if (sub === "paid") return <Page title="Items" sub={"How guests paid, " + p.label} tags={all} tabs={tabs}><Paid /></Page>;
  if (sub === "categories") return <Page title="Items" sub={mine + "Sales by menu category, " + p.label + to} tabs={tabs}><Categories /></Page>;
  if (sub === "addons") return <Page title="Items" sub={mine + "How often a drink goes out with food or a donut"} info={["Read from the register's single checks and kept as totals: nothing about one guest or one person.", "For the days picked when a week or more of them is on file."]} tabs={tabs}><AddOns p={p} /></Page>;
  return <List tabs={tabs} />;
}
const INFO = ["Read from Crunchtime, for the stores in view. Totals are for the days on file only.", MATCH];
/** The hour by whose end half of the day's sales are in: "Half of the day's sales are in by 11 AM". Counted from midnight, over the hours on file */
export function halfBy(v: number[]): string | null { const T = v.reduce((t, x) => t + Math.max(0, x), 0); if (!(T > 0)) return null; let t = 0, h = 0; while (h < v.length && t < T / 2 - 1e-9) t += Math.max(0, v[h++]); return h > 0 && h < 24 ? "Half of the day's sales are in by " + hour(h) : null; }
type Hours = { days: number; store_days: number; rows: [number, number, number][] };
function List({ tabs }: { tabs: React.ReactNode }) {
  const { p, q } = useSold(), [by, setBy] = React.useState("Dollars"), hq = useAsk<Hours>("dunkin_hours_span", { p_from: p.from, p_to: p.to, p_state: stateArg() }), d = q.d, one = p.days === 1;
  const head = (S.scope.type === "all" ? "" : scopeLabel() + ". ") + (one ? wd(p.to, "long") + ", " + mdY(p.to) : p.label) + (p.partial && !one ? ", through " + md(p.last || p.to) : ""), page = (c: React.ReactNode) => <Page title="Items" sub={head} info={INFO} right={<SidePick q={q} />} tabs={tabs}>{c}</Page>;
  if (!d) return page(<Pending err={q.err} again={q.again} />);
  // sales by hour are on file for more days than the items are, so they have their own count of days
  const hr = Array.from({ length: 24 }, (_, h) => hq.d?.rows.find((r) => r[0] === h) || [h, 0, 0]), hs = hq.d ? open(hr.map((r) => r[1])) : [], n = Math.max(1, hq.d?.days || 1), busy = hs.slice().sort((x, y) => hr[y][1] - hr[x][1])[0];
  const hours = <Card title="Sales by hour" say={hq.d && hs.length && hq.d.days >= p.days ? halfBy(hr.map((r) => r[1])) : null} sub={one ? wd(p.to, "long") + ", " + md(p.to) : "An average day"} tags={hq.d ? <OnFile n={hq.d.days} of={p.days} /> : undefined} info={["Net sales for the stores in view, hour by hour" + (one ? "." : ", added up over the days on file and shared out over them.") + " Tap a bar for its dollars and checks."]}>{!hq.d ? <None t={hq.err || "Loading"} /> : hs.length ? <Columns height={innerWidth < 640 ? 200 : 240} name="Net sales" latest={false} fmt={k} data={hs.map((h) => ({ l: hour(h, false), t: hour(h) + " to " + hour((h + 1) % 24) + ": " + num(hr[h][2] / n) + " checks", v: Math.max(0, hr[h][1] / n), f: money(hr[h][1] / n) }))} /> : <None t={"Sales by hour aren't on file for " + (one ? "this day" : "these days")} />}</Card>;
  if (!d.days.length) return page(<><Card><NoDays what="Items" f={d.on_file} p={p} /></Card>{hours}</>);
  const tot = d.all.amount, c = q.side ? d.cmp : null, vs = q.with?.label || "", items = d.items.slice().sort((x, y) => (by === "Dollars" ? y[3] - x[3] : y[2] - x[2])), up = (r: Span["items"][number]) => (c ? (by === "Dollars" ? (r[5] >= 50 ? pctUp(r[4], r[5]) : null) : r[7] >= 20 ? pctUp(r[6], r[7]) : null) : null), fresh = (r: Span["items"][number]) => !!c && !r[5] && !r[7] && r[4] > 0;
  const perDay = d.days.map((x) => ({ k: wd(x[0], "long") + ", " + md(x[0]), v: x[3] / Math.max(1, x[1]) })), top = items.length > 1 ? lead(items.slice(0, 2).map((r) => ({ k: r[0], v: by === "Dollars" ? r[3] : r[2] })), (x) => x.k + (by === "Dollars" ? " brings in the most" : " sells the most")) : null;
  return page(<>
    <SoldTags d={d} of={p.days} />
    <Tiles n={4}><Tile l="Item sales" v={money(tot)} d={one ? count(d.stores, "store") : "over " + count(d.days.length, "day") + " on file"} /><Tile l="A store a day" v={money(tot / Math.max(1, d.store_days))} d={c ? <Against v={pctUp(c.amount, c.was)} on={vs} /> : q.d?.cmp && !alike(q.d.cmp) ? "too few stores open the " + beforeWord(p.k).toLowerCase() + " to compare" : "no matching days on file"} /><Tile l="Average check" v={cents(d.sales.average)} d={num(d.sales.checks) + " checks" + (one ? "" : ", " + count(d.sales.days, "day"))} /><Tile l="Busiest hour" v={busy != null && hr[busy][1] > 0 ? hour(busy) : "Not in"} d={one || !hs.length ? undefined : "on an average day"} /></Tiles>
    {d.days.length > 1 ? <Card title="Item sales by day" say={d.days.length < p.days || someStores(d) ? null : lead(perDay, (x) => "The best day was " + x.k)} sub="For one store, on the days on file" info={["Item dollars divided by the stores with items on file that day, so a day with fewer stores on file still compares.", "Tap a bar for that day."]}><Columns height={innerWidth < 640 ? 190 : 220} name="Item sales, a store" fmt={k} onSel={(i) => { if (H.all.includes(d.days[i][0])) set({ day: d.days[i][0] }); }} data={d.days.map((x) => ({ l: wd(x[0]).slice(0, 2), l2: String(Number(x[0].slice(8))), t: wd(x[0]) + ", " + md(x[0]) + ": " + count(x[1], "store"), v: Math.max(0, x[3] / Math.max(1, x[1])), f: money(x[3] / Math.max(1, x[1])) }))} /></Card> : null}
    {hours}
    <Card title="Top items" say={top} sub={c ? "Change is on " + vs + (c.days < d.days.length ? ", " + count(c.days, "matching day") : "") : one ? "Tap one for the rest of its numbers" : "Tap one for its best day and the rest"} info={[by === "Dollars" ? "Ranked by dollars sold." : "Ranked by how many were sold.", c ? "The gray number is the change for one store a day on matching days." : "The gray percent is the item's share of item sales in dollars.", MATCH]} right={<Seg o={["Dollars", "Count"]} v={by} on={setBy} />}><Ranked wide key={by + p.from + p.to} whole={by === "Dollars" && tot ? { n: "All item sales", v: tot } : undefined} word="items" rows={items.slice(0, 60).map((r) => { const g = up(r), share = tot ? ((100 * r[3]) / tot).toFixed(1) + "%" : "Not in"; return { k: r[0], name: r[0], sub: by === "Dollars" ? num(r[2]) + " sold" : money(r[3]) + " in sales", side: c ? (g != null ? chg(g) : fresh(r) ? "New" : undefined) : tot ? share : undefined, more: ([["Sold", num(r[2])], ["Dollars", money(r[3])], ["Share of item sales", share], r[8] != null ? ["Stores", num(r[8])] : null, r[9] && !one ? ["Best day", wd(r[9]) + " " + md(r[9])] : null, c ? ["Matching days now", money(r[4])] : null, c ? ["Then", money(r[5])] : null].filter(Boolean) as [string, string][]), t: by === "Dollars" ? money(r[3]) : num(r[2]), v: by === "Dollars" ? r[3] : r[2] }; })} /></Card>
    {d.parts.length ? <Card title="Most-used add-ons" sub="Flavors, sizes and extras" info={["Lines rung under another item: flavors, sizes, extras. By how many times each was rung."]}><Ranked wide word="add-ons" rows={d.parts.map((r) => ({ k: r[0], name: r[0], sub: Number(r[2]) ? money(r[2]) : "No charge", t: num(r[1]), v: r[1] }))} /></Card> : null}
  </>);
}
