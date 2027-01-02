// Buying > Food cost: what the stores bought next to what they sold, for the day, week, month or range picked, against the owner's 28% line (dunkin_food_between).
// A whole month comes to the same numbers as dunkin_food. Food is bought on delivery days and sold every day, so under four weeks the share swings with the truck: the page says so and judges nothing.
// What the owner acts on comes first whatever is picked: the stores over 28% in the last whole month, by how much and since when (foodparts.tsx). Then the days picked.
import * as React from "react";
import { Columns, Trend } from "@/components/charts";
import { Big, Card, Fold, Info, Page, See, Tag, Two, type Why } from "@/components/kit";
import { Against, Share } from "@/components/look";
import { lead } from "@/components/takeaway";
import { BLUE } from "@/lib/palette";
import { k } from "@/lib/format";
import { H, S, count, go, mdY, money, num, scopeLabel, useAsk, usePeriod, useS, wd, where, type View } from "@/dunkin/core";
import { None, Note, Pending, Ranked, SortTable, type TC } from "@/dunkin/parts";
import { Moves } from "@/dunkin/buyparts";
import { OverLine } from "@/dunkin/foodparts";
import { addDays, holding, monthEnd, view } from "@/dunkin/period";
import { TableCard, Tags } from "@/dunkin/parts2";
import { FoodBar } from "@/dunkin/pages/Home";
import { BOOK, FOOD_ALL, LINE, monthName, pc1, type Food as Months } from "@/dunkin/worth";
import { Fixed, PeriodTags, barL, barL2, barName, byOf, heldWhy, openBar, per, prevName, ptsOf, scopedOf, type By } from "@/dunkin/between";

type Sums = { stores: number; net: number; bills: number; purchases: number; distributor: number; kitchen: number; others: number; food: number; paper: number; premium: number; other: number; unknown: number; drops: number };
type Two = { stores: number; net: number; net0: number; food: number; food0: number; paper: number; paper0: number; purchases: number; purchases0: number; drops: number; drops0: number };
/** [store, sales, food, paper, all bills, bills, distributor deliveries, { prev and year: [sales, food, paper, all bills] }] */
type Row = [string, number, number, number, number, number, number, Partial<Record<"prev" | "year", [number, number, number, number]>> | null];
/** [bar, sales, food, paper, all bills, bills, deliveries, a year before on the same stores: sales, food, paper] */
type Bar = [string, number, number, number, number, number, number, number | null, number | null, number | null];
type Ans = { by: By; first: string | null; last: string | null; stores_trading: number; total: Sums; held: Partial<Record<"prev" | "year", Two>> | null; stores: Row[]; bars: Bar[] };

const PAPER = "color-mix(in srgb, " + BLUE + " 38%, transparent)", SHORT = 28, sh = (v: number | null) => (v == null ? "Not in" : pc1(v)), pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1)) + " pts";
const why = (p: View, d: Ans): Why[] => [["What was bought", "Every vendor's bills dated in these days, over the same days' net sales. The distributor comes once or twice a week, so one delivery more or less moves a short stretch a lot. Deliveries are counted as days with a distributor bill."], BOOK, ["The 28% line", "The owner's line is 28% of sales. He has not yet said whether that means food alone or food and paper, so both are shown next to the line. Red is only for a store over on food alone in a whole month: it is over either way. It is the only target here, whatever days are picked."],
  ["Which stores", num(d.total.stores) + " of " + num(d.stores_trading) + " trading stores. A store counts when it was open nearly every one of these days and has bills on file, so a store that opened or closed partway can't tip it."], heldWhy(p, "The same stores over the whole stretch, sums over sums. Against a year ago a store joins 78 weeks after it opened."), d.first ? ["How far back", "Bills are on file from " + mdY(d.first) + "."] : ""];
