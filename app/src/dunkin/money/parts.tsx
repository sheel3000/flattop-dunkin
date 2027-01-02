// What Find money shares with other pages: the words for each finding, a store's own findings (for its page), and the group's largest (for Home).
// Everything is read from dunkin_insights and dunkin_store_insights, which hand back kept answers. Nothing is worked out here but the words.
import { useHours } from "@/dunkin/storehours";
import * as React from "react";
import { Card, Insight, Pager, See, Seg, Tag } from "@/components/kit";
import type { IconName } from "@/components/ui/icons";
import { k } from "@/lib/format";
import { H, go, set, useAsk } from "@/dunkin/core";
import { None, Wait } from "@/dunkin/parts";
import { Icon } from "@/components/ui/icons";
import { sureOf } from "@/dunkin/money/sure";

export type Kind = "visits" | "broke" | "labor" | "opened" | "hour" | "fees" | "bacon" | "prices" | "munchkins" | "orders" | "cash" | "use";
export type Assume = { keep: number; crew: [number, number]; wage_floor: number; labor_gap: number; low_hour: number; visit_drop: number; /** sales lost there a day for a store to be named */ visit_day?: number; /** a sister within this share of its year before has come back */ back?: number; /** stores a state needs before one of them can be called low */ price_stores?: number; near_miles: number; far_miles: number; broke: number; bacon_over: number; price_under: number; odd_price: number; keyed_days: number; keyed_share: number; /** the spare on top of a weekday's busiest day, and the yearly dollars a store has to reach. Absent on the older answer */ order_spare?: number; order_usd?: number; /** points past the middle store, and the yearly dollars a store has to reach */ use_over?: number; use_usd?: number };
export type IRow = { kind: Kind; tag: "cost" | "sales" | "ask"; usd: number | null; usd_high: number | null; n?: number | null; claim: string; x: any; link: string };
export type IList = { allowed: boolean; refreshed: string | null; assume: Assume; rows: IRow[] };
type IStore = { allowed: boolean; refreshed: string | null; near: [string, number][] | null; rows: IRow[] };

