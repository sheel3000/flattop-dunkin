// Today so far, from single readings of the registers (Oracle MICROS): sales by store, how today was paid (cash included), what sold by major group, and how long orders stay on the kitchen screens as Oracle reports it.
import * as React from "react";
import { BLUE } from "@/components/charts";
import { Card, CardHead, Seg, Tag, type Why } from "@/components/kit";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { H, S, addD, cents, chg, count, hrs, ids, md, mdY, money, num, scopeLabel, set, stretch, useAsk, useS, wd, where, street } from "@/dunkin/core";
import { None, NotLoaded, Note, Oops, Ranked, SortTable, Stats, Strip, Wait, type TC } from "@/dunkin/parts";
import { DayLine, OrderTypes, Paid as PaidCards, Sold as SoldCard, clock, dateAt, today, weekday } from "@/dunkin/oracle";
export { clock, oclock } from "@/dunkin/oracle";

type Live = { day: string | null; read_at: string | null; net: number | null; checks: number | null; by_store?: { code: string; name: string; city: string | null; state: string | null; net: number; checks: number; avg: number | null }[] };
type Tender = { read_at: string | null; total?: { amount: number; count: number }; tenders?: { name: string; amount: number; count: number }[] };
type Groups = { read_at: string | null; total?: { qty: number; gross: number; discounts: number; net: number }; groups?: { name: string; qty: number; gross: number; discounts: number; net: number }[] };
type Speed = { read_at: string | null; stores?: { code: string; name: string; city: string | null; state: string | null; net: number; checks: number; speed: number | null; prep: number | null }[] };
/** Lines with the same name are one line: Oracle lists each once for every kind of register */
function fold<T extends { name: string }>(rows: T[], keys: (keyof T)[]): T[] { const o = new Map<string, T>(); for (const r of rows) { const n = String(r.name || "").trim() || "Not named", x = o.get(n); if (!x) o.set(n, { ...r, name: n }); else for (const k of keys) (x as any)[k] = Number(x[k] || 0) + Number(r[k] || 0); } return [...o.values()]; }
/** On the cards that are one reading of today: when it was read. They do not move with the day picked at the top, and say so behind their "i" */
const At = ({ t, day }: { t?: string | null; day?: string | null }) => <><Tag icon="clock">{(day ? wd(day) + ", " : "") + clock(t)}</Tag>{S.scope.type === "all" ? null : <Tag icon="store">All stores together</Tag>}</>;
const ONE: Why = ["Only today", "One reading of today. It does not change with the day picker. A finished day has the same card on The counter."], readAt = (t?: string | null): Why[] => [["Read", "From Oracle at " + clock(t) + "."], ONE];

function Paid() {
  const { d, err, again } = useAsk<Tender>("dunkin_extra", { p_what: "tender" }); if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const P = fold(d.tenders || [], ["amount", "count"]).filter((x) => Number(x.amount) || Number(x.count)).sort((a, b) => b.amount - a.amount), T = d.total?.amount || P.reduce((t, x) => t + x.amount, 0);
  if (!P.length) return <Card title="How today was paid"><None icon="clock" t="Oracle's payments haven't been read yet today" /></Card>;
  return <PaidCards tenders={P} total={T} count={d.total?.count ?? P.reduce((t, x) => t + Number(x.count || 0), 0)} title={dateAt(d.read_at) === today() ? "How today was paid" : "How " + weekday(dateAt(d.read_at)) + " was paid, so far"} tags={<At t={d.read_at} />} read={readAt(d.read_at)} />;
}
function Sold() {
  const { d, err, again } = useAsk<Groups>("dunkin_extra", { p_what: "groups" }); if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const G = fold(d.groups || [], ["qty", "gross", "discounts", "net"]).filter((x) => Number(x.gross) !== 0).sort((a, b) => b.net - a.net);
  return G.length ? <SoldCard sum groups={G} title={dateAt(d.read_at) === today() ? "What sold today" : "What sold " + weekday(dateAt(d.read_at)) + ", so far"} tags={<At t={d.read_at} />} read={readAt(d.read_at)} /> : <Card title="What sold today"><None icon="clock" t="Oracle's sales by group haven't been read yet today" /></Card>;
}
type SK = "name" | "net" | "checks" | "speed" | "prep";
/** Oracle's "speed of service" and "prep time": how long an order stays on the expediter screen and on the prep screen before someone clears it (Oracle's own manual).
 *  Both are stored in hours, so 0.1215 is 7 minutes 17 seconds. It is a service time only where a store clears each order as it is handed out, so nothing is called slow or fast */
