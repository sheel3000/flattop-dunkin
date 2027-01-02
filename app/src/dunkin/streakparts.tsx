// Comp streaks on screen: the strip of week boxes, one row a store, the card on Home, the card on a store's page and the line in Worth a look.
// What a streak is and how it is counted is decided in the database (20270102100000_comp_streaks.sql); the words are in streaks.ts.
import * as React from "react";
import { BLUE, GRAY } from "@/components/charts";
import { Tips, type Say } from "@/components/hover";
import { Big, Card, Insight, Key, See, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { k } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, fmtD, go, ids, money, num, useAsk, useS } from "@/dunkin/core";
import { None, Oops, Wait } from "@/dunkin/parts";
import { SETTLED, SETTLING, VISITS, settleNote, useSettling } from "@/dunkin/visits";
import { holidaySay, long, longest, milestone, nearSay, plus, since, slipping, units, when, why, type Cell, type Group, type Line, type Per, type Run, type SRow, type Streaks } from "@/dunkin/streaks";

/** Up is blue, down is gray: shown, not judged */
export const DOWN = "var(--fu-axis)";
const dyn = (s: number) => (s < 0 ? DOWN : BLUE);
/** The kept answer for the latest day, or the answer as it stood on a day further back */
export const useStreaks = (what: "all" | "card" | "store", store: string | null = null, on = true) => useAsk<Streaks>("dunkin_streaks", on && S.day ? { p_what: what, p_store: store, p_day: S.day === H.LATEST ? null : S.day } : null);
export const groupIn = (d: Streaks): Group => d.groups.find((g) => g.key === (S.scope.type === "all" ? "all" : S.scope.value)) || d.groups[0];
export const inView = (d: Streaks) => { const on = new Set(ids()); return d.stores.filter((r) => on.has(r.code)); };
export const nameFor = (code: string) => H.by[code]?.short || code;
export const usdOf = (r: Run) => (r.usd > 0 ? "+" : "") + k(r.usd);
const usd1 = (v: number) => (v > 0 ? "+" : "") + money(v), full = (d: string) => fmtD(d, { month: "short", day: "numeric", year: "numeric" });

const and = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]), uniq = (a: string[]) => [...new Set(a)];
/** The holidays as they fell in the weeks on file: which weeks count all the same, and which don't */
function holidayRule(d: Streaks): string {
  const inBoth = uniq(Object.keys(d.marks || {}).sort().map((w) => d.marks![w][0])), out = uniq(Object.values(d.holidays));
  return [inBoth.length ? and(inBoth) + (inBoth.length > 1 ? " were" : " was") + " in the same week both years, so " + (inBoth.length > 1 ? "those weeks count and are" : "that week counts and is") + " marked." : "", ...out.map((h) => { const W = Object.keys(d.holidays).filter((w) => d.holidays[w] === h).sort(); return h + " moved to another week, so the " + (W.length > 1 ? "weeks" : "week") + " of " + and(W.map((w) => when(w))) + (W.length > 1 ? " don't" : " doesn't") + " count either way."; })].filter(Boolean).join(" ") || "No holiday falls in these weeks.";
}
/** The rules, behind every "i" here */
export const rules = (d: Streaks): Why[] => [
  ["A streak", "Weeks in a row a store sells more, or less, than a year ago. Same store, same weekdays, 364 days back. Months go by the same dates."],
  ["What counts", "Days with $100 or more of sales in both years. Whole weeks only, Monday to Sunday: the week still going is shown apart."],
  ["Tiny moves", "Within " + d.band + "% either way is flat. A flat week doesn't add to a streak and doesn't end one. That was 3 in 100 store weeks in 2026."],
  ["Holidays", holidayRule(d)],
  ["What drives it", "Sales are checks times average check. The one behind two thirds or more of the change is named, otherwise both."],
  SETTLED, VISITS,
  ["No red or green", "Blue is up, gray is down. Shown, not judged."],
];

