// What a store's own page is built from: where the store stands on a strip of every store, the heading over each part of the page, and a row that opens into the detail.
// Blue is this store, gray is the others. Nothing is judged.
import * as React from "react";
import { BLUE, useWidth, wideOf } from "@/components/charts";
import { change, useCard, type Say } from "@/components/hover";
import { type Sort } from "@/components/kit";
import { Icon, type IconName } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export type Spot = { k: string; /** "Labor, share of sales" */ l: string; /** how the card's sentence names it: "labor" */ on: string; /** every store that has the number, this one too */ pts: { id: string; n: string; v: number }[]; id: string; fmt: (v: number) => string; /** the named line. The middle store when left out */ line?: { v: number; t: string }; mid: number | null; /** which stores, when it isn't all of them: "Illinois only" */ only?: string; /** where every store's number is */ run?: () => void };
/** How a store stands among the others, in words. lo: how many are lower, hi: how many are higher */
export function standsAt(pts: { id: string; v: number }[], id: string): { lo: number; hi: number; of: number; t: string } | null {
  const me = pts.find((p) => p.id === id); if (!me || pts.length < 2) return null; const lo = pts.filter((p) => p.v < me.v - 1e-9).length, hi = pts.filter((p) => p.v > me.v + 1e-9).length, of = pts.length;
  return { lo, hi, of, t: lo === hi ? "In the middle of " + of + " stores" : lo > hi ? (lo === of - 1 ? "Highest of " + of + " stores" : "Higher than " + lo + " of " + of + " stores") : hi === of - 1 ? "Lowest of " + of + " stores" : "Lower than " + hi + " of " + of + " stores" };
}
/** "Stands out on sales and overtime": the numbers where four stores in five are on one side, the farthest first. Null when there are none */
export function standsOut(rows: Spot[]): string | null {
  const L = rows.map((r) => { const s = standsAt(r.pts, r.id); return { on: r.on, x: s && s.of >= 10 ? Math.max(s.lo, s.hi) / s.of : 0 }; }).filter((q) => q.x >= 0.8).sort((a, b) => b.x - a.x).slice(0, 2);
  return L.length ? "Stands out on " + L.map((q) => q.on).join(" and ") : null;
}
function One({ r }: { r: Spot }) {
  const [ref, W] = useWidth(), me = r.pts.find((p) => p.id === r.id), s = standsAt(r.pts, r.id), V = r.pts.map((p) => p.v), line = r.line || (r.mid == null ? null : { v: r.mid, t: "Middle store " + r.fmt(r.mid) }), lo = Math.min(...V, line?.v ?? Infinity), hi = Math.max(...V, line?.v ?? -Infinity), P = 9, X = (v: number) => P + (hi > lo ? (v - lo) / (hi - lo) : 0.5) * (W - 2 * P);
  useCard(ref, (k): Say | null => { const p = r.pts.find((x) => x.id === k), q = p && standsAt(r.pts, k); return p ? { t: p.n, tv: r.fmt(p.v), rows: line ? [{ k: line.t.replace(/ [^ ]*\d[^ ]*$/, ""), v: r.fmt(line.v), c: "var(--fu-ink)", as: "line" }] : [], s: [line ? change(p.v, line.v, line.t.replace(/ [^ ]*\d[^ ]*$/, ""), /%$/.test(r.fmt(p.v))) : null, q ? q.t + ". No. " + (q.hi + 1) + " of " + q.of + ", the highest first" : null] } : null; });
  const tw = line && W ? wideOf(line.t, 13) : 0, x = line ? X(line.v) : 0, tx = Math.max(0, Math.min(W - tw, x - tw / 2));
  const head = <><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{r.l}</b><span className="block text-[14px] leading-snug text-muted-foreground">{s ? (r.only ? s.t.replace(/stores$/, r.only.replace(/ only$/, "") + " stores") : s.t) : me ? "No other store to hold it against" : "None on file for this store"}</span></span><b className="shrink-0 text-[19px] font-medium leading-tight tracking-[-0.02em] tabular-nums text-foreground">{me ? r.fmt(me.v) : "–"}</b>{r.run ? <Icon name="chevron-right" size={18} className="-ml-1.5 mt-0.5 shrink-0 text-fu-faint" /> : null}</>, c = "flex w-full items-start gap-3 rounded-md px-2 text-left";
  return <div className="min-w-0 py-2.5" data-spot={r.k}>{r.run ? <button type="button" onClick={r.run} className={cn(c, "min-h-11 hover:bg-accent")}>{head}</button> : <div className={c}>{head}</div>}
    {r.pts.length > 1 ? <div className="mt-1 px-2"><div ref={ref} data-chart="x" tabIndex={0} role="group" aria-label={r.l + ", " + r.pts.length + " stores" + (me ? ". This store " + r.fmt(me.v) : "") + (s ? ". No. " + (s.hi + 1) + " of " + s.of + ", the highest first" : "") + (line ? ". " + line.t : "")} className="w-full select-none" style={{ height: 42 }}>{W ? <svg width={W} height={42} className="block overflow-visible" aria-hidden="true">
      <line x1={0} x2={W} y1={12} y2={12} style={{ stroke: "var(--fu-grid-base)" }} />
      {r.pts.map((p) => (p.id === r.id ? null : <g key={p.id} data-i={p.id}><rect x={X(p.v) - 1} y={5} width={2} height={14} fill="transparent" /><rect data-b x={X(p.v) - 0.75} y={5} width={1.5} height={14} style={{ fill: "var(--fu-axis)" }} fillOpacity={0.5} /></g>))}
      {line ? <><line x1={x} x2={x} y1={1} y2={25} style={{ stroke: "var(--card)" }} strokeWidth={6} /><line x1={x} x2={x} y1={1} y2={25} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2.5} strokeLinecap="round" /><text x={tx} y={38.5} fontSize="13" style={{ fill: "var(--fu-body)" }}>{line.t}</text></> : null}
      {me ? <g data-i={me.id}><circle data-b cx={X(me.v)} cy={12} r={7.5} fill={BLUE} style={{ stroke: "var(--card)" }} strokeWidth={2.5} /></g> : null}</svg> : null}</div></div> : null}</div>;
}
/** One store on a strip of every store, a number a row: a thin line is a store, the blue dot is this one, the black line is the middle store. The words say how many stores it is higher or lower than */
export function Spots({ rows, first = 9 }: { rows: Spot[]; /** show this many, then the rest on a tap */ first?: number }) {
  const [all, setAll] = React.useState(false), L = all ? rows : rows.slice(0, first);
  return <><p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="size-3 rounded-full" style={{ background: BLUE }} />This store</span><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-3.5 w-[1.5px]" style={{ background: "var(--fu-axis)" }} />Each other store</span></p>
    <div className="-mx-2 mt-1 grid gap-x-8 md:grid-cols-2">{L.map((r) => <One key={r.k} r={r} />)}</div>{rows.length > first ? <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show " + (rows.length - first) + " more"}</button> : null}</>;
}

/** The heading over a part of a long page */
export const Head = ({ t, s }: { t: string; s?: string }) => <div className="mt-3"><p role="heading" aria-level={2} className="text-[21px] font-medium leading-tight tracking-[-0.02em] text-foreground">{t}</p>{s ? <p className="mt-0.5 text-[14px] leading-snug text-muted-foreground">{s}</p> : null}</div>;

/** One row of the detail: what it is, its one number in words, and what is inside. A tap opens the cards under it. What is inside is only drawn, and only asked for, once it is open */
export function Opens({ icon, t, sub, v, vsub, tags, on, set, children }: { icon: IconName; t: string; /** what is inside */ sub: string; /** the one number. undefined while it is being read, null when there is none */ v?: React.ReactNode; /** what the number is, read straight after it: "of sales, last 7 days" */ vsub?: React.ReactNode; /** tags that change how the number is read */ tags?: React.ReactNode; on: boolean; set: (on: boolean) => void; children: React.ReactNode }) {
  return <div data-opens className="flex flex-col gap-4"><button type="button" aria-expanded={on} onClick={() => set(!on)} className={cn("flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-fu-card transition-colors hover:bg-accent sm:px-5", on && "bg-fu-selected")}>
    <span className="flex size-9 shrink-0 items-center justify-center self-start rounded-[10px] bg-fu-track text-fu-body"><Icon name={icon} size={18} /></span>
    <span className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-6"><span className="block min-w-0"><b className="block text-[16px] font-medium leading-snug text-foreground">{t}</b><span className="block text-[14px] leading-snug text-muted-foreground max-sm:hidden">{sub}</span></span>
      {v === null && !tags ? null : <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-sm:mt-0.5">{v === null ? null : v === undefined ? <i role="status" aria-label="Loading" className="inline-block h-5 w-24 animate-pulse rounded-md bg-fu-track" /> : <span className="text-[14px] leading-snug text-fu-body"><b className="mr-1 text-[19px] font-medium leading-tight tracking-[-0.02em] tabular-nums text-foreground">{v}</b> {vsub}</span>}{tags}</span>}
      <span className="mt-0.5 block text-[14px] leading-snug text-muted-foreground sm:hidden">{sub}</span></span>
    <Icon name="chevron-down" size={18} className={cn("-ml-1 shrink-0 text-fu-faint transition-transform", on && "rotate-180")} /></button>{on ? children : null}</div>;
}

/** Sorting for a table a page draws itself (months, mostly): the order the rows start in, and a heading that turns it. Nothing on file always goes last */
export function useSorted<R, K extends string>(rows: R[], get: Record<K, (r: R) => number | string | null | undefined>, start: NoInfer<K>, d: 1 | -1 = -1): { rows: R[]; by: Sort<K>; on: (s: Sort<K>) => void } {
  const [by, on] = React.useState<Sort<K>>({ k: start, d }), g = get[by.k];
  return { by, on, rows: rows.slice().sort((a, b) => { const p = g(a), q = g(b); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : (typeof p === "string" ? p.localeCompare(String(q)) : p - (q as number)) * by.d; }) };
}
