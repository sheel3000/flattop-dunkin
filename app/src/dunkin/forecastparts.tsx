// The days ahead on screen: the card on Home, the week ahead on a store's page (with its weather), the stores' next 7 days, what came in against what was expected, and how good it has been.
// What the numbers are and how they are worked out is decided in the database (20270102140000_forecast.sql); the words are in forecast.ts. Nothing here is a target: blue and gray, not green and red.
import * as React from "react";
import { BLUE, Columns, Trend } from "@/components/charts";
import { Tips } from "@/components/hover";
import { Big, Card, Fold, Insight, Key, See, Seg, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { Against } from "@/components/look";
import { lead } from "@/components/takeaway";
import { Icon } from "@/components/ui/icons";
import { k } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, codesArg, fmtD, go, ids, md, mdY, money, num, useAsk, useS, wd } from "@/dunkin/core";
import { None, Oops, SortTable, Wait, type TC } from "@/dunkin/parts";
import { PART, against, causes, change, pc, side, uneven, type ADay, type Ahead, type CameIn, type Eight, type Far, type Good, type SAhead, type Score, type StoresAhead, type Two } from "@/dunkin/forecast";
import { DayLine, StoreWeather, WeatherOf, useWeather } from "@/dunkin/weatherparts";

const day = (d: string) => wd(d) + ", " + md(d), both = (r: Two | null | undefined, f: (v: number) => string = k) => (r ? f(r[0]) + " to " + f(r[1]) : ""), month = (d: string) => fmtD(d, { month: "long" });
const name = (code: string) => H.by[code]?.short || code;
/** The forecast is made once, each morning, for the days from then on. It is only shown next to the latest day */
export const isLatest = () => !!S.day && S.day === H.LATEST;
export const useAhead = (on = true, code?: string) => useAsk<Ahead>("dunkin_forecast", on && isLatest() ? { p_what: "ahead", p_codes: code ? [code] : codesArg() } : null);
export const useCame = (on = true, code?: string) => useAsk<CameIn>("dunkin_forecast", on && S.day ? { p_what: "came", p_codes: code ? [code] : codesArg(), p_day: S.day } : null);

export const HOW: Why[] = [
  ["How it is worked out", "Mostly each store's own last weeks: its level now, its weekdays, and how the season moved stores a year ago. One part in four is the same weekday last year, moved by how the store has run since."],
  ["Holidays and snow", "A holiday moves a day by what it did last year, part the store's own and part the middle store's. Snow of 1 in. or more and very cold days move it by half of what such days did before."],
  ["Likely", "The range that about 8 days in 10 fall in, from each store's own misses over the last 12 weeks."],
  ["Made", "Each morning, once the day before is in, for the 14 days from then on. What was said is kept and never changed, so it can be held against what came."],
];
const madeLine = (d: Ahead): Why => ["This one", "Made " + day(d.made) + ", for " + num(d.stores) + (d.stores === 1 ? " store." : " stores.")];
/** How the day went, in one sentence: inside the range is "about as expected". null when nothing was expected of it */
export function cameSay(d: CameIn | null, who: string): string | null { const c = d?.days?.find((x) => x[0] === d.day); if (!c || c[2] == null) return null; const s = side(c[4], c[2], c[3]); return who + " came in " + (s ? (s < 0 ? "under" : "over") + " what was expected" : "about as expected"); }
/** What came in against what was expected, for the day on screen and the stores that had a forecast: a bar with the expected number as a line on it */
export function CameBar({ d }: { d: CameIn | null }) {
  const c = d?.days?.find((x) => x[0] === d.day); if (!d || !c) return null;
  return <Against un="Expected" rows={[{ k: "came", name: d.n === 1 ? "The store with a forecast" : "The " + num(d.n) + " stores with a forecast", v: c[4], t: k(c[4]), was: c[1], wt: k(c[1]) }]} />;
}
/** The biggest day ahead, when one stands clear of the rest */
const peak = (D: ADay[]) => lead(D.map((d) => ({ k: wd(d.day, "long"), v: d.net })), (t) => t.k + " should be the biggest day");
const lastYear = (S7: { ly: number | null; ly_net: number | null } | undefined) => change(S7?.ly_net, S7?.ly);

