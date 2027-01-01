// Stores > How people order, the group month by month: each way of ordering as a share of net sales, one small line each; the latest
// month beside the same month a year before (share and average check, the delivery apps by name); and how people paid in the same two
// months. All stores together, from Oracle's monthly totals (dunkin_orc_group_months, one read for order types and one for payments).
// Shares are worked out here from the dollars, so they round the way the totals do. Gray and blue only: nothing is judged.
import * as React from "react";
import { Trend } from "@/components/charts";
import { Card, Seg } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { cents, fmtD } from "@/dunkin/core";
import { OFF } from "@/dunkin/pages/Months";
import { clock } from "@/dunkin/pages/SoFar";

export type GM = { allowed?: boolean; source?: string | null; kind?: string; read_at?: string | null; periods?: string[]; totals?: any[][]; rows?: any[][]; groups?: any[][] };
type Ask = { d: GM | null; err: string; again: () => void };
/** The first month shown: earlier months are not being loaded, and a month is held against its own month a year before only from here on */
const FROM = "2025-08";
const SHOW = ["Drive-thru", "Mobile", "Eat in / carry out", "Delivery apps", "Kiosk"], SAY: Record<string, string> = { "Drive-thru": "drive-thru", Mobile: "mobile", "Eat in / carry out": "eat in or carry out", "Delivery apps": "delivery apps", Kiosk: "kiosk" };
const mon = (p: string) => fmtD(p + "-01", { month: "short" }), monY = (p: string) => fmtD(p + "-01", { month: "long", year: "numeric" }), monYs = (p: string) => fmtD(p + "-01", { month: "short", year: "numeric" });
const before = (p: string) => Number(p.slice(0, 4)) - 1 + p.slice(4), pc = (v: number | null | undefined) => (v == null ? "-" : v.toFixed(1) + "%"), r1 = (x: number) => Number(x.toFixed(1)), /* the change is between the two numbers as they are shown, so the row adds up on screen */ pts = (a: number | null, b: number | null) => { if (a == null || b == null) return "-"; const d = r1(b) - r1(a); return Math.abs(d) < 0.05 ? "0.0" : (d > 0 ? "+" : "\u2212") + Math.abs(d).toFixed(1); }, dol = (a: number | null, b: number | null) => (a == null || b == null ? "-" : Math.abs(b - a) < 0.005 ? "$0.00" : (b > a ? "+" : "\u2212") + "$" + Math.abs(b - a).toFixed(2));
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]), cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const NotIn = ({ what, again }: { what: string; again?: () => void }) => <div className="flex flex-col items-center gap-1.5 py-8 text-center"><p className="text-[15px] font-medium text-foreground">Not in yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">{what}</p>{again ? <button type="button" onClick={again} className="mt-1 h-10 rounded-full border border-input px-4 text-[15px] font-medium text-foreground hover:bg-accent">Try again</button> : null}</div>;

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
const th = "px-2 py-2 text-right align-bottom font-medium leading-tight", td = "whitespace-nowrap px-2 py-2.5 text-right tabular-nums";