/** Distributor deliveries a store (days with a bill from it), which is what moves a short stretch */
const trucks = (drops: number, stores: number) => (stores ? (drops / stores).toFixed(1) : "0");
const COLS: TC<Row>[] = [{ k: "food", l: "Food", get: (r) => per(r[2], r[1]), fmt: pc1, phone: true }, { k: "both", l: "Food and paper", s: "With paper", get: (r) => per(r[2] + r[3], r[1]), fmt: pc1, phone: true }, { k: "bar", l: "Against 28%", get: (r) => per(r[2] + r[3], r[1]), fmt: (_, r) => <span className="inline-block w-[130px] align-middle"><FoodBar t={H.by[r[0]]?.short || r[0]} opens food={per(r[2], r[1])} both={per(r[2] + r[3], r[1])} /></span> },
  { k: "p", l: "Food vs before", get: (r) => ptsOf(per(r[2], r[1]), r[7]?.prev ? per(r[7].prev[1], r[7].prev[0]) : null), fmt: pts }, { k: "y", l: "Food vs a year ago", s: "vs year", get: (r) => ptsOf(per(r[2], r[1]), r[7]?.year ? per(r[7].year[1], r[7].year[0]) : null), fmt: pts, phone: true }, { k: "all", l: "All bills", get: (r) => per(r[4], r[1]), fmt: pc1 }, { k: "t", l: "Deliveries", get: (r) => r[6], fmt: (v) => num(v) }, { k: "net", l: "Sales", get: (r) => r[1], fmt: (v) => money(v) }];

