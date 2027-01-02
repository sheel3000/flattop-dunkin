// Sales > How people order, the group month by month: each way of ordering as a share of net sales, one small line each, for every month on
// file whatever days are picked. All stores together, from Oracle's monthly totals (dunkin_orc_group_months). The days picked are Order.tsx's.
// Shares are worked out here from the dollars, so they round the way the totals do. Gray and blue only: nothing is judged.
import * as React from "react";
import { Trend } from "@/components/charts";
import { clear } from "@/components/takeaway";
import { Card, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { fmtD } from "@/dunkin/core";
import { OFF } from "@/dunkin/pages/Months";
import { clock } from "@/dunkin/oracle";
import { None } from "@/dunkin/parts";

export type GM = { allowed?: boolean; source?: string | null; kind?: string; read_at?: string | null; periods?: string[]; totals?: any[][]; rows?: any[][]; groups?: any[][] };
type Ask = { d: GM | null; err: string; again: () => void };
/** The first month shown: earlier months are not being loaded, and a month is held against its own month a year before only from here on */
const FROM = "2025-08";
const SHOW = ["Drive-thru", "Mobile", "Eat in / carry out", "Delivery apps", "Kiosk"], SAY: Record<string, string> = { "Drive-thru": "drive-thru", Mobile: "mobile", "Eat in / carry out": "eat in or carry out", "Delivery apps": "delivery apps", Kiosk: "kiosk" };
export const mon = (p: string) => fmtD(p + "-01", { month: "short" }), monY = (p: string) => fmtD(p + "-01", { month: "long", year: "numeric" }), monYs = (p: string) => fmtD(p + "-01", { month: "short", year: "numeric" });
export const before = (p: string) => Number(p.slice(0, 4)) - 1 + p.slice(4), pc = (v: number | null | undefined) => (v == null ? "-" : v.toFixed(1) + "%"), r1 = (x: number) => Number(x.toFixed(1)), /* the change is between the two numbers as they are shown, so the row adds up on screen */ pts = (a: number | null, b: number | null) => { if (a == null || b == null) return "-"; const d = r1(b) - r1(a); return Math.abs(d) < 0.05 ? "0.0" : (d > 0 ? "+" : "\u2212") + Math.abs(d).toFixed(1); };
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]), cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const NotIn = ({ what, again }: { what: string; again?: () => void }) => <None icon="clock" t="Not in yet" s={what} again={again} />;

