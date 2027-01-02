// What a visit is and which stores a comp counts, in the same words on every page. Both rules live in the database: sales_day (20270103062000_visits_no_guest.sql) and
// same_store_from (20270103063000_same_stores_settled.sql). Nothing here works either out again.
import * as React from "react";
import { Card, Insight, Tag, type Why } from "@/components/kit";
import { H, S, chg, count, fmtD, go, money, useAsk, useS } from "@/dunkin/core";
import { rowOf, settleSay, type SettleAns, type SettleRow } from "@/dunkin/settle";

/** Behind the "i" of everything that shows visits or the average check */
export const VISITS: Why = ["Checks", "Oracle's count, without the ones it calls Mobile Guest, which ring almost no sale. Crunchtime's own daily count is the same until February 21, 2026, and has left more checks out since, most on free coffee and free donut days, so it can't be held against an earlier year. Counted this way since January 2, 2027."];
/** Behind the "i" of everything that holds stores against a year ago */
export const SETTLED: Why = ["New stores", "A store counts from 78 weeks after it opened, so its opening weeks are never what it is held against. Until then it is still settling and shown apart. Stores already open when the numbers start, January 1, 2025, have no opening day on file, and count."];
/** The short line where visits changed */
export const Better = () => <Tag icon="info">Checks counted a better way since January 2, 2027</Tag>;

/** The stores still settling over a stretch, each with its own change. Empty until it is in */
export function useSettling(from?: string | null, to?: string | null, on = true) { const q = useAsk<SettleAns>("dunkin_settling", on ? { p_from: from || null, p_to: to || null } : null); return React.useMemo(() => (q.d?.stores || []).map(rowOf), [q.d]); }
const full = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" });
export const SETTLING = "Still settling";
/** One line for one store: when it opened, when it counts, and how it did against its own opening weeks */
export const Settle = ({ r, onClick }: { r: SettleRow; onClick?: () => void }) => <Insight t={H.by[r.code]?.short || r.code} tag={SETTLING} sub={"Opened " + full(r.opened) + ". Counts from " + full(r.from)} v={r.sales == null ? "No year ago" : chg(r.sales)} vsub={r.sales == null ? "yet" : settleSay(r)} onClick={onClick} />;
/** The stores left out of the comps above, and how each one is doing */
export function Settling({ from, to, label }: { from?: string | null; to?: string | null; /** the days it covers, in words */ label?: string }) {
  useS(); const L = useSettling(from, to).filter((r) => H.by[r.code] && (S.scope.type === "all" || H.by[r.code].state === S.scope.value)); if (!L.length) return null;
  return <Card data-settling title={SETTLING} sub={count(L.length, "store") + " left out of the same stores" + (label ? ", " + label : ", last 28 days")} info={[SETTLED, ["Its own change", "Sales against the same weekdays a year ago, which were its opening weeks. Openings often start high or low, so this isn't ranked and no streak is kept."], VISITS]}>
    <div>{L.map((r) => <Settle key={r.code} r={r} onClick={() => go("store", r.code)} />)}</div></Card>;
}
/** On one store's page, in the place of a year-ago change */
export const settleNote = (r: SettleRow) => (r.sales == null ? "Opened " + full(r.opened) + ". No year ago yet" : chg(r.sales) + " on its opening weeks: " + money(r.net!) + " from " + money(r.ly!)) + ". It counts in comps from " + full(r.from) + ".";
