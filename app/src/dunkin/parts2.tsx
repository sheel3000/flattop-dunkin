// Pieces for the pages that explain a number with a picture: parts of a whole, steps from one number to another, delivered next to rung up by store,
// where every store stands, a week of small numbers by store, and a few facts side by side. Blue and gray only: shown, not judged.
import * as React from "react";
import { useWidth } from "@/components/charts";
import { Tips, change, like, shareOf, standing, useCard, type Say, type SayRow } from "@/components/hover";
import { Card, CardHead, type Why } from "@/components/kit";
import { soft } from "@/components/ui/chart-kit";
import { BLUE } from "@/lib/palette";
import { host } from "@/lib/host";
import { cn } from "@/lib/utils";
import { None, shade } from "@/dunkin/parts";

/** The second blue, and the gray for what is left over */
export const SOFT = soft(BLUE, 0.55), REST = "var(--fu-allowed)";
const wash = (t: number) => soft(BLUE, 1 - Math.min(1, Math.abs(t)) * 0.9);
const More = ({ all, n, word, on }: { all: boolean; n: number; word: string; on: () => void }) => <button type="button" onClick={on} className="h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + n + " " + word}</button>;

/** A card whose table runs edge to edge: the same heading as every other card, then whatever filters it has, then the table */
export const TableCard = ({ title, sub, tags, right, info, tools, children, ...p }: Omit<React.ComponentProps<"section">, "title"> & { title: React.ReactNode; sub?: React.ReactNode; tags?: React.ReactNode; right?: React.ReactNode; info?: Why[]; /** a search box or chips above the table */ tools?: React.ReactNode; children: React.ReactNode }) => <Card {...p} className={cn("overflow-hidden p-0 sm:p-0", p.className)}><CardHead className="p-4 sm:px-5" title={title} sub={sub} tags={tags} right={right} info={info} />{tools ? <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5">{tools}</div> : null}{children}</Card>;

/** Tags that stand on the page itself and not on a card: white with a thin edge, so they still read as tags on the gray */
export const Tags = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap items-center gap-1.5 [&_[data-tag]]:bg-card [&_[data-tag]]:ring-1 [&_[data-tag]]:ring-border">{children}</div>;
/** A few facts side by side, for the small numbers that go with a big one */
export const Facts = ({ items, className }: { items: [React.ReactNode, React.ReactNode][]; className?: string }) => <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]", className)}>{items.map(([l, v], i) => <div key={i} className="min-w-0"><dt className="text-[13px] leading-snug text-muted-foreground">{l}</dt><dd className="text-[15px] font-medium tabular-nums text-foreground">{v}</dd></div>)}</dl>;

export type Part = { k: string; v: number; /** as written */ t: string; /** its share as written */ p?: string; /** one short line */ s?: string; color: string };
/** Parts of one whole: the bar, then each part with its number. Every part is named beside its color, so nothing hangs on color alone */
export function Stack({ parts, label, total }: { parts: Part[]; label: string; /** the whole, when the parts shown are not all of it */ total?: number }) {
  const on = parts.filter((x) => x.v > 0), sum = total ?? on.reduce((t, x) => t + x.v, 0);
  return <Tips tabIndex={0} role="group" aria-label={label + ", " + on.length + " parts"} get={(k) => { const x = parts.find((q) => q.k === k); return x ? { t: x.k, tv: x.t, rows: [{ k: "Share", c: x.color, v: x.p || shareOf(Math.max(0, x.v), sum) }, { k: "All together", v: like(x.t, sum) }], s: [x.s] } : null; }}><div role="img" aria-label={label + ": " + parts.map((x) => x.k + " " + x.t + (x.p ? ", " + x.p : "")).join("; ")} className="flex h-9 w-full gap-[2px] overflow-hidden rounded-lg">{on.map((x) => <i key={x.k} data-i={x.k} data-b className="h-full min-w-[3px]" style={{ background: x.color, flexGrow: x.v, flexBasis: 0 }} />)}</div>
    <ul className="mt-3 grid gap-x-6 gap-y-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))" }}>{parts.map((x) => <li key={x.k} data-i={x.k} data-key data-bar-row className="flex min-w-0 items-start gap-2.5"><i aria-hidden="true" className="mt-[5px] size-3 shrink-0 rounded-[3px]" style={{ background: x.color }} /><span className="min-w-0 flex-1"><span className="block text-[14px] leading-snug text-muted-foreground">{x.k}</span><span className="flex flex-wrap items-baseline gap-x-2"><b className="text-[17px] font-medium tabular-nums text-foreground">{x.t}</b>{x.p ? <span className="text-[14px] tabular-nums text-fu-body">{x.p}</span> : null}</span>{x.s ? <span className="block text-[13px] leading-snug text-muted-foreground">{x.s}</span> : null}</span></li>)}</ul></Tips>;
}

