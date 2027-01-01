// Labor over days, weeks and months for one store, or for the stores in view. Ends on the day picked at the top of the page.
// One read for each view (dunkin_labor_time): the stretch, the same stretch a year earlier, the stretch before it, and the group's middle store.
// Mounted with one line: <LaborTime store={id} /> on a store's page, <LaborTime store={null} pick /> on the Labor page (pick adds a store picker).
// Nothing is judged, because no labor target is set: blue and gray only. A number that isn't on file is said to be missing, never drawn as zero.
import * as React from "react";
import { BLUE, Columns, GRAY, Trend, useWidth, type Col, type Series } from "@/components/charts";
import { Card, Chips, Fold, Key, Seg, Stat, Tag, Tile, Tiles } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { k as short } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, STATE, addD, cents, chg, fmtD, md, monday, money, num, p1, scopeLabel, scoped, states, stretch, useAsk, useS, wd } from "@/dunkin/core";
import { Move, None, PerTag } from "@/dunkin/parts";
import { ClockTag } from "@/dunkin/clock";

type Grain = "day" | "week" | "month";
type M = "pct" | "h" | "cost" | "ot" | "pay" | "splh";
type Nums = Partial<Record<M, number | null>> & { ck?: number | null; /** checks per labor hour */ cplh?: number | null; /** store days somebody worked, and those with overtime on file */ sd?: number; osd?: number; /** days somebody worked, and stores */ days?: number; stores?: number };
type Same = { stores: number; sd: number; osd: number; h: number; h0: number; cost: number; cost0: number; ot: number | null; ot0: number | null };
type Row = Nums & { k: string; z: string; gap: boolean; /** the same stores on matching days, this year and last */ same?: Same | null; ly: Nums | null; mid: (Partial<Record<M, number | null>> & { n: number }) | null };
/** A stretch held against another on the same stores and matching days: x now, x0 then */
type Pair = { from: string; to: string; cover: number; h: number; h0: number; cost: number; cost0: number; ot: number | null; ot0: number | null; pct: number | null; pct0: number | null; hb: number | null; hb0: number | null; ck: number | null; ck0: number | null };
type Ans = { error?: string; first: string | null; last: string | null; from: string; to: string; states?: string[]; ot_states?: string[]; rows: Row[]; now?: Nums; before?: Pair | null; year?: Pair | null; /** months of the year before with sales but no labor on file yet */ no_labor?: string[] };

const GRAIN: [string, Grain][] = [["Days", "day"], ["Weeks", "week"], ["Months", "month"]], SPANS: Record<Grain, number[]> = { day: [30, 60, 90], week: [13, 26, 52], month: [] };
const hours = (v: number) => (Math.abs(v) >= 100 ? num(v) : (Math.round(v * 10) / 10).toLocaleString("en-US")), dollars = (v: number) => (Math.abs(v) >= 99500 ? short(v) : money(v));
const MS: Record<M, { l: string; name: string; /** over the bars and on the axis */ f: (v: number) => string; /** in full */ x: (v: number) => string; /** can be held against one middle store even when all stores are added up */ rate?: boolean }> = {
  pct: { l: "Labor %", name: "Labor, share of sales", f: (v) => p1(v), x: (v) => p1(v), rate: true },
  h: { l: "Hours", name: "Hours worked", f: (v) => (v >= 9950 ? Math.round(v / 1000) + "K" : hours(v)), x: hours },
  cost: { l: "Cost", name: "Labor cost", f: short, x: (v) => money(v) },
  ot: { l: "Overtime", name: "Overtime hours", f: (v) => (v >= 9950 ? Math.round(v / 1000) + "K" : hours(v)), x: hours },
  pay: { l: "Pay per hour", name: "Pay per hour", f: cents, x: cents, rate: true },
  splh: { l: "Sales per hour", name: "Sales per labor hour", f: cents, x: cents, rate: true },
};
const ORDER = Object.keys(MS) as M[];
/** Hours, cost and overtime add up, so for a group they are read for one store a day: more stores are open than a year ago. Where last year is on file both
 *  sides are the same stores on matching days, as the arrows on the tiles are. then: last year's side */
