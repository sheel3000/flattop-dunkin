// How people order, for the days picked: each way of ordering as a share of sales beside the same months a year before (dunkin_orc_span), then store by store
// next to the middle store (dunkin_order_stores), then every month on file. Oracle keeps order types by month, so a day or a week shows the month it is in and
// says so; a closed day from Dec 31, 2026 on is shown on its own.
// Nothing is judged: a share is a share, and every color is the one blue.
import * as React from "react";
import { Heat } from "@/components/charts";
import { Dumbbell } from "@/components/look";
import { clear, lead } from "@/components/takeaway";
import { Card, Fold, Seg, Tag } from "@/components/kit";
import { cn } from "@/lib/utils";
import { H, S, cents, fmtD, ids, money, num, set, useAsk, usePeriod, useS, where } from "@/dunkin/core";
import { Meter, None, Ranked, Shade, SortTable, shade, type TC } from "@/dunkin/parts";
import { ByMonth, monthsName, touched } from "@/dunkin/spans";
import { orcAbout, orcMonths, orcNew, orcSome, orcVs, orcWhen, orcWhy, useOrc, type Orc } from "@/dunkin/orc";
import { GroupMonths, before, type GM } from "@/dunkin/pages/OrderMonths";
import { OFF } from "@/dunkin/pages/Months";

type OrcMonth = { /** the months added up, when more than one may be */ months?: string[]; fell_back?: boolean; kind?: string; period?: string | null; periods?: string[]; stores?: number | null; read_at?: string | null; columns?: string[]; rows?: any[][]; groups?: any[][]; middle?: any[][] };
/** The groups in the order people think of them */
export const GROUPS = ["Drive-thru", "Mobile", "Eat in / carry out", "Delivery apps", "Kiosk", "Other"];
const SHORT: Record<string, string> = { "Eat in / carry out": "Eat in", "Delivery apps": "Delivery" };
const mY = (m: string) => fmtD(m.slice(0, 7) + "-01", { month: "long", year: "numeric" });
const pc = (v: number | null | undefined) => (v == null ? "–" : (100 * v).toFixed(1) + "%");
type G = { net: number; checks: number; avg: number | null; sn: number; sc: number };
type Row = { code: string; name: string; sub: string; g: Record<string, G>; net: number };
/** The answer's groups rows, by store: [store, group, net, checks, avg_check, share_net, share_checks] */
export function byStore(d: OrcMonth | null): Row[] {
  const o = new Map<string, Row>(); for (const r of d?.groups || []) { const code = String(r[0]), st = H.by[code]; let x = o.get(code); if (!x) o.set(code, (x = { code, name: st ? st.short : code, sub: st ? (innerWidth < 640 ? st.city || "" : where(st)) : "", g: {}, net: 0 })); x.g[String(r[1])] = { net: Number(r[2]) || 0, checks: Number(r[3]) || 0, avg: r[4] == null ? null : Number(r[4]), sn: Number(r[5]) || 0, sc: Number(r[6]) || 0 }; x.net += Number(r[2]) || 0; }
  return [...o.values()];
}
/** The middle store for each group: [group, share_net, share_checks, avg_check] */
export const middleOf = (d: OrcMonth | null) => Object.fromEntries((d?.middle || []).map((r) => [String(r[0]), { sn: r[1] == null ? null : Number(r[1]), sc: r[2] == null ? null : Number(r[2]), avg: r[3] == null ? null : Number(r[3]) }])) as Record<string, { sn: number | null; sc: number | null; avg: number | null }>;
/** Stores in the grid before the rest are asked for */
const SHOWN = 10;
const NotIn = ({ what }: { what: string }) => <None icon="clock" t="Not in yet" s={what} />;