type Box = { at: string; v: number | null; g: string; say: Say };
const sidesOf = (v: number, net: number, ly: number, ck: number | null, av: number | null) => [{ k: "Sales", v: money(net), c: dyn(v) }, { k: "A year ago", v: money(ly) }, { k: "Checks", v: plus(ck) }, { k: "Average check", v: plus(av) }];
const title = (d: string, per: Per) => (per === "week" ? "Week of " + when(d) : fmtD(d, { month: "long", year: "numeric" }));
/** Boxes for one store, from its own weeks or months */
function storeBoxes(d: Streaks, per: Per): Box[] {
  const r = d.stores[0], at = per === "week" ? d.weeks : d.months, g = (per === "week" ? r?.ws : r?.ms) || "", L: Record<string, Line> = Object.fromEntries((per === "week" ? d.store!.weeks : d.store!.months).map((x) => [x[0], x]));
  const one = (w: string, sign: string, soFar?: boolean): Box => { const x = L[w]; if (!x) return { at: w, v: null, g: ".", say: { t: title(w, per), rows: [], s: ["No year ago to hold it against"] } };
    return { at: w, v: x[6], g: sign, say: { t: title(w, per), tv: plus(x[6]), rows: sidesOf(x[6], x[2], x[3], x[7], x[8]), s: soFar ? soFarSay(d) : [per === "week" && holidaySay(d, w), sign === "f" && "Flat: doesn't add to or end a streak", per === "week" && x[1] < 7 && x[1] + " of 7 days on file in both years"] } }; };
  return at.map((w, i) => one(w, g[i] || ".")).concat(per === "week" && d.now && L[d.now.start] ? [one(d.now.start, "n", true)] : []);
}
/** Boxes for the same stores together */
function groupBoxes(d: Streaks, G: Group, per: Per): Box[] {
  const at = per === "week" ? d.weeks : d.months, g = per === "week" ? G.ws : G.ms, C: Cell[] = per === "week" ? G.weeks : G.months;
  const L = at.map((w, i): Box => { const c = C[i]; return !c ? { at: w, v: null, g: ".", say: { t: title(w, per), rows: [], s: ["No year ago to hold it against"] } } : { at: w, v: c[0], g: g[i], say: { t: title(w, per), tv: plus(c[0]), rows: [{ k: "Stores up", v: c[4] + " of " + c[3], c: dyn(c[0]) }, { k: "Sales", v: money(c[7]) }, { k: "A year ago", v: money(c[8]) }, { k: "Checks", v: plus(c[1]) }], s: [per === "week" && holidaySay(d, w), g[i] === "f" && "Flat: doesn't add to or end a streak"] } }; });
  if (per === "week" && d.now && G.now) L.push({ at: d.now.start, v: G.now.comp, g: "n", say: { t: title(d.now.start, per), tv: plus(G.now.comp), rows: [{ k: "Stores up so far", v: G.now.up + " of " + G.now.stores, c: dyn(G.now.comp) }, { k: "Checks", v: plus(G.now.checks) }, { k: "Average check", v: plus(G.now.avg) }], s: soFarSay(d) } });
  return L;
}
const soFarSay = (d: Streaks) => (d.now ? ["So far, " + d.now.days + (d.now.days === 1 ? " day" : " days") + ". It counts once Sunday is in.", d.now.holiday && d.now.holiday + " fell on another weekday a year ago, so this reads high or low."] : []);
/** How one box is filled. Up and down are solid, flat is pale, a week held out is striped, and the one still going is only an outline */
const fill = (b: Box): React.CSSProperties => { const c = dyn(b.v || 0); return b.g === "." ? { border: "1px dashed var(--fu-line-strong)" } : b.g === "n" ? { border: "2px solid " + c } : b.g === "f" ? { background: "var(--fu-track)", border: "1px solid var(--fu-line-strong)" } : b.g === "h" ? { background: "repeating-linear-gradient(135deg, " + c + " 0 2px, transparent 2px 5px)", border: "1px solid " + c } : { background: c }; };
/** One small box a week, oldest first: 13 across on a phone (a quarter of a year), all 52 on a wide screen. Tap a box for its week */
export function Strip({ boxes, per, label }: { boxes: Box[]; per: Per; label: string }) {
  const L = boxes.slice(per === "week" ? -52 : -12), w = innerWidth, cols = per === "month" ? 12 : w < 700 ? 13 : w < 1180 ? 26 : 52, rows = Array.from({ length: Math.ceil(L.length / cols) }, (_, i) => L.slice(i * cols, i * cols + cols)), n = (g: string) => L.filter((b) => b.g === g).length;
  return <div><Tips data-cols={cols} tabIndex={0} role="group" aria-label={label + ": " + units(n("u"), per) + " up, " + n("d") + " down, " + n("f") + " flat. Arrow keys read them one by one"} get={(i) => L.find((b) => b.at === i)?.say || null} className="flex flex-col gap-1.5">
      {rows.map((R) => <div key={R[0].at} className="flex items-center gap-2">{rows.length > 1 ? <span className="w-11 shrink-0 text-[13px] leading-none text-muted-foreground">{when(R[0].at)}</span> : null}<div className="grid min-w-0 flex-1 gap-[3px]" style={{ gridTemplateColumns: "repeat(" + cols + ", minmax(0, 1fr))" }}>{R.map((b) => <i key={b.at} data-i={b.at} data-g={b.g} className={cn("block cursor-pointer rounded-[4px]", per === "month" ? "h-9" : "h-6")} style={fill(b)} />)}</div></div>)}
    </Tips>
    {per === "month" ? <div className="mt-1 grid gap-[3px] text-center text-[13px] text-muted-foreground" style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }} aria-hidden="true">{L.map((b) => <span key={b.at}>{fmtD(b.at, { month: w < 700 ? "narrow" : "short" })}</span>)}</div> : rows.length === 1 && L.length ? <div className="mt-1 flex justify-between text-[13px] text-muted-foreground" aria-hidden="true"><span>{when(L[0].at)}</span><span>{when(L[L.length - 1].at)}</span></div> : null}
    <div className="mt-2.5"><Key items={([[BLUE, "Up"], [DOWN, "Down"], n("f") ? ["color-mix(in srgb, var(--fu-line-strong) 60%, var(--fu-track))", "Flat"] : null, n("h") ? ["repeating-linear-gradient(135deg, " + GRAY + " 0 2px, transparent 2px 4px)", "Holiday, not counted"] : null] as ([string, string] | null)[]).filter((x): x is [string, string] => !!x)} />{n("n") ? <p className="mt-1 text-[14px] text-muted-foreground">The outlined box is the week still going.</p> : null}</div></div>;
}
export const StoreStrip = ({ d, per }: { d: Streaks; per: Per }) => <Strip boxes={storeBoxes(d, per)} per={per} label="Against a year ago" />;
export const GroupStrip = ({ d, G, per }: { d: Streaks; G: Group; per: Per }) => <Strip boxes={groupBoxes(d, G, per)} per={per} label="The same stores against a year ago" />;

