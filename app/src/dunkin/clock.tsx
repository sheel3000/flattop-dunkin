// A manager's clock that never stops, taken out of labor as our reading until payroll says (labor_clock_days and ct_labor_used in the database).
// Every labor number the site shows is already without it. Here: the small tag that says so wherever labor is shown, what opens from it (on file, taken out, what is left,
// why we think so, and the payroll question), and the card on the labor finding. Nothing shows when no store has such a clock, or when payroll said the hours are paid.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Card, Drawer, Tag, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { H, R, S, addD, agg, go, hrs, ids, md, mdY, money, num, p1, useAsk, useS } from "@/dunkin/core";
import { Meter } from "@/dunkin/parts";
import { city, nm } from "@/dunkin/money/parts";
import { usePanel, useQuestions } from "@/dunkin/money/questions";

export type Paid = "paid" | "not_paid" | null;
type CStore = { code: string; job: string; note: string | null; paid: Paid; rate: number; first: string; sure: Record<string, number> | null };
export type Clocks = { from: string; to: string; question: number | null; stores: CStore[]; /** [store, day, hours, overtime hours, dollars] */ days: [string, string, number, number, number][]; group: { pct: number; pct_file: number; ot: number; ot_file: number; cost: number; cost_file: number } };
const PALE = "color-mix(in srgb, " + BLUE + " 38%, transparent)";
/** The tag is never what a page waits for: the read goes out once nothing else is being read. wait: hold it longer still */
let sent = false;
export const useClock = (wait = false) => { const [late, setLate] = React.useState(sent); React.useEffect(() => { if (late || wait) return; const t = setInterval(() => { if (sent || !R.busy) { sent = true; clearInterval(t); setLate(true); } }, 150); return () => clearInterval(t); }, [late, wait]); const d = useAsk<Clocks>("dunkin_labor_clock", wait || !late ? null : {}).d; if (d) H.adjusted = new Set(d.stores.filter((s) => s.paid !== "paid").map((s) => s.code)); return d; };
/** The clock's part of a stretch of days at some stores */
export const part = (d: Clocks, codes: string[], a: string, z: string) => d.days.reduce((t, r) => (r[1] >= a && r[1] <= z && codes.includes(r[0]) ? { h: t.h + r[2], ot: t.ot + r[3], usd: t.usd + r[4], n: t.n + 1 } : t), { h: 0, ot: 0, usd: 0, n: 0 });
const told = (p: Paid) => (p === "not_paid" ? "Payroll said these hours are not paid." : "This is our reading. Payroll hasn't confirmed it.");
const WHY = "The clock shows a full 24-hour day, then about 18 or 19 hours, by turns, week after week. Nobody works that.";
const LIKE = "Managers are never clocked out at other stores either, but there those hours don't reach labor. Here they do, as overtime with a cost.";

