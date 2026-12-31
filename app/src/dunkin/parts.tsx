// The pieces the Dunkin' pages share: number cards, ranked rows with a bar, a waiting block, and the panel for one store.
import * as React from "react";
import { Card, Drawer, Stat } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { BLUE } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { R, S, loadTab, retryTab, money, num, place, set, useS, type TabName } from "@/dunkin/core";

/** A quiet block where a card will be, so nothing jumps when the numbers arrive */
export const Wait = ({ h = 220 }: { h?: number }) => <Card><div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-4" style={{ height: h }}><i className="h-5 w-40 rounded-md bg-fu-track" /><i className="flex-1 rounded-lg bg-fu-track-soft" /></div></Card>;
export const Oops = ({ t, again }: { t: string; again?: () => void }) => <Card><div className="flex flex-col items-center gap-3 py-6"><p role="alert" className="text-center text-[15px] text-muted-foreground">{t}</p>{again ? <Button variant="outline" size="sm" onClick={again}>Try again</Button> : null}</div></Card>;
export const None = ({ t }: { t: string }) => <p className="flex flex-1 items-center justify-center py-8 text-center text-[15px] text-muted-foreground">{t}</p>;
/** Four numbers across, two on a phone */
export const Stats = ({ items }: { items: [string, React.ReactNode, React.ReactNode?][] }) => <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{items.map(([l, v, d]) => <Card key={l}><Stat l={l} v={v} d={d} /></Card>)}</div>;
/** Something to keep in mind about the numbers. Gray: it is said, not judged */
export const Note = ({ children }: { children: React.ReactNode }) => <p className="flex gap-2.5 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body"><Icon name="info" size={19} className="mt-px shrink-0 text-muted-foreground" /><span>{children}</span></p>;

export type RankRow = { k: string; name: string; sub?: string; t: string; v: number | null; store?: string };
/** A ranked list: name, number, and a bar underneath to compare by. Ten rows, then all of them on a tap */
export function Ranked({ rows, word, color = BLUE, wide, empty = "Nothing loaded yet.", first = 10 }: { rows: RankRow[]; word: string; color?: string; /** two columns on a wide screen */ wide?: boolean; empty?: string; first?: number }) {
  const [all, setAll] = React.useState(false), top = Math.max(1, ...rows.map((r) => Number(r.v) || 0)), list = all ? rows : rows.slice(0, first);
  if (!rows.length) return <None t={empty} />;
  return <><div className={cn("-mx-2", wide && "lg:columns-2 lg:gap-x-6")}>{list.map((r) => { const inner = <><span className="flex items-start gap-3 text-[15px]"><span className="min-w-0 flex-1"><b className="block font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{r.name}</b>{r.sub ? <span className="block text-[14px] leading-snug text-muted-foreground">{r.sub}</span> : null}</span><b className="shrink-0 whitespace-nowrap font-medium tabular-nums text-foreground">{r.t}</b></span><span className="mt-2 block h-2.5 rounded-full bg-fu-track-soft"><i className="block h-full rounded-full" style={{ width: (Math.max(0, Number(r.v) || 0) / top) * 100 + "%", background: color }} /></span></>, c = "block w-full break-inside-avoid rounded-md px-2 py-2.5 text-left";
      return r.store ? <button key={r.k} type="button" onClick={() => set({ peek: r.store! })} className={cn(c, "hover:bg-accent")}>{inner}</button> : <div key={r.k} className={c}>{inner}</div>; })}</div>
    {rows.length > first ? <button type="button" onClick={() => setAll(!all)} className="mt-auto h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length + " " + word}</button> : null}</>;
}
/** What a section reads, asked for the first time it is on screen */
export function useTab<T = any>(t: TabName): { d: T | null; err: string } { useS(); React.useEffect(() => { loadTab(t); }); return { d: (R.tabs[t] as T) || null, err: R.tabErr[t] || "" }; }
/** The waiting blocks, or the words when it didn't load */
export const Pending = ({ err, t }: { err: string; t: TabName }) => (err ? <Oops t={err} again={() => retryTab(t)} /> : <><div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Wait key={i} h={62} />)}</div><Wait h={360} /></>);

const Part = ({ t, children }: { t: string; children: React.ReactNode }) => <section><h3 className="mb-2 text-[15px] font-medium text-foreground">{t}</h3><div className="grid grid-cols-2 gap-x-4 gap-y-4">{children}</div></section>;
const Line = ({ t }: { t: string }) => <p className="col-span-2 text-[15px] text-muted-foreground">{t}</p>;
/** One store, everything on file for it. Opens from any list and from search */
export function StorePeek() {
  useS(); const on = !!S.peek; React.useEffect(() => { if (on) (["labor", "stock", "orders"] as TabName[]).forEach(loadTab); }, [on]);
  const s = (R.over?.by_store || []).find((x) => x.name === S.peek), day = (t: TabName, list: string) => { const d = R.tabs[t]; return d ? ((d[list] || []) as any[]).find((x) => x.name === S.peek) || null : undefined; }, lab = day("labor", "stores"), stk = day("stock", "by_store"), ord = day("orders", "by_store");
  const wait = (t: TabName) => <Line t={R.tabErr[t] || "Loading"} />;
  return <Drawer open={on} onClose={() => set({ peek: null })} title={S.peek || ""} sub={s ? place(s) : undefined}>
    <Part t="Sales">{s && s.net != null ? <><Stat l="Net sales" v={money(s.net)} /><Stat l="Comps and discounts" v={money(s.comps)} />{s.voids != null ? <Stat l="Voids" v={money(Math.abs(s.voids))} d={s.void_count != null ? num(s.void_count) + (s.void_count === 1 ? " void" : " voids") : undefined} /> : null}</> : <Line t="No sales in Crunchtime for this day" />}</Part>
    <Part t="Labor">{lab === undefined ? wait("labor") : lab ? <><Stat l="Labor of net sales" v={lab.pct == null ? "Not in" : lab.pct + "%"} d="Shown, not judged" /><Stat l="Labor dollars" v={money(lab.cost)} /><Stat l="Hours worked" v={num(lab.hours)} d={num(lab.people) + " people"} /><Stat l="Overtime hours" v={num(lab.ot)} /></> : <Line t="No clock-ins on file for this day" />}</Part>
    <Part t="Stock on hand">{stk === undefined ? wait("stock") : stk ? <><Stat l="On hand" v={money(stk.value)} d="Running stock, not a count" /><Stat l="Products in stock" v={num(stk.products)} /></> : <Line t="No stock on file" />}</Part>
    <Part t="Orders">{ord === undefined ? wait("orders") : ord ? <><Stat l="Orders" v={num(ord.orders)} /><Stat l="Order dollars" v={money(ord.total)} /></> : <Line t="No orders on file" />}</Part>
  </Drawer>;
}
