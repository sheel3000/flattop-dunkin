// The home page: the day on screen for the stores in view, what is worth a look, every store in one table, and the week around it.
import * as React from "react";
import { ClockTag } from "@/dunkin/clock";
import { Blocks, BLUE, Columns, Heat, Trend, type Col } from "@/components/charts";
import type { IconName } from "@/components/ui/icons";
import { Card, CardHead, Insight, Key, Page, See, Seg, SubTabs, Tag, Tile, Tiles } from "@/components/kit";
import { k } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, STATE, addD, agg, before, cents, chg, codesArg, count, go, hour, hrs, ids, md, mdY, monday, money, num, p1, range, scopeLabel, scoped, set, states, useAsk, usePeriod, useS, versus, wd, type Agg } from "@/dunkin/core";
import { Move, None, Ranked, Shade, StoreTable } from "@/dunkin/parts";
import { DayLine, fact, useWeather } from "@/dunkin/weatherparts";
import { SoFarPage } from "@/dunkin/pages/SoFar";
import { CounterPage } from "@/dunkin/pages/Counter";
import { PeriodGaps, PeriodGrid, PeriodHead, PeriodLine, PeriodStates, PeriodTable, usePicked } from "@/dunkin/PeriodCards";
import { PeriodDeliveries, PeriodHours, PeriodItems } from "@/dunkin/PeriodMore";

const TABS = [{ k: "", l: "Overview" }, { k: "counter", l: "The counter" }, { k: "sofar", l: "Today so far" }];