/** Sales > How people order. Three reads, one after another */
export function OrderTab() {
  const { p, q } = useOrc("order_type"), done = !!q.d || !!q.err, s = useAsk<OrcMonth>("dunkin_order_stores", done ? { p_from: p.from, p_to: p.to } : null), o = useAsk<GM>("dunkin_orc_group_months", s.d || s.err ? { p_kind: "order_type" } : null);
  return <><Ways p={p} q={q} /><ByStoreOrder p={p} q={s} /><GroupMonths o={o} /></>;
}
type P = ReturnType<typeof usePeriod>;
type Way = { k: string; l: string; sub?: boolean; /** share and average check over everything shown */ s: number | null; c: number | null; /** over the months with a year before: now and then */ s1: number | null; s0: number | null; c1: number | null; c0: number | null };
/** Each way of ordering, with the delivery apps by name under theirs. Shares and averages come from the added-up dollars and checks */
export function ways(d: Orc): Way[] {
  const sum = (L: Orc["rows"], i: number) => L.reduce((t, r) => t + (Number(r[i]) || 0), 0), T = sum(d.rows, 2), T1 = sum(d.rows, 4), T0 = sum(d.rows, 6), dv = (a: number, b: number) => (b > 0 ? a / b : null);
  const one = (k: string, l: string, L: Orc["rows"], sub?: boolean): Way => ({ k, l, sub, s: dv(sum(L, 2), T), c: dv(sum(L, 2), sum(L, 3)), s1: d.cmp ? dv(sum(L, 4), T1) : null, s0: d.cmp ? dv(sum(L, 6), T0) : null, c1: d.cmp ? dv(sum(L, 4), sum(L, 5)) : null, c0: d.cmp ? dv(sum(L, 6), sum(L, 7)) : null });
  return GROUPS.flatMap((g) => { const L = d.rows.filter((r) => r[1] === g); if (!sum(L, 2) && !sum(L, 6)) return []; if (g === "Other" && (dv(sum(L, 2), T) || 0) < 0.0005 && (dv(sum(L, 6), T0) || 0) < 0.0005) return []; return [one(g, g, L), ...(g === "Delivery apps" ? L.map((r) => one(r[0], r[0].replace(/^Delivery:\s*/, ""), [r], true)).filter((x) => (x.s || 0) >= 0.0005 || (x.s0 || 0) >= 0.0005).sort((a, b) => (b.s || 0) - (a.s || 0)) : [])]; });
}
const r1 = (x: number) => Number((100 * x).toFixed(1)), /* between the two numbers as they are shown, so the row adds up on screen */ pts = (a: number | null, b: number | null) => { if (a == null || b == null) return "-"; const v = r1(b) - r1(a); return Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1); }, dol = (a: number | null, b: number | null) => { if (a == null || b == null) return "-"; const v = Number(b.toFixed(2)) - Number(a.toFixed(2)); return Math.abs(v) < 0.005 ? "$0.00" : (v > 0 ? "+" : "\u2212") + "$" + Math.abs(v).toFixed(2); }, pd = (v: number | null) => (v == null ? "-" : pc(v));
const th = "px-2 py-2 text-right align-bottom font-medium leading-tight", td = "whitespace-nowrap px-2 py-2.5 text-right tabular-nums";
/** Which ways of ordering gained a clear point of share and which lost one: "Mobile is up and drive-thru is down on last year". null when none moved that much */
export function turned(L: { n: string; a: number | null; b: number | null }[], on: string): string | null {
  const nm = (n: string) => n.replace(" / ", " or ").toLowerCase(), M = L.filter((x) => clear(x.a, x.b, { pct: true })).sort((x, y) => Math.abs(y.b! - y.a!) - Math.abs(x.b! - x.a!)), up = M.find((x) => x.b! > x.a!), dn = M.find((x) => x.b! < x.a!), be = (n: string) => nm(n) + (/apps$/i.test(n) ? " are" : " is"), t = [up && be(up.n) + " up", dn && be(dn.n) + " down"].filter(Boolean).join(" and ");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) + " " + on : null;
}
/** The days or months picked: a share for each way of ordering, and beside the year before when that is on file */
function Ways({ p, q }: { p: P; q: ReturnType<typeof useOrc>["q"] }) {
  const d = q.d, [v, setV] = React.useState("Share of sales"); if (!d) return <Card title="How people order">{q.err ? <None icon="clock" t="Not in yet" s="Oracle's order types couldn't be read just now." again={q.again} /> : <div role="status" aria-label="Loading" className="h-[260px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  const W = ways(d), why = orcWhy(d), ms = orcMonths(d); if (!W.length) return <Card title="How people order"><None icon="calendar" t={"Order types aren't on file for " + p.label} s={d.on_file?.first ? "On file by month from " + mY(d.on_file.first) + "." : undefined} /></Card>;
  const when = orcWhen(d, p.label), now = d.basis === "days" ? p.label : monthsName(d.cmp?.months || ms, true), was = orcVs(d, p.prev.label), some = orcSome(d), inQ = OFF.filter((m) => ms.includes(m) || ms.some((x) => before(x) === m && (d.cmp?.was || []).includes(m))), net = d.rows.reduce((t, r) => t + r[2], 0), main = W.filter((w) => !w.sub && w.k !== "Other");
  return <Card title="How people order" data-order-pair say={(d.cmp && turned(main.map((w) => ({ n: w.l, a: w.s0 == null ? null : r1(w.s0), b: w.s1 == null ? null : r1(w.s1) })), "on " + was)) || lead(main.map((w) => ({ k: w.l, v: w.s == null ? null : 100 * w.s })), (x) => x.k + (/s$/.test(x.k) ? " bring" : " brings") + " in the most", { pct: true })} sub={"Share of net sales, " + when} tags={<>{d.basis === "months" ? <ByMonth m={ms} p={p} /> : null}<Tag>Oracle only</Tag>{inQ.length ? <Tag>{mY(inQ[0]) + " in question"}</Tag> : null}</>} info={["Each way of ordering as a share of " + money(net) + " in net sales, all stores together, with the delivery apps by name.", why, orcAbout(d, "order types"), d.cmp && ["Change", "Points of share, or dollars a check, between " + was + " and " + now + (some ? ". Only these months have a year before on file." : ".")], orcNew(d) || ["New stores", "Every share is of the stores open then, so a store that opened in between hardly moves it."], !!inQ.length && ["In question", "Oracle's sales for " + monthsName(inQ) + " run high against Crunchtime's. A share may still be right, but read it with care."], "Oracle counts checks a little differently from Crunchtime. Shown, not judged."]}>
    {why ? <p data-why className="-mt-1 mb-3 text-[14px] text-muted-foreground">{why}</p> : null}
    {d.cmp ? <Dumbbell an={was} bn={now} first={8} word="ways" rows={main.map((w) => ({ k: w.k, name: w.l, a: w.s0 == null ? null : 100 * w.s0, b: w.s1 == null ? null : 100 * w.s1, at: pd(w.s0), bt: pd(w.s1), g: pts(w.s0, w.s1) + " pts" }))} />
      : <Ranked word="ways" rows={main.map((w) => ({ k: w.k, name: w.l, sub: w.c != null ? cents(w.c) + " a check" : undefined, t: pc(w.s), v: w.s == null ? null : 100 * w.s })).sort((a, b) => (b.v || 0) - (a.v || 0))} />}
    {d.cmp ? <div className="mt-2"><Fold l="Average checks, and each delivery app"><div className="pb-3 sm:hidden"><Seg className="max-sm:[&_button]:px-2" o={["Share of sales", "Average check"]} v={v} on={setV} /></div>
      <div className="-mx-4 overflow-x-auto border-t border-border sm:-mx-5"><table className="w-full text-[15px]"><thead className="border-b border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-4 pr-2 text-left align-bottom font-medium sm:pl-5">Way of ordering</th>
        {(["Share of sales", "Average check"] as const).map((w) => ["Then", "Now", "Change"].map((h, i) => <th key={w + h} scope="col" className={cn(th, "last:pr-4 sm:last:pr-5", w !== v && "max-sm:hidden", i === 0 && w === "Average check" && "sm:border-l sm:border-border")}><span className="block text-[12.5px] font-normal text-muted-foreground">{w === "Share of sales" ? "Share" : "Average check"}</span>{h}</th>))}</tr></thead>
        <tbody>{W.map((r) => <tr key={r.k} className="border-b border-border text-foreground last:border-b-0"><td className={cn("py-2.5 pl-4 pr-2 sm:pl-5", r.sub ? "pl-8 text-[14px] text-fu-body sm:pl-9" : "font-medium")}>{r.l}</td>
          <td className={cn(td, v !== "Share of sales" && "max-sm:hidden")}>{pd(r.s0)}</td><td className={cn(td, v !== "Share of sales" && "max-sm:hidden")}>{pd(r.s1)}</td><td className={cn(td, "text-muted-foreground max-sm:pr-4", v !== "Share of sales" && "max-sm:hidden")}>{pts(r.s0, r.s1)}</td>
          <td className={cn(td, "sm:border-l sm:border-border", v !== "Average check" && "max-sm:hidden")}>{r.c0 == null ? "-" : cents(r.c0)}</td><td className={cn(td, v !== "Average check" && "max-sm:hidden")}>{r.c1 == null ? "-" : cents(r.c1)}</td><td className={cn(td, "pr-4 text-muted-foreground sm:pr-5", v !== "Average check" && "max-sm:hidden")}>{dol(r.c0, r.c1)}</td></tr>)}</tbody></table></div></Fold></div> : <p className="mt-3 text-[14px] text-muted-foreground">{d.basis === "days" ? "Single days are on file from Dec 31, 2026, so there is no matching day to hold this one against yet." : "The same months a year before aren't on file."}</p>}
  </Card>;
}
/** The months picked that have no store-by-store numbers, in words */
const touchedMissing = (p: P, ms: string[]) => { const L = touched(p).filter((x) => !ms.includes(x)); return L.length ? monthsName(L) : ""; };
function ByStoreOrder({ p, q }: { p: P; q: { d: OrcMonth | null; err: string } }) {
  useS(); const d = q.d, [m, setM] = React.useState("Share of sales"), [every, setEvery] = React.useState(false), on = new Set(ids());
  if (!d) return <Card title="Store by store">{q.err ? <NotIn what="Oracle's order types by store couldn't be read just now." /> : <div role="status" aria-label="Loading" className="h-[320px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  const all = byStore(d), rows = all.filter((r) => on.has(r.code) || (S.scope.type === "all" && !H.by[r.code])), mid = middleOf(d), ms = d.months || [], period = ms.join("_"), name = monthsName(ms), miss = touchedMissing(p, ms), have = (d.periods || []).slice().sort();
  if (!period || !all.length) return <Card title="Store by store"><None icon="calendar" t={"Not on file by store for " + p.label} s={have.length ? "By store from " + mY(have[0]) + " on." : undefined} /></Card>;
  const groups = GROUPS.filter((g) => rows.some((r) => r.g[g] && (r.g[g].net || r.g[g].checks)) || (mid[g] && mid[g].sn)), val = (r: Row, g: string) => { const x = r.g[g]; return !x ? (m === "Average check" ? null : 0) : m === "Share of sales" ? x.sn : m === "Share of checks" ? x.sc : x.avg; }, fmt = (v: number) => (m === "Average check" ? cents(v) : pc(v));
  const cols: TC<Row>[] = groups.map((g, i) => ({ k: g, l: g, s: SHORT[g] || g, get: (r: Row) => val(r, g), fmt: (v: number) => fmt(v), phone: i < 2, bar: m !== "Average check", top: 1 }));
  const middle: Row = { code: "", name: "Middle store", sub: "", net: 0, g: Object.fromEntries(groups.map((g) => [g, { net: 0, checks: 0, avg: mid[g]?.avg ?? null, sn: mid[g]?.sn ?? 0, sc: mid[g]?.sc ?? 0 }])) };
  const sorted = rows.slice().sort((a, b) => (b.g["Drive-thru"]?.sn || 0) - (a.g["Drive-thru"]?.sn || 0)), hm = groups.filter((g) => g !== "Other"), vals = sorted.flatMap((r) => hm.map((g) => (m === "Average check" ? r.g[g]?.avg ?? null : val(r, g)))).filter((v): v is number => v != null), hi = Math.max(1e-9, ...vals), lo = m === "Average check" ? Math.min(hi, ...vals) : 0, shown = every ? sorted : sorted.slice(0, SHOWN), wide = innerWidth >= 640;
  return <>
    {!rows.length ? <Card title="Store by store"><None icon="clock" t="Not in yet" s={"None of the stores in view are on file for " + name + "."} /></Card> : <Card title="Store by store" say={lead(sorted.map((r) => ({ k: r.name, v: 100 * (r.g["Drive-thru"]?.sn || 0) })), (x) => x.k + " leans on drive-thru the most", { pct: true })}
      sub={m + ", " + name + ". Most drive-thru first"} tags={<><ByMonth m={ms} p={p} />{all.length < 0.95 * H.stores.length ? <Tag>{num(all.length)} of {num(H.stores.length)} stores</Tag> : null}</>}
      info={[name + ", from Oracle's order types: how each check was rung (drive-thru, mobile, eat in or carry out, a delivery app, a kiosk). Store by store it is on file by month from " + mY(have[0]) + "."
        + (d.fell_back ? " Nothing is on file by store for the days picked, so this is the month before them." : miss ? " Not on file by store: " + miss + "." : ""), m === "Average check" ? "Net sales for each check, by the way it was ordered." : m === "Share of sales" ? "Each way of ordering as a share of the store's net sales." : "Each way of ordering as a share of the store's checks.", ["Stores", num(all.length) + " of " + num(H.stores.length) + " stores are on file for " + (ms.length > 1 ? "every one of these months." : "this month.")], ["The middle store", "The one with half the stores above it and half below, worked out for each way of ordering on its own, so the five don't add up to 100%."], "A darker box is a bigger number. A dash means the store rang nothing that way. Tap a box to open that store. Nothing is judged."]} right={<Seg className="max-sm:[&_button]:px-1 max-sm:[&_button]:text-[13px]" o={["Share of sales", "Share of checks", "Average check"]} v={m} on={setM} />}>
      <div className="mb-1"><Shade /></div>
      {/* a store's name may take two lines, so it is never cut short */}
      <div className="[&_.truncate]:line-clamp-2 [&_.truncate]:whitespace-normal [&_.truncate]:leading-tight max-sm:[&_.truncate]:text-[13px]"><Heat top h={wide ? 32 : 44} head={wide ? 178 : 104} rows={[{ k: "middle", l: "Middle store" }, ...shown.map((r) => ({ k: r.code, l: r.name }))]} cols={hm.map((g) => (wide ? g : SHORT[g] || g).replace(" / ", "\n").replace("Drive-thru", wide ? "Drive-thru" : "Drive\nthru"))} sel={null} onPick={(i) => { const r = shown[i - 1]; if (r && H.by[r.code]) set({ peek: r.code }); }}
          cell={(i, c) => { const at = i ? shown[i - 1] : middle, x = at.g[hm[c]], v = !x ? null : m === "Average check" ? x.avg : m === "Share of sales" ? x.sn : x.sc; return v == null || (i && !x!.net && !x!.checks) ? { t: 0, plain: true, dim: true, flat: !i, s: "–", tip: at.name + ": nothing rung as " + hm[c] } : { t: i ? shade(v, lo, hi) : 0, plain: !i, flat: !i, s: m === "Average check" ? "$" + v.toFixed(v >= 100 ? 0 : 1) : Math.round(v * 100) + "%", tip: at.name + ", " + hm[c] + ": " + pc(x!.sn) + " of sales, " + pc(x!.sc) + " of checks, " + (x!.avg != null ? cents(x!.avg) + " average check" : "") }; }} /></div>
      {sorted.length > SHOWN ? <button type="button" onClick={() => setEvery(!every)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{every ? "Show fewer" : "Show all " + sorted.length + " stores"}</button> : null}
      <Fold l="Sort the stores, with towns and sales" n={rows.length}><div className="-mx-4 overflow-hidden sm:-mx-5"><SortTable key={m + period} rows={rows} cols={cols} id={(r) => r.code} name={(r) => r.name} sub={(r) => [r.sub, r.net ? money(r.net) + " in sales" : ""].filter(Boolean).join(", ")} nameL="Store" first={groups[0]} show={10} word="stores" total={middle} onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></div></Fold></Card>}
  </>;
}
/** One store's split for the latest month on file, next to the middle store. Asks only when told it may (go), so a page can keep its reads one at a time */
export function StoreOrder({ id, ok = true }: { id: string; ok?: boolean }) {
  const q = useAsk<OrcMonth>("dunkin_orc_month", ok ? { p_kind: "order_type", p_period: null } : null), d = q.d, me = byStore(d).find((r) => r.code === id), mid = middleOf(d), period = d?.period || "";
  const body = !d ? (q.err ? <NotIn what="Oracle's order types couldn't be read just now." /> : <div className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />) : !me ? <NotIn what={period ? "This store isn't on file for " + mY(period) + " yet. Oracle's months are loading one store at a time." : "Oracle's order types by store haven't been read yet."} /> :
    <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{GROUPS.filter((g) => g !== "Other" && ((me.g[g] && me.g[g].net) || mid[g]?.sn)).map((g) => <Meter key={g} l={g} t={pc(me.g[g]?.sn ?? 0)} v={100 * (me.g[g]?.sn ?? 0)} max={100} mark={mid[g]?.sn == null ? undefined : 100 * mid[g].sn!} markL={"middle store " + pc(mid[g]?.sn) + (me.g[g]?.avg != null ? ", " + cents(me.g[g].avg) + " a check here" : "")} />)}</div>;
  return <Card title="How people order" sub={period ? "Share of sales, " + mY(period) : "From Oracle, by month"} tags={<Tag>Oracle only</Tag>} info={[me ? "Share of this store's net sales, " + money(me.net) + " in " + mY(period) + ", by how the check was rung, from Oracle's order types." : "From Oracle's order types, by month.", ["The line on each bar", "The middle store. Shown, not judged."]]}>{body}</Card>;
}