const ADDS = (m: M): m is "h" | "cost" | "ot" => m === "h" || m === "cost" || m === "ot";
function perOf(r: Row, m: "h" | "cost" | "ot", then = false): number | null { const s = r.same, n = m === "ot" ? "osd" : "sd", v = s && s[n] ? (then ? s[m === "h" ? "h0" : m === "cost" ? "cost0" : "ot0"] : s[m]) : then ? null : r[m], d = s && s[n] ? s[n] : r[n]; return v == null || !d ? null : v / d; }
const lastOf = (m: string) => { const y = Number(m.slice(0, 4)), q = Number(m.slice(5, 7)); return m.slice(0, 8) + String(new Date(Date.UTC(y, q, 0)).getUTCDate()).padStart(2, "0"); };
const month = (d: string) => fmtD(d, { month: "long", year: "numeric" }), dayLong = (d: string) => wd(d) + ", " + md(d) + ", " + d.slice(0, 4);
const nameOf = (g: Grain, r: { k: string; z: string }) => (g === "day" ? wd(r.k) + ", " + md(r.k) : g === "week" ? "Week of " + md(r.k) : month(r.k));
/** ["2025-01", "2025-02", "2025-10"] as "January to February 2025, October 2025" */
function monthsText(ms: string[]) { const out: [string, string][] = []; for (const m of ms) { const p = out[out.length - 1], next = p && addD(lastOf(p[1] + "-01"), 1).slice(0, 7); if (p && next === m) p[1] = m; else out.push([m, m]); } return out.map(([a, z]) => stretch(a + "-01", lastOf(z + "-01"))).join(", "); }
const worked = (r: Nums) => (r.days || 0) > 0;
/** Why a period isn't whole, in a few words, or nothing when it is */
function partOf(g: Grain, r: Row, first: string | null): string {
  if (!worked(r)) return "";
  if (g !== "day" && r.z < (g === "week" ? addD(r.k, 6) : lastOf(r.k))) return "Partial, through " + wd(r.z) + ", " + md(r.z);
  if (g !== "day" && first && first > r.k) return "Partial, from " + md(first);
  return r.gap ? "Partial, some labor isn't in" : "";
}