/** Dollars a day while the bars are days, since a day's share means nothing; shares once they are weeks or months */
function Bars({ d, p }: { d: Ans; p: View }) {
  const by = byOf(p), B = d.bars, ly = B.some((b) => b[8] != null && b[7]);
  if (by === "day") return <Card title="Food bought by day" say={lead(B.map((b) => ({ k: barName(by, b[0], p), v: b[2] })), (t) => "The most food was bought on " + t.k.replace(/, \d{4}$/, ""))} sub="Dollars on the day billed. Tap a bar to go into it" info={["Food only, every vendor. The high days are the distributor's delivery days. Tap one for its deliveries."]}><Columns height={innerWidth < 640 ? 200 : 230} name="Food bought" fmt={k} onSel={(i) => openBar(by, B[i][0])} data={B.map((b) => ({ l: barL(by, b[0], p), l2: barL2(by, b[0]), t: barName(by, b[0], p) + ": " + count(b[6], "distributor delivery").replace("deliverys", "deliveries"), v: Math.max(0, b[2]), f: money(b[2]) }))} /></Card>;
  return <Card title={"Food cost by " + by} sub={"Share of sales. Tap a point to go into that " + by} info={["What was bought each " + by + " over that " + by + "'s sales, the same stores all along.", by === "week" ? "A week with more deliveries reads high and the next one low. Look at the run of it, not at one week." : "", ly ? "The gray dashes are food alone a year before, on the stores that traded both." : ""]}>
    <Trend named height={innerWidth < 640 ? 230 : 260} onPick={(i) => openBar(by, B[i][0])} labels={B.map((b) => barL(by, b[0], p))} titles={B.map((b) => barName(by, b[0], p))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} usual={LINED} series={[{ n: "Food", v: B.map((b) => per(b[2], b[1])) }, { n: "Food and paper", v: B.map((b) => per(b[2] + b[3], b[1])), color: PAPERLINE }, ...(ly ? [{ n: "Food, a year ago", v: B.map((b) => per(b[8], b[7])), dash: true, thin: true, color: "var(--fu-axis)" }] : [])]} /></Card>;
}
/** Every month on file, whatever is picked: the run a single stretch sits in */
function ByMonth() {
  const q = useAsk<Months>("dunkin_food", FOOD_ALL ? { p_what: "months" } : null), M = (q.d?.months || []).filter((m) => m.stores > 0 && m.food_paper_pct != null); if (M.length < 2) return null;
  const over = (f: (m: (typeof M)[number]) => number | null) => M.filter((m) => (f(m) || 0) > LINE).length, o1 = over((m) => m.food_pct), o2 = over((m) => m.food_paper_pct);
  return <Card title="Month by month" say={!o2 ? "All stores together stayed under 28% every month" : o1 ? "All stores together were over 28% in " + o1 + " of " + M.length + " months" : null} sub="Share of sales, all stores. Tap a month to open it" tags={<Fixed t="By month" />} info={["Every month on file, all stores with a whole month. It doesn't follow the days picked."]}><Trend named height={innerWidth < 640 ? 240 : 260} onPick={(i) => openBar("month", M[i].month.slice(0, 7) + "-01")} labels={M.map((x) => monthName(x.month, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} usual={LINED} series={[{ n: "Food", v: M.map((x) => x.food_pct) }, { n: "Food and paper", v: M.map((x) => x.food_paper_pct), color: PAPERLINE }]} /></Card>;
}
/** The last whole month up to the days picked: the month itself when one is picked and it is over */
function wholeMonth(p: View): View | null {
  const end = H.all[H.all.length - 1] || p.to, m = holding("month", p.to), at = monthEnd(p.to) <= end ? m : holding("month", addDays(m.from, -1)); if (H.all.length && at.to < H.all[0]) return null;
  return p.k === "month" && p.from === at.from ? p : view(at, H.all);
}
function Over({ p }: { p: View }) {
  const v = wholeMonth(p), { d, err } = useAsk<Ans>("dunkin_food_between", v && v.have.length ? { ...scopedOf(v), p_by: byOf(v) } : null); if (!v) return null;
  return <OverLine m={v.from.slice(0, 7)} picked={p.k === "month" && p.from === v.from} wait={!err} rows={d ? d.stores.filter((r) => r[1]).map((r) => ({ code: r[0], food: per(r[2], r[1])!, both: per(r[2] + r[3], r[1])! })) : null} />;
}
const LINED = { v: LINE, n: "Owner's line" }, PAPERLINE = "#a6a6a6", ptsT = (x: number) => Math.abs(x).toFixed(1) + " pts";
function Body({ p }: { p: View }) {
  const [show, setShow] = React.useState(false), by = byOf(p), { d, err, again } = useAsk<Ans>("dunkin_food_between", p.have.length ? { ...scopedOf(p), p_by: by } : null); if (!d) return <Pending err={err} again={again} />;
  const T = d.total, a = d.held?.prev, y = d.held?.year, food = per(T.food, T.net), both = per(T.food + T.paper, T.net), all = per(T.purchases, T.net), info = why(p, d), short = p.days < SHORT, R = d.stores, over = (f: (r: Row) => number | null) => R.filter((r) => (f(r) || 0) > LINE).length, f1 = (r: Row) => per(r[2], r[1]), f2 = (r: Row) => per(r[2] + r[3], r[1]), o1 = over(f1), o2 = over(f2);
  if (!T.stores || !T.net) return <Card title="Food cost"><None icon="clock" t={"Not on file for " + p.label} s={d.first ? "Bills start on " + mdY(d.first) + "." : undefined} /></Card>;
  const held = (x: Two | undefined, f: (n: number, fo: number, pa: number, pu: number) => number | null) => (x ? ptsOf(f(x.net, x.food, x.paper, x.purchases), f(x.net0, x.food0, x.paper0, x.purchases0)) : null);
  const both2 = (f: (n: number, fo: number, pa: number, pu: number) => number | null) => ({ prev: held(a, f), year: held(y, f) }), moves = [{ l: "Food", s: short ? undefined : money(T.food), now: sh(food), nowV: food, ...both2((n, f) => per(f, n)) }, { l: "Food and paper", s: "paper " + sh(per(T.paper, T.net)), now: sh(both), nowV: both, ...both2((n, f, q) => per(f + q, n)) }, { l: "All bills", s: short ? "with tax, fees" : sh(all) + ", with tax and fees", now: sh(all), nowV: all, ...both2((n, _f, _p, u) => per(u, n)) }];
  const came = <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{trucks(T.drops, T.stores)} distributor deliveries a store{a ? ", " + trucks(a.drops0, a.stores) + " in " + (p.k === "range" ? "the " : "") + prevName(p) : ""}{y ? ", " + trucks(y.drops0, y.stores) + " a year ago" : ""}.</p>, V = ([["The distributor", T.distributor], ["The donut kitchen", T.kitchen], ["Other vendors", T.others]] as [string, number][]), who = <div><p className="pb-2 text-[14px] text-muted-foreground">Who the bills came from</p>{V.filter((x) => x[1] > 0).length > 1 ? <Share label="All bills by vendor" parts={V.map(([l, v]) => ({ k: l, v, t: money(v) }))} /> : <Ranked word="vendors" whole={{ n: "All bills", v: T.purchases }} rows={V.map(([l, v]) => ({ k: l, name: l, t: money(v), v }))} />}</div>;
  const sub = p.label + (S.scope.type === "all" ? "" : ", " + scopeLabel()), /* the card above counts this very month */ own = wholeMonth(p)?.from === p.from && p.k === "month", hi = food != null && food > LINE, low = both != null && both <= LINE;
  return <>
    <Tags><PeriodTags p={p}><Tag>What was bought</Tag><Tag icon="store">{num(T.stores)} of {count(d.stores_trading, "store")}</Tag></PeriodTags><Info t="food cost" className="-my-1" b={info} /></Tags>
    <Over p={p} />
    {short ? <Card title="Food bought" sub={sub} info={info}>
      <Big v={money(T.food)} d={p.days === 1 ? "One day of bills. Too short to hold against 28%" : p.days + " days of bills. Too short to hold against 28%"} />
      <div className="mt-3"><Note about="short stretches" more={[["Why it swings", "Food is bought when a delivery comes and sold every day after. " + (p.k === "day" ? "On one day" : "Over " + p.days + " days") + " a store may have had one delivery more, or none at all."], "From four weeks on the deliveries even out and the share can be read next to the 28% line."]}>Food bought swings with delivery days: read under four weeks lightly.</Note></div>
      <div className="mt-4">{who}</div>
      <div className="mt-3"><Fold l="Share of sales, and a year ago"><Moves p={p} rows={moves} t={ptsT} now="Share of sales" />{came}<p className="mt-3 border-t border-border pt-3 text-[14px] leading-snug text-fu-body">Over the 28% line in these days: {o1} of {R.length} on food alone, {o2} of {R.length} with paper counted.</p></Fold></div></Card>
    : <Card title={"Food cost, " + (S.scope.type === "all" ? "all stores together" : scopeLabel())} say={low ? "Under the 28% line, even with paper counted" : hi ? "Over the 28% line on food alone" : "Under 28% on food alone, over it with paper counted"} sub={sub} info={info}>
      <Two className="gap-x-10 gap-y-5"><div className="min-w-0"><Against un="28% line" judge={low || hi ? "down" : undefined} rows={[{ k: "food", name: "Food", v: food || 0, t: sh(food), was: LINE, wt: "" }, { k: "both", name: "Food and paper", v: both || 0, t: sh(both), was: LINE, wt: "" }]} /></div>
        <div className="min-w-0 max-lg:border-t max-lg:border-border max-lg:pt-4"><Moves p={p} rows={moves} t={ptsT} />{came}{own ? null : <p className="mt-2 text-[14px] leading-snug text-fu-body">Stores over the line in these days: {o1} of {R.length} on food alone, {o2} of {R.length} with paper counted.</p>}</div></Two>
      <div className="mt-4 border-t border-border pt-4">{who}</div></Card>}
    {by !== "month" && S.scope.type === "all" ? <ByMonth /> : null}
    {d.bars.length > 1 ? <Bars d={d} p={p} /> : null}
    {short && !show ? <Card title="By store" sub={count(R.length, "store") + ", " + p.label + ". These swing with the truck"} right={<See label="Show what each store bought" onClick={() => setShow(true)}>Show</See>}>{null}</Card> : <TableCard title="By store" sub={count(R.length, "store") + ", " + p.label} info={["What each store bought, as a share of its sales.", "Tap a heading to sort, a store to open it.", ...info]}><SortTable key={p.from + p.to} rows={R} cols={COLS} id={(r) => r[0]} name={(r) => H.by[r[0]]?.short || r[0]} sub={(r) => { const x = H.by[r[0]]; return !x ? "" : innerWidth < 640 ? [x.city, x.state].filter(Boolean).join(", ") : where(x); }} note={(r) => { const v = f1(r); return !short && !own && v != null && v > LINE ? (v - LINE).toFixed(1) + " pts over 28%" : ""; }} nameL="Store" first="food" show={10} word="stores" onPick={(r) => go("store", r[0])} /></TableCard>}
  </>;
}
export function Food() {
  useS(); const p = usePeriod();
  return <Page title="Home" sub={(S.scope.type === "all" ? "" : scopeLabel() + ". ") + "Food cost, " + (p.k === "day" ? wd(p.to, "long") + ", " + mdY(p.to) : p.label)} info={["Read from Crunchtime: every vendor's bills, and each store's net sales.", "Only food cost has a target, and red is only for a store over it on food alone in a whole month, because the owner hasn't said whether the 28% counts paper."]}><Body p={p} /></Page>;
}