/** On file, the clock, and what the site shows: three bars on one scale */
export function Three({ file, clock, pct, pctFile }: { file: number; clock: number; pct?: number | null; pctFile?: number | null }) {
  return <div className="flex flex-col gap-3"><Meter l="Labor on file" t={money(file) + (pctFile != null ? ", " + p1(pctFile) : "")} v={file} max={file} color="var(--fu-axis)" /><Meter l="The manager clock" t={"\u2212" + money(clock)} v={clock} max={file} color={PALE} /><Meter l="What we show" t={money(file - clock) + (pct != null ? ", " + p1(pct) : "")} v={file - clock} max={file} /></div>;
}
const P = ({ children }: { children: React.ReactNode }) => <p className="text-[15px] leading-snug text-fu-body">{children}</p>;
function More({ d, code, close }: { d: Clocks; code?: string; close: () => void }) {
  const q = useQuestions(), [open, panel] = usePanel(q.d), row = q.d?.rows.find((x) => x.id === d.question), on = d.stores.filter((s) => s.paid !== "paid"), s = code ? on.find((x) => x.code === code) : undefined;
  const ask = row ? <Button onClick={() => open({ q: row })}>{row.state === "answered" ? "See payroll's answer" : "See the payroll question"}</Button> : null;
  if (s) { const z = S.day, a = addD(z, -27), x = agg([s.code], a, z), c = part(d, [s.code], a, z), sure = s.sure || {}, seen = (sure.seen || 0) + (sure.alone || 0), all = Object.values(sure).reduce((t, v) => t + v, 0), pf = x.net > 0 && x.cost != null ? (100 * (x.cost + c.usd)) / x.net : null;
    return <><Drawer open onClose={close} title="Manager clock left out" sub={nm(s.code) + (city(s.code) ? ", " + city(s.code) : "")} foot={ask}>
      {x.cost != null ? <section><p className="mb-3 text-[14px] text-muted-foreground">28 days to {md(z)}</p><Three file={x.cost + c.usd} clock={c.usd} pct={x.net > 0 ? (100 * x.cost) / x.net : null} pctFile={pf} /><p className="mt-3 text-[14px] leading-snug text-muted-foreground">{hrs(c.h)} hours taken out, {hrs(c.ot)} of them overtime.</p></section> : null}
      <section className="flex flex-col gap-2"><h3 className="text-[15px] font-medium text-foreground">Why we think so</h3><P>{WHY}</P><P>Oracle shows it as {s.job}, a job nobody clocks out. {LIKE}</P>{s.note ? <P>{s.note}</P> : null}</section>
      <section className="flex flex-col gap-2"><h3 className="text-[15px] font-medium text-foreground">How sure</h3><P>{told(s.paid)}</P>{all ? <P>{"Of the last " + all + " days, " + seen + " show exactly the clock's hours and nothing else in overtime. " + (sure.fits || 0) + " fit the same pattern" + (sure.likely ? ", " + sure.likely + " are likely" : "") + (sure.none ? ". On " + sure.none + " we couldn't be sure of the clock, so nothing was taken out and labor may still read a little high" : "") + "."}</P> : null}<P>Crunchtime's own numbers are kept as they came. If payroll says the hours are paid, answer the question and the cost goes back in.</P></section></Drawer>{panel}</>; }
  const g = d.group; return <><Drawer open onClose={close} title={on.length === 1 ? "A manager clock left out" : on.length + " manager clocks left out"} sub="All stores, for scale" foot={ask}>
    <section><p className="mb-3 text-[14px] text-muted-foreground">{md(d.from)} to {mdY(d.to)}</p><div className="grid grid-cols-2 gap-x-4 gap-y-3">{([["Labor of sales", p1(g.pct), p1(g.pct_file)], ["Overtime hours", num(g.ot), num(g.ot_file)]] as [string, string, string][]).map(([l, v, f]) => <div key={l}><p className="text-[14px] text-muted-foreground">{l}</p><p className="text-[21px] font-medium leading-tight tabular-nums text-foreground">{v}</p><p className="text-[14px] text-muted-foreground">{f} on file</p></div>)}</div></section>
    <section className="flex flex-col gap-2"><P>{WHY}</P><P>{LIKE}</P><P>{on.every((x) => x.paid === "not_paid") ? told("not_paid") : told(null)}</P></section>
    <section><h3 className="mb-1 text-[15px] font-medium text-foreground">The stores</h3>{on.map((x) => { const c = part(d, [x.code], d.from, d.to); return <button key={x.code} type="button" onClick={() => go("store", x.code)} className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"><span className="min-w-0 flex-1"><span className="block text-[15px] text-foreground">{nm(x.code)}</span><span className="block text-[14px] text-muted-foreground">{money(c.usd)} and {num(c.ot)} overtime hours taken out</span></span><Icon name="chevron-right" size={18} className="shrink-0 text-fu-faint" /></button>; })}</section></Drawer>{panel}</>;
}
/** The tag beside a labor number. With a store: only at a store with such a clock. Without one: when any store in view has one */
export function ClockTag({ code, wait, every }: { code?: string | null; wait?: boolean; /** the number beside it counts every store, whatever is in view */ every?: boolean }) {
  useS(); const d = useClock(wait), [open, setOpen] = React.useState(false), view = new Set(ids()), on = (d?.stores || []).filter((s) => s.paid !== "paid" && (code ? s.code === code : every || view.has(s.code)));
  if (!d || !on.length) return null;
  const sure = on.every((s) => s.paid === "not_paid");
  return <><button type="button" data-clock onClick={(e) => { e.stopPropagation(); setOpen(true); }} className="group -my-2 inline-flex min-h-11 items-center text-left"><span data-tag className="inline-flex min-h-7 items-center gap-1 rounded-full bg-fu-track py-0.5 pl-2.5 pr-1.5 text-[13px] font-medium leading-tight text-fu-body group-hover:bg-fu-selected"><span>Adjusted: {on.length > 1 ? "manager clocks" : "manager clock"} left out{sure ? ", confirmed" : ""}</span><Icon name="chevron-right" size={14} className="shrink-0 text-muted-foreground" /></span></button>{open ? <More d={d} code={code || undefined} close={() => setOpen(false)} /> : null}</>;
}

// ---- on the labor finding
type Test = { cost: number; net: number; over: number; by_sales: number; before: number; early: number; least: number | null };
export type Beside = { file_n: number; file_usd: number; stores: { code: string; paid: Paid; usd: number; hours: number; on_days: number; days: number; file: Test; now: Test | null; was: boolean; still: boolean | null }[] };
export const CLOCK_ABOUT: Why[] = [WHY, LIKE, ["How it is taken out", "Day by day, from store totals: the clock's hours, regular for the first 40 of the week and overtime after that, at the rate this clock carries on the days it can be seen alone. Days that don't show it are left as they are."], ["Our reading", "Payroll hasn't confirmed it. Crunchtime's numbers are kept as they came, and answering the payroll question puts the cost back or confirms it, store by store."]];
/** What each of these stores looked like on file, what was taken out, and whether it is still over */
export function ClockCard({ c }: { c?: Beside }) {
  const q = useQuestions(), [open, panel] = usePanel(q.d), row = q.d?.rows.find((x) => x.clock), L = c?.stores || []; if (!L.length) return null;
  const tests = (t: Test) => [t.over, t.by_sales, t.before, t.early].filter((v) => v > 0).length;
  return <Card title={L.length === 1 ? "A manager clock that never stops" : "Manager clocks that never stop"} sub="Labor a day, last 92 days" tags={<Tag>{L.every((s) => s.paid) ? "Payroll answered" : "Our reading, not confirmed by payroll"}</Tag>} info={CLOCK_ABOUT}>
    <div className="flex flex-col gap-6">{L.map((s) => { const n = s.now, paid = s.paid === "paid"; return <div key={s.code}><button type="button" onClick={() => go("store", s.code)} className="-mt-2.5 flex min-h-11 items-center text-left text-[15px] font-medium text-foreground hover:underline">{nm(s.code)}</button>
      {paid ? <p className="text-[15px] leading-snug text-foreground">Payroll says these hours are paid, so all {money(s.file.cost)} a day counts.</p> : <><Three file={s.file.cost} clock={s.file.cost - (n ? n.cost : s.file.cost)} pctFile={(100 * s.file.cost) / s.file.net} pct={n ? (100 * n.cost) / n.net : null} />
        <p className="mt-3 text-[15px] leading-snug text-foreground">{!n || n.least == null ? "" : s.still ? "Still over in all four tests, by " + money(n.least) + " a day. On file it was " + money(s.file.least) + "." : tests(n) ? "Off the list: over in only " + tests(n) + " of the four tests. On file it was " + money(s.file.least) + " a day over." : "Off the list: not over in any of the four tests. On file it was " + money(s.file.least) + " a day over."}</p></>}</div>; })}</div>
    {row ? <div className="mt-5"><Button size="sm" variant="outline" onClick={() => open({ q: row })}>{row.state === "answered" ? "See payroll's answer" : "See the payroll question"}</Button></div> : null}{panel}</Card>;
}