/** One bar a day, the range on its card */
function Bars({ D, what, height = 190 }: { D: ADay[]; what: "Sales" | "Checks"; height?: number }) {
  const s = what === "Sales", f = s ? money : num;
  return <Columns height={height} latest={false} name={what} markName={"A year ago, same stores"} fmt={s ? k : num} data={D.map((d) => ({ l: wd(d.day), l2: String(Number(d.day.slice(8))), v: s ? d.net : d.checks, f: f(s ? d.net : d.checks), mark: s ? d.ly ?? null : d.ly_checks ?? null, mf: s ? (d.ly ? f(d.ly) : undefined) : d.ly_checks ? f(d.ly_checks) : undefined, told: s && change(d.ly_net, d.ly) != null,
    t: day(d.day) + ": Likely " + both(s ? d.range : d.checks_range, f) + (d.name ? ". " + d.name : "") + (s && change(d.ly_net, d.ly) != null ? ". " + pc(change(d.ly_net, d.ly)!) + " on last year, same stores" : "") }))} />;
}
/** What moves the days on screen, said once each: a holiday, an offer, snow. At most this many */
function Moves({ D, n = 3, one }: { D: ADay[]; n?: number; one?: boolean }) {
  const ran = new Set<string>(), L = D.map((d) => { const c = causes(d, one).filter((x) => x !== d.why?.brand || !ran.has(x)); if (d.why?.brand) ran.add(d.why.brand); return { d, c }; }).filter((x) => x.c.length).slice(0, n);
  if (!L.length) return null;
  return <ul data-moves className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3 text-[15px] leading-snug">{L.map(({ d, c }) => <li key={d.day} className="flex items-start gap-2.5"><Icon name={d.why?.snow || d.why?.after ? "snow" : d.why?.cold && !d.name ? "thermometer" : "calendar"} size={17} className="mt-0.5 shrink-0 text-fu-faint" /><span className="min-w-0"><span className="text-foreground">{day(d.day)}</span> <span className="text-muted-foreground">{c.join(". ")}</span></span></li>)}</ul>;
}
/** Where the month lands, and what came in yesterday against what was expected */
function Under({ d, came, code }: { d: Ahead; came: CameIn | null; code?: string }) {
  const m = d.month, mc = lastYear(m || undefined), c = came?.days?.find((x) => x[0] === came.day), out = c ? side(c[4], c[2], c[3]) : 0;
  return <Tiles n={m && c ? 3 : 2} className="mt-3">
    {m ? <Tile l={month(m.start) + " lands at"} v={k(m.net)} d={"likely " + both(m.range) + (m.got_days ? ", " + k(m.got) + " in so far" : "")} /> : null}
    {m ? <Tile l={month(m.start) + ", on last year"} v={mc == null ? "No year ago" : pc(mc)} d={mc == null ? null : code ? "the same dates" : "same stores, same dates"} /> : null}
    {c ? <Tile l={day(c[0]) + " came in"} v={k(c[4])} d={k(c[1]) + " expected" + (out ? ", outside the range" : "")} /> : null}</Tiles>;
}

