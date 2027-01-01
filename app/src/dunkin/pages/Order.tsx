// How people order, store by store: each store's share of sales by drive-thru, mobile, eat in or carry out, delivery apps and kiosk for one month,
// next to the middle store. From Oracle's order types (dunkin_orc_month 'order_type'), one store and one month at a time as they are read.
// Nothing is judged: a share is a share, and every color is the one blue.
import * as React from "react";
import { Heat } from "@/components/charts";
import { Card, CardHead, Seg, Tag, Tile, Tiles } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { H, S, cents, fmtD, ids, money, num, set, useAsk, useS, where } from "@/dunkin/core";
import { Meter, None, Shade, SortTable, shade, type TC } from "@/dunkin/parts";
import { GroupMonths, type GM } from "@/dunkin/pages/OrderMonths";

type OrcMonth = { kind?: string; period?: string | null; periods?: string[]; stores?: number | null; read_at?: string | null; columns?: string[]; rows?: any[][]; groups?: any[][]; middle?: any[][] };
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
const NotIn = ({ what }: { what: string }) => <None icon="clock" t="Not in yet" s={what} />;

/** Stores > How people order: the whole group month by month first, then store by store. Three reads, one after another */
export function OrderTab() {
  const o = useAsk<GM>("dunkin_orc_group_months", { p_kind: "order_type" }), oDone = !!o.d || !!o.err, t = useAsk<GM>("dunkin_orc_group_months", oDone ? { p_kind: "tender" } : null), tDone = !!t.d || !!t.err;
  return <><GroupMonths o={o} t={t} /><ByStoreOrder ok={oDone && tDone} /></>;
}
function ByStoreOrder({ ok }: { ok: boolean }) {
  useS(); const [per, setPer] = React.useState(""), q = useAsk<OrcMonth>("dunkin_orc_month", ok ? { p_kind: "order_type", p_period: per || null } : null), d = q.d, [m, setM] = React.useState("Share of sales"), [every, setEvery] = React.useState(false), on = new Set(ids());
  if (!d) return <Card title="Store by store">{q.err ? <NotIn what="Oracle's order types by store couldn't be read just now." /> : <div role="status" aria-label="Loading" className="h-[320px] animate-pulse rounded-lg bg-fu-track-soft" />}</Card>;
  const all = byStore(d), rows = all.filter((r) => on.has(r.code) || (S.scope.type === "all" && !H.by[r.code])), mid = middleOf(d), period = d.period || "", periods = (d.periods || []).slice().sort().reverse();
  if (!period || !all.length) return <Card title="Store by store"><NotIn what="Oracle's order types by store and month are still loading, one store at a time." /></Card>;
  const groups = GROUPS.filter((g) => rows.some((r) => r.g[g] && (r.g[g].net || r.g[g].checks)) || (mid[g] && mid[g].sn)), val = (r: Row, g: string) => { const x = r.g[g]; return !x ? (m === "Average check" ? null : 0) : m === "Share of sales" ? x.sn : m === "Share of checks" ? x.sc : x.avg; }, fmt = (v: number) => (m === "Average check" ? cents(v) : pc(v));
  const cols: TC<Row>[] = groups.map((g, i) => ({ k: g, l: g, s: SHORT[g] || g, get: (r: Row) => val(r, g), fmt: (v: number) => fmt(v), phone: i < 2, bar: m !== "Average check", top: 1 }));
  const middle: Row = { code: "", name: "Middle store", sub: "", net: 0, g: Object.fromEntries(groups.map((g) => [g, { net: 0, checks: 0, avg: mid[g]?.avg ?? null, sn: mid[g]?.sn ?? 0, sc: mid[g]?.sc ?? 0 }])) };
  const sorted = rows.slice().sort((a, b) => (b.g["Drive-thru"]?.sn || 0) - (a.g["Drive-thru"]?.sn || 0)), hm = groups.filter((g) => g !== "Other"), vals = sorted.flatMap((r) => hm.map((g) => (m === "Average check" ? r.g[g]?.avg ?? null : val(r, g)))).filter((v): v is number => v != null), hi = Math.max(1e-9, ...vals), lo = m === "Average check" ? Math.min(hi, ...vals) : 0, shown = every ? sorted : sorted.slice(0, 15), wide = innerWidth >= 640;
  return <>
    <Card title="The middle store" right={periods.length > 1 ? <Select value={period} onValueChange={setPer}><SelectTrigger aria-label="Month"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{periods.map((p) => <SelectItem key={p} value={p}>{mY(p)}</SelectItem>)}</SelectContent></Select> : null}
      sub={"Share of sales, " + mY(period)} tags={all.length < H.stores.length ? <Tag>{num(all.length)} of {num(H.stores.length)} stores so far</Tag> : undefined} info={[mY(period) + ", from Oracle's order types: how each check was rung (drive-thru, mobile, eat in or carry out, a delivery app, a kiosk).", ["Stores", num(all.length) + " of " + num(H.stores.length) + " stores are on file for this month" + (all.length < H.stores.length ? "; the rest are loading, one store at a time." : ".")], ["The middle store", "The one with half the stores above it and half below, worked out for each way of ordering on its own, so the five don't add up to 100%."], "Nothing is judged."]}>
      <Tiles n={5}>{groups.filter((g) => g !== "Other").map((g) => <Tile key={g} l={g} v={pc(mid[g]?.sn)} d={mid[g]?.avg != null ? cents(mid[g].avg) + " a check" : null} />)}</Tiles></Card>
    {!rows.length ? <Card><None icon="clock" t="Not in yet" s={"None of the stores in view are on file for " + mY(period) + "."} /></Card> : <>
      <Card className="overflow-hidden p-0 sm:p-0"><CardHead className="p-4 sm:px-5" title="By store" sub={mY(period)} info={[m === "Average check" ? "Net sales for each check, by the way it was ordered." : m === "Share of sales" ? "Each way of ordering as a share of the store's net sales." : "Each way of ordering as a share of the store's checks.", "The dollars beside the town are the store's net sales in the month.", "Tap a heading to sort, a store to open it."]} right={<Seg className="max-sm:[&_button]:px-1 max-sm:[&_button]:text-[13px]" o={["Share of sales", "Share of checks", "Average check"]} v={m} on={setM} />} />
        <SortTable key={m + period} rows={rows} cols={cols} id={(r) => r.code} name={(r) => r.name} sub={(r) => [r.sub, r.net ? money(r.net) : ""].filter(Boolean).join(", ")} nameL="Store" first={groups[0]} show={10} word="stores" total={middle} onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></Card>
      <Card title="Every way of ordering" sub={m + ", most drive-thru first"} right={<Shade />} info={[mY(period) + ". A darker box is a bigger number.", "Each box is one store and one way of ordering. One color on purpose: nothing is marked good or bad.", "A dash means the store rang nothing that way in the month.", "Tap a box to open that store."]}>
        <Heat top h={wide ? 32 : 30} head={wide ? 178 : 104} rows={shown.map((r) => ({ k: r.code, l: r.name }))} cols={hm.map((g) => (wide ? g : SHORT[g] || g).replace(" / ", "\n").replace("Drive-thru", wide ? "Drive-thru" : "Drive\nthru"))} sel={null} onPick={(r) => { if (shown[r] && H.by[shown[r].code]) set({ peek: shown[r].code }); }}
          cell={(r, c) => { const x = shown[r].g[hm[c]], v = !x ? null : m === "Average check" ? x.avg : m === "Share of sales" ? x.sn : x.sc; return v == null || (!x!.net && !x!.checks) ? { t: 0, plain: true, dim: true, s: "–", tip: shown[r].name + ": nothing rung as " + hm[c] } : { t: shade(v, lo, hi), s: m === "Average check" ? "$" + v.toFixed(v >= 100 ? 0 : 1) : Math.round(v * 100) + "%", tip: shown[r].name + ", " + hm[c] + ": " + pc(x!.sn) + " of sales, " + pc(x!.sc) + " of checks, " + (x!.avg != null ? cents(x!.avg) + " average check" : "") }; }} />
        {sorted.length > 15 ? <button type="button" onClick={() => setEvery(!every)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{every ? "Show fewer" : "Show all " + sorted.length + " stores"}</button> : null}</Card></>}
  </>;
}
/** One store's split for the latest month on file, next to the middle store. Asks only when told it may (go), so a page can keep its reads one at a time */
export function StoreOrder({ id, ok = true }: { id: string; ok?: boolean }) {
  const q = useAsk<OrcMonth>("dunkin_orc_month", ok ? { p_kind: "order_type", p_period: null } : null), d = q.d, me = byStore(d).find((r) => r.code === id), mid = middleOf(d), period = d?.period || "";
  const body = !d ? (q.err ? <NotIn what="Oracle's order types couldn't be read just now." /> : <div className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />) : !me ? <NotIn what={period ? "This store isn't on file for " + mY(period) + " yet. Oracle's months are loading one store at a time." : "Oracle's order types by store haven't been read yet."} /> :
    <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{GROUPS.filter((g) => g !== "Other" && ((me.g[g] && me.g[g].net) || mid[g]?.sn)).map((g) => <Meter key={g} l={g} t={pc(me.g[g]?.sn ?? 0)} v={100 * (me.g[g]?.sn ?? 0)} max={100} mark={mid[g]?.sn == null ? undefined : 100 * mid[g].sn!} markL={"middle store " + pc(mid[g]?.sn) + (me.g[g]?.avg != null ? ", " + cents(me.g[g].avg) + " a check here" : "")} />)}</div>;
  return <Card title="How people order" sub={period ? "Share of sales, " + mY(period) : "From Oracle, by month"} tags={<Tag>Oracle only</Tag>} info={[me ? "Share of this store's net sales, " + money(me.net) + " in " + mY(period) + ", by how the check was rung, from Oracle's order types." : "From Oracle's order types, by month.", ["The line on each bar", "The middle store. Shown, not judged."]]}>{body}</Card>;
}