/** store: a store code, or null for the stores in view at the top of the page (every store, or one state). pick: with null, a picker for one of them */
export function LaborTime({ store, pick, start, onSettled }: { store: string | null; pick?: boolean; /** days, weeks or months first */ start?: Grain; /** called once its read has answered or failed, so a page can keep to one read at a time */ onSettled?: () => void }) {
  useS(); const [one, setOne] = React.useState(""), L = scoped(), id = store || (pick && L.some((s) => s.code === one) ? one : null), state = !id && S.scope.type === "state" ? S.scope.value : null, day = S.day;
  const [g, setG] = React.useState<Grain>(start || "day"), [n, setN] = React.useState<Record<Grain, number>>({ day: 30, week: 13, month: 0 }), [m, setM] = React.useState<M>("pct"), [at, setAt] = React.useState(""), [open0, setOpen] = React.useState<{ k: string; of: "week" | "month" } | null>(null);
  // a month or a week that was opened, until the day picked moves to before it
  const open = open0 && open0.k <= day ? open0 : null, end = open ? (open.of === "week" ? addD(open.k, 6) : lastOf(open.k)) : day, z0 = open && g === "week" ? addD(monday(end), 6) : end, to = z0 < day ? z0 : day;
  const from = open ? (g === "week" ? monday(open.k) : open.k) : g === "day" ? addD(day, 1 - n.day) : g === "week" ? addD(monday(day), -7 * (n.week - 1)) : null;
  const q = useAsk<Ans>("dunkin_labor_time", day ? { p_store: id, p_grain: g, p_from: from, p_to: to, ...(state ? { p_state: state } : {}) } : null);
  const settledNow = !!q.d || !!q.err; React.useEffect(() => { if (settledNow) onSettled?.(); }, [settledNow, id, day]); // eslint-disable-line react-hooks/exhaustive-deps
  // while the next answer is on its way the last one stays, dimmed, so nothing jumps. Never another store's
  const who = (id || "") + "|" + (state || ""), kept = React.useRef<{ who: string; g: Grain; d: Ans } | null>(null); if (q.d && !q.d.error) kept.current = { who, g, d: q.d };
  const hold = q.d ? { g, d: q.d } : kept.current && kept.current.who === who && !q.err ? kept.current : null, d = hold?.d || null, gg = hold?.g || g, old = !q.d;
  const pickG = (x: string) => { const to_ = GRAIN.find((y) => y[0] === x)![1]; setG(to_); setAt(""); if (open && (to_ === "month" || (open.of === "week" && to_ === "week"))) setOpen(null); };
  const into = (r: Row, to_: Grain) => { setOpen({ k: r.k, of: gg === "month" ? "month" : "week" }); setG(to_); setAt(""); }, back = () => { const was = open!.of; setOpen(null); setG(was); setAt(open!.k); };

  const rows = d?.rows || [], any = rows.some(worked), per = !id && rows.some((r) => !!r.sd), sel = Math.max(0, rows.findIndex((r) => r.k === at) >= 0 ? rows.findIndex((r) => r.k === at) : rows.length - 1), cur = rows[sel];
  const otIn = (d?.states || []).filter((s) => (d?.ot_states || []).includes(s)), noOt = !!d && !otIn.length, someOt = !!d && otIn.length > 0 && otIn.length < (d.states || []).length, named = (a: string[]) => a.map((s) => STATE[s] || s).join(" and ");
  const unit = g === "day" ? " days" : " weeks", whose = id ? H.by[id]?.short || "This store" : scopeLabel(), span = open ? (open.of === "month" ? month(open.k) : "Week of " + md(open.k)) : g === "month" ? "Every month on file" : n[g] + unit + " to " + md(day);
  const head = <div className="mb-4 flex flex-wrap items-center gap-2"><Seg o={GRAIN.map((x) => x[0])} v={GRAIN.find((x) => x[1] === g)![0]} on={pickG} />
    {open ? <Button variant="outline" size="sm" onClick={back} aria-label={"Close " + span}>{span}<Icon name="x" size={15} /></Button> : SPANS[g].length ? <Seg o={SPANS[g].map((x) => x + unit)} v={n[g] + unit} on={(v) => { setN({ ...n, [g]: parseInt(v) }); setAt(""); }} /> : null}</div>;
  const picker = pick && !store && L.length > 1 ? <Select value={id || "all"} onValueChange={(v) => { setOne(v === "all" ? "" : v); setAt(""); }}><SelectTrigger aria-label="Store" className="max-w-[220px] [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]"><SelectItem value="all">{scopeLabel()}</SelectItem>{L.slice().sort((a, b) => a.short.localeCompare(b.short)).map((s) => <SelectItem key={s.code} value={s.code}>{s.short}</SelectItem>)}</SelectContent></Select> : null;
  const otHas = named(d?.ot_states || []), why = ["Read from Crunchtime. Store totals only: no names are kept.", "Nothing is judged, because no labor target is set.",
    ["Labor %", "Labor cost over net sales, on days with both hours and sales on file. A closed day like Christmas is left out, so it can't tilt a week or a month. Sales per labor hour works the same way."],
    ["The arrows", "They compare the same stores on matching days somebody worked, so a holiday or a new store doesn't tip them. They can differ a little from the totals."],
    ["Last year", "Days and weeks sit next to the same weekdays, 52 weeks earlier. Months sit next to the same dates. It shows only where last year's labor is on file."],
    ["Middle store", "Half of all the group's stores are above it and half below. For overtime, only stores that have it on file."],
    !id && ["Per store", "Hours, cost and overtime on the chart are for one store a day, and where last year is on file both sides are the same stores on matching days. New stores would otherwise read as more hours. The totals are on the tiles and under the chart."],
    !id && ["Shares and rates", "Labor %, pay per hour and sales per hour under the chart are for every store open then, in both years. New stores hardly move them: in December 2026 labor % by 0.05 points, pay by 1 cent an hour and sales per hour by 25 cents. The arrows on the tiles are the same stores."],
    otHas && otHas !== named(states()) ? ["Overtime", "Crunchtime gives overtime hours for " + otHas + " stores only. Elsewhere there is none on file, which is not the same as none worked."] : "",
    ["Pay per hour", "Labor cost over hours worked. On some days a few Indiana stores read under $11. Hours clocked with no pay on them, such as a salaried manager's, would do that and would also make labor % read low. That isn't confirmed."],
    ["Partial", "A day, week or month that isn't over, or isn't all on file, is striped on the bars and a loose dot on a line."]].filter(Boolean) as (string | [string, string])[];
  const miss = d?.no_labor || [], hasLy = rows.some((r) => r.ly), tags = d && any ? <>{per && ADDS(m) ? <PerTag /> : null}{someOt && m === "ot" ? <Tag>{named(otIn)} only</Tag> : null}{miss.length ? <Tag icon="clock">Last year isn't on file for {monthsText(miss)}</Tag> : !hasLy ? <Tag icon="clock">No last year: on file from {d.first ? md(d.first) + ", " + d.first.slice(0, 4) : "later"}</Tag> : null}</> : undefined;
  const card = (body: React.ReactNode) => <Card title="Labor over time" data-labor-time sub={(store || picker ? "" : whose + ". ") + span} tags={<>{tags}<ClockTag code={id} wait={!q.d && !q.err} /></>} info={why} right={picker}>{head}{body}</Card>;
  if (!d) return card(q.err ? <><None t={q.err} /><Button variant="outline" size="sm" className="self-center" onClick={q.again}>Try again</Button></> : <div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-4"><div className="grid grid-cols-2 gap-2 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <i key={i} className="h-[112px] rounded-[12px] bg-fu-track-soft" />)}</div><i className="h-[300px] rounded-lg bg-fu-track-soft" /></div>);
  if (!any) return card(<None t="No labor on file for this stretch" s={d.first ? "It starts on " + dayLong(d.first) : undefined} />);

  // ---- the tiles: the whole stretch, against the one before it and a year ago
  const N = d.now || {}, len = (open ? rows.length : n[g]) + unit + " before", bef = d.before && d.before.cover >= 0.9 && !(g === "week" && !open && n.week === 52) ? d.before : null, yr = d.year && d.year.cover > 0 ? d.year : null;
  const diff = (p: Pair | null, x: M): [number, string] | null => { if (!p) return null; if (x === "pct") return p.pct == null || p.pct0 == null ? null : [p.pct - p.pct0, Math.abs(p.pct - p.pct0).toFixed(1) + " pts"]; if (x === "ot") return p.ot == null || p.ot0 == null ? null : [p.ot - p.ot0, hours(Math.abs(p.ot - p.ot0)) + " h"]; const a = x === "h" ? p.h : p.cost, b = x === "h" ? p.h0 : p.cost0; return b > 0 ? [(a / b - 1) * 100, chg((a / b - 1) * 100).replace(/^[+−]/, "")] : null; };
  const line = (v: [number, string] | null, t: React.ReactNode) => (v ? <span className="flex flex-wrap items-center gap-x-1.5"><Move v={v[0]} t={v[1]} />{t}</span> : null), since = yr && yr.cover < 0.9 ? "vs last year, since " + md(yr.from) : "vs last year";
  const tile = (x: M, v: string) => <Tile key={x} l={x === "ot" && someOt ? "Overtime, " + named(otIn) : MS[x].name} v={v} on={m === x} onClick={() => setM(x)} d={x === "ot" && noOt ? "Not reported in " + named(d.states || []) : <span className="flex flex-col">{line(diff(bef, x), <span>vs <span className="max-sm:hidden">{len}</span><span className="sm:hidden">before</span></span>)}{line(diff(yr, x), since)}</span>} />;
  const tiles = <Tiles n={4}>{[tile("pct", N.pct == null ? "Not in" : p1(N.pct)), tile("h", N.h == null ? "Not in" : hours(N.h)), tile("cost", N.cost == null ? "Not in" : dollars(N.cost)), tile("ot", noOt ? "None on file" : N.ot == null ? "Not in" : hours(N.ot) + " h")]}</Tiles>;

  return <>
    {card(<div className={cn("flex flex-col transition-opacity", old && "opacity-50")} aria-busy={old}>{tiles}
      <div className="mb-3 mt-5 max-sm:hidden"><Chips label="What to chart" o={ORDER.map((x) => MS[x].l)} v={MS[m].l} on={(v) => setM(ORDER.find((x) => MS[x].l === v)!)} /></div>
      <div className="mb-3 mt-4 sm:hidden"><Select value={m} onValueChange={(v) => setM(v as M)}><SelectTrigger aria-label="What to chart"><SelectValue /></SelectTrigger><SelectContent>{ORDER.map((x) => <SelectItem key={x} value={x}>{MS[x].name}</SelectItem>)}</SelectContent></Select></div>
      {m === "ot" && noOt ? <div className="flex min-h-[260px] flex-col"><None t={"Overtime is not on file for " + (id ? "this store" : named(d.states || []))} s={"Crunchtime carries it for " + (named(d.ot_states || []) || "no state") + " stores only"} /></div> : <Main per={per} rows={rows} g={gg} m={m} first={d.first} mid={!!id || !!MS[m].rate} sel={sel} on={(i) => setAt(rows[i].k)} />}
      {cur ? <Point per={per} r={cur} g={gg} m={m} first={d.first} mid={!!id || !!MS[m].rate} noOt={noOt} otOnly={someOt ? named(otIn) : ""} most={Math.max(...rows.map((r) => r.stores || 0))} into={into} /> : null}
      <Fold l={"Every " + gg + " in numbers"} n={rows.length}><Table rows={rows} g={gg} first={d.first} noOt={noOt} now={N} /></Fold></div>)}
    <Demand rows={rows} g={gg} first={d.first} old={old} p={bef || yr} vs={bef ? len : yr && yr.cover < 0.9 ? "last year, since " + md(yr.from) : "last year"} now={N} />
  </>;
}