/** One store on a run: how long, since when, what drives it, and what it is worth */
export function RunRow({ r, max, near }: { r: SRow; /** the longest run on this list */ max: number; /** say when a new store nearby is part of it */ near?: boolean }) {
  const c = r.week!.cur!;
  return <button type="button" data-i={r.code} data-bar-row onClick={() => go("store", r.code)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-2.5 text-left hover:bg-accent">
    <span className="flex items-start justify-between gap-3 text-[15px]"><span className="min-w-0"><b className="block font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{nameFor(r.code)}</b><span className="block text-[13px] leading-snug text-muted-foreground">{since(c).replace(/^s/, "S")}. {why(c)}{near && r.near ? <span className="block">{nearSay(r.near)}</span> : null}</span></span>
      <span className="shrink-0 text-right"><b className="block font-medium tabular-nums text-foreground">{units(c.n, "week")}</b><span className="block text-[14px] tabular-nums text-muted-foreground">{usdOf(c)}</span></span></span>
    <span className="mt-2 block h-2 rounded-full bg-fu-track-soft"><i data-b className="block h-full rounded-full" style={{ width: (c.n / Math.max(1, max)) * 100 + "%", background: dyn(c.s) }} /></span></button>;
}
export const runSay = (L: SRow[]) => (code: string): Say | null => { const c = L.find((r) => r.code === code)?.week?.cur; return c ? { t: nameFor(code), tv: long(c), rows: [{ k: "Sales", v: plus(c.comp), c: dyn(c.s) }, { k: "Checks", v: plus(c.checks) }, { k: "Average check", v: plus(c.avg) }, { k: "Against a year ago", v: usd1(c.usd) }], open: "Open" } : null; };
const max = (L: SRow[]) => Math.max(1, ...L.map((r) => r.week?.cur?.n || 0));

/** Home: how many stores are up, who has been up the longest and who has been slipping the longest */
export function HomeStreaks({ wait }: { wait?: boolean }) {
  useS(); const q = useStreaks("card", null, !wait), d = q.d;
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={330} />; if (d.none) return null;
  const L = inView(d), G = groupIn(d), c = G.weeks[d.weeks.length - 1], dn = longest(L, -1).slice(0, 3), up = longest(L, 1).slice(0, 3), m = max(dn.concat(up)), mark = d.marks?.[d.week] || null, run = G.week?.cur;
  return <Card title="Streaks, weeks in a row against a year ago" about="Streaks" data-streaks say={c ? c[4] + " of " + c[3] + " stores sold more than a year ago" : null} sub={c ? "Week of " + when(d.week) + ". Same stores " + plus(c[0]) + (run && run.n > 1 ? ", " + long(run) : "") : undefined} tags={mark ? <Tag icon="calendar">{mark[0]} week</Tag> : undefined} info={rules(d)} right={<See label="Streaks for every store" onClick={() => go("stores", "streaks")}>All stores</See>}>
    <Tips get={runSay(L)} className="grid gap-x-10 gap-y-4 md:grid-cols-2"><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Down the longest</p>{dn.length ? dn.map((r) => <RunRow key={r.code} r={r} max={m} />) : <None t="No store is down" />}</div><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Up the longest</p>{up.length ? up.map((r) => <RunRow key={r.code} r={r} max={m} />) : <None t="No store is up" />}</div></Tips>
  </Card>;
}

/** The line in Worth a look: the stores down four weeks or more, in one row, with what they are behind a year ago each week. Nothing when there are none */
export function SlipLine({ wait }: { wait?: boolean }) {
  useS(); const d = useStreaks("card", null, !wait).d; if (!d || d.none) return null;
  const L = slipping(inView(d)); if (!L.length) return null;
  const week = L.reduce((t, r) => t + r.week!.cur!.usd / r.week!.cur!.n, 0), few = L.filter((r) => r.week!.cur!.by === "checks").length;
  return <div data-slip><Insight icon="trending-down" t={L.length === 1 ? nameFor(L[0].code) + " is down " + units(L[0].week!.cur!.n, "week") + " in a row" : L.length + " stores are down 4 or more weeks in a row"} sub={few === L.length ? "Fewer checks than a year ago at " + (few === 1 ? "this store" : "every one") : few ? "Fewer checks drive " + few + " of them" : "Lower average check"} v={k(week)} vsub="a week" tag="Against a year ago" onClick={() => go("stores", "streaks")} /></div>;
}
/** The same line on a store's own page */
export function StoreSlip({ code, none = null }: { code: string; /** shown when the store is not slipping */ none?: React.ReactNode }) {
  useS(); const d = useStreaks("store", code).d, r = d && !d.none ? d.stores[0] : null; if (!r || !slipping([r]).length) return none; const c = r.week!.cur!;
  return <div data-slip><Insight icon="trending-down" t={"Down " + units(c.n, "week") + " in a row"} sub={why(c) + ", " + since(c)} v={k(c.usd / c.n)} vsub="a week" tag="Against a year ago" /></div>;
}

const runT = (r: Run | null | undefined, per: Per = "week") => (r ? units(r.n, per) : "None"), runD = (r: Run | null | undefined) => (r ? when(r.from) + " to " + when(r.to) : null);
/** A store's page: its streak, what drives it, and a box for each week of the year */
export function StoreStreak({ code }: { code: string }) {
  useS(); const q = useStreaks("store", code), d = q.d, r = d && !d.none ? d.stores[0] : null, wait = d?.waiting?.[0], c = r?.week?.cur, mo = r?.month?.cur, mine = useSettling(null, null, !!wait).find((x) => x.code === code);
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={330} />;
  const head = { title: "Streak", sub: "Weeks in a row against a year ago", info: rules(d) };
  if (!r || !d.store) return <Card {...head} tags={wait ? <Tag>{SETTLING}</Tag> : undefined}><None icon="calendar" t={mine && mine.sales != null ? "No streak while it settles" : "No year ago yet"} s={wait ? (mine && mine.sales != null ? "Last 28 days: " + settleNote(mine) + " " : "Opened " + full(wait.opened) + ". ") + "The week of " + full(wait.first) + " is the first that counts." : "This store has no sales a year ago to hold these weeks against."} /></Card>;
  const say = milestone(r.ws || "", d.weeks);
  return <Card {...head} data-store-streak right={<See label="Streaks for every store" onClick={() => go("stores", "streaks")}>All stores</See>}>
    {c ? <Big v={long(c)} d={since(c).replace(/^s/, "S") + ", " + usd1(c.usd) + " against a year ago" + (say ? ". " + say : "")} /> : <Big v="No streak" d="Every week so far is too close to a year ago to call" />}
    {c ? <Tiles n={4} className="mt-3"><Tile l="What drives it" v={c.by === "avg" ? "Average check" : c.by === "both" ? "Both" : "Checks"} d={"checks " + plus(c.checks) + ", average " + plus(c.avg)} /><Tile l="Longest up" v={runT(r.week?.up)} d={runD(r.week?.up)} /><Tile l="Longest down" v={runT(r.week?.down)} d={runD(r.week?.down)} /><Tile l="By month" v={mo ? units(mo.n, "month") : "Not in yet"} d={mo ? (mo.s > 0 ? "up " : "down ") + since(mo, "month") : null} /></Tiles> : null}
    {r.near && c && c.s < 0 ? <p className="mt-3 text-[14px] leading-snug text-fu-body">{nearSay(r.near)}</p> : null}
    <div className="mt-4"><StoreStrip d={d} per="week" /></div>
  </Card>;
}
/** "12 stores" */
export const stores = (n: number) => num(n) + (n === 1 ? " store" : " stores");
