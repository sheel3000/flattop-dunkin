// Buying > Food cost: what the stores bought next to what they sold, for the day, week, month or range picked, against the owner's 28% line (dunkin_food_between).
// A whole month comes to the same numbers as dunkin_food. Food is bought on delivery days and sold every day, so under four weeks the share swings with the truck: the page says so and judges nothing.
import * as React from "react";
import { Columns, Trend } from "@/components/charts";
import { Card, Info, Legend, Page, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { k } from "@/lib/format";
import { H, S, count, go, mdY, money, num, scopeLabel, useAsk, usePeriod, useS, wd, where, type View } from "@/dunkin/core";
import { Meter, None, Note, Pending, Ranked, SortTable, type TC } from "@/dunkin/parts";
import { TableCard, Tags } from "@/dunkin/parts2";
import { FoodBar } from "@/dunkin/pages/Home";
import { BOOK, FOOD_ALL, LINE, monthName, pc1, type Food as Months } from "@/dunkin/worth";
import { Fixed, Held, PeriodTags, barL, barL2, barName, byOf, heldWhy, openBar, per, prevName, ptsOf, scopedOf, type By } from "@/dunkin/between";

type Sums = { stores: number; net: number; bills: number; purchases: number; distributor: number; kitchen: number; others: number; food: number; paper: number; premium: number; other: number; unknown: number; drops: number };
type Two = { stores: number; net: number; net0: number; food: number; food0: number; paper: number; paper0: number; purchases: number; purchases0: number; drops: number; drops0: number };
/** [store, sales, food, paper, all bills, bills, distributor deliveries, { prev and year: [sales, food, paper, all bills] }] */
type Row = [string, number, number, number, number, number, number, Partial<Record<"prev" | "year", [number, number, number, number]>> | null];
/** [bar, sales, food, paper, all bills, bills, deliveries, a year before on the same stores: sales, food, paper] */
type Bar = [string, number, number, number, number, number, number, number | null, number | null, number | null];
type Ans = { by: By; first: string | null; last: string | null; stores_trading: number; total: Sums; held: Partial<Record<"prev" | "year", Two>> | null; stores: Row[]; bars: Bar[] };

const PAPER = "color-mix(in srgb, " + BLUE + " 38%, transparent)", SHORT = 28, sh = (v: number | null) => (v == null ? "Not in" : pc1(v)), pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1)) + " pts";
const why = (p: View, d: Ans): Why[] => [["What was bought", "Every vendor's bills dated in these days, over the same days' net sales. The distributor comes once or twice a week, so one delivery more or less moves a short stretch a lot. Deliveries are counted as days with a distributor bill."], BOOK, ["The 28% line", "The owner's line is 28% of sales. He has not yet said whether that means food alone or food and paper, so both are shown next to the line and neither is colored. It is the only target here, whatever days are picked."],
  ["Which stores", num(d.total.stores) + " of " + num(d.stores_trading) + " trading stores. A store counts when it was open nearly every one of these days and has bills on file, so a store that opened or closed partway can't tip it."], heldWhy(p, "The same stores over the whole stretch, sums over sums. Against a year ago a store joins 78 weeks after it opened."), d.first ? ["How far back", "Bills are on file from " + mdY(d.first) + "."] : ""];
/** Distributor deliveries a store (days with a bill from it), which is what moves a short stretch */
const trucks = (drops: number, stores: number) => (stores ? (drops / stores).toFixed(1) : "0");
const COLS: TC<Row>[] = [{ k: "food", l: "Food", get: (r) => per(r[2], r[1]), fmt: pc1, phone: true }, { k: "both", l: "Food and paper", s: "With paper", get: (r) => per(r[2] + r[3], r[1]), fmt: pc1, phone: true }, { k: "bar", l: "Against 28%", get: (r) => per(r[2] + r[3], r[1]), fmt: (_, r) => <span className="inline-block w-[130px] align-middle"><FoodBar t={H.by[r[0]]?.short || r[0]} opens food={per(r[2], r[1])} both={per(r[2] + r[3], r[1])} /></span> },
  { k: "p", l: "Food vs before", get: (r) => ptsOf(per(r[2], r[1]), r[7]?.prev ? per(r[7].prev[1], r[7].prev[0]) : null), fmt: pts }, { k: "y", l: "Food vs a year ago", s: "vs year", get: (r) => ptsOf(per(r[2], r[1]), r[7]?.year ? per(r[7].year[1], r[7].year[0]) : null), fmt: pts, phone: true }, { k: "all", l: "All bills", get: (r) => per(r[4], r[1]), fmt: pc1 }, { k: "t", l: "Deliveries", get: (r) => r[6], fmt: (v) => num(v) }, { k: "net", l: "Sales", get: (r) => r[1], fmt: (v) => money(v) }];