export const TAG: Record<IRow["tag"], string> = { cost: "Cost to cut", sales: "Lost sales", ask: "To ask about" };
export const ICON: Record<Kind, IconName> = { visits: "user", broke: "trending-up", labor: "clock", opened: "map-pin", hour: "moon", fees: "truck", bacon: "chef-hat", prices: "invoice", munchkins: "star", orders: "calendar", cash: "wallet", use: "folder" };
/** All the stores of a card together, or one at a time with arrows to step through them. No list to open. at: "all" or the store shown */
export const OneByOne = ({ codes, at, on }: { codes: string[]; at: string; on: (at: string) => void }) => { const i = codes.indexOf(at), all = "All " + codes.length + " stores", step = (s: 1 | -1) => on(codes[(i + s + codes.length) % codes.length]); return <div data-one-by-one className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2"><Seg o={[all, "One store"]} v={i < 0 ? all : "One store"} on={(t) => on(t === all ? "all" : codes[Math.max(0, i)])} />{i < 0 ? null : <span className="flex min-w-0 items-center justify-between gap-2 max-sm:w-full"><b className="min-w-0 text-[15px] font-medium leading-snug text-foreground">{nm(at)}</b><Pager at={i} of={codes.length} on={step} what="store" /></span>}</div>; };
/** Tiles that stand on the page itself and not in a card: on the gray of the page they need a card's own white and edge. <Tiles className={RAISED}> */
export const RAISED = "gap-3 [&>*]:rounded-xl [&>*]:border [&>*]:border-border [&>*]:bg-card [&>*]:px-4 [&>*]:py-3 [&>*]:shadow-fu-card";
/** Around a table on a phone: the name on a line of its own across the row, its numbers under it, so a long address never makes a tall row. Four columns on a phone: the name and three numbers */
export const STACKED = "max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-4 max-sm:[&_tr]:items-center max-sm:[&_tbody_td:first-child]:col-span-4 max-sm:[&_tbody_td:first-child]:pr-4 max-sm:[&_tbody_td:first-child]:pb-0 max-sm:[&_tbody_td:nth-child(2)]:col-start-2 max-sm:[&_tbody_td:not(:first-child)]:pb-2.5 max-sm:[&_tbody_td:not(:first-child)]:pt-1";
/** A store by its street, or by its number when it isn't in the list of stores */
export const nm = (c: string) => H.by[c]?.short || c;
export const city = (c: string) => H.by[c]?.city || "";
/** "$171K", and under it "to $358K a year". A finding with no dollars says how many stores. One measured on some days only says those days, never a year */
export const dollars = (r: IRow): [string, string] => (r.usd == null && r.x?.seen && r.x?.days ? [k(r.x.seen), "over " + r.x.days + (r.x.weekend ? " weekend days" : " weekdays")] : r.usd != null && r.kind === "broke" ? ["from " + k(r.usd), "a year"] : r.usd != null && r.kind === "hour" ? [k(r.usd), "a year"] : r.usd != null && r.kind === "prices" ? [k(r.usd), "a year at most"] : r.usd == null ? (r.n ? [String(r.n), r.n === 1 ? "store" : "stores"] : ["", ""]) : [k(r.usd), r.usd_high && r.usd_high > r.usd * 1.05 ? "to " + k(r.usd_high) + " a year" : "a year"]);
/** The quiet line under each finding for the group */
export function sub(r: IRow, a: Assume): string {
  const x = r.x || {};
  switch (r.kind) {
    case "visits": return "Visits down " + Math.abs(x.pct) + "% on a year before, " + r.n + " stores. Measured, not a year's worth";
    case "broke": return (x.codes || []).slice(0, 2).map(nm).join(" and ") + ((x.codes || []).length > 2 ? " and more" : "") + ". The cause isn't known";
    case "labor": return x.clock && (x.clock.stores || []).some((s: any) => s.paid !== "paid") ? k(x.clock.file_usd) + " on file, before leaving out manager clocks" : "Over in all four tests, smallest gap used";
    case "opened": return "Half a year on, within " + a.near_miles + " straight-line miles." + (x.back ? " " + x.back + " more fell at first and came back" : " Moved, not gone");
    case "hour": return "If " + (x.crew ?? a.crew[0]) + " people go home an hour sooner." + (x.start ? " " + x.start + " of them ring under $" + a.low_hour : "");
    case "fees": return x.one?.sub || "Two charges on the kitchen's weekly bills";
    case "bacon": return Math.round(a.bacon_over * 100) + "% or more, in two stretches on their own";
    case "prices": return "At most. The 30 items that ring the most";
    case "munchkins": return x.weeks + " weeks of the last year had two";
    case "orders": return x.never + " of them never changed a day's order in 90 days. No dollars until the live test is read, February 5";
    case "use": return x.luck ? "Bacon is listed separately. Mostly coffee, espresso and cold brew, with " + k(x.luck) + " of luck taken off" : "Bacon is listed separately. Recipes times the register, against the bills";
    case "cash": return "Days keyed, and keyed against expected";
  }
}
/** The lines of the list, most dollars first. The kitchen's two charges are one finding with a line each */
export const linesOf = (rows: IRow[]): IRow[] => { const v = (r: IRow) => r.usd ?? r.x?.seen ?? -1; return rows.flatMap((r) => (r.kind === "fees" && r.x?.lines?.length ? (r.x.lines as { usd: number; claim: string }[]).map((l) => ({ ...r, usd: l.usd, claim: l.claim, x: { ...r.x, one: l } })) : [r])).sort((a, b) => v(b) - v(a)); };
/** How sure the finding is, as a small word. asks: on the finding's own page, where a tap says why */
export function SureTag({ kind, asks }: { kind: string; asks?: boolean }) {
  const s = sureOf(kind); if (!s) return null; const two = s.w === "Checked two ways", c = "inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-card px-2.5 py-0.5 text-[13px] font-medium leading-tight text-fu-body ", mark = <Icon name={two ? "check" : s.w === "Early" ? "clock" : "info"} size={13} className={two ? "shrink-0 text-fu-positive-text" : "shrink-0 text-muted-foreground"} />;
  return asks ? <button type="button" data-sure={s.w} onClick={() => set({ info: { t: s.w, b: [s.t, ["The three words", "Checked two ways: worked out again from other records or other weeks, and it held. One source: the sum is right, and only one system says so. Early: too few weeks, or an assumption nobody has confirmed."]] } })} className="group -my-2 inline-flex h-11 items-center"><span className={c + "min-h-7 group-hover:bg-accent"}>{mark}{s.w}<Icon name="chevron-right" size={14} className="-mr-1 shrink-0 text-muted-foreground" /></span></button> : <span data-sure={s.w} className={c + "min-h-6"}>{mark}{s.w}</span>;
}
const Row = ({ r, s }: { r: IRow; s?: string }) => { const [v, vs] = dollars(r); return <Insight icon={ICON[r.kind]} t={r.claim} sub={s} tag={<><Tag>{TAG[r.tag]}</Tag><SureTag kind={r.kind} /></>} v={v || undefined} vsub={vs || undefined} onClick={() => go("money", r.kind)} />; };
export { Row as FindingRow };

/** One store's findings and its nearest sister stores. For the store page: <StoreInsights code={code} /> */
export function StoreInsights({ code, tag }: { code: string; /** say that it doesn't follow the days picked */ tag?: boolean }) {
  const q = useAsk<IStore>("dunkin_store_insights", { p_store: code }), d = q.d, open = useHours().all;
  if (!d) return q.err ? null : <Wait h={120} />;
  const near = (d.near || []).slice(0, 3);
  return <Card title="Insights" tags={tag ? <Tag icon="calendar">A year, not the days picked</Tag> : undefined} sub={d.rows.length ? undefined : "Nothing stands out at this store"} info={["Findings that hold up at this store two ways or in two periods. Dollars are a year, at the low end of each range, unless the line says which days.", "Cost to cut and lost sales are different money and are never added together.", "Miles are straight-line, from address to address. A drive is longer."]} right={<See onClick={() => go("money")} label="See all findings">All findings</See>}>
    {d.rows.length ? <div>{d.rows.map((r) => <Row key={r.kind} r={r} />)}</div> : null}
    {near.length ? <div className={d.rows.length ? "mt-1 border-t border-border pt-3" : ""}><p className="text-[14px] text-muted-foreground">Nearest sister stores, straight-line miles</p><div className="mt-2 flex flex-wrap gap-1.5">{near.map(([c, mi]) => <button key={c} type="button" onClick={() => set({ peek: c })} className="flex min-h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-left text-[14px] font-medium text-fu-body hover:bg-accent"><span>{nm(c)}</span><span className="whitespace-nowrap tabular-nums text-muted-foreground">{mi} mi{open.has(c) ? ", 24 hours" : ""}</span></button>)}</div></div> : null}
  </Card>;
}
/** The group's largest findings. For Home: <TopInsights n={4} /> */
export function TopInsights({ n = 4, tag }: { n?: number; /** say that it doesn't follow the days picked */ tag?: boolean }) {
  const q = useAsk<IList>("dunkin_insights", { p_what: "list" }), d = q.d;
  if (!d) return q.err ? null : <Wait h={240} />;
  return <Card title="Find money" tags={tag ? <Tag icon="calendar">A year, not the days picked</Tag> : undefined} info={["The largest findings for every store together, in dollars a year at the low end of each range. Where only some days were measured, the dollars are for those days.", "Cost to cut and lost sales are different money and are never added together."]} right={<See onClick={() => go("money")} label="See all findings">{"All " + d.rows.length}</See>}>{d.rows.length ? <div>{linesOf(d.rows).slice(0, n).map((r) => <Row key={r.claim} r={r} s={sub(r, d.assume)} />)}</div> : <None t="Nothing worked out yet" />}</Card>;
}
export { Tag };