const YA = <Key items={[["var(--fu-ink)", "A year ago, same stores", "dots"]]} />;
/** Home: the next 7 days for the stores in view */
export function HomeAhead({ wait }: { wait?: boolean }) {
  useS(); const q = useAhead(!wait), d = q.d;
  if (!isLatest()) return null; if (!d) return q.err ? null : <Wait h={360} />; const w = d.weeks?.["7"], D = (d.days || []).slice(0, 7); if (d.none || !w || !D.length) return null;
  const g = lastYear(w), odd = uneven(D);
  return <Card data-ahead title="Next 7 days" say={peak(D)} sub={day(D[0].day) + " to " + day(D[D.length - 1].day)} tags={<Tag>Forecast</Tag>} info={[madeLine(d), ...HOW, odd && ["Against last year", odd + ", so the change reads " + (/wasn't/.test(odd) ? "low or high" : "high or low") + "."]]} right={<See label="The next 14 days, store by store" onClick={() => go("home", "ahead")}>More</See>}>
    <Big v={k(w.net)} chg={g == null ? null : <span className="text-[15px] text-fu-body">{pc(g)} on last year</span>} d={"Likely " + both(w.range) + ", " + num(w.checks) + " checks"} />
    <div className="mt-3"><Bars D={D} what="Sales" /></div><div className="mt-2">{YA}</div><Moves D={D} /><DayLine bare /><Under d={d} came={null} /></Card>;
}

/** The days ahead, one row each: number first, then its range as a thin bar on one scale, then last year */
function DayRows({ D, what }: { D: ADay[]; what: "Sales" | "Checks" }) {
  const s = what === "Sales", f = s ? money : num, R = (d: ADay) => (s ? d.range : d.checks_range), V = (d: ADay) => (s ? d.net : d.checks), top = Math.max(1, ...D.map((d) => R(d)?.[1] || V(d)));
  return <Tips as="ol" get={(i) => { const d = D.find((x) => x.day === i); return d ? { t: day(d.day), tv: f(V(d)), rows: [{ k: "Likely", v: both(R(d), f), c: BLUE }, ...((s ? d.ly : d.ly_checks) ? [{ k: "A year ago, same stores", v: f((s ? d.ly : d.ly_checks)!) }] : [])], s: causes(d) } : null; }}>{D.map((d) => { const r = R(d), g = s ? change(d.ly_net, d.ly) : null, c = causes(d); return <li key={d.day} data-i={d.day} data-bar-row className="border-t border-border py-2.5 first:border-t-0">
    <span className="flex items-baseline justify-between gap-3 text-[15px]"><span className="min-w-0 text-foreground">{day(d.day)}</span><span className="shrink-0 tabular-nums"><b className="font-medium text-foreground">{f(V(d))}</b>{g == null ? null : <span className="ml-2 inline-block w-[58px] text-right text-[14px] text-muted-foreground">{pc(g)}</span>}</span></span>
    <span className="relative mt-1.5 block h-2 rounded-full bg-fu-track-soft"><i data-b className="absolute inset-y-0 left-0 rounded-full" style={{ width: (V(d) / top) * 100 + "%", background: BLUE }} />{r ? <i className="absolute top-1/2 h-px bg-foreground" style={{ left: (r[0] / top) * 100 + "%", width: ((r[1] - r[0]) / top) * 100 + "%" }} /> : null}</span>
    {c.length ? <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{c.join(". ")}</span> : null}</li>; })}</Tips>;
}
/** Every store's next 7 days, against a year ago and against a usual week of its own */
export function StoresAheadCard() {
  useS(); const q = useAsk<StoresAhead>("dunkin_forecast", isLatest() ? { p_what: "stores", p_codes: codesArg() } : null), d = q.d;
  if (!isLatest()) return <Card><None icon="calendar" t="Only for the latest day" s="Go back to the latest day to see what is ahead." /></Card>; if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={480} />; if (d.none || !d.stores?.length) return <Card><None t="No forecast yet" /></Card>;
  const L = d.stores, usual = (r: SAhead) => change(r[1], r[6]), ly = (r: SAhead) => change(r[5], r[4]), G = L.map(usual).filter((x): x is number => x != null).sort((a, b) => a - b), mid = G.length ? G[Math.floor(G.length / 2)] : null, up = mid == null ? 0 : L.filter((r) => (usual(r) ?? mid) > mid + 3).length, dn = mid == null ? 0 : L.filter((r) => (usual(r) ?? mid) < mid - 3).length;
  const cols: TC<SAhead>[] = [{ k: "net", l: "Next 7 days", s: "7 days", get: (r) => r[1], fmt: (v) => k(v), text: (v) => money(v), phone: true, adds: true }, { k: "likely", l: "Likely", get: (r) => r[2], fmt: (_, r) => <span className="text-muted-foreground">{both(r[2] != null && r[3] != null ? [r[2], r[3]] : null)}</span>, text: (v) => money(v) }, { k: "usual", l: "Against the other stores", s: "Against others", get: (r) => { const u = usual(r); return u == null || mid == null ? null : u - mid; }, fmt: (v) => pc(v).replace("%", " pts"), phone: true, bar: true }, { k: "ly", l: "On last year", s: "Last year", get: ly, fmt: (v) => pc(v), phone: true, bar: true }];
  return <Card data-stores-ahead className="overflow-hidden p-0 sm:p-0" title="Stores, next 7 days" say={dn && mid != null ? dn + (dn === 1 ? " store heads" : " stores head") + " for a weaker week than the rest" : null} sub={day(d.from) + " to " + day(d.to) + ", weakest first"} tags={<Tag>Forecast</Tag>} info={[["Against the other stores", "Each store's next 7 days against its own last weeks (the last four ordinary days of each weekday), and then against the same change at the middle store" + (mid == null ? "" : ", " + pc(mid)) + ". That takes the season out: what is left is this store doing better or worse than the rest."], ["On last year", "The same weekdays 364 days back. A store with no year behind it has none."], ...HOW]}>
    {mid == null ? null : <p className="px-4 pb-3 text-[15px] leading-snug text-fu-body sm:px-5">The middle store heads for <b className="font-medium text-foreground">{Math.abs(mid).toFixed(1)}% {mid < 0 ? "less" : "more"}</b> than its last four weeks. {dn} {dn === 1 ? "store heads" : "stores head"} for 3 points or more below that, {up} above.</p>}
    <SortTable rows={L} cols={cols} id={(r) => r[0]} name={(r) => name(r[0])} nameL="Store" first="usual" up show={innerWidth < 640 ? 10 : 15} onPick={(r) => go("store", r[0])} word="stores" /></Card>;
}

/** What was expected each morning against what came, four weeks of it */
export function CameCard({ code }: { code?: string }) {
  useS(); const q = useCame(true, code), d = q.d; if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={320} />; const L = d.days || []; if (d.none || L.length < 3) return null;
  const c = L[L.length - 1], s = side(c[4], c[2], c[3]), off = L.map((x) => Math.abs(change(x[1], x[4]) || 0)).sort((a, b) => a - b), mid = off[Math.floor(off.length / 2)], test = L.filter((x) => x[0] < "2027-01-01").length;
  return <Card data-came title="Expected and came in" say={"Half of these days came within " + mid.toFixed(1) + "% of expected"} sub={md(L[0][0]) + " to " + mdY(c[0])} info={[["Expected", "What was said that same morning, before the day was rung up."], test > 0 && ["Days before Jan 1, 2027", "Worked out later, from only what was on file that morning and the weather that came."], ["The range", "About 8 days in 10 should fall in it."], ...HOW]}>
    <Big l={day(c[0])} v={money(c[4])} d={money(c[1]) + " expected, " + against(c[4], c[1]).replace(" what was expected", "").replace(/ on$/, " on it") + (s ? ", outside the range" : "")} />
    <div className="mt-3"><Trend named height={230} fmt={k} exact={money} labels={L.map((x) => md(x[0]))} titles={L.map((x) => day(x[0]))} band={L.every((x) => x[2] != null) ? { n: "Likely", lo: L.map((x) => x[2]!), hi: L.map((x) => x[3]!) } : undefined} series={[{ n: "Came in", v: L.map((x) => x[4]) }, { n: "Expected", v: L.map((x) => x[1]), dash: true, color: "var(--fu-axis)" }]} /></div></Card>;
}

const p = (v: number | null | undefined) => (v == null ? "\u2013" : v.toFixed(1) + "%");
/** How close it has been, in plain numbers, next to the plain rule it replaced */
export function GoodCard() {
  useS(); const { d, err } = useAsk<Good>("dunkin_forecast", { p_what: "good" }), [what, setWhat] = React.useState("Sales"), [all, setAll] = React.useState(false); if (!d) return err ? null : <Wait h={420} />; const t = d.test, live = d.live?.ahead?.length ? d.live : null; if (!t?.ahead?.length) return null;
  const s = what === "Sales", e = (a: Score["ahead"][number]): Eight => (s ? a.net : a.checks), A = t.ahead, w = e(A.find((a) => a.h === 7) || A[0]), P = t.parts.map((x) => ({ k: x[0], n: x[1], m: s ? x[2] : x[4], b: s ? x[3] : x[5] })), top = Math.max(1, ...P.map((x) => Math.max(x.m, x.b))), Ss = t.stores.filter((x) => H.by[x[0]]).map((x) => ({ code: x[0], m: s ? x[1] : x[3], b: s ? x[2] : x[4] })).sort((a, b) => a.m - b.m), V = Ss.map((x) => x.m), worst = Ss.slice(-5).reverse(), L1 = live ? e(live.ahead[0]) : null;
  const phone = innerWidth < 640, TILES = <Tiles n={3}><Tile l="A store's day" v={"within " + p(w[2])} d="half the time, a week ahead" /><Tile l="All stores' day" v={p(w[3]) + " off"} d={"the plain rule: " + p(w[4])} /><Tile l="Inside the range" v={w[6] == null ? "\u2013" : Math.round(w[6]) + " in 100"} d="80 is right" /></Tiles>;
  return <Card data-good title="How good is the forecast" say={"Half the time, a store lands within " + p(w[2])} sub={"Tested on " + md(t.from) + " to " + mdY(t.to)} right={phone ? undefined : <Seg o={["Sales", "Checks"]} v={what} on={setWhat} />} info={[["The test", "For each day of those four months the numbers were worked out from only what was on file 1, 7 and 14 days before. Its settings were chosen on Feb to Aug 2026, so these are weeks it was never fitted to. One rule, for Dec 24, 25, 31 and Jan 1, was set after seeing late December."], ["Weather", "The test used the weather that came. A real forecast of snow is less sure, so snow days will gain less."], ["The plain rule", "The average of the store's last four same weekdays."], ["Miss", "Everything missed, over or under, as a share of what was sold. Holidays are in it. Closed stores are not."], ["Lean", "Over the test it read " + (Math.abs(w[5]) < 0.05 ? "neither high nor low." : Math.abs(w[5]).toFixed(1) + "% " + (w[5] > 0 ? "high." : "low."))]]}>
    {phone ? null : TILES}
    <div className={phone ? "" : "mt-3"}><Fold l="How it was tested, and where it misses">{phone ? <div className="mb-4"><Seg o={["Sales", "Checks"]} v={what} on={setWhat} className="mb-3" />{TILES}</div> : null}
    <div className="mt-1 grid gap-x-10 gap-y-5 lg:grid-cols-2"><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Average miss for a store's day</p>
        <table data-nosort className="mt-1 w-full text-[15px] tabular-nums"><thead><tr className="text-right text-[14px] text-muted-foreground"><th className="py-1.5 text-left font-medium">Made</th><th className="font-medium">This</th><th className="font-medium">Plain rule</th></tr></thead><tbody>{A.map((a) => <tr key={a.h} className="border-t border-border text-right text-foreground"><td className="py-2 text-left">{a.h === 1 ? "That morning" : a.h === 7 ? "A week ahead" : "Two weeks ahead"}</td><td className="font-medium">{p(e(a)[0])}</td><td className="text-muted-foreground">{p(e(a)[1])}</td></tr>)}</tbody></table>
        <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{live && L1 ? "Since " + md(live.from) + ", on real mornings: " + p(L1[0]) + " for a store's day, " + p(L1[3]) + " for all stores, over " + live.ahead[0].days + (live.ahead[0].days === 1 ? " day." : " days.") : "Real mornings count from Jan 1, 2027, each once its day is in."}</p></div>
      <div className="min-w-0"><p className="text-[14px] text-muted-foreground">Where it misses, a week ahead</p><Tips as="ol" get={(i) => { const x = P.find((q) => q.k === i); return x ? { t: PART[x.k] || x.k, rows: [{ k: "This", v: p(x.m), c: BLUE }, { k: "Plain rule", v: p(x.b) }], s: [num(x.n) + " store days"] } : null; }}>{P.filter((x) => all || !x.k.startsWith("d")).map((x) => <li key={x.k} data-i={x.k} data-bar-row className="border-t border-border py-2 first:border-t-0"><span className="flex justify-between gap-3 text-[15px] text-foreground"><span>{PART[x.k] || x.k}</span><b className="font-medium tabular-nums">{p(x.m)}</b></span><span className="relative mt-1 block h-2 rounded-full bg-fu-track-soft"><i data-b className="absolute inset-y-0 left-0 rounded-full" style={{ width: (x.m / top) * 100 + "%", background: BLUE }} /><i className="absolute inset-y-[-2px] w-[2px] bg-foreground" style={{ left: "calc(" + (x.b / top) * 100 + "% - 1px)" }} /></span></li>)}</Tips>
        <p className="mt-1 text-[13px] text-muted-foreground">The line is the plain rule.{P.find((x) => x.k === "snow") ? " Snow is only " + num(P.find((x) => x.k === "snow")!.n) + " store days, too few to lean on." : ""}</p><button type="button" onClick={() => setAll(!all)} className="h-10 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Hide the weekdays" : "By weekday"}</button></div></div>
    {V.length > 9 ? <div className="mt-3 border-t border-border pt-3"><p className="text-[15px] leading-snug text-fu-body">The middle store misses by <b className="font-medium text-foreground">{p(V[Math.floor(V.length / 2)])}</b>, the best by {p(V[0])}. Hardest to call:</p><ul className="mt-1.5 grid gap-x-10 text-[15px] sm:grid-cols-2">{worst.map((x) => <li key={x.code}><button type="button" onClick={() => go("store", x.code)} className="-mx-2 flex min-h-10 w-[calc(100%+16px)] items-center justify-between gap-3 rounded-md px-2 text-left hover:bg-accent"><span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{name(x.code)}</span><span className="shrink-0 tabular-nums text-muted-foreground">{p(x.m)}, plain rule {p(x.b)}</span></button></li>)}</ul></div> : null}</Fold></div></Card>;
}

/** Home > Next 7 days: the 14 days, where the month lands, the stores, and whether to believe it */
export function AheadTab() {
  useS(); const q = useAhead(), came = useCame(!!q.d && !q.d.none).d, d = q.d, [what, setWhat] = React.useState<"Sales" | "Checks">("Sales"), [span, setSpan] = React.useState("7 days");
  if (!isLatest()) return <><Card><None icon="calendar" t="Only for the latest day" s="Go back to the latest day to see what is ahead." /></Card><CameCard /><GoodCard /></>;
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={520} /><Wait h={320} /></>; if (d.none || !d.weeks || !d.days) return <Card><None icon="clock" t="No forecast yet" s="The first one is made the morning after sales come in." /></Card>;
  const key = span === "7 days" ? "7" : "14", w = d.weeks[key], D = d.days.slice(0, Number(key)), g = lastYear(w), odd = uneven(D);
  return <><Card data-ahead-days title={"Next " + key + " days"} say={what === "Sales" ? peak(D) : null} sub={day(D[0].day) + " to " + day(D[D.length - 1].day)} tags={<Tag>Forecast</Tag>} info={[madeLine(d), ...HOW, ["On last year", "The same weekdays, 364 days back, at the stores open on both." + (odd ? " " + odd + "." : "")]]} right={<Seg o={["7 days", "14 days"]} v={span} on={setSpan} />}>
      <div className="flex flex-wrap items-end justify-between gap-3"><Big v={what === "Sales" ? k(w.net) : num(w.checks)} chg={g == null || what !== "Sales" ? null : <span className="text-[15px] text-fu-body">{pc(g)} on last year</span>} d={"Likely " + (what === "Sales" ? both(w.range) : both(w.checks_range, num))} /><Seg o={["Sales", "Checks"]} v={what} on={(x) => setWhat(x as "Sales" | "Checks")} /></div>
      <p className="mt-3 flex items-center justify-between gap-3 border-b border-border pb-1.5 text-[13px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-px w-5 bg-foreground" />Likely range</span>{what === "Sales" ? <span>On last year</span> : null}</p><DayRows D={D} what={what} /><Under d={d} came={came} /></Card>
    <StoresAheadCard /><CameCard /><GoodCard /></>;
}

/** A store's page: its next 7 days of sales with the weather, in one card. With no forecast the weather stands alone, as it did */
export function StoreAhead({ code, ok = true }: { code: string; ok?: boolean }) {
  const q = useAhead(ok, code), d = q.d, wx = useWeather(ok, code), came = useCame(ok && !!d && !d.none, code).d;
  if (!ok || !isLatest()) return null; if (q.err || d?.none || (d && !d.weeks)) return <StoreWeather code={code} ok={ok} />; if (!d) return <Wait h={260} />;
  const w = d.weeks!["7"], D = (d.days || []).slice(0, 7), g = lastYear(w), near = wx.d?.station;
  return <Card data-store-ahead title="Next 7 days" sub={day(D[0].day) + " to " + day(D[D.length - 1].day)} tags={<Tag>Forecast</Tag>} info={[madeLine(d), ...HOW, near ? ["Weather", "The National Weather Service's forecast at " + near.name + ", " + num(near.miles) + " miles from the store. Inches are forecast about three days out; after that only the chance."] : ""]}>
    <Big v={k(w.net)} chg={g == null ? null : <span className="text-[15px] text-fu-body">{pc(g)} on last year</span>} d={"Likely " + both(w.range) + ", " + num(w.checks) + " checks"} />
    <ol className="mt-3 grid gap-2 max-sm:divide-y max-sm:divide-border sm:grid-cols-7">{D.map((x) => <li key={x.day} className="min-w-0 max-sm:py-2 sm:rounded-[12px] sm:bg-fu-track sm:px-3 sm:py-2.5">
      <span className="flex items-baseline justify-between gap-2 sm:block"><span className="text-[14px] text-muted-foreground">{day(x.day)}</span><b className="block text-[18px] font-medium tabular-nums tracking-[-0.02em] text-foreground">{k(x.net)}</b></span>
      <span className="flex items-baseline justify-between gap-2 text-[13px] leading-snug text-muted-foreground sm:block"><span className="max-sm:hidden">{both(x.range)}</span><span className="sm:hidden">{num(x.checks)} checks</span><span className="sm:hidden">{both(x.range)}</span><span className="max-sm:hidden"><br />{num(x.checks)} checks</span></span>
      <WeatherOf d={wx.by[x.day]} name={x.name} /></li>)}</ol><Under d={d} came={came} code={code} /></Card>;
}

const far = (r: Far) => (r[4] / r[1] - 1) * 100;
/** Worth a look: the stores that came in far from what was expected (twice their range or more), and the group when it was outside its own. Nothing when all was about as expected */
export function SurpriseLine({ wait, code }: { wait?: boolean; code?: string }) {
  useS(); const d = useCame(!wait, code).d; if (!d || d.none || d.day !== S.day) return null; const on = new Set(code ? [code] : ids()), L = (d.out || []).filter((r) => on.has(r[0])), c = d.days.find((x) => x[0] === d.day), s = c && !code ? side(c[4], c[2], c[3]) : 0;
  if (!L.length && !s) return null;
  const list = L.length ? <ul className="rounded-xl bg-fu-track px-3.5 py-1.5">{L.slice(0, 8).map((r) => <li key={r[0]} className="border-t border-border first:border-t-0"><button type="button" onClick={() => go("store", r[0])} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px]"><span className="min-w-0"><span className="block text-foreground [overflow-wrap:anywhere]">{name(r[0])}</span><span className="block text-[13px] text-muted-foreground">{money(r[1])} expected, {num(r[6])} checks against {num(r[5])}</span></span><span className="shrink-0 text-right"><b className="block font-medium tabular-nums text-foreground">{money(r[4])}</b><span className="block text-[13px] text-muted-foreground">{pc(far(r))}</span></span></button></li>)}</ul> : undefined;
  return <div data-surprise>{s && c ? <Insight icon={s < 0 ? "trending-down" : "trending-up"} t={"The day came in " + against(c[4], c[1])} sub={money(c[1]) + " was expected"} v={money(c[4])} vsub={day(c[0])} /> : null}
    {!L.length ? null : code ? <Insight icon={far(L[0]) < 0 ? "trending-down" : "trending-up"} t={"Came in " + against(L[0][4], L[0][1])} sub={money(L[0][1]) + " expected, likely " + both([L[0][2], L[0][3]], money)} v={money(L[0][4])} vsub={day(d.day)} /> : <Insight icon="alert" t={L.length === 1 ? name(L[0][0]) + " came in " + against(L[0][4], L[0][1]) : L.length + " stores came in far from what was expected"} sub={L.length === 1 ? money(L[0][1]) + " was expected" : [[L.filter((r) => far(r) < 0).length, "under"], [L.filter((r) => far(r) > 0).length, "over"]].filter((x) => x[0]).map((x) => x.join(" ")).join(", ")} v={L.length === 1 ? money(L[0][4]) : undefined} vsub={L.length === 1 ? day(d.day) : undefined} tag={day(d.day)}>{list}</Insight>}</div>;
}