/** Dollars a day while the bars are days, since a day's share means nothing; shares once they are weeks or months */
function Bars({ d, p }: { d: Ans; p: View }) {
  const by = byOf(p), B = d.bars, ly = B.some((b) => b[8] != null && b[7]);
  if (by === "day") return <Card title="Food bought by day" sub="Dollars on the day billed. Tap a bar to go into it" info={["Food only, every vendor. The high days are the distributor's delivery days. Tap one for its deliveries."]}><Columns height={innerWidth < 640 ? 200 : 230} name="Food bought" fmt={k} onSel={(i) => openBar(by, B[i][0])} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0]), t: barName(by, b[0], p) + ": " + count(b[6], "distributor delivery").replace("deliverys", "deliveries"), v: Math.max(0, b[2]), f: money(b[2]) }))} /></Card>;
  return <Card title={"Food cost by " + by} sub={"Share of sales. Tap a point to go into that " + by} info={["What was bought each " + by + " over that " + by + "'s sales, the same stores all along.", by === "week" ? "A week with more deliveries reads high and the next one low. Look at the run of it, not at one week." : "", ly ? "The gray dashes are food alone a year before, on the stores that traded both." : ""]}>
    <div className="mb-2"><Legend items={[[BLUE, "Food"], ["#a6a6a6", "Food and paper"], ["var(--fu-ink)", "28% line", "dash"], ...(ly ? [["var(--fu-axis)", "Food, a year ago", "dash"] as [string, string, "dash"]] : [])]} /></div>
    <Trend height={innerWidth < 640 ? 210 : 250} onPick={(i) => openBar(by, B[i][0])} labels={B.map((b) => barL(by, b[0], p))} titles={B.map((b) => barName(by, b[0], p))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} series={[{ n: "Food", v: B.map((b) => per(b[2], b[1])) }, { n: "Food and paper", v: B.map((b) => per(b[2] + b[3], b[1])), color: "#a6a6a6" }, { n: "The 28% line", v: B.map(() => LINE), dash: true, thin: true, color: "var(--fu-ink)" }, ...(ly ? [{ n: "Food, a year ago", v: B.map((b) => per(b[8], b[7])), dash: true, thin: true, color: "var(--fu-axis)" }] : [])]} /></Card>;
}
/** Every month on file, whatever is picked: the run a single stretch sits in */
function ByMonth() {
  const q = useAsk<Months>("dunkin_food", FOOD_ALL ? { p_what: "months" } : null), M = (q.d?.months || []).filter((m) => m.stores > 0 && m.food_paper_pct != null); if (M.length < 2) return null;
  return <Card title="Month by month" sub="Share of sales, all stores" tags={<Fixed t="By month" />} info={["Every month on file, all stores with a whole month. It doesn't follow the days picked."]}><div className="mb-2"><Legend items={[[BLUE, "Food"], ["#a6a6a6", "Food and paper"], ["var(--fu-ink)", "28% line", "dash"]]} /></div><Trend height={230} onPick={(i) => openBar("month", M[i].month.slice(0, 7) + "-01")} labels={M.map((x) => monthName(x.month, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} series={[{ n: "Food", v: M.map((x) => x.food_pct) }, { n: "Food and paper", v: M.map((x) => x.food_paper_pct), color: "#a6a6a6" }, { n: "The 28% line", v: M.map(() => LINE), dash: true, thin: true, color: "var(--fu-ink)" }]} /></Card>;
}
function Body({ p }: { p: View }) {
  const by = byOf(p), { d, err, again } = useAsk<Ans>("dunkin_food_between", p.have.length ? { ...scopedOf(p), p_by: by } : null); if (!d) return <Pending err={err} again={again} />;
  const T = d.total, a = d.held?.prev, y = d.held?.year, food = per(T.food, T.net), both = per(T.food + T.paper, T.net), all = per(T.purchases, T.net), info = why(p, d), short = p.days < SHORT, R = d.stores, over = (f: (r: Row) => number | null) => R.filter((r) => (f(r) || 0) > LINE).length, f1 = (r: Row) => per(r[2], r[1]), f2 = (r: Row) => per(r[2] + r[3], r[1]), o1 = over(f1), o2 = over(f2);
  if (!T.stores || !T.net) return <Card title="Food cost"><None icon="clock" t={"Not on file for " + p.label} s={d.first ? "Bills start on " + mdY(d.first) + "." : undefined} /></Card>;
  const held = (x: Two | undefined, f: (n: number, fo: number, pa: number, pu: number) => number | null) => (x ? ptsOf(f(x.net, x.food, x.paper, x.purchases), f(x.net0, x.food0, x.paper0, x.purchases0)) : null);
  return <>
    <Tags><PeriodTags p={p}><Tag>What was bought</Tag><Tag icon="store">{num(T.stores)} of {count(d.stores_trading, "store")}</Tag></PeriodTags><Info t="food cost" className="-my-1" b={info} /></Tags>
    {short ? <Note about="short stretches" more={[["Why it swings", "Food is bought when a delivery comes and sold every day after. " + (p.k === "day" ? "On one day" : "Over " + p.days + " days") + " a store may have had one delivery more, or none at all."], "From four weeks on the deliveries even out and the share can be read next to the 28% line."]}>Food bought swings with delivery days: read under four weeks lightly.</Note> : null}
    <Card title="Food cost" sub={p.label + (S.scope.type === "all" ? "" : ", " + scopeLabel())} info={info}>
      <Tiles n={4}><Tile l="Food" v={sh(food)} d={<Held p={p} pts more={money(T.food)} prev={held(a, (n, f) => per(f, n))} year={held(y, (n, f) => per(f, n))} />} /><Tile l="Food and paper" v={sh(both)} d={<Held p={p} pts more={"paper " + sh(per(T.paper, T.net))} prev={held(a, (n, f, q) => per(f + q, n))} year={held(y, (n, f, q) => per(f + q, n))} />} /><Tile l="All bills" v={sh(all)} d={<Held p={p} pts more="with tax, fees" prev={held(a, (n, _f, _p, u) => per(u, n))} year={held(y, (n, _f, _p, u) => per(u, n))} />} /><Tile l="The owner's line" v={LINE + "%"} d="of sales" /></Tiles>
      <div className="mt-4"><FoodBar food={food} both={both} /><div className="mt-2"><Legend items={[[BLUE, "Food"], [PAPER, "Paper on top"], ["var(--fu-ink)", "28% line", "line"]]} /></div></div>
      <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{trucks(T.drops, T.stores)} distributor deliveries a store{a ? ", " + trucks(a.drops0, a.stores) + " in " + (p.k === "range" ? "the " : "") + prevName(p) : ""}{y ? ", " + trucks(y.drops0, y.stores) + " a year ago" : ""}.</p>
      <div className="mt-4 border-t border-border pt-3"><p className="pb-1 text-[14px] text-muted-foreground">Who the bills came from</p><Ranked word="vendors" whole={{ n: "All bills", v: T.purchases }} rows={([["The distributor", T.distributor], ["The donut kitchen", T.kitchen], ["Other vendors", T.others]] as [string, number][]).map(([l, v]) => ({ k: l, name: l, t: money(v), v }))} /></div></Card>
    {d.bars.length > 1 ? <Bars d={d} p={p} /> : null}
    <Card title="Stores over the line" sub={p.label + ", bought more than 28% of sales"} tags={<Tag>{short ? "Swings with deliveries" : "Not judged yet"}</Tag>} info={[o1 + " of " + R.length + " stores in view bought more than 28% of sales in food alone, and " + o2 + " with paper counted.", short ? "Under four weeks this mostly shows which stores had a delivery." : "", ["Why no color", "The owner has not yet said whether 28% means food alone or food and paper. Until he does, both sit next to the line and nothing here is red or green."]]}><div data-over-line className="grid gap-x-8 gap-y-3 sm:grid-cols-2"><Meter l="On food alone" t={o1 + " of " + R.length} v={o1} max={R.length} /><Meter l="With paper counted" t={o2 + " of " + R.length} v={o2} max={R.length} /></div></Card>
    {by !== "month" && S.scope.type === "all" ? <ByMonth /> : null}
    <TableCard title="By store" sub={count(R.length, "store") + ", " + p.label} info={["What each store bought, as a share of its sales.", "Tap a heading to sort, a store to open it.", ...info]}><SortTable key={p.from + p.to} rows={R} cols={COLS} id={(r) => r[0]} name={(r) => H.by[r[0]]?.short || r[0]} sub={(r) => (H.by[r[0]] ? where(H.by[r[0]]) : "")} nameL="Store" first="food" show={20} word="stores" onPick={(r) => go("store", r[0])} /></TableCard>
  </>;
}
export function Food() {
  useS(); const p = usePeriod();
  return <Page title="Home" sub={(S.scope.type === "all" ? "" : scopeLabel() + ". ") + "Food cost, " + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} info={["Read from Crunchtime: every vendor's bills, and each store's net sales.", "Only food cost has a target, and it is shown next to its line, not colored, until the owner says what the 28% counts."]}><Body p={p} /></Page>;
}
