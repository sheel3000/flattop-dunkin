// What we think is behind two findings (bacon, and food and drink never rung up). The evidence comes from dunkin_use_why(), worked out once a morning. A line is shown only
// while the numbers behind it still say so, and every card says it is a best guess: nobody counts a shelf or a bin.
import * as React from "react";
import { Card, Tag } from "@/components/kit";
import { count, md, useAsk } from "@/dunkin/core";
import { nm } from "@/dunkin/money/parts";

export type UseWhy = { allowed?: boolean; none?: boolean; from: string; to: string; listed: number; pile: { n: number; packs: number | null; top: { code: string; packs: number; weeks: number } | null }; quarters: { since: string; n: number; every: number } | null; shaky: string[]; sisters: { n: number; mid: number | null }; others: { product: string; name: string; over: number }[] | null; drinks: { product: string; name: string; slow: number | null; busy: number | null; n_slow: number; n_busy: number }[] | null };
export const useWhyOf = () => { const d = useAsk<UseWhy>("dunkin_use_why", {}).d; return d && d.allowed !== false && !d.none ? d : null; };
/** Poured out, as far as the numbers go: well more of it is never rung up at the slowest stores than at the busiest */
export const poured = (d: UseWhy) => (d.drinks || []).filter((x) => x.slow != null && x.busy != null && x.n_slow >= 5 && x.n_busy >= 5 && x.slow - x.busy >= 8);
/** Only bacon is over: nothing else on the same sandwiches is even a third as far over */
export const baconOnly = (d: UseWhy) => { const o = d.others || [], b = o.find((x) => x.product === "P10775"), rest = o.filter((x) => x !== b); return b && b.over >= 10 && rest.length > 1 && rest.every((x) => x.over * 3 <= b.over) ? { b, rest } : null; };
const Say = ({ t, children }: { t: string; children: React.ReactNode }) => <div className="border-t border-border py-3.5 first:border-t-0 first:pt-0 last:pb-0"><b className="block text-[16px] font-medium leading-snug text-foreground">{t}</b><div className="mt-1 text-[15px] leading-snug text-fu-body">{children}</div></div>;
const Row = ({ l, v, max }: { l: string; v: number; max: number }) => <div className="flex items-center gap-3 text-[14px]"><span className="w-[118px] shrink-0 text-muted-foreground">{l}</span><span className="h-2 flex-1 overflow-hidden rounded-full bg-fu-track"><i className="block h-full rounded-full" style={{ width: Math.max(2, (100 * Math.max(0, v)) / max) + "%", background: "var(--fu-blue, #4d94ff)" }} /></span><span className="w-10 text-right tabular-nums text-foreground">{v > 0 ? "+" : ""}{v}%</span></div>;
const since = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const GUESS = <Tag>Best guess, nobody counts</Tag>;

export function BaconWhy({ d }: { d: UseWhy }) {
  const o = baconOnly(d), t = d.pile.top, q = d.quarters, far = d.sisters.mid != null && d.sisters.mid > -5;
  return <Card title="What we think is happening" tags={GUESS} data-why="bacon">
    {o ? <Say t="Likely heavy portions, or cooked and thrown out"><p className="mb-3">Bacon is far over and the rest barely is. If whole sandwiches were going out unpaid, everything on them would be over.</p><div className="flex flex-col gap-2">{[o.b, ...o.rest].map((x) => <Row key={x.product} l={x.name} v={x.over} max={o.b.over} />)}</div><p className="mt-2 text-[14px] text-muted-foreground">Bought over similar stores, for what was rung up</p></Say> : null}
    {d.pile.packs && t ? <Say t="Probably not sitting in a freezer">The typical store here bought about {count(d.pile.packs, "case")} more than a similar store would have since {md(d.from)}. At {nm(t.code)} it is about {t.packs}, or {count(t.weeks, "week")} of bacon.{q && q.every ? " And " + q.every + " of the " + d.listed + " bought over the usual for their sales in every quarter since " + since(q.since) + "." : ""}</Say> : null}
    {far ? <Say t="Not shared with a sister store">The nearest sister stores aren't buying less to match.</Say> : null}
    {t ? <Say t="How to settle it">Count the bacon at {nm(t.code)} today. If there aren't about {t.packs} extra cases, it isn't the freezer. Count again in a week, and watch how many strips go on a sandwich.</Say> : null}
  </Card>;
}
export function DrinkWhy({ d }: { d: UseWhy }) {
  const p = poured(d), e = (d.drinks || []).find((x) => x.product === "P10233"), same = e && e.slow != null && e.busy != null && Math.abs(e.slow - e.busy) < 5;
  if (!p.length && !same) return null;
  const names = p.map((x, i) => (i ? x.name.toLowerCase() : x.name)).join(" and ");
  return <Card title="What we think is happening" tags={GUESS} data-why="use">
    {p.length ? <Say t={names + ": likely made and poured out"}><p className="mb-3">Slow stores lose the most of it, as they would if a batch is made and not sold in time.</p><div className="grid gap-4 sm:grid-cols-2">{p.map((x) => <div key={x.product}><p className="mb-1.5 text-[14px] text-muted-foreground">{x.name}, never rung up</p><div className="flex gap-6"><span><b className="block text-[22px] font-medium tabular-nums text-foreground">{x.slow}%</b><span className="text-[14px] text-muted-foreground">{x.n_slow} slowest stores</span></span><span><b className="block text-[22px] font-medium tabular-nums text-foreground">{x.busy}%</b><span className="text-[14px] text-muted-foreground">{x.n_busy} busiest stores</span></span></div></div>)}</div></Say> : null}
    {same ? <Say t="Espresso: not clear yet">Slow and busy stores look alike, {e!.slow}% and {e!.busy}% never rung up. Extra shots, drinks made again and test shots would all look like this.</Say> : null}
    <Say t="How to settle it">At one slow store, write down every batch of iced coffee poured out for a week. At one busy store, weigh ten espresso shots.</Say>
  </Card>;
}