const span = (h: number, short = false) => secs(h * 3600, short);
const secs = (n: number, short = false) => { const t = Math.round(n), hr = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60; return short ? (hr ? hr + "h " + m + "m" : m ? m + "m " + sec + "s" : sec + "s") : hr ? hr + " hr " + m + " min" : m ? m + " min " + sec + " sec" : sec + " sec"; };
type Kitchen = { from: string | null; to: string | null; under_seconds?: number; columns?: string[]; counts?: Record<string, number> | null; rows?: any[][] };
type KRow = { code: string; name: string; sub: string; days: number; withT: number; exp: number | null; share: number | null; prep: number | null; reading: string };
/** What Oracle's four weeks say about a store's screen, in plain words. The function works it out: under five minutes on most days reads as a service time */
const READS: Record<string, string> = { believable: "Service time", "cleared late": "Cleared late", "no expediter time": "No expediter time" };
const SCREEN: Why[] = ["How long orders stay on the kitchen screens before someone clears them, as Oracle reports it.", ["When it is a service time", "Only at stores that clear each order when it is handed out. Where the screen is cleared late the number is long however fast the order went out."], "Nothing is judged."];
const KCOLS = (under: string): TC<KRow>[] => [{ k: "exp", l: "Until cleared, middle day", s: "Until cleared", get: (r) => r.exp, bar: true, text: (v) => secs(v), fmt: (v) => <><span className="sm:hidden">{secs(v, true)}</span><span className="max-sm:hidden">{secs(v)}</span></>, phone: true }, { k: "prep", l: "Prep screen, middle day", get: (r) => r.prep, fmt: (v) => secs(v) }, { k: "share", l: "Days under " + under, s: "Under " + under, get: (r) => r.share, fmt: (v, r) => Math.round(v * r.withT) + " of " + r.withT, phone: true }, { k: "days", l: "Days on file", get: (r) => r.days, fmt: (v) => num(v) }];
/** Four weeks of Oracle's day-by-day history, ending the day picked: each store's middle day, how many days came in under five minutes, and what that says about the screen */
function KitchenWeeks({ pick }: { pick: React.ReactNode }) {
  const to = S.day || H.LATEST, q = useAsk<Kitchen>("dunkin_orc_kitchen", to ? { p_from: addD(to, -27), p_to: to, p_under: 300 } : null), d = q.d, on = new Set(ids());
  const head = (sub: string, info?: Why[]) => <CardHead className="p-4 sm:px-5" title="Time on the kitchen screen" sub={sub} info={info} right={pick} />;
  if (!d) return <Card className="overflow-hidden p-0 sm:p-0">{head(q.err ? "Couldn't be read just now. Trying again in a minute" : "Loading")}</Card>;
  const C = d.columns || [], at = (n: string) => C.indexOf(n), ix = { s: at("store"), d: at("days"), w: at("days_with_expediter_time"), e: at("median_expediter_seconds"), u: at("share_of_days_under"), p: at("median_prep_seconds"), r: at("reading") }, okShape = ix.s >= 0 && ix.e >= 0 && ix.r >= 0;
  const num0 = (v: unknown) => (v == null ? null : Number(v)), rows: KRow[] = !okShape ? [] : (d.rows || []).filter((r) => on.has(r[ix.s]) || (S.scope.type === "all" && !H.by[r[ix.s]])).map((r) => { const st = H.by[r[ix.s]], reading = String(r[ix.r] || ""); return { code: String(r[ix.s]), name: st ? st.short : String(r[ix.s]), sub: [st ? where(st) : "", READS[reading] || reading].filter(Boolean).join(". "), days: Number(r[ix.d]) || 0, withT: Number(r[ix.w]) || 0, exp: num0(r[ix.e]) || null, share: Number(r[ix.w]) ? num0(r[ix.u]) : null, prep: num0(r[ix.p]) || null, reading }; });
  const under = Math.round((d.under_seconds || 300) / 60) + " min", n = (k: string) => rows.filter((r) => r.reading === k).length;
  if (!d.from || !d.to || !rows.length) return <Card className="overflow-hidden p-0 sm:p-0">{head("4 weeks ending " + wd(to) + ", " + mdY(to), SCREEN)}<None icon="clock" t="Not on file for these 4 weeks" s="Oracle's times are kept from 2026 on and are still loading." /></Card>;
  return <Card className="overflow-hidden p-0 sm:p-0">{head(md(d.from) + " to " + mdY(d.to), [...SCREEN, ["Middle day", "The one with half the days above it and half below, as Oracle reports each business day."], ["Days under " + under, "The days a store's average on the expediter screen was under " + under + "."], ["How the stores read", count(n("believable"), "store") + " came in under " + under + " on most days, which reads as a service time; " + n("cleared late") + " clear the screen late; " + n("no expediter time") + " have no expediter time."]])}
    <div className="px-4 pb-4 sm:px-5"><Strip label="Stores" parts={[{ k: "read as a service time", n: n("believable"), color: BLUE }, { k: "clear the screen late", n: n("cleared late"), color: "var(--fu-axis)" }, { k: "no expediter time", n: n("no expediter time"), color: "var(--fu-allowed)" }]} /></div>
    <SortTable key={to} rows={rows} cols={KCOLS(under)} id={(r) => r.code} name={(r) => r.name} sub={(r) => r.sub} nameL="Store" first="exp" up show={10} word="stores" onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></Card>;
}
function SpeedTable() {
  useS(); const [view, setView] = React.useState(S.day && H.LATEST && S.day < H.LATEST ? "4 weeks" : "Latest"), pick = <Seg o={["Latest", "4 weeks"]} v={view} on={setView} />, was = React.useRef(S.day);
  // a day picked while this tab is open: show the four weeks ending that day, since today's reading doesn't move
  React.useEffect(() => { if (S.day !== was.current) { was.current = S.day; setView("4 weeks"); } }, [S.day]);
  return <div id="kitchen" className="flex min-w-0 scroll-mt-4 flex-col">{view === "4 weeks" ? <KitchenWeeks pick={pick} /> : <SpeedToday pick={pick} />}</div>;
}
function SpeedToday({ pick }: { pick: React.ReactNode }) {
  const { d, err, again } = useAsk<Speed>("dunkin_extra", { p_what: "speed" }), [by, setBy] = React.useState<{ k: SK; d: 1 | -1 }>({ k: innerWidth < 640 ? "checks" : "net", d: -1 }), [open, setOpen] = React.useState(false), on = new Set(ids());
  if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const rows = (d.stores || []).filter((r) => on.has(r.code) || (S.scope.type === "all" && !H.by[r.code])).map((r) => ({ ...r, speed: r.speed || null, prep: r.prep || null, short: H.by[r.code] ? H.by[r.code].short : street(r.name) || r.code })), val = (r: (typeof rows)[number]) => (by.k === "name" ? r.short : r[by.k]);
  const sorted = rows.slice().sort((a, b) => { const p = val(a), q = val(b); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : (typeof p === "string" ? p.localeCompare(q as string) : p - (q as number)) * by.d; }), list = open ? sorted : sorted.slice(0, 10), n = (v: number | null) => (v == null ? <span className="text-muted-foreground">None</span> : <><span className="sm:hidden">{span(v, true)}</span><span className="max-sm:hidden">{span(v)}</span></>), anyNone = rows.some((r) => r.speed == null || r.prep == null);
  const Th = ({ f, l, s, c }: { f: SK; l: string; s?: string; c?: string }) => { const is = by.k === f; return <th scope="col" aria-sort={is ? (by.d < 0 ? "descending" : "ascending") : undefined} className={cn("px-1 py-0 font-medium sm:px-2", f === "name" ? "pl-4 text-left sm:pl-5" : "text-right last:pr-4 sm:last:pr-5", c)}><button type="button" onClick={() => setBy({ k: f, d: is ? (-by.d as 1 | -1) : f === "name" ? 1 : -1 })} className={cn("inline-flex min-h-11 items-center gap-0.5 text-right leading-tight hover:text-foreground", is && "text-foreground")}>{is ? <Icon name="chevron-down" size={13} className={cn("shrink-0", by.d > 0 && "rotate-180")} /> : null}<span className="sm:hidden">{s || l}</span><span className="max-sm:hidden">{l}</span></button></th>; };
  return <Card className="overflow-hidden p-0 sm:p-0"><CardHead className="p-4 sm:px-5" title="Time on the kitchen screen" tags={<Tag icon="clock">{clock(d.read_at)}</Tag>} right={pick} info={[...SCREEN, "Each store's average so far today, in minutes and seconds.", anyNone && ["None", "Oracle reports no time for that screen at that store today."], ["Read", "From Oracle at " + clock(d.read_at) + ". One reading of today; 4 weeks follows the day picked."]]} />
    {rows.length ? <><table className="w-full table-fixed text-[15px] max-[23.4rem]:text-[13px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><Th f="name" l="Store" /><Th f="net" l="Net sales so far" c="w-[16%] max-sm:hidden" /><Th f="checks" l="Checks" c="w-[15%] sm:w-[12%]" /><Th f="speed" l="Until cleared (expediter)" s="Until cleared" c="w-[23%] sm:w-[22%]" /><Th f="prep" l="Prep screen" c="w-[24%] sm:w-[19%]" /></tr></thead>
      <tbody>{list.map((r) => <tr key={r.code} onClick={() => { if (H.by[r.code]) set({ peek: r.code }); }} className="cursor-pointer border-b border-border text-foreground last:border-b-0 hover:bg-fu-sunken"><td className="py-2.5 pl-4 pr-1 sm:pl-5"><span className="block font-medium leading-tight [overflow-wrap:anywhere]">{r.short}</span><span className="block truncate text-[13px] leading-tight text-muted-foreground">{[r.city, r.state].filter(Boolean).join(", ")}</span></td><td className="px-2 text-right tabular-nums max-sm:hidden">{money(r.net)}</td><td className="px-1 text-right tabular-nums sm:px-2">{num(r.checks)}</td><td className="whitespace-nowrap px-1 text-right tabular-nums sm:px-2">{n(r.speed)}</td><td className="whitespace-nowrap px-1 pr-4 text-right tabular-nums sm:px-2 sm:pr-5">{n(r.prep)}</td></tr>)}</tbody></table>
      {sorted.length > 10 ? <button type="button" onClick={() => setOpen(!open)} className="h-12 w-full border-t border-border px-4 text-left text-[15px] font-medium text-muted-foreground hover:text-foreground sm:px-5">{open ? "Show fewer" : "Show all " + sorted.length + " stores"}</button> : null}</> : <None icon="clock" t="Oracle's kitchen screen times haven't been read yet today" />}</Card>;
}
type Orc = { day: string | null; read_at: string | null; types?: { name: string; net: number; checks: number; avg_check: number | null }[]; quarters?: { minutes: number; daypart: string; net: number; checks: number }[]; dayparts?: { name: string; net: number; checks: number }[]; jobs?: { name: string; hours: number; overtime: number }[]; labor?: { hours: number | null; overtime: number | null; pay: number | null; share: number | null } | null };
/** Order types and the day by quarter-hour (not hours by job: Oracle counts people who never clock out as working all day): all stores together, from Oracle's daily operations report. Shows "Not loaded yet" until that reading is in the database */
function DailyOps() {
  const q = useAsk<Orc>("dunkin_orc", { p_what: "today" }), d = q.d;
  if (!d && !q.err) return <Wait h={300} />;
  const types = (d?.types || []).filter((x) => Number(x.net) || Number(x.checks)), Q0 = (d?.quarters || []).slice().sort((a, b) => a.minutes - b.minutes);
  if (!d || !d.day || (!types.length && !Q0.length)) return <NotLoaded title="Order types and the day by quarter-hour" what="These come from Oracle's daily operations report: drive-thru, mobile, eat in and delivery apps, and sales and checks every 15 minutes. They will show here by themselves once that reading is in the database." />;
  const parts = (d.dayparts || []).filter((x) => Number(x.net) || Number(x.checks)), /* read after midnight, it is the whole of the day before */ on = d.day === today() ? "" : ", " + (dateAt(d.read_at) > d.day ? "all of " : "") + weekday(d.day), tags = <At t={d.read_at} />, read = readAt(d.read_at);
  return <>
    {types.length ? <OrderTypes types={types} title={"How orders came in" + on} tags={tags} read={read} /> : null}
    <DayLine quarters={Q0} parts={parts} title={"Through the day" + on} tags={tags} read={read} />
  </>;
}
/** Oracle's day-by-day report for one business day: every store's net sales and checks, last year's same weekday where it is on file, and a mark on the store-days that needed one */
type DayRows = { from?: string | null; to?: string | null; on_file?: { first: string | null; last: string | null; days: number; read_at: string | null } | null; counts?: { rows: number; halved: number; unchecked: number } | null; columns?: string[]; rows?: any[][] };
type DRow = { code: string; name: string; sub: string; note: string; net: number; checks: number; avg: number | null; ya: number | null; chg: number | null; mark: string };
/** Oracle counted the store twice that day: the card's "i" says so */
const HALVED = "Corrected", UNCHECKED = "Not checked yet";
const DCOLS = (yaDay: string, anyYa: boolean): TC<DRow>[] => [{ k: "net", l: "Net sales", get: (r) => r.net, fmt: (v) => money(v), phone: true, bar: true, adds: true }, { k: "checks", l: "Checks", get: (r) => r.checks, fmt: (v) => num(v), phone: !anyYa }, { k: "avg", l: "Average check", get: (r) => r.avg, fmt: (v) => cents(v) },
  ...(anyYa ? [{ k: "ya", l: wd(yaDay) + ", " + md(yaDay) + ", " + yaDay.slice(0, 4), s: "Year before", get: (r: DRow) => r.ya, fmt: (v: number) => money(v), phone: true }, { k: "chg", l: "Change", get: (r: DRow) => r.chg, fmt: (v: number) => chg(v) }] : [])];