/** Bars while each can be tapped, a line once there are more than 31. The middle store is a thin gray line over either */
function Main({ per, rows, g, m, first, mid, sel, on }: { /** a group: what adds up is read for one store a day */ per: boolean; rows: Row[]; g: Grain; m: M; first: string | null; mid: boolean; sel: number; on: (i: number) => void }) {
  const [ref, W] = useWidth(), one = per && ADDS(m) ? m : null, F = one ? { ...MS[m], name: MS[m].name + ", per store a day", f: one === "cost" ? money : hours } : MS[m], bars = rows.length <= 31, part = rows.map((r) => partOf(g, r, first)), val = (r: Row) => (!worked(r) ? null : one ? perOf(r, one) : r[m] ?? null), h = W && W < 520 ? 220 : 260;
  const ly = rows.map((r) => (one ? perOf(r, one, true) : r.ly ? r.ly[m] ?? null : null)), md_ = rows.map((r) => (mid && r.mid ? r.mid[m] ?? null : null)), L = rows.map((r) => (g === "month" ? fmtD(r.k, { month: "short" }) : md(r.k)));
  const flat = (c: string) => "linear-gradient(transparent 4px, " + c + " 4px 6px, transparent 6px)";
  const key: React.ComponentProps<typeof Key>["items"] = [[BLUE, F.name]]; if (ly.some((x) => x != null)) key.push([bars ? "var(--fu-ink)" : "var(--fu-axis)", one ? "Last year, same stores" : "Last year", bars ? "dots" : "dash"]); if (md_.some((x) => x != null)) key.push([flat(GRAY), "Middle store", "box"]); if (part.some(Boolean)) key.push(["repeating-linear-gradient(135deg, " + BLUE + " 0 1.5px, transparent 1.5px 4px)", "Partial", "box"]);
  const top = Math.max(0, ...rows.map((r) => val(r) || 0), ...ly.map((x) => x || 0), ...md_.map((x) => x || 0)), slot = W / Math.max(1, rows.length), max = (top || 1) * 1.04, years = g === "month" && slot >= 30, T = 26, B = years ? 42 : 26, y = (v: number) => T + (h - T - B) * (1 - v / max);
  let pen = false; const path = md_.map((v, i) => { if (v == null) { pen = false; return ""; } const s = (pen ? "L" : "M") + ((i + 0.5) * slot).toFixed(1) + " " + y(v).toFixed(1); pen = true; return s; }).join("");
  const data: Col[] = rows.map((r, i) => { const v = val(r); return { l: L[i], l2: !years ? undefined : i === 0 || r.k.slice(5, 7) === "01" ? r.k.slice(0, 4) : " ", t: nameOf(g, r) + (part[i] ? " (partial)" : ""), v: v || 0, f: v == null ? (r.days == null || r.gap ? "Not on file" : "Closed") : F.x(v), mark: ly[i] || null, mf: ly[i] == null ? undefined : F.x(ly[i]!), soft: !!part[i] }; });
  // a partial period would drag these two lines down with it. Its own numbers are under the chart
  const whole = (v: number | null, i: number) => (part[i] ? null : v), series: Series[] = [{ n: F.name, v: rows.map((r, i) => (part[i] ? null : val(r))), color: BLUE }, { n: F.name + ", partial", v: rows.map((r, i) => (part[i] ? val(r) : null)), color: BLUE, dash: true }, { n: "Last year", v: ly.map(whole), color: "var(--fu-axis)", dash: true, thin: true }, { n: "Middle store", v: md_.map(whole), color: GRAY, thin: true }].filter((s) => s.v.some((x) => x != null));
  return <div><div className="mb-2"><Key items={key} /></div><div ref={ref} className="relative" style={{ minHeight: h }}>{!W ? null : bars ? <><Columns height={h} name={F.name} markName="Last year" fmt={F.f} max={max} data={data} sel={sel} onSel={on} />
    <svg aria-hidden="true" width={W} height={h} className="pointer-events-none absolute inset-0"><path d={path} fill="none" stroke={GRAY} strokeWidth={2} strokeLinejoin="round" /></svg></>
    : <Trend height={h} labels={L} titles={rows.map((r, i) => nameOf(g, r) + (part[i] ? " (partial)" : ""))} fmt={m === "pct" ? p1 : m === "pay" || m === "splh" ? (v) => "$" + (v % 1 ? v.toFixed(1) : v) : F.f} exact={F.x} series={series} onPick={on} marks={[{ i: sel, t: "" }]} />}</div></div>;
}