/** The order-type answer, read: each group's share of the month's net sales (from dollars), its average check, and the types inside it */
export function readOrder(d: GM | null) {
  const periods = (d?.periods || []).filter((p) => p >= FROM).sort(), tot = new Map((d?.totals || []).map((t) => [String(t[0]), Number(t[1]) || 0] as [string, number]));
  const g = new Map<string, { net: number; avg: number | null }>(); for (const r of d?.groups || []) g.set(r[0] + "|" + r[1], { net: Number(r[2]) || 0, avg: r[4] == null ? null : Number(r[4]) });
  const t = new Map<string, { group: string; net: number; avg: number | null }>(); for (const r of d?.rows || []) t.set(r[0] + "|" + r[1], { group: String(r[2] || ""), net: Number(r[3]) || 0, avg: r[5] == null ? null : Number(r[5]) });
  const share = (p: string, name: string): number | null => { const x = g.get(p + "|" + name), T = tot.get(p); return x && T ? (100 * x.net) / T : null; }, avg = (p: string, name: string) => g.get(p + "|" + name)?.avg ?? null;
  const tShare = (p: string, name: string): number | null => { const x = t.get(p + "|" + name), T = tot.get(p); return x && T ? (100 * x.net) / T : null; };
  const tAvg = (p: string, name: string) => t.get(p + "|" + name)?.avg ?? null;
  const types = (group: string) => Array.from(new Set((d?.rows || []).filter((r) => r[2] === group).map((r) => String(r[1]))));
  return { periods, share, avg, tShare, tAvg, types, groups: SHOW.filter((n) => periods.some((p) => share(p, n) != null)) };
}
/** The sentence under the title, built from the two months: which shares moved by half a point or more, and which held */
export function said(R: ReturnType<typeof readOrder>, now: string, was: string): string {
  const x = R.groups.map((n) => ({ n, a: R.share(was, n), b: R.share(now, n) })).filter((v): v is { n: string; a: number; b: number } => v.a != null && v.b != null), moved = x.filter((v) => Math.abs(v.b - v.a) >= 0.5).sort((p, q) => Math.abs(q.b - q.a) - Math.abs(p.b - p.a)), held = x.filter((v) => Math.abs(v.b - v.a) < 0.5);
  if (!x.length) return "";
  const a = moved.length ? cap(list(moved.map((v, i) => SAY[v.n] + (i ? " from " : " went from ") + pc(v.a) + " to " + pc(v.b)))) + " of net sales between " + monY(was) + " and " + monY(now) + "." : "No way of ordering moved by half a point or more between " + monY(was) + " and " + monY(now) + ".";
  return a + (held.length ? " " + cap(list(held.map((v) => SAY[v.n] + " (" + pc(v.a) + " to " + pc(v.b) + ")"))) + " held within half a point." : "");
}
/** The ways that gained or lost the most in a year, when it is a clear point: "In a year, mobile gained the most and drive-thru lost the most" */
export function inYear(R: ReturnType<typeof readOrder>, now: string): string | null {
  const M = R.groups.map((n) => ({ n, a: R.share(before(now), n), b: R.share(now, n) })).filter((x) => clear(x.a, x.b, { pct: true })).sort((x, y) => y.b! - y.a! - (x.b! - x.a!)), up = M[0] && M[0].b! > M[0].a! ? M[0] : null, z = M[M.length - 1], dn = z && z.b! < z.a! ? z : null;
  return up || dn ? "In a year, " + [up && SAY[up.n] + " gained the most", dn && SAY[dn.n] + " lost the most"].filter(Boolean).join(" and ") : null;
}
export function GroupMonths({ o }: { o: Ask }) {
  const R = React.useMemo(() => readOrder(o.d), [o.d]), can = R.periods.filter((p) => R.periods.includes(before(p))), [way, setWay] = React.useState("");
  if (!o.d) return <Card title="How people order">{o.err ? <NotIn what="Oracle's order types by month couldn't be read just now." again={o.again} /> : <div role="status" aria-label="Loading" className="h-[300px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  if (R.periods.length < 2 || !R.groups.length) return <Card title="How people order"><NotIn what="Oracle's order types by month for the whole group aren't on file yet." /></Card>;
  const P = R.periods, last = P[P.length - 1], now = can[can.length - 1] || last, was = before(now), both = can.includes(now), names = P.map((p, i) => ((P.length - 1 - i) % 4 === 0 ? i : -1)).filter((i) => i >= 0), small = innerWidth < 640;
  const one = R.groups.includes(way) ? way : R.groups[0], inQ = P.filter((p) => OFF.includes(p));
  const foot: Why[] = [["Source", "Oracle's monthly totals for all stores together (its Daily Operations report, one month at a time), on file from " + monY(P[0]) + "; earlier months are not loaded." + (o.d.read_at ? " Read " + clock(o.d.read_at) + "." : "") + " Checks here are Oracle's whole count, with Mobile Guest in: about 5% more than the checks on the other pages."], !!inQ.length && ["In question", "Oracle's totals for " + list(inQ.map(monY)) + " are in question (its sales run high against Crunchtime's): a share may still be right, but read " + (inQ.length === 1 ? "that month" : "those months") + " with care."], ["New stores", "Every share is of the stores open that month. New stores hardly move them: without the ones opened in 2026, no share in December 2026 is more than about a tenth of a point different."], "Shown, not judged."];
  return <>
    <Card title="Every month on file" data-order-months say={can.includes(last) ? inYear(R, last) : null} sub={"Share of net sales, " + monYs(P[0]) + " to " + monYs(last)} tags={<><Tag>Oracle only</Tag>{inQ.length ? <Tag>{inQ.length === 1 ? monYs(inQ[0]) + " in question" : inQ.length + " months in question"}</Tag> : null}</>} info={[both && said(R, now, was), can.includes(last) && ["Points in a year", "The change in share from " + monY(before(last)) + " to " + monY(last) + "."], "Each way of ordering as a share of net sales, all stores together. Tap one to draw it; each is drawn on its own scale so a small share can still be read.", ...foot]}>
      <Tiles n={5}>{R.groups.map((n) => <Tile key={n} l={n} v={pc(R.share(last, n))} d={can.includes(last) ? <>{pts(R.share(before(last), n), R.share(last, n))} pts in a year</> : <>from {pc(R.share(P[0], n))}</>} trend={P.map((p) => R.share(p, n))} on={one === n} onClick={() => setWay(n)} />)}</Tiles>
      <h3 className="mb-1 mt-4 text-[15px] font-medium text-foreground">{one} <span className="font-normal text-muted-foreground">{pc(R.share(P[0], one))} to {pc(R.share(last, one))}</span></h3>
      <Trend height={small ? 190 : 230} fmt={(x) => x.toFixed(x < 10 ? 1 : 0) + "%"} exact={(x) => x.toFixed(1) + "%"} names={names} labels={P.map((p) => mon(p))} titles={P.map((p) => monY(p) + ", " + SAY[one])} series={[{ n: "Share of net sales", v: P.map((p) => R.share(p, one)), area: true }]} /></Card>
  </>;
}