export type Step = { k: string; /** a whole number starts at zero; a change starts where the last one ended */ v: number; change?: boolean; t: string; p?: string };
/** From one number to another, one change at a time. Every bar is on the same scale from zero, so a small change looks small */
export function Steps({ steps }: { steps: Step[] }) {
  let at = 0; const L = steps.map((s) => { const a = s.change ? at : 0, z = s.change ? at + s.v : s.v; at = z; return { s, a: Math.min(a, z), z: Math.max(a, z) }; }), top = Math.max(1, ...L.map((x) => x.z));
  const first = steps[0]; return <Tips as="ul" tabIndex={0} get={(k) => { const s = steps.find((x) => x.k === k); return s ? { t: s.k, tv: s.t, rows: first && s !== first && first.v > 0 ? [{ k: "Share of " + first.k.charAt(0).toLowerCase() + first.k.slice(1), v: shareOf(Math.abs(s.v), first.v) }, { k: first.k, v: first.t }] : [] } : null; }} className="flex flex-1 flex-col justify-around gap-3">{L.map(({ s, a, z }) => <li key={s.k} data-i={s.k} data-bar-row><p className="flex items-baseline justify-between gap-3 text-[15px]"><span className={cn("min-w-0", s.change ? "text-fu-body" : "font-medium text-foreground")}>{s.k}</span><span className="shrink-0 tabular-nums">{s.p ? <span className="mr-2.5 text-[14px] text-muted-foreground">{s.p}</span> : null}<b className="font-medium text-foreground">{s.t}</b></span></p><span aria-hidden="true" className="relative mt-1.5 block h-2.5 rounded-full bg-fu-track-soft"><i data-b className="absolute inset-y-0 min-w-[4px] rounded-full" style={{ left: "min(" + (a / top) * 100 + "%, calc(100% - 4px))", width: ((z - a) / top) * 100 + "%", background: s.change ? SOFT : BLUE }} /></span></li>)}</Tips>;
}

export type PairRow = { k: string; name: string; /** all of it: pieces delivered */ of: number; /** the part that is accounted for: pieces rung up */ v: number; /** the share as written */ t: string; /** the pieces as written */ s: string; /** what is left, in dollars */ r?: string; run?: () => void };
/** Delivered next to rung up, one bar a store: the whole bar is what was delivered, the blue part is what was rung up, the gray is what is left.
 *  A store with a longer bar took more. The thin line is where the middle store's share would fall on this store's own bar */