/** The numbers of the bar or point that was tapped, with a way into a month or a week */
function Point({ per, r, g, m, first, mid, noOt, otOnly, most, into }: { per: boolean; r: Row; g: Grain; m: M; first: string | null; mid: boolean; noOt: boolean; /** the states overtime comes from, when it is not all of them */ otOnly: string; most: number; into: (r: Row, g: Grain) => void }) {
  const part = partOf(g, r, first), ly = r.ly, mv = mid && r.mid && !(m === "ot" && noOt) ? r.mid[m] : null, few = most > 1 && worked(r) && (r.stores || 0) < 0.8 * most, was = g === "day" ? dayLong(addD(r.k, -364)) : g === "week" ? "week of " + md(addD(r.k, -364)) + ", " + addD(r.k, -364).slice(0, 4) : (r.z < lastOf(r.k) ? "the same days of " : "") + month(String(Number(r.k.slice(0, 4)) - 1) + r.k.slice(4));
  const go = (to: Grain, l: string) => <Button key={to} variant="outline" size="sm" onClick={() => into(r, to)}>{l}</Button>;
  return <div data-point className="mb-4 mt-4 rounded-[12px] bg-fu-track px-3.5 py-3"><div className="mb-2.5 flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2"><p className="min-w-0 flex-1 basis-[200px]"><b className="block text-[15px] font-medium leading-snug text-foreground">{nameOf(g, r)}{g === "month" ? "" : ", " + r.k.slice(0, 4)}</b><span className="block text-[14px] leading-snug text-muted-foreground">{[part, few ? r.stores + " of " + most + " stores open" : "", ly && worked(r) ? "Last year: " + was : "", mv != null ? "Middle store: " + MS[m].x(mv) : ""].filter(Boolean).join(". ")}</span></p>
      {worked(r) && g !== "day" ? <span className="flex gap-2">{g === "month" ? go("week", "See weeks") : null}{go("day", "See days")}</span> : null}</div>
    {worked(r) ? <div className="grid grid-cols-2 gap-x-4 gap-y-3 min-[400px]:grid-cols-3 lg:grid-cols-6">{ORDER.map((x) => <Stat key={x} l={x === "ot" && otOnly ? MS[x].l + ", " + otOnly : MS[x].l} v={x === "ot" && noOt ? <span className="text-[15px] text-muted-foreground">None on file</span> : r[x] == null ? "–" : x === "cost" ? dollars(r[x]!) : MS[x].x(r[x]!)} d={per && ADDS(x) ? (r[x] == null || perOf(r, x) == null || (x === "ot" && noOt) ? undefined : (x === "cost" ? money : hours)(perOf(r, x)!) + (g === "day" ? " a store" : " a store a day") + (perOf(r, x, true) == null ? "" : ", " + (x === "cost" ? money : hours)(perOf(r, x, true)!) + " last yr")) : ly && ly[x] != null && r[x] != null ? (x === "cost" ? dollars(ly[x]!) : MS[x].x(ly[x]!)) + " last yr" : undefined} />)}</div> : <p className="text-[15px] text-muted-foreground">{r.days == null || r.gap ? "No labor on file" : "Closed: nobody worked"}</p>}</div>;
}