const ByHead = ({ title, sub, pick, tags, info }: { title: string; sub?: string; pick: React.ReactNode; tags?: React.ReactNode; info?: Why[] }) => <CardHead className="p-4 sm:px-5" title={title} sub={sub} tags={tags} info={info} right={pick} />;
/** Sales by store for the day picked, when Oracle's day-by-day report has that day */
function ByStoreDay({ day, pick }: { day: string; pick: React.ReactNode }) {
  const q = useAsk<DayRows>("dunkin_orc_days", { p_from: day, p_to: day }), d = q.d, on = new Set(ids()), all = S.scope.type === "all", title = "Sales by store";
  if (!d) return <Card className="overflow-hidden p-0 sm:p-0"><ByHead title={title} pick={pick} sub={q.err ? "Couldn't be read just now. Trying again in a minute" : "Loading"} /></Card>;
  const C = d.columns || [], at = (n: string) => C.indexOf(n), ix = { s: at("store"), n: at("net"), c: at("checks"), y: at("net_year_ago"), m: at("mark") }, ok = ix.s >= 0 && ix.n >= 0 && ix.c >= 0, f = d.on_file, have = f && f.first && f.last ? "On file: " + stretch(f.first, f.last) + "." : "";
  const every: DRow[] = !ok ? [] : (d.rows || []).filter((r) => on.has(r[ix.s]) || (all && !H.by[r[ix.s]])).map((r) => { const st = H.by[r[ix.s]], net = Number(r[ix.n]) || 0, checks = Number(r[ix.c]) || 0, ya = ix.y >= 0 && r[ix.y] != null ? Number(r[ix.y]) : null, mark = ix.m >= 0 ? String(r[ix.m] || "") : ""; return { code: String(r[ix.s]), name: st ? st.short : String(r[ix.s]), sub: st ? where(st) : "", note: "", net, checks, avg: checks > 0 ? net / checks : null, ya, chg: ya != null && ya > 0 ? (net / ya - 1) * 100 : null, mark }; });
  const rows = every.filter((r) => r.net !== 0 || r.checks !== 0);
  if (!rows.length) return <Card className="overflow-hidden p-0 sm:p-0"><ByHead title={title} pick={pick} sub={wd(day) + ", " + mdY(day)} info={["Oracle's sales by store aren't on file for " + wd(day, "long") + ", " + mdY(day) + (all ? "" : " at these stores") + ". Past days are still loading.", have && ["On file", have.replace("On file: ", "")]]} /><None icon="clock" t="Not loaded yet" s="Past days are still loading" /></Card>;
  const halved = rows.filter((r) => r.mark === "halved").length, un = rows.filter((r) => r.mark === "unchecked").length, whole = un > rows.length / 2, yaDay = addD(day, -364), withYa = rows.filter((r) => r.ya != null), anyYa = withYa.length > 0;
  for (const r of rows) r.note = r.mark === "halved" ? HALVED : r.mark === "unchecked" && !whole ? UNCHECKED : "";
  const net = rows.reduce((t, r) => t + r.net, 0), checks = rows.reduce((t, r) => t + r.checks, 0), yaT = withYa.reduce((t, r) => t + (r.ya || 0), 0), nowT = withYa.reduce((t, r) => t + r.net, 0);
  const total: DRow = { code: "", name: all ? "All stores" : scopeLabel(), sub: "", note: "", net, checks, avg: checks > 0 ? net / checks : null, ya: withYa.length === rows.length ? yaT : null, chg: yaT > 0 ? (nowT / yaT - 1) * 100 : null, mark: "" };
  return <Card className="overflow-hidden p-0 sm:p-0"><ByHead title={title} pick={pick} sub={wd(day) + ", " + md(day) + ": " + rows.length + " of " + on.size + " stores"} tags={halved || un || !anyYa ? <>{halved ? <Tag>{halved === 1 ? "1 store corrected" : halved + " stores corrected"}</Tag> : null}{un ? <Tag>{whole ? "Not checked yet" : un + " not checked yet"}</Tag> : null}{anyYa ? null : <Tag>No year before yet</Tag>}</> : undefined} info={[
      "The whole business day, from Oracle's day-by-day report" + (f?.read_at ? ", read at " + clock(f.read_at) : "") + ". " + rows.length + " of " + on.size + " stores had sales: " + money(net) + " in " + count(checks, "check") + ".",
      !!halved && ["Corrected", halved === 1 ? "Oracle counted 1 store twice that day. It is marked and shown corrected." : "Oracle counted " + halved + " stores twice that day. They are marked and shown corrected."],
      !!un && ["Not checked yet", whole ? "Crunchtime's sales for this day aren't on file" + (un < rows.length ? " for most stores" : "") + ", so Oracle's numbers couldn't be held against them." : "Crunchtime has no sales on file for " + (un === 1 ? "1 store" : un + " stores") + " that day."],
      ["A year before", anyYa ? "The same weekday, " + wd(yaDay) + ", " + md(yaDay) + ", " + yaDay.slice(0, 4) + (withYa.length < rows.length ? ", at the " + withYa.length + " stores where Oracle has it" : "") + ". The change counts only stores with a number in both years. Nothing is judged." : wd(yaDay) + ", " + md(yaDay) + ", " + yaDay.slice(0, 4) + " isn't on file yet."]]} />
    <SortTable key={day + anyYa} rows={rows} cols={DCOLS(yaDay, anyYa)} id={(r) => r.code} name={(r) => r.name} sub={(r) => r.sub} note={(r) => r.note} nameL="Store" first="net" show={10} word="stores" total={total} onPick={(r) => { if (H.by[r.code]) set({ peek: r.code }); }} /></Card>;
}
/** Sales by store: the latest reading of today, or the whole of the day picked at the top */
function ByStore({ live, rows }: { live: Live | null; rows: NonNullable<Live["by_store"]> }) {
  useS(); const day = S.day, [v, setV] = React.useState<"now" | "day">(day && H.LATEST && day < H.LATEST ? "day" : "now"), was = React.useRef(day), dl = day ? wd(day) + ", " + mdY(day) : "";
  // a day picked while this tab is open shows that day
  React.useEffect(() => { if (S.day !== was.current) { was.current = S.day; setV("day"); } }, [S.day]);
  const pick = day ? <Seg o={["Latest reading", dl]} v={v === "day" ? dl : "Latest reading"} on={(x) => setV(x === dl ? "day" : "now")} /> : null;
  return <div id="by-store" className="flex min-w-0 scroll-mt-4 flex-col">{v === "day" && day ? <ByStoreDay day={day} pick={pick} /> :
    <Card title="Sales by store" right={pick} tags={live && live.day && rows.length ? <Tag icon="clock">{wd(live.day) + ", " + clock(live.read_at)}</Tag> : undefined} info={["Today's sales so far at each store, from one reading of the registers. Pick the day beside it for the whole of that day.", live && live.read_at ? ["Read", "From Oracle at " + clock(live.read_at) + "."] : "", "A store that isn't listed had no sales in that reading."]}>{rows.length ? <Ranked wide first={8} whole={{ n: "All stores" }} word="stores" rows={rows.map((r) => ({ k: r.code, name: H.by[r.code] ? H.by[r.code].short : r.name, sub: [r.city, num(r.checks) + " checks", r.avg != null ? cents(r.avg) : ""].filter(Boolean).join(", "), t: money(r.net), v: r.net, store: H.by[r.code] ? r.code : undefined }))} /> : <None icon="clock" t="Oracle hasn't been read yet today" />}</Card>}</div>;
}
const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const Jump = ({ to, children }: { to: string; children: React.ReactNode }) => <button type="button" onClick={() => jump(to)} className="h-9 rounded-full border border-input bg-card px-3 text-[14px] font-medium text-fu-body transition-colors hover:bg-accent hover:text-foreground">{children}</button>;
/** The whole "Today so far" tab */
export function SoFarPage() {
  const { d, err, again } = useAsk<Live>("dunkin_more", { p_what: "live" }), on = new Set(ids()), all = S.scope.type === "all";
  if (!d && !err) return <Wait h={300} />;
  const rows = ((d && d.by_store) || []).filter((r) => all || on.has(r.code)).sort((a, b) => b.net - a.net), net = d && all && d.net != null ? d.net : rows.reduce((t, r) => t + Number(r.net || 0), 0), tx = d && all && d.checks != null ? d.checks : rows.reduce((t, r) => t + Number(r.checks || 0), 0), has = !!d && !!d.day && rows.length > 0, old = has && d!.day !== today();
  const notes: Why[] = has ? ["Each part of this page is one reading of the registers (Oracle MICROS), with its time shown. It is not a running count: it stays as it is until the next read. Sales by store were read at " + clock(d!.read_at) + ".", S.day ? ["What follows the day picked", "Two cards follow the day at the top, " + wd(S.day) + ", " + mdY(S.day) + ": Sales by store, and Time on the kitchen screen. The rest only has today's reading."] : "", ["A finished day", "The same cards for a finished day are on The counter."], !all && ["Your stores", "How orders came in, the day by quarter-hour, hours by job, payments and what sold are for all stores together: those Oracle readings aren't split by store. The store lists follow the state picked."]] : [];
  return <>
    {old ? <Card data-old-reading title="No reading from today yet" info={notes} sub={"The last one is from " + weekday(d!.day!) + ", " + md(d!.day!) + ", at " + clock(d!.read_at).split(",")[0] + ". Each card names its own day."} /> : null}
    {!d ? <Oops t={err} again={again} /> : has ? <Stats items={[[old ? weekday(d!.day!) + " sales so far" : "Net sales so far", money(net)], ["Checks", num(tx)], ["Average check", tx ? cents(net / tx) : "Not in"], ["Stores with sales", rows.length + " of " + on.size]]} /> : <Card><None icon="clock" t="Oracle hasn't been read yet today" /></Card>}
    {has && !old ? <Note about="these readings" more={notes}><b className="font-medium text-foreground">{wd(d!.day!)} {md(d!.day!)}, {clock(d!.read_at).split(",")[0]}</b>, one reading</Note> : null}
    <div role="group" aria-label="Go to" className="flex flex-wrap gap-1.5"><Jump to="by-store">Sales by store</Jump><Jump to="kitchen">Kitchen screen</Jump></div>
    {has ? <><DailyOps /><Paid /><Sold /></> : null}
    <ByStore live={d} rows={rows} />
    <SpeedTable />
  </>;
}