export function Pairs({ rows, mid, first = 12 }: { rows: PairRow[]; /** the middle store's share, in percent */ mid?: number | null; first?: number }) {
  const [all, setAll] = React.useState(false), L = all ? rows : rows.slice(0, first), top = Math.max(1, ...L.map((r) => Math.max(r.of, r.v)));
  if (!rows.length) return <None t="Nothing on file" />;
  return <><Tips as="ul" get={(k) => { const r = rows.find((x) => x.k === k); return r ? { t: r.name, tv: r.t, rows: [{ k: "Rung up", v: Math.round(r.v).toLocaleString("en-US"), c: BLUE }, { k: "Delivered", v: Math.round(r.of).toLocaleString("en-US"), c: REST }, ...(r.of > r.v ? [{ k: "Left", v: Math.round(r.of - r.v).toLocaleString("en-US") }] : []), ...(r.r ? [{ k: "Worth", v: r.r.replace(/ left$/, "") }] : [])], s: [mid != null && r.of > 0 ? change((100 * r.v) / r.of, mid, "Middle store", true) : null], open: r.run ? "Open" : undefined } : null; }} className="-mx-2 lg:columns-2 lg:gap-x-6">{L.map((r) => { const over = r.v > r.of, w = (x: number) => (Math.max(0, x) / top) * 100 + "%", inner = <><span className="flex items-baseline gap-3 text-[15px]"><b className="min-w-0 flex-1 truncate font-medium text-foreground">{r.name}</b>{r.r ? <span className="shrink-0 text-[14px] tabular-nums text-muted-foreground">{r.r}</span> : null}<b className="w-[52px] shrink-0 text-right font-medium tabular-nums text-foreground">{r.t}</b></span>
      <span aria-hidden="true" className="relative mt-1.5 block h-3.5"><i data-b className="absolute inset-y-0 left-0 rounded-[4px]" style={{ width: w(r.of), background: REST }} /><i data-b className="absolute inset-y-0 left-0 rounded-[4px]" style={{ width: w(r.v), background: BLUE }} />{over ? <i className="absolute inset-y-0 w-[2px] bg-card" style={{ left: w(r.of) }} /> : null}{mid == null ? null : <i className="absolute inset-y-[-3px] w-[2px] bg-foreground" style={{ left: "calc(" + w((r.of * mid) / 100) + " - 1px)" }} />}</span>
      <span className="mt-1 block text-[13px] leading-snug tabular-nums text-muted-foreground">{r.s}</span></>, c = "block w-full rounded-md px-2 py-2 text-left";
    return <li key={r.k} className="break-inside-avoid">{r.run ? <button type="button" data-i={r.k} data-bar-row onClick={r.run} className={cn(c, "hover:bg-accent")}>{inner}</button> : <div data-i={r.k} data-bar-row className={c}>{inner}</div>}</li>; })}</Tips>
    {rows.length > first ? <More all={all} n={rows.length} word="stores" on={() => setAll(!all)} /> : null}</>;
}

/** Where every store stands on one number: a dot each, the middle store as a line, and the band that holds the middle half of the stores */
export function Strip({ pts, mid, band, fmt, label, onPick }: { pts: { id: string; n: string; v: number }[]; mid: number; band?: [number, number]; fmt: (v: number) => string; label: string; onPick?: (id: string) => void }) {
  const [ref, W] = useWidth(), vs = pts.map((p) => p.v), step = 20, lo = Math.floor(Math.min(...vs, mid) / step) * step, hi = Math.max(lo + step, Math.ceil(Math.max(...vs, mid) / step) * step), X = (v: number) => 12 + ((v - lo) / (hi - lo)) * (W - 24), ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step), R = 6;
  useCard(ref, (k): Say | null => { const p = pts.find((x) => x.id === k); return p ? { t: p.n, tv: fmt(p.v), rows: [{ k: "Middle store", v: fmt(mid), c: "var(--fu-ink)", as: "line" }, ...(band ? [{ k: "Half the stores", v: fmt(band[0]) + " to " + fmt(band[1]), c: "var(--fu-track)" } as SayRow] : [])], s: [standing(p.v, vs)], open: onPick ? "Open" : undefined } : null; }, onPick);
  // dots that would sit on each other stack up instead, so every store can be seen
  const put = React.useMemo(() => { const rows: number[] = []; return pts.slice().sort((a, b) => a.v - b.v).map((p) => { const x = X(p.v); let r = 0; while (rows[r] != null && x - rows[r] < R * 2 + 1) r++; rows[r] = x; return { p, x, r }; }); }, [pts, W, lo, hi]), tall = Math.max(1, ...put.map((q) => q.r + 1)), B = 26 + tall * (R * 2 + 1), H = B + 26;   // eslint-disable-line react-hooks/exhaustive-deps
  const t = "Middle store " + fmt(mid), at = X(mid), half = t.length * 3.6;
  return <div ref={ref} data-chart="xy" tabIndex={0} role="group" aria-label={label + ", " + pts.length + " stores. Left and right arrows read them one by one"} className="w-full select-none" style={{ height: H }}>{W ? <svg width={W} height={H} role="img" aria-label={label + ". Middle store " + fmt(mid) + (band ? ", half the stores between " + fmt(band[0]) + " and " + fmt(band[1]) : "") + ". Lowest " + fmt(Math.min(...vs)) + ", highest " + fmt(Math.max(...vs))}>
    {band ? <rect x={X(band[0])} y={20} width={Math.max(2, X(band[1]) - X(band[0]))} height={B - 20} rx={6} style={{ fill: "var(--fu-track)" }} /> : null}
    <line x1={0} x2={W} y1={B + 0.5} y2={B + 0.5} style={{ stroke: "var(--fu-grid-base)" }} /><line x1={X(mid)} x2={X(mid)} y1={18} y2={B} style={{ stroke: "var(--fu-ink)" }} strokeWidth={2} />
    {put.map(({ p, x, r }) => <circle key={p.id} data-i={p.id} data-b cx={x} cy={B - 2 - R - r * (R * 2 + 1)} r={R} fill={BLUE} fillOpacity={0.72} style={{ stroke: "var(--card)" }} className={onPick ? "cursor-pointer" : undefined} onClick={() => onPick?.(p.id)} />)}
    <text x={Math.max(half, Math.min(W - half, at))} y={13} textAnchor="middle" fontSize="13" fontWeight={500} style={{ fill: "var(--fu-ink)" }}>{t}</text>
    {ticks.map((v) => <text key={v} x={X(v)} y={H - 7} textAnchor={v === lo ? "start" : v === hi ? "end" : "middle"} fontSize="13" style={{ fill: "var(--fu-axis)" }}>{fmt(v).replace(/(\d)\.0+(?=\D|$)/, "$1")}</text>)}</svg> : null}</div>;
}