function Table({ rows, g, first, noOt, now }: { rows: Row[]; g: Grain; first: string | null; noOt: boolean; now: Nums }) {
  const [all, setAll] = React.useState(false), L = rows.slice().reverse(), list = all ? L : L.slice(0, 14), v = (r: Nums, x: M) => (x === "ot" && noOt) || r[x] == null || (r.days != null && !worked(r)) ? "–" : x === "cost" ? dollars(r[x]!) : MS[x].x(r[x]!), th = "px-1.5 py-2 text-right font-medium sm:px-2", hide = (x: M) => (x === "pct" || x === "h" || x === "cost" ? "" : "max-sm:hidden"), ly = rows.some((r) => r.ly);
  const nums = (r: Nums, y?: Nums | null, tot?: boolean) => <>{ORDER.map((x) => <td key={x} className={cn("whitespace-nowrap px-1.5 py-2 text-right tabular-nums sm:px-2", hide(x))}>{v(r, x)}</td>)}<td className="whitespace-nowrap px-2 py-2 text-right tabular-nums max-sm:hidden">{r.ck == null ? "–" : num(r.ck)}</td>{ly ? <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums text-muted-foreground max-sm:hidden">{tot ? "" : !y || y.pct == null ? "–" : p1(y.pct)}</td> : null}</>;
  return <><table className="w-full text-[15px]"><thead className="border-b border-border text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pr-1 text-left font-medium">{g === "day" ? "Day" : g === "week" ? "Week of" : "Month"}</th>{ORDER.map((x) => <th key={x} scope="col" className={cn(th, hide(x))}>{MS[x].l}</th>)}<th scope="col" className={cn(th, "max-sm:hidden")}>Checks</th>{ly ? <th scope="col" className="py-2 pl-2 text-right font-medium max-sm:hidden">Labor %, last yr</th> : null}</tr></thead>
    <tbody>{list.map((r) => <tr key={r.k} className="border-b border-border text-foreground"><td className="py-2 pr-1 leading-tight">{g === "month" ? fmtD(r.k, { month: "short", year: "numeric" }) : g === "day" ? wd(r.k) + ", " + md(r.k) : md(r.k)}{partOf(g, r, first) ? <span className="block text-[13px] text-muted-foreground">Partial</span> : !worked(r) ? <span className="block text-[13px] text-muted-foreground">{r.days == null || r.gap ? "Not on file" : "Closed"}</span> : null}</td>{nums(r, r.ly)}</tr>)}</tbody>
    <tfoot><tr className="bg-fu-sunken font-medium text-foreground"><td className="py-2 pr-1">All</td>{nums(now, null, true)}</tr></tfoot></table>
    {L.length > 14 ? <button type="button" onClick={() => setAll(!all)} className="h-11 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + L.length}</button> : null}</>;
}

/** Hours and checks on one scale: each against its own average, so the two lines can be laid over each other */
function Demand({ rows, g, first, old, p, vs, now }: { rows: Row[]; g: Grain; first: string | null; old: boolean; p: Pair | null; vs: string; now: Nums }) {
  const most = Math.max(...rows.map((r) => r.stores || 0)), ok = rows.map((r) => worked(r) && !!r.ck && !partOf(g, r, first) && (r.stores || 0) >= most / 2), mean = (f: (r: Row) => number) => { const L = rows.filter((_, i) => ok[i]); return L.reduce((t, r) => t + f(r), 0) / (L.length || 1); }, /* for one store on a day, so a store that opens along the way lifts neither line */ one = (r: Row, x: number | null | undefined) => (x || 0) / (r.sd || 1), H0 = mean((r) => one(r, r.h)), C0 = mean((r) => one(r, r.ck)), sg = (v: number) => (Math.abs(v) < 0.5 ? "0%" : (v > 0 ? "+" : "−") + Math.abs(Math.round(v)) + "%");
  const move = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? (a / b - 1) * 100 : null), hm = p ? move(p.hb, p.hb0) : null, cm = p ? move(p.ck, p.ck0) : null;
  return <Card title="Do hours follow checks?" data-labor-demand sub={hm != null && cm != null ? "Checks " + chg(cm) + ", hours " + chg(hm) + " vs " + vs : "Hours worked next to checks rung up"} right={<Key items={[[BLUE, "Hours"], ["var(--fu-axis)", "Checks", "dash"]]} />} info={["Each line is measured against its own average for the stretch shown, so hours and checks fit on one scale. When the lines move together, staffing follows demand. When checks drop and hours don't, there was more labor for each check.", "Tap a point for the real numbers.", most > 1 && "Both lines are per store, so a store that opens along the way lifts neither.", now.cplh ? ["Checks per labor hour", now.cplh.toFixed(1) + " over this stretch, on days with both on file."] : "", "Partial periods, closed days and days when most stores were closed are left out.", "Checks are Crunchtime's own daily count. Shown, not judged."].filter(Boolean) as (string | [string, string])[]}>
    {ok.filter(Boolean).length > 2 ? <div className={cn("transition-opacity", old && "opacity-50")}><Trend height={innerWidth < 640 ? 190 : 210} labels={rows.map((r) => (g === "month" ? fmtD(r.k, { month: "short" }) : md(r.k)))} titles={rows.map((r, i) => nameOf(g, r) + (ok[i] ? ": " + hours(r.h || 0) + " hours, " + num(r.ck) + " checks" : ": left out"))} fmt={sg} exact={(v) => chg(v)} series={[{ n: "Hours", v: rows.map((r, i) => (ok[i] ? (one(r, r.h) / H0 - 1) * 100 : null)), color: BLUE }, { n: "Checks", v: rows.map((r, i) => (ok[i] ? (one(r, r.ck) / C0 - 1) * 100 : null)), color: "var(--fu-axis)", dash: true }]} /></div> : <None t="Too few whole periods to draw yet" />}</Card>;
}
