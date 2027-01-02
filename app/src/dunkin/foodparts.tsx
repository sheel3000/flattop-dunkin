// Buying > Food cost: which stores bought more than 28% of sales in a whole month, by how much, and for how many months in a row.
// The month itself comes from dunkin_food_between, so it is the same number the month shows below; the months before it from dunkin_food, to a tenth of a point.
// Red is only for a store over on food alone: it is over however the owner reads his 28%. A store over only once paper is counted stays gray.
import * as React from "react";
import { Tips, change } from "@/components/hover";
import { Card, Tag, Tile, type Why } from "@/components/kit";
import { soft } from "@/components/ui/chart-kit";
import { BLUE, ORANGE } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { H, count, fmtD, go, mdY, num, useAsk } from "@/dunkin/core";
import { None, Wait } from "@/dunkin/parts";
import { BOOK, LINE, pc1, type Food } from "@/dunkin/worth";
import { Fixed } from "@/dunkin/between";

export type OverRow = { code: string; /** share of sales: food alone, and food with paper */ food: number; both: number };
const mon = (m: string) => fmtD(m + "-01", { month: "long" }), monY = (m: string) => fmtD(m + "-01", { month: "short", year: "numeric" }), SHOW = 12;
/** The months before this one at one store, oldest first, null where a month isn't whole on file */
type Past = { m: string; v: number | null }[];
/** How long a store has been over, in words. Counts back from the month shown and stops at a month under the line or not on file */
export function since(past: Past, m: string): { n: number; t: string } {
  let n = 1, i = past.length - 1; while (i >= 0 && past[i].v != null && past[i].v! > LINE) { n++; i--; }
  if (n > 1) return { n, t: "Over since " + monY(past[i + 1].m) + ", " + n + " months in a row" };
  const last = past.slice().reverse().find((x) => x.v != null && x.v > LINE); return { n, t: last ? "New. Last over in " + monY(last.m) : past.some((x) => x.v != null) ? "New. Never over before on file" : "No month before it on file" };
}
/** Each store over the line: its share, how far over, since when, and its last months as thin columns against the line */
function Rows({ rows, m, red, past, first = 8 }: { rows: { code: string; v: number }[]; m: string; /** judged: over on food alone */ red: (code: string) => boolean; past: (code: string) => Past | null; first?: number }) {
  const [all, setAll] = React.useState(false), L = all ? rows : rows.slice(0, first);
  return <><p className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground"><span>Small bars: the last 12 months, {mon(m)} last</span><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="w-4 border-t-2 border-dashed border-foreground" />28% line</span></p>
    <div className="-mx-2 grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">{L.map((r) => { const P = past(r.code), B = (P || []).slice(-(SHOW - 1)).concat([{ m, v: r.v }]), M = Math.max(LINE, ...B.map((b) => b.v || 0)) * 1.04, hot = red(r.code), name = H.by[r.code]?.short || r.code;
      return <Tips key={r.code} mode="x" get={(k: string) => { const b = B[Number(k)]; return b ? { t: name + ", " + monY(b.m), tv: b.v == null ? undefined : pc1(b.v), rows: [{ k: "The line", v: LINE + "%", c: "var(--fu-ink)", as: "dash" }], s: [b.v == null ? "Not on file" : change(b.v, LINE, "The line", true)], open: "Open" } : null; }} run={() => go("store", r.code)} role="group" aria-label={name + ", " + pc1(r.v) + " of sales"}>
        <button type="button" data-over={r.code} onClick={() => go("store", r.code)} className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_104px] items-center gap-x-3 rounded-md px-2 py-2.5 text-left hover:bg-accent">
          <span className="min-w-0"><b className="block text-[15px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{name}</b><span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[15px] tabular-nums"><b className={cn("font-medium", hot ? "text-fu-negative-text" : "text-foreground")}>{(r.v - LINE).toFixed(1)} pts over</b><span className="text-[14px] text-fu-body">{pc1(r.v)}</span></span><span className="block text-[13px] leading-snug text-muted-foreground">{P ? since(P, m).t : "\u00a0"}</span></span>
          <span aria-hidden="true" className="relative flex h-11 items-end gap-[2px]">{B.map((b, i) => { const over = (b.v || 0) > LINE, now = i === B.length - 1; return <span key={b.m} data-i={i} className="flex h-full min-w-0 flex-1 items-end"><i data-b className="block w-full rounded-[2px]" style={{ height: b.v == null ? 2 : (b.v / M) * 44, background: b.v == null ? "var(--fu-line-strong)" : over ? (hot ? soft(ORANGE, now ? 0 : 0.3) : soft(BLUE, now ? 0 : 0.2)) : soft(BLUE, 0.66) }} /></span>; })}<i className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground" style={{ bottom: (LINE / M) * 44 - 1 }} /></span></button></Tips>; })}</div>
    {rows.length > first ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length + " stores"}</button> : null}</>;
}
/** The month's stores against the line. rows: every store with the whole month on file */
export function OverLine({ m, rows, picked, wait }: { /** "2026-12" */ m: string; rows: OverRow[] | null; /** it is the month on screen, so it needs no tag saying which month it is */ picked: boolean; /** the month is still being read */ wait: boolean }) {
  const [paper, setPaper] = React.useState(false), { d } = useAsk<Food>("dunkin_food", rows && rows.length ? { p_what: "stores", p_store: null } : null), at = (d?.store_months || []).indexOf(m), by = React.useMemo(() => new Map((d?.stores || []).map((s) => [s.code, s])), [d]);
  if (!rows) return wait ? <Wait h={360} /> : null;
  if (!rows.length) return null;
  const past = (c: string): Past | null => { const s = by.get(c); return !s || at < 0 ? null : d!.store_months!.slice(0, at).map((x, i) => ({ m: x, v: (paper ? s.food_paper_pct : s.food_pct)[i] ?? null })); }, f = (r: OverRow) => (paper ? r.both : r.food), over = (g: (r: OverRow) => number) => rows.filter((r) => g(r) > LINE), o1 = over((r) => r.food).length, o2 = over((r) => r.both).length, L = over(f).sort((a, b) => f(b) - f(a)), alone = new Set(over((r) => r.food).map((r) => r.code)), N = rows.length;
  const before = at > 0 && L.length ? L.map((r) => past(r.code)).filter((p): p is Past => !!p && p.length > 0 && p[p.length - 1].v != null) : [], was = before.filter((p) => p[p.length - 1].v! > LINE).length, prev = at > 0 ? mon(d!.store_months![at - 1]) : "", how = paper ? " with paper" : "";
  const sub = before.length && before.length === L.length ? (was === 0 ? (L.length === 1 ? "It was not over in " + prev : "None of the " + L.length + " was over in " + prev) : was === L.length ? (L.length === 1 ? "It was over in " + prev + " too" : "All " + L.length + " were over in " + prev + " too") : was + " of the " + L.length + (was === 1 ? " was" : " were") + " over in " + prev + " too") : before.length ? was + " of the " + before.length + " with " + prev + " on file " + (was === 1 ? "was" : "were") + " over then too" : undefined;
  const info: Why[] = [["Over the line", "The store's bills dated in " + monY(m) + ", over that month's net sales. Over means more than 28% of sales. Points over is how far past 28% it is."], ["Why two counts", "The owner's line is 28% of sales. He has not yet said whether that means food alone or food and paper. A store over on food alone is over either way, so it is red. A store over only once paper is counted is not colored."],
    ["Since when", "The months in a row it has been over, counting back from " + monY(m) + (d?.loaded?.first_month ? ". Bills are on file from " + monY(d.loaded.first_month) : "") + "."], ["What was bought", "A month with one more delivery reads high, and the next one low. " + BOOK], "Tap a store to open it."];
  return <Card title="Stores over the 28% line" say={L.length ? L.length + " of " + N + (N === 1 ? " store was" : " stores were") + " over 28%" + how + " in " + mon(m) : "No store was over 28%" + how + " in " + mon(m)} sub={sub} tags={<>{picked ? null : <Fixed t={"Last whole month, " + monY(m)} />}<Tag>What was bought</Tag>{paper ? <Tag>Not judged yet</Tag> : null}</>} info={info}>
    <div data-over-line className="mb-4 grid grid-cols-2 gap-2 sm:max-w-[520px]"><Tile l="On food alone" v={o1 + " of " + N} bad={o1 > 0 && !paper} on={!paper} onClick={() => setPaper(false)} /><Tile l="With paper counted" v={o2 + " of " + N} on={paper} onClick={() => setPaper(true)} /></div>
    {L.length ? <Rows key={String(paper)} m={m} rows={L.map((r) => ({ code: r.code, v: f(r) }))} red={(c) => alone.has(c)} past={past} /> : <None icon="check" t={"Every store was at or under 28%" + how} />}</Card>;
}
export const monthOf = (d: string) => d.slice(0, 7);
