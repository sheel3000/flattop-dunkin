// Goals on other pages: one store's card, and where the store's month stands. Both stay away until somebody has set a goal for that month. The arithmetic is in goals.ts.
import * as React from "react";
import { Card, See, Tag } from "@/components/kit";
import { cn } from "@/lib/utils";
import { fmtD, go, useAsk } from "@/dunkin/core";
import { NAME, PACE, WHATS, goalOf, heading, pace, setOf, write, type GAns, type Pace, type Raw, type What } from "@/dunkin/goals";

export const monthOf = (d: string, long = true) => fmtD(d.slice(0, 7) + "-15", long ? { month: "long", year: "numeric" } : { month: "long" });
/** Red is behind, green is ahead or on pace, gray can't be said yet */
export const PaceTag = ({ p }: { p: Pace | null }) => (p ? <span data-pace={p} className={cn("inline-flex min-h-6 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium leading-tight", p === "behind" ? "bg-fu-negative-soft text-fu-negative-text" : p === "ahead" || p === "on" ? "bg-fu-positive-soft text-fu-positive-text" : "bg-fu-track text-fu-body")}>{PACE[p]}</span> : null);
/** Where it is heading, as written: food shows both ways, since the owner hasn't said if 28% counts paper */
export const headText = (r: Raw, w: What) => { const h = heading(r, w); return !h ? "Not in" : w === "food" ? write(w, h.v) + ", " + write(w, h.both) + " with paper" : write(w, h.v); };
/** This month's goals when any is set, or nothing */
export const useSetGoals = (on = true) => { const d = useAsk<GAns>("dunkin_goals", on ? { p_if_set: true } : null).d; return d && !d.none && d.stores ? d : null; };
export function StoreGoals({ code }: { code: string }) {
  const d = useSetGoals(), r = d?.stores?.find((x) => x[0] === code), set = d ? setOf(d) : {}; if (!d || !r || !set[code]) return null;
  return <Card title={monthOf(d.month, false) + " goals"} sub={r[5] + " of " + (r[5] + r[8]) + " days in"} info={["Month to date plus the store's own forecast for the rest. Ahead or behind is said only when the goal is outside where the month can still land.", "Nothing is called before 7 days are in, 14 for food."]} right={<See onClick={() => go("goals")} label="Open Goals">Goals</See>}>
    <div>{WHATS.filter((w) => set[code]![w]).map((w) => { const g = goalOf(d, set, r, w); return <div key={w} className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium text-foreground">{NAME[w]}</b><span className="block text-[14px] text-muted-foreground">Heading for {headText(r, w)}</span></span><span className="text-right"><b className="block text-[15px] font-medium tabular-nums text-foreground">{write(w, g.v)}</b><span className="block text-[13px] text-muted-foreground">goal</span></span><PaceTag p={pace(r, w, g.v)} /></div>; })}</div></Card>;
}
export { Tag };