type M = "Sales" | "Checks" | "Average check" | "Week to date" | "Labor" | "Comps";
type Hours = { rows?: [string, string, number, number, number][] };
/** Dollars by hour of the day for the stores in view, from the rows for one day */
export function byHour(d: Hours | null, codes: string[], what: 3 | 4 = 4): number[] | null { if (!d) return null; const on = new Set(codes), o = Array(24).fill(0); for (const r of d.rows || []) if (on.has(r[0])) o[r[2]] += Number(r[what]) || 0; return o; }
/** The hours worth drawing: from the first one with sales to the last */
export const open = (...v: (number[] | null)[]) => { const any = (h: number) => v.some((x) => x && x[h] > 0); let a = 0, z = 23; while (a < 23 && !any(a)) a++; while (z > a && !any(z)) z--; return any(a) ? Array.from({ length: z - a + 1 }, (_, i) => a + i) : ([] as number[]); };
function Hero() {
  useS(); const { by: sky } = useWeather(),  [m, setM] = React.useState<M>("Sales"), [view, setView] = React.useState("7 days"), I = ids(), d = agg(I, S.day), mon = monday(S.day), wk = agg(I, mon, S.day), was = before(I, S.day), day = wd(S.day, "long"), last = "the " + day + " before";
  const g = versus(I, S.day), gtx = versus(I, S.day, S.day, "tx"), gwk = versus(I, mon, S.day), dt = d.ticket != null && was?.ticket ? (d.ticket / was.ticket - 1) * 100 : null, dl = d.pct != null && was?.pct != null ? d.pct - was.pct : null, dc = d.compPct != null && was && was.compPct != null ? d.compPct - was.compPct : null, pt = (v: number) => (Math.abs(v) < 0.05 ? "0.0 pts" : Math.abs(v).toFixed(1) + " pts");
  const tiles: { m: M; v: string; c: React.ReactNode }[] = [{ m: "Sales", v: d.days ? money(d.net) : "Not in", c: <Move v={g} /> }, { m: "Checks", v: num(d.tx), c: <Move v={gtx} /> }, { m: "Average check", v: cents(d.ticket), c: <Move v={dt} /> }, { m: "Week to date", v: wk.days ? money(wk.net) : "Not in", c: <Move v={gwk} /> }, { m: "Labor", v: p1(d.pct), c: dl == null ? null : <Move v={dl} t={pt(dl)} /> }, { m: "Comps", v: p1(d.compPct), c: dc == null ? null : <Move v={dc} t={pt(dc)} /> }];
  const get = (a: Agg) => ({ Sales: a.net, "Week to date": a.net, Checks: a.tx, "Average check": a.ticket, Labor: a.pct, Comps: a.compPct })[m], fmt = (v: number) => (m === "Sales" || m === "Week to date" ? k(v) : m === "Checks" ? num(v) : m === "Average check" ? "$" + v.toFixed(2) : v.toFixed(1) + "%"), exact = (v: number) => (m === "Sales" || m === "Week to date" ? money(v) : fmt(v));
  const week = view === "7 days", list = (week ? range(addD(S.day, -6), 7) : [35, 28, 21, 14, 7, 0].map((x) => addD(S.day, -x))).filter((x) => H.sales[x] && get(agg(I, m === "Week to date" ? monday(x) : x, x)) != null);
  const col = (x: string): Col => { const a = agg(I, m === "Week to date" ? monday(x) : x, x), b = m === "Sales" && week ? before(I, x) : null; return { l: week ? wd(x) : md(x), l2: week ? String(Number(x.slice(8))) : "", t: wd(x) + ", " + md(x) + fact(sky, x), f: exact(get(a) || 0), mf: b ? money(b.net) : undefined, v: get(a) || 0, mark: b ? b.net : null }; };
  const hrOn = view === "By hour", now = useAsk<Hours>("dunkin_hours", hrOn && H.checks[S.day] ? { p_from: S.day } : null), prev = useAsk<Hours>("dunkin_hours", hrOn && H.checks[addD(S.day, -7)] ? { p_from: addD(S.day, -7) } : null), hn = byHour(now.d, I), hp = byHour(prev.d, I), hs = hn ? open(hn, hp) : [];
  return <Card className="overflow-hidden p-0 sm:p-0"><CardHead className="px-4 pt-4 sm:px-5" title={day + ", " + mdY(S.day)} sub={was ? "Change is against " + wd(addD(S.day, -7)) + ", " + md(addD(S.day, -7)) : md(addD(S.day, -7)) + " isn't on file to compare with"} info={[["Source", "Crunchtime, which has each day the morning after."], ["The small number", was ? "The change on " + last + ", " + md(addD(S.day, -7)) + ". Labor and comps show the change in points." : "It would be the change on " + last + ", but " + md(addD(S.day, -7)) + " isn't on file, so there is nothing to hold this day against."], ["No red or green", "Shown, not judged: no targets are set for these numbers."], "Tap a number to chart it. Tap a bar to move to that day."]} />
    <div role="tablist" aria-label="What to chart" className="grid grid-cols-3 gap-2 p-3 pb-0 sm:p-5 sm:pb-0 xl:grid-cols-6">{tiles.map((t) => <button key={t.m} type="button" role="tab" aria-selected={m === t.m} onClick={() => { setM(t.m); if (t.m !== "Sales" && view === "By hour") setView("7 days"); }} className={cn("flex min-w-0 flex-col items-start justify-start rounded-[12px] bg-fu-track px-2.5 py-2.5 text-left transition-shadow sm:px-3.5 sm:py-3", m === t.m ? "ring-2 ring-inset ring-[var(--fu-blue)]" : "hover:ring-1 hover:ring-inset hover:ring-fu-line-strong")}><span className="max-w-full truncate whitespace-nowrap text-[13px] text-muted-foreground sm:text-[15px]">{t.m === "Comps" ? <>Comps <span className="sm:hidden">%</span><span className="max-sm:hidden">(% sales)</span></> : t.m === "Average check" ? <><span className="sm:hidden">Avg check</span><span className="max-sm:hidden">Average check</span></> : t.m}</span><span className="mt-0.5 block text-[17px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground max-[23.4rem]:text-[15px] sm:text-[21px]">{t.v}</span><span className="flex min-h-6 items-center">{t.c}</span></button>)}</div>
    <div className="p-4 sm:p-5"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><Seg className="max-sm:[&_button]:px-2 max-sm:[&_button]:text-[14px]" o={m === "Sales" ? ["7 days", day + "s", "By hour"] : ["7 days", day + "s"]} v={view === "7 days" || view === "By hour" ? view : day + "s"} on={setView} /><Key items={hrOn ? ([[BLUE, day]] as [string, string, ("line" | "dash" | "dots" | "box")?][]).concat(hp ? [["var(--fu-axis)", "The " + day + " before", "dash"]] : []) : m === "Sales" && week && list.some((x) => before(I, x)) ? [["var(--fu-ink)", "Week before", "dots"]] : []} /></div>
      {hrOn ? !H.checks[S.day] ? <None t="Sales by hour aren't on file for this day" /> : now.err ? <None t={now.err} /> : hn ? hs.length > 2 ? <Trend latest={false} exact={money} height={250} labels={hs.map((h) => hour(h, false))} titles={hs.map((h) => hour(h) + " to " + hour((h + 1) % 24))} fmt={k} series={[{ n: day, v: hs.map((h) => hn[h]), area: true }].concat(hp ? [{ n: "The " + day + " before", v: hs.map((h) => hp[h]), dash: true, thin: true, color: "#a6a6a6" } as any] : [])} /> : <None t="No sales by hour for these stores on this day" /> : <div className="h-[250px] animate-pulse rounded-lg bg-fu-track-soft" />
        : list.length ? <Columns height={250} name={m} markName={m === "Sales" && week ? "Week before" : undefined} fmt={fmt} sel={list.indexOf(S.day)} onSel={(i) => { if (list[i]) set({ day: list[i] }); }} data={list.map(col)} /> : <None t={m + " isn't on file for these days"} />}</div></Card>;
}
type Look = { id: string; icon: IconName; t: string; where: string; val: string; /** a word under the value */ sub?: string; run: () => void };
/** Things a person would want to know about, said as facts. No targets are set, so nothing here is a miss */
function looks(): Look[] {
  const L = scoped(), day = S.day, mon = monday(day), out: Look[] = [], s = H.sales[day] || {}, l = H.labor[day], prev7 = range(addD(day, -7), 7).filter((d) => H.sales[d]), peek = (id: string) => () => set({ peek: id });
  for (const x of L) { const had = prev7.filter((d) => H.sales[d][x.code] && H.sales[d][x.code][0] > 0).length; if (!s[x.code] && had >= 2) out.push({ id: "ns" + x.code, icon: "alert", t: "No sales on file this day", where: x.short, val: had + " of " + prev7.length, sub: "days before had sales", run: peek(x.code) }); }
  if (l) for (const x of L) { if (s[x.code] && s[x.code][0] > 0 && !l[x.code]) out.push({ id: "nl" + x.code, icon: "clock", t: "Sales but no clock-ins", where: x.short, val: money(s[x.code][0]), sub: "in sales", run: peek(x.code) }); }
  if (l) L.filter((x) => l[x.code] && l[x.code][4] > 0).sort((a, b) => l[b.code][4] - l[a.code][4]).slice(0, 3).forEach((x) => out.push({ id: "op" + x.code, icon: "clock", t: "No clock-out", where: x.short, val: num(l[x.code][4]), sub: l[x.code][4] === 1 ? "punch to check" : "punches to check", run: peek(x.code) }));
  L.map((x) => ({ x, g: versus([x.code], day) })).filter((q) => q.g != null && q.g < 0).sort((a, b) => a.g! - b.g!).slice(0, 3).forEach((q) => out.push({ id: "dn" + q.x.code, icon: "trending-down", t: "Down on the " + wd(day) + " before", where: q.x.short, val: chg(q.g!), sub: money(agg([q.x.code], day).net), run: peek(q.x.code) }));
  L.map((x) => ({ x, a: agg([x.code], mon, day) })).filter((q) => (q.a.ot ?? 0) > 0).sort((a, b) => b.a.ot! - a.a.ot!).slice(0, 3).forEach((q) => out.push({ id: "ot" + q.x.code, icon: "clock", t: "Most overtime", where: q.x.short, val: hrs(q.a.ot) + " h", sub: "since Monday", run: () => go("labor", "overtime") }));
  return out;
}
function WorthALook() {
  useS(); const [all, setAll] = React.useState(false), list = looks(), shown = all ? list : list.slice(0, 6);
  return <Card title="Worth a look" info={["Facts from the day on screen, not misses: no targets are set yet, so nothing is red or green.", "Missing numbers first, then punches with no clock-out, then the three biggest drops on the same day a week before, then the three stores with the most overtime hours since Monday.", "Tap a row to open that store."]} right={list.length ? <Tag>{list.length}</Tag> : null}>
    {shown.length ? <ol className="grid gap-x-10 md:grid-cols-2 xl:grid-cols-3">{shown.map((a) => <li key={a.id} className="border-t border-border first:border-t-0 md:[&:nth-child(2)]:border-t-0 xl:[&:nth-child(3)]:border-t-0"><Insight icon={a.icon} t={a.where} sub={a.t} v={a.val} vsub={a.sub} onClick={a.run} /></li>)}</ol> : <None icon="check" t="Nothing stands out for this day" />}
    {list.length > 6 ? <button type="button" onClick={() => setAll(!all)} className="mt-auto h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + list.length}</button> : null}</Card>;
}
/** Each store's last seven days in percent, up or down on the same day a week before */
function AgainstLastWeek({ className }: { className?: string }) {
  const wide = innerWidth >= 640, ds = range(addD(S.day, -6), 7), L = scoped(), [all, setAll] = React.useState(false), /* a phone's boxes are too narrow for the percent sign: the line above says percent */ pc = wide ? "%" : "", sg = (v: number) => (Math.abs(v) < 0.5 ? "0" + pc : (v > 0 ? "+" : "−") + Math.abs(Math.round(v)) + pc);
  const D = L.map((s) => ({ s, w: versus([s.code], ds[0], S.day) })).filter((x) => ds.some((d) => H.sales[d]?.[x.s.code])).sort((a, b) => Number(a.w == null) - Number(b.w == null) || (a.w ?? 0) - (b.w ?? 0)), show = all ? D : D.slice(0, 12), I = L.map((s) => s.code), any = ds.some((d) => versus(I, d) != null);
  const cell = (codes: string[], a: string, z: string, day: boolean) => { const g = versus(codes, a, z), n = agg(codes, a, z); return g != null ? { t: day ? -Math.min(1, Math.abs(g) / 40) : 0, plain: !day, s: sg(g), tip: money(n.net) + ", " + chg(g) + " on the week before" } : { t: 0, plain: true, dim: true, s: "–", tip: n.days && n.stores ? money(n.net) + ", nothing on file a week before" : "Nothing on file" }; };
  if (!any) return <Card className={className} title="Sales against the week before"><None t="Nothing to compare with yet" s={"The week before " + md(ds[0]) + " to " + mdY(S.day) + " isn't on file."} /></Card>;
  return <Card className={className} title="Sales against the week before" sub={(wide ? "" : "Percent, ") + md(ds[0]) + " to " + md(S.day) + ", biggest drop first"} right={<Shade lo="Small" hi="Big change" />} info={["Each box is one store on one day, against the same day a week earlier.", "A darker box is a bigger change, up or down. The sign says which way. One color on purpose: no targets are set, so nothing here is marked good or bad.", "A dash means one of the two days isn't on file for that store.", "Tap a box to open that store on that day."]}>
    <Heat name="Net sales" top calm h={show.length < 6 ? 48 : 36} head={wide ? 170 : 112} rows={show.map((x) => ({ k: x.s.code, l: x.s.short })).concat(I.length > 1 ? [{ k: "all", l: "All stores" }] : [])} cols={ds.map((d) => wd(d) + " " + Number(d.slice(8))).concat(wide ? ["7 days"] : [])} onPick={(r, c) => { if (show[r]) set(c < 7 && ds[c] !== S.day ? { day: ds[c], peek: show[r].s.code } : { peek: show[r].s.code }); }}
      cell={(r, c) => { const x = show[r], codes = x ? [x.s.code] : I; return c < 7 ? cell(codes, ds[c], ds[c], true) : cell(codes, ds[0], S.day, false); }} />
    {D.length > 12 ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + D.length}</button> : null}
    </Card>;
}
function States() {
  const a = addD(S.day, -6), L = states().map((r) => { const I = H.stores.filter((s) => (s.state || "No state") === r).map((s) => s.code); return { r, n: I.length, a: agg(I, a, S.day), g: versus(I, a, S.day) }; }).sort((x, y) => y.a.net - x.a.net), T = Math.max(1, L.reduce((t, x) => t + x.a.net, 0));
  return <Card title="States" sub={md(a) + " to " + md(S.day)} info={["Net sales for the last 7 days, " + md(a) + " to " + mdY(S.day) + ", and each state's share of them.", "The change is against the 7 days before, at stores with sales on both.", "Tap a state to view only its stores on every page."]}><p aria-hidden="true" className="flex justify-end gap-2.5 text-[13px] text-muted-foreground"><span>vs week before</span><span className="w-[52px] whitespace-nowrap text-right">Of sales</span></p><div className="flex flex-col">{L.map(({ r, n, a, g }) => <button key={r} type="button" onClick={() => { set({ scope: { type: "state", value: r } }); document.getElementById("main")?.scrollTo(0, 0); }} className="-mx-2 rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="mb-2 flex items-center gap-2.5"><span className="min-w-0 flex-1"><b className="block truncate text-[15px] font-medium text-foreground">{STATE[r] || r}</b><span className="text-[14px] tabular-nums text-muted-foreground">{k(a.net)}, {count(n, "store")}</span></span>{g == null ? <span className="text-[14px] text-muted-foreground">–</span> : <Move v={g} />}<b className="w-[52px] text-right text-[17px] font-medium tracking-[-0.02em] tabular-nums text-foreground">{Math.round((a.net / T) * 100)}%</b></span><Blocks v={a.net / T} /></button>)}</div></Card>;
}
/** Deliveries from the picked day on: that day and the three after it */
function Deliveries() {
  const { d, err } = useAsk<{ days?: { day: string; orders: number; total: number; stores: number }[]; pulled?: string | null }>("dunkin_orders", { p_codes: codesArg() }), every = d?.days || [], to = addD(S.day, 3), days = every.filter((x) => x.day >= S.day && x.day <= to), T = Math.max(1, ...days.map((x) => x.total));
  return <Card title="Deliveries" sub={md(S.day) + " to " + md(to)} right={<See label="See orders" onClick={() => go("orders")}>Orders</See>}>{!d ? <None t={err || "Loading"} /> : days.length ? <div className="flex flex-1 flex-col justify-start">{days.map((x) => <button key={x.day} type="button" onClick={() => go("orders")} className="-mx-2 rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="flex justify-between text-[15px] font-medium text-foreground"><span>{wd(x.day) + ", " + md(x.day)}</span><span className="tabular-nums">{k(x.total)}</span></span><span className="my-2 block"><Blocks v={x.total / T} h={12} /></span><span className="block text-[14px] text-muted-foreground">{count(x.orders, "order")} at {count(x.stores, "store")}</span></button>)}</div> : <None icon="truck" t={every.length ? "No deliveries on file for these days" : "No orders on file"} s={every.length ? "On file: " + md(every[0].day) + " to " + md(every[every.length - 1].day) + "." : undefined} />}</Card>;
}
function TopItems() {
  const on = H.itemDays.includes(S.day), { d, err } = useAsk<{ items?: { item: string; qty: number; amount: number }[]; all?: { amount: number } }>("dunkin_items", on ? { p_from: S.day, p_to: S.day, p_codes: codesArg() } : null);
  return <Card title="Top items" sub={"By dollars, " + wd(S.day) + ", " + md(S.day)} right={<See label="See all items" onClick={() => go("items")}>All items</See>}>{!on ? <None t="Items aren't on file for this day" /> : !d ? <None t={err || "Loading"} /> : <Ranked first={5} whole={d.all?.amount ? { n: "All item sales", v: d.all.amount } : undefined} word="items" empty="No items on file for these stores on this day." rows={(d.items || []).slice(0, 5).map((r) => ({ k: r.item, name: r.item, sub: num(r.qty) + " sold", side: d.all?.amount ? ((100 * r.amount) / d.all.amount).toFixed(1) + "%" : undefined, t: money(r.amount), v: r.amount }))} />}</Card>;
}
type Live = { day: string | null; read_at: string | null; net: number | null; checks: number | null; stores: number | null; by_store?: { code: string; name: string; city: string | null; state: string | null; net: number; checks: number; avg: number | null }[] };
/** Today's sales so far, from one reading of the registers. It does not tick up by itself */
function SoFar() {
  const { d, err } = useAsk<Live>("dunkin_more", { p_what: "live" }), on = new Set(ids()), all = S.scope.type === "all";
  if (!d) return err ? null : <div className="h-[120px] animate-pulse rounded-xl bg-fu-track-soft" />;
  const rows = (d.by_store || []).filter((r) => all || on.has(r.code)).sort((a, b) => b.net - a.net), net = all && d.net != null ? d.net : rows.reduce((t, r) => t + Number(r.net || 0), 0), tx = all && d.checks != null ? d.checks : rows.reduce((t, r) => t + Number(r.checks || 0), 0), at = d.read_at ? new Date(d.read_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + ", " + new Date(d.read_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  if (!d.day || !rows.length) return null;
  return <Card title="Today so far" tags={<Tag icon="clock">{wd(d.day) + ", " + at}</Tag>} right={<See label="How it was paid and more" onClick={() => go("today", "sofar")}>More</See>} info={[["Source", "The registers (Oracle MICROS), read once at " + at + ". It is one reading, not a running count, and it only has " + wd(d.day) + ", " + md(d.day) + ": it does not change with the day picker."], ["The rest of this page", "Comes from Crunchtime, which has each day the morning after."], ["Order channels", "How orders came in and how they were paid are on the Today so far tab."], ["Stores", "A store that isn't listed had no sales in that reading."]]}>
    <Tiles n={4}>{([["Net sales", money(net)], ["Checks", num(tx)], ["Average check", tx ? cents(net / tx) : "Not in"], ["Stores with sales", rows.length + " of " + on.size]] as [string, string][]).map(([l, v]) => <Tile key={l} l={l} v={v} />)}</Tiles>
    <div className="pt-3"><Ranked wide first={innerWidth < 640 ? 4 : 6} whole={{ n: "All stores" }} word="stores" rows={rows.map((r) => ({ k: r.code, name: H.by[r.code] ? H.by[r.code].short : r.name, sub: [r.city, num(r.checks) + " checks", r.avg != null ? cents(r.avg) : ""].filter(Boolean).join(", "), t: money(r.net), v: r.net, store: H.by[r.code] ? r.code : undefined }))} /></div></Card>;
}
export function Today() {
  useS(); const all = S.scope.type === "all", many = all && states().length > 1, today = wd(S.day, "long") + ", " + mdY(S.day), v = usePeriod(S.sub === "sofar" ? ["day"] : S.sub === "counter" ? ["day", "month"] : undefined), on = S.sub !== "sofar" && S.sub !== "counter" && v.k !== "day", { d: P, wait } = usePicked(on ? v : { ...v, k: "day" });
  const tabs = <SubTabs page="today" tabs={TABS} cur={S.sub === "sofar" ? "sofar" : S.sub === "counter" ? "counter" : ""} />;
  if (S.sub === "counter") return <Page title="Today" sub={v.k === "month" ? v.label + " at the counter" : "One business day at the counter"} info={["One business day at the counter: how orders came in, sales through the day, payments, what sold and the day's hours. Or a month: how orders came in and how they were paid.", ["Source", "Oracle, all stores together. This reading isn't split by store. Hours and labor come from Crunchtime."]]} tabs={tabs}><CounterPage v={v} /></Page>;
  if (S.sub === "sofar") return <Page title="Today" sub={"So far, from the registers" + (all ? "" : ", " + scopeLabel())} tabs={tabs}><SoFarPage /></Page>;
  if (!H.LATEST) return <Page title="Today" sub="Read from Crunchtime"><Card><None t="No sales days are on file yet" /></Card></Page>;
  if (on) return <Page title={v.label} sub={all ? "All stores" : scopeLabel()} info={[["Source", "Crunchtime, added up over " + v.label + ". Sales by hour and items are on file for fewer days; their cards say how many."], ["Today as it happens", "On the Today so far tab, read from Oracle."]]} tabs={tabs}>
    {!P ? wait || <Card><None icon="clock" t={"Nothing on file for " + v.label} /></Card> : <>
      <PeriodHead v={v} d={P} codes={ids()} title="Added up" />
      <PeriodLine v={v} d={P} />
      <PeriodHours v={v} />
      <PeriodTable v={v} d={P} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{many ? <PeriodStates v={v} d={P} /> : null}<PeriodDeliveries v={v} /><PeriodItems v={v} state={S.scope.type === "state" ? S.scope.value : null} /></div>
      <PeriodGrid v={v} />
      <PeriodGaps v={v} d={P} /></>}
  </Page>;
  const latest = S.day === H.LATEST;
  return <Page title={latest ? "Today" : today} tags={<ClockTag />} sub={latest ? (all ? today : today + ", " + scopeLabel()) : all ? "Picked from the calendar" : scopeLabel()} info={[["Source", "Crunchtime, which has each day the morning after. The latest day on file is " + wd(H.LATEST, "long") + ", " + mdY(H.LATEST) + "."], ["Today as it happens", "On the Today so far tab, read from Oracle. Its sales by store and kitchen screen times follow the day picked; the rest only has today."]]} tabs={tabs}>
    <DayLine />
    {latest ? <SoFar /> : null}
    <Hero />
    <WorthALook />
    <StoreTable title="Every store" start="Day" first={innerWidth < 640 ? 8 : 12} />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{many ? <States /> : null}<Deliveries /><TopItems /></div>
    <AgainstLastWeek />
    {latest ? null : <Card className="py-1 sm:py-1"><Insight icon="clock" t="Today so far" sub="From the registers, on its own tab" onClick={() => go("today", "sofar")} /></Card>}
  </Page>;
}