export function GroupMonths({ o, t }: { o: Ask; t: Ask }) {
  const R = React.useMemo(() => readOrder(o.d), [o.d]), can = R.periods.filter((p) => R.periods.includes(before(p))), [pick, setPick] = React.useState(""), [v, setV] = React.useState("Share of sales");
  if (!o.d) return <Card title="How people order, month by month">{o.err ? <NotIn what="Oracle's order types by month couldn't be read just now." again={o.again} /> : <div role="status" aria-label="Loading" className="h-[300px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  if (R.periods.length < 2 || !R.groups.length) return <Card title="How people order, month by month"><NotIn what="Oracle's order types by month for the whole group aren't on file yet." /></Card>;
  const P = R.periods, last = P[P.length - 1], now = can.includes(pick) ? pick : can[can.length - 1] || last, was = before(now), both = can.includes(now), names = P.map((p, i) => ((P.length - 1 - i) % 4 === 0 ? i : -1)).filter((i) => i >= 0), small = innerWidth < 640;
  const inQ = P.filter((p) => OFF.includes(p));
  const foot = <>Oracle's monthly totals for all stores together (its Daily Operations report, one month at a time), on file from {monY(P[0])}; earlier months are not loaded.{o.d.read_at ? " Read " + clock(o.d.read_at) + "." : ""} Oracle counts checks a little differently from Crunchtime, so read these for direction.{inQ.length ? " Oracle's totals for " + list(inQ.map(monY)) + " are in question (its sales run high against Crunchtime's): a share may still be right, but read " + (inQ.length === 1 ? "that month" : "those months") + " with care." : ""} Shown, not judged.</>;
  type PR = { k: string; l: string; sub?: boolean; a: number | null; b: number | null; ca: number | null; cb: number | null };
  const rowsO: PR[] = []; for (const n of R.groups) { rowsO.push({ k: n, l: n, a: R.share(was, n), b: R.share(now, n), ca: R.avg(was, n), cb: R.avg(now, n) }); if (n === "Delivery apps") rowsO.push(...R.types(n).map((x): PR => ({ k: x, l: x.replace(/^Delivery:\s*/, ""), sub: true, a: R.tShare(was, x), b: R.tShare(now, x), ca: R.tAvg(was, x), cb: R.tAvg(now, x) })).filter((x) => (x.a ?? 0) >= 0.05 || (x.b ?? 0) >= 0.05).sort((p, q) => (q.b ?? 0) - (p.b ?? 0))); }
  // how people paid: each way's share of the month's payments, the small ones folded into one line
  const T = t.d, tp = new Map((T?.totals || []).map((x) => [String(x[0]), Number(x[1]) || 0] as [string, number])), ts = (p: string, n: string): number | null => { const x = (T?.rows || []).find((r) => r[0] === p && r[1] === n), S = tp.get(p); return S ? (100 * (x ? Number(x[2]) || 0 : 0)) / S : null; };
  // a month whose payments are far out of line with its own net sales (against the middle of the other months) is not shown as if it were sound
  const oTot = new Map((o.d.totals || []).map((x) => [String(x[0]), Number(x[1]) || 0] as [string, number])), ratio = (p: string) => (tp.get(p) && oTot.get(p) ? tp.get(p)! / oTot.get(p)! : null), rs = Array.from(tp.keys()).map(ratio).filter((x): x is number => x != null).sort((x, y) => x - y), midR = rs.length ? rs[Math.floor((rs.length - 1) / 2)] : null;
  const off = [was, now].filter((p) => { const r = ratio(p); return r != null && midR != null && (r > midR * 1.4 || r < midR * 0.7); });
  const tNames = Array.from(new Set((T?.rows || []).filter((r) => r[0] === now || r[0] === was).map((r) => String(r[1])))), tBoth = !!T && tp.has(now) && tp.has(was), big = tNames.filter((n) => (ts(now, n) ?? 0) >= 0.5 || (ts(was, n) ?? 0) >= 0.5).sort((p, q) => (ts(now, q) ?? 0) - (ts(now, p) ?? 0)), rest = tNames.filter((n) => !big.includes(n));
  const pay = big.map((n) => ({ k: n, l: n.replace(/ Tender$/, "").replace(/^Gift Card Redeem$/, "Gift cards redeemed"), a: ts(was, n), b: ts(now, n) })).concat(rest.length ? [{ k: "rest", l: rest.length + " smaller ways to pay", a: rest.reduce((s, n) => s + (ts(was, n) ?? 0), 0), b: rest.reduce((s, n) => s + (ts(now, n) ?? 0), 0) }] : []);
  return <>
    <Card title="How people order, month by month" data-order-months sub={"Each way of ordering as a share of net sales, all stores together. " + monY(P[0]) + " to " + monY(last) + ", from Oracle"}>
      {both ? <p data-order-said className="mb-3 rounded-[14px] bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">{said(R, now, was)}</p> : null}
      <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">{R.groups.map((n) => { const s = P.map((p) => R.share(p, n)), cur = R.share(last, n), old = R.share(P[0], n); return <section key={n} className="min-w-0"><h3 className="text-[15px] font-medium leading-snug text-foreground">{n}<span className="block text-[14px] font-normal tabular-nums text-muted-foreground">{pc(old)} in {monYs(P[0])}, {pc(cur)} in {monYs(last)}</span></h3>
        <Trend height={small ? 150 : 160} fmt={(x) => x.toFixed(x < 10 ? 1 : 0) + "%"} exact={(x) => x.toFixed(1) + "%"} names={names} labels={P.map((p) => mon(p))} titles={P.map((p) => monY(p) + ", " + SAY[n])} series={[{ n: "Share of net sales", v: s, area: true }]} /></section>; })}</div>
      <p className="pt-3 text-[14px] leading-snug text-muted-foreground">One small chart for each way of ordering, each on its own scale so a small share can still be read. Touch a line for a month's number.</p></Card>
    <Card className="overflow-hidden p-0 sm:p-0" data-order-pair>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 p-4 sm:px-5"><div className="min-w-0 flex-1 basis-[260px]"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">{both ? monY(now) + " beside " + monY(was) : "A month beside the same month a year before"}</h2><p className="text-[14px] leading-snug text-muted-foreground">{both ? "Each way of ordering: its share of net sales and its average check, with the delivery apps by name. Change is in points of share, or in dollars a check" : "Not in yet. Oracle needs the same month in both years, and it is on file from " + monY(P[0])}</p></div>
        {can.length > 1 ? <Select value={now} onValueChange={setPick}><SelectTrigger aria-label="Month"><SelectValue>{monY(now)}</SelectValue></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{can.slice().reverse().map((p) => <SelectItem key={p} value={p}>{monY(p)}</SelectItem>)}</SelectContent></Select> : null}</div>
      {both ? <><div className="px-4 pb-3 sm:hidden"><Seg className="max-sm:[&_button]:px-2" o={["Share of sales", "Average check"]} v={v} on={setV} /></div>
        <table className="w-full text-[15px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-4 pr-2 text-left align-bottom font-medium sm:pl-5">Way of ordering</th>
          {(["Share of sales", "Average check"] as const).map((w) => [mon(was) + " " + was.slice(0, 4), mon(now) + " " + now.slice(0, 4), "Change"].map((h, i) => <th key={w + h} scope="col" className={cn(th, "last:pr-4 sm:last:pr-5", w !== v && "max-sm:hidden", i === 0 && w === "Average check" && "sm:border-l sm:border-border")}><span className="block text-[12.5px] font-normal text-muted-foreground">{w === "Share of sales" ? "Share" : "Average check"}</span>{h}</th>))}</tr></thead>
          <tbody>{rowsO.map((r) => <tr key={r.k} className="border-b border-border text-foreground last:border-b-0"><td className={cn("py-2.5 pl-4 pr-2 sm:pl-5", r.sub ? "pl-8 text-[14px] text-fu-body sm:pl-9" : "font-medium")}>{r.l}</td>
            <td className={cn(td, v !== "Share of sales" && "max-sm:hidden")}>{pc(r.a)}</td><td className={cn(td, v !== "Share of sales" && "max-sm:hidden")}>{pc(r.b)}</td><td className={cn(td, "text-muted-foreground max-sm:pr-4", v !== "Share of sales" && "max-sm:hidden")}>{pts(r.a, r.b)}</td>
            <td className={cn(td, "sm:border-l sm:border-border", v !== "Average check" && "max-sm:hidden")}>{r.ca == null ? "-" : cents(r.ca)}</td><td className={cn(td, v !== "Average check" && "max-sm:hidden")}>{r.cb == null ? "-" : cents(r.cb)}</td><td className={cn(td, "pr-4 text-muted-foreground sm:pr-5", v !== "Average check" && "max-sm:hidden")}>{dol(r.ca, r.cb)}</td></tr>)}</tbody></table></> : null}
    </Card>
    <Card className="overflow-hidden p-0 sm:p-0" data-order-pay>
      <div className="p-4 sm:px-5"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">How people paid{tBoth ? ", " + monY(now) + " beside " + monY(was) : ""}</h2><p className="text-[14px] leading-snug text-muted-foreground">{tBoth ? "Each way to pay as a share of everything paid in the month, cash included. Change is in points of share" : "Oracle's payments by month"}</p></div>
      {!T ? <div className="px-4 pb-4 sm:px-5">{t.err ? <NotIn what="Oracle's payments by month couldn't be read just now." again={t.again} /> : <div role="status" aria-label="Loading" className="h-[220px] animate-pulse rounded-lg bg-fu-track-soft" />}</div> : !tBoth ? <div className="px-4 pb-4 sm:px-5"><NotIn what={"Oracle's payments aren't on file for both " + monY(was) + " and " + monY(now) + "."} /></div>
        : off.length ? <div data-pay-off className="px-4 pb-4 sm:px-5"><NotIn what={"Oracle's payments for " + list(off.map(monY)) + " add up to " + ratio(off[0])!.toFixed(2) + " times that month's net sales, against about " + midR!.toFixed(2) + " in the other months. That month is left out until it has been checked, so no shares are shown for this pair."} /></div> :
        <table className="w-full text-[15px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-4 pr-2 text-left font-medium sm:pl-5">Way to pay</th><th scope="col" className={th}>{mon(was) + " " + was.slice(0, 4)}</th><th scope="col" className={th}>{mon(now) + " " + now.slice(0, 4)}</th><th scope="col" className={cn(th, "pr-4 sm:pr-5")}>Change</th></tr></thead>
          <tbody>{pay.map((r) => <tr key={r.k} className="border-b border-border text-foreground last:border-b-0"><td className="py-2.5 pl-4 pr-2 font-medium sm:pl-5">{r.l}</td><td className={td}>{pc(r.a)}</td><td className={td}>{pc(r.b)}</td><td className={cn(td, "pr-4 text-muted-foreground sm:pr-5")}>{pts(r.a, r.b)}</td></tr>)}</tbody></table>}
    </Card>
    <p data-order-foot className="px-1 text-[13.5px] leading-snug text-muted-foreground">{foot}</p>
  </>;
}