export type WeekRow = { k: string; name: string; sub?: string; t: string; /** one a column, null where there is nothing on file */ v: (number | null)[]; run?: () => void };
/** A week of small numbers by store: a shaded box a day and the week's total. On a phone the boxes go under the name */
export function WeekRows({ cols, rows, fmt, first = 10, word = "stores" }: { cols: string[]; rows: WeekRow[]; fmt: (v: number) => string; first?: number; word?: string }) {
  const [all, setAll] = React.useState(false), L = all ? rows : rows.slice(0, first), hi = Math.max(1, ...rows.flatMap((r) => r.v.map((x) => x || 0))), grid = { gridTemplateColumns: "repeat(" + cols.length + ", minmax(0, 1fr))" }, row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-2 sm:grid-cols-[minmax(0,230px)_minmax(0,1fr)_84px]";
  return <><Tips get={(k) => { const i = k.lastIndexOf("|"), r = rows.find((x) => x.k === k.slice(0, i)), v = r?.v[Number(k.slice(i + 1))]; return r ? { t: r.name + ", " + cols[Number(k.slice(i + 1))], tv: v == null ? undefined : fmt(v), rows: [{ k: "Total", v: r.t }], s: [v == null ? "Not on file" : null], open: r.run ? "Open" : undefined } : null; }} className="-mx-2"><div aria-hidden="true" className={cn(row, "pb-1 text-[13px] text-muted-foreground")}><span className="max-sm:hidden" /><span className="grid gap-1 text-center max-sm:col-span-2" style={grid}>{cols.map((c) => <span key={c}>{c}</span>)}</span><span className="text-right max-sm:hidden">Total</span></div>
    {L.map((r) => { const C: any = r.run ? "button" : "div"; return <C key={r.k} type={r.run ? "button" : undefined} onClick={r.run} className={cn(row, "w-full rounded-md py-2 text-left", r.run && "hover:bg-accent")}><span className="min-w-0"><b className="block truncate text-[15px] font-medium leading-snug text-foreground">{r.name}</b>{r.sub ? <span className="block truncate text-[13px] leading-snug text-muted-foreground">{r.sub}</span> : null}</span>
      <span className="grid gap-1 max-sm:order-3 max-sm:col-span-2" style={grid}>{r.v.map((v, i) => <span key={i} data-i={r.k + "|" + i} data-cell aria-label={cols[i] + " " + (v == null ? "not on file" : fmt(v))} className="flex h-7 items-center justify-center rounded-[7px] text-[13px] font-medium tabular-nums" style={{ background: v ? wash(shade(v, 0, hi)) : "var(--fu-track-soft)", color: !v ? "var(--fu-axis)" : Math.abs(shade(v, 0, hi)) > (host.dark() ? 0.86 : 0.5) ? "#17110f" : "var(--fu-ink)" }}>{v == null ? "–" : v ? fmt(v) : ""}</span>)}</span>
      <b className="text-right text-[15px] font-medium tabular-nums text-foreground">{r.t}</b></C>; })}</Tips>
    {rows.length > first ? <More all={all} n={rows.length} word={word} on={() => setAll(!all)} /> : null}</>;
}
