// Find money > Store by store: what each store needs, grouped by what to do, and every store by the dollars at stake. Reads dunkin_store_read(): see storeactions.tsx.
import * as React from "react";
import { Card, Chips, Insight, Page, Tag } from "@/components/kit";
import { go, num, scoped, useAsk, useS } from "@/dunkin/core";
import { city, nm } from "@/dunkin/money/parts";
import { Oops, Ranked, Wait } from "@/dunkin/parts";
import { ABOUT, ICON } from "@/dunkin/storeactions";
import { GROUP, K, groups, nothing, rank, title, worth, type Ans, type GroupOf } from "@/dunkin/storeread";

const stores = (n: number) => num(n) + (n === 1 ? " store" : " stores"), SHOW = 5;
function Group({ g, d }: { g: GroupOf; d: Ans }) {
  const [all, setAll] = React.useState(false), L = all ? g.stores : g.stores.slice(0, SHOW), G = GROUP[g.kind];
  return <Card title={G.l + ": " + stores(g.stores.length)} sub={G.s} right={g.usd ? <span className="whitespace-nowrap text-[15px] text-fu-body"><b className="font-medium tabular-nums text-foreground">{K(g.usd)}</b> a year</span> : undefined} data-group={g.kind}>
    <div>{L.map(({ code, a }) => { const s = d.stores[code], v = worth(a); return <Insight key={code} icon={ICON[a.kind]} t={nm(code)} sub={city(code) + ". " + line(a.kind, s)} tag={a.sure === "ask" && g.kind !== "food" ? <Tag>{s.clock ? title(a, s, d.rules) : "Ask first"}</Tag> : undefined} v={v || undefined} vsub={v ? "a year" : undefined} onClick={() => go("store", code)} />; })}</div>
    {g.stores.length > SHOW ? <button type="button" onClick={() => setAll(!all)} className="mt-1 min-h-11 w-full border-t border-border text-[15px] font-medium text-fu-body hover:text-foreground">{all ? "Show fewer" : "Show all " + g.stores.length}</button> : null}</Card>;
}
/** The two numbers that put it there */
const line = (k: GroupOf["kind"], s: Ans["stores"][string]): string => { const h = s.gap == null ? "open 24 hours" : Math.abs(Math.round(s.gap)) + "% " + (s.gap < 0 ? "fewer" : "more") + " hours than stores like it", o = Math.round(s.ot) + " h overtime a week"; return k === "trim" ? "Visits down " + Math.round(-(s.vy || 0)) + "%, " + h : k === "food" ? "Food cost " + (s.food || 0).toFixed(1) + "%, stores its size " + (s.food_usual || 0).toFixed(1) + "%" : k === "copy" ? "Sales up " + Math.round(s.ny || 0) + "%, " + h : o + ", " + h; };

export function ByStore() {
  useS(); const q = useAsk<Ans>("dunkin_store_read", {}), [v, setV] = React.useState("What to do"), full = q.d;
  const keep = new Set(scoped().map((s) => s.code)), d = React.useMemo(() => (full && full.stores ? { ...full, stores: Object.fromEntries(Object.entries(full.stores).filter(([c]) => keep.has(c))) } : full), [full, Array.from(keep).join()]);
  if (!d) return <Page title="Store by store">{q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={120} /><Wait h={320} /></>}</Page>;
  if (d.none || !d.stores) return <Page title="Store by store"><Card title="Worked out tomorrow morning" sub="It is made each day at 8:23 AM Central" /></Page>;
  const G = groups(d), none = nothing(d), R = rank(d).filter((r) => r.all > 0), sum = G.reduce((t, g) => t + g.usd, 0), n = Object.values(d.stores).filter((s) => s.cards.length).length, top = R.slice(0, 5), T = R.reduce((t, r) => t + r.all, 0);
  return <Page title="Store by store" sub={stores(n) + " to act on. Nothing stands out at the other " + num(none.length)} info={ABOUT(d)}>
    <Chips label="View" o={["What to do", "By dollars"]} v={v} on={setV} />
    {v === "By dollars" ? <Card title="Dollars at stake, every store" say={top.length === 5 && T ? "Start with these five: " + Math.round((100 * top.reduce((t, r) => t + r.all, 0)) / T) + "% of the dollars" : null} sub="A year, low end. What we'd do there, and its other findings on cost" info={["The low end of each reading on this page, and the store's other findings on cost (the last hour, bacon, food and drink never rung up). A finding that looks at the same dollars twice is counted once.", "Lost sales are never added in.", "Estimates, and nobody has tried most of them yet."]}>
      <Ranked word="stores" first={12} rows={R.map((r) => ({ k: r.code, name: nm(r.code), sub: r.first ? title(r.first, d.stores[r.code], d.rules) : city(r.code) + ". Other findings only", t: K(r.all), v: r.all, run: () => go("store", r.code) }))} /></Card>
      : <><p className="text-[15px] leading-snug text-fu-body">{"Together about " + K(sum) + " a year at the low end, if every one is done and holds. An estimate."}</p>{G.map((g) => <Group key={g.kind} g={g} d={d} />)}
        {d.not_read.length ? <p className="text-[14px] leading-snug text-muted-foreground">Not read: {d.not_read.map(nm).join(", ")}. Too new, or visits fell by more than a third.</p> : null}</>}
  </Page>;
}
