// Comp streaks on screen: the strip of week boxes, one row a store, the card on Home, the card on a store's page and the line in Worth a look.
// What a streak is and how it is counted is decided in the database (20270102100000_comp_streaks.sql); the words are in streaks.ts.
import * as React from "react";
import { BLUE, GRAY, Trend } from "@/components/charts";
import { Tips, type Say } from "@/components/hover";
import { Big, Card, Fold, Insight, See, Seg, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { k } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, S, STATE, fmtD, go, ids, money, num, useAsk, useS } from "@/dunkin/core";
import { None, Oops, Wait } from "@/dunkin/parts";
import { Facts } from "@/dunkin/parts2";
import { beside, wholeOf, type SameAns } from "@/dunkin/samestores";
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
/** One bar a week (or a month), oldest first: above the line it beat the same week last year, below it fell behind, and the height is by how much. Tap a bar for its week */
export function Strip({ boxes, per, label }: { boxes: Box[]; per: Per; label: string }) {
  const L = boxes.slice(per === "week" ? -52 : -12), n = (g: string) => L.filter((b) => b.g === g).length, V = L.filter((b) => b.v != null && b.g !== ".").map((b) => Math.abs(b.v!)).sort((x, y) => x - y), top = Math.max(2, Math.min(V[V.length - 1] || 2, (V[Math.floor(V.length * 0.9)] || 2) * 1.5)), H = 58, deep = (up: boolean) => Math.max(up ? 16 : 10, ...L.filter((b) => b.v != null && b.g !== "." && b.v >= 0 === up).map((b) => Math.max(3, Math.round((Math.min(top, Math.abs(b.v!)) / top) * H)))), HU = deep(true), HD = deep(false), gap = per === "month" ? 6 : innerWidth < 700 ? 1.5 : 3, cols = { gridTemplateColumns: "repeat(" + L.length + ", minmax(0, 1fr))", columnGap: gap };
  const part = (b: Box, up: boolean) => { const v = b.v || 0, h = b.g === "." || (v >= 0) !== up ? 0 : Math.max(3, Math.round((Math.min(top, Math.abs(v)) / top) * H)); return h ? <i className={cn("block w-full", up ? "rounded-t-[3px]" : "rounded-b-[3px]")} style={{ height: h, ...fill(b) }} /> : null; };
  // a name where a month begins, every other one on a phone so they never touch
  const names = L.map((b, i) => { const m = b.at.slice(0, 7); return per === "month" || i === 0 || L[i - 1].at.slice(0, 7) !== m ? m : ""; }), step = per === "week" && innerWidth < 1000 ? 2 : 1; let seen = -1;
  return <div><p className="mb-1 text-[13px] text-muted-foreground" aria-hidden="true">Ahead of last year</p>
    <Tips tabIndex={0} role="group" aria-label={label + ": " + units(n("u"), per) + " up, " + n("d") + " down, " + n("f") + " flat. Arrow keys read them one by one"} get={(i) => L.find((b) => b.at === i)?.say || null} className="grid" style={cols}>
      {L.map((b) => <span key={b.at} data-i={b.at} data-g={b.g} className="flex cursor-pointer flex-col"><span className="flex items-end border-b border-fu-line-strong" style={{ height: HU + 1 }}>{part(b, true)}</span><span className="flex items-start" style={{ height: HD }}>{part(b, false)}</span></span>)}
    </Tips>
    <p className="mt-1 text-[13px] text-muted-foreground" aria-hidden="true">Behind last year</p>
    <div className="mt-1 grid border-t border-border pt-1.5 text-[13px] text-muted-foreground" style={cols} aria-hidden="true">{names.map((m, i) => { if (m) seen++; return <span key={i} className={cn("overflow-visible whitespace-nowrap", per === "month" && "text-center")}>{m && seen % step === 0 && i < L.length - 2 || (per === "month" && m) ? fmtD(m + "-15", { month: per === "month" && innerWidth < 700 ? "narrow" : "short" }) : ""}</span>; })}</div>
    {n("h") || n("n") ? <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground">{n("n") ? <span className="inline-flex items-center gap-1.5"><i className="h-3.5 w-2 rounded-[3px] border-2" style={{ borderColor: BLUE }} aria-hidden="true" />{per === "week" ? "This week, still going" : "Still going"}</span> : null}{n("h") ? <span className="inline-flex items-center gap-1.5"><i className="h-3.5 w-2 rounded-[3px]" style={{ background: "repeating-linear-gradient(135deg, " + GRAY + " 0 2px, transparent 2px 4px)" }} aria-hidden="true" />Holiday moved, not counted</span> : null}</div> : null}</div>;
}
/** How many weeks of each quarter beat last year, under the bars */
function Quarters({ boxes }: { boxes: Box[] }) {
  const Q = new Map<string, Box[]>(); boxes.slice(-52).filter((b) => "udf".includes(b.g)).forEach((b) => { const q = b.at.slice(0, 4) + "-" + Math.floor((Number(b.at.slice(5, 7)) - 1) / 3); Q.set(q, [...(Q.get(q) || []), b]); });
  const R = [...Q].filter(([, L]) => L.length >= 3).slice(-4), name = (q: string) => ["Jan to Mar", "Apr to Jun", "Jul to Sep", "Oct to Dec"][Number(q.slice(5))]; if (R.length < 2) return null;
  return <div className="mt-4"><p className="mb-2 text-[14px] text-muted-foreground">Weeks ahead of last year</p><div className="grid grid-cols-4 gap-2">{R.map(([q, L]) => { const u = L.filter((b) => b.g === "u").length; return <div key={q} className="min-w-0"><p className="whitespace-nowrap text-[18px] font-medium tabular-nums leading-tight text-foreground">{u}<span className="text-[14px] font-normal text-muted-foreground"> of {L.length}</span></p><span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-fu-track" aria-hidden="true"><i className="block h-full rounded-full" style={{ width: (100 * u) / L.length + "%", background: BLUE }} /></span><p className="mt-1.5 text-[13px] leading-tight text-muted-foreground">{name(q)}</p></div>; })}</div></div>;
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
    <Tips get={runSay(L)} className="grid gap-x-10 sm:gap-y-4 md:grid-cols-2"><Ups l="Down the longest" n={dn.length}>{dn.length ? dn.map((r) => <RunRow key={r.code} r={r} max={m} />) : <None t="No store is down" />}</Ups><Ups l="Up the longest" n={up.length}>{up.length ? up.map((r) => <RunRow key={r.code} r={r} max={m} />) : <None t="No store is up" />}</Ups></Tips>
  </Card>;
}

/** The second half of a card of two lists: beside the first on a laptop, behind its name on a phone */
export const Ups = ({ l, n, children }: { l: string; n: number; children: React.ReactNode }) => (innerWidth < 640 ? <Fold l={l} n={n}>{children}</Fold> : <div className="min-w-0"><p className="text-[14px] text-muted-foreground">{l}</p>{children}</div>);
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
/** The same store by month, with the other same stores of its state as a second line: is it this store, or everybody? */
function Beside({ code, own }: { code: string; own: Line[] }) {
  const st = H.by[code]?.state || null, near = useAsk<SameAns>("dunkin_same_stores", { p_state: st }), few = !!near.d && (wholeOf(near.d).at(-1)?.same.stores || 0) < 10, all = useAsk<SameAns>("dunkin_same_stores", few ? { p_state: null } : null), d = few ? all.d : near.d, err = near.err || all.err, L = d ? beside(own, wholeOf(d)) : [];
  if (!d) return err ? <Oops t={err} again={few ? all.again : near.again} /> : <Wait h={230} />;
  if (L.length < 2) return <None icon="calendar" t="Not enough months yet" s="It needs two whole months with a year before them." />;
  const z = L[L.length - 1], gap = z.own - z.rest, who = few ? "other stores" : "other " + STATE[st!] + " stores", mo = (m: string, o: Intl.DateTimeFormatOptions) => fmtD(m + "-15", o), word = (v: number) => (Math.abs(v) < 0.05 ? "level" : (v > 0 ? "up " : "down ") + Math.abs(v).toFixed(1) + "%");
  return <div data-beside><Big v={Math.abs(gap) < 1 ? "Moving with the others" : Math.abs(gap).toFixed(1) + " points " + (gap < 0 ? "behind the others" : "ahead of the others")} d={mo(z.month, { month: "long" }) + ": this store " + word(z.own) + " on last year, the " + z.n + " " + who + " " + word(z.rest)} />
    <div className="mt-4"><Trend named height={innerWidth < 640 ? 230 : 260} zero fmt={(v) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(0) + "%"} exact={plus} labels={L.map((x, i) => mo(x.month, { month: "short" }) + (!i || x.month.endsWith("-01") ? " " + x.month.slice(2, 4) : ""))} titles={L.map((x) => mo(x.month, { month: "long", year: "numeric" }))} series={[{ n: "This store", v: L.map((x) => x.own) }, { n: few ? "Other stores" : "Other " + st + " stores", v: L.map((x) => x.rest), color: "var(--fu-normal)", dash: true, thin: true }]} /></div>
    <p className="mt-3 text-[14px] leading-snug text-muted-foreground">Falling together points to the season or the market. Falling alone points to this store.</p></div>;
}
export function StoreStreak({ code }: { code: string }) {
  const [per, setPer] = React.useState("Weeks"); useS(); const q = useStreaks("store", code), d = q.d, r = d && !d.none ? d.stores[0] : null, wait = d?.waiting?.[0], c = r?.week?.cur, mo = r?.month?.cur, mine = useSettling(null, null, !!wait).find((x) => x.code === code);
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={330} />;
  const head = { title: "Sales against last year", sub: per === "Weeks" ? "One bar a week" : "Change on the same month a year before", info: per === "Weeks" ? rules(d) : ([["Other stores", "The same stores of its state, added together, with this store taken out. Under ten of them, every state counts."], ["Same stores", "Open 78 weeks or more, on days both years sold $100 or more. Whole months only."]] as Why[]), about: "sales against last year, week by week" };
  if (!r || !d.store) return <Card {...head} tags={wait ? <Tag>{SETTLING}</Tag> : undefined}><None icon="calendar" t={mine && mine.sales != null ? "No streak while it settles" : "No year ago yet"} s={wait ? (mine && mine.sales != null ? "Last 28 days: " + settleNote(mine) + " " : "Opened " + full(wait.opened) + ". ") + "The week of " + full(wait.first) + " is the first that counts." : "This store has no sales a year ago to hold these weeks against."} /></Card>;
  const say = milestone(r.ws || "", d.weeks), B = storeBoxes(d, "week"), one = c?.n === 1, up = !!c && c.s > 0, moved = !c ? "" : c.by === "avg" ? (up ? "Bigger checks, not more of them" : "Smaller checks, not fewer of them") : c.by === "checks" ? (up ? "More checks, not bigger ones" : "Fewer checks, not smaller ones") : up ? "More checks, and bigger ones" : "Fewer checks, and smaller ones";
  return <Card {...head} data-store-streak right={<See label="Streaks for every store" onClick={() => go("stores", "streaks")}>All stores</See>}>
    {(d.store.months?.length || 0) > 1 ? <div className="mb-4"><Seg o={["Weeks", "Months"]} v={per} on={setPer} /></div> : null}
    {per === "Months" ? <Beside code={code} own={d.store.months} /> : <>{c ? <Big v={one ? (up ? "Up last week" : "Down last week") : (up ? "Up " : "Down ") + units(c.n, "week") + " in a row"} d={(one ? usd1(c.usd) + " against the same week last year (week of " + when(c.from) + ")" : usd1(c.usd) + " against last year, " + since(c)) + (say ? ". " + say : "")} /> : <Big v="No streak" d="Every week so far is too close to a year ago to call" />}
    {c ? <p className="mt-3 text-[15px] leading-snug text-fu-body"><b className="font-medium text-foreground">{moved}.</b> Checks {plus(c.checks)}, average check {plus(c.avg)}.</p> : null}
    {r.near && c && c.s < 0 ? <p className="mt-2 text-[14px] leading-snug text-fu-body">{nearSay(r.near)}</p> : null}
    <div className="mt-5"><Strip boxes={B} per="week" label="Against a year ago" /></div>
    <Quarters boxes={B} />
    {c ? <div className="mt-3"><Fold l="Longest runs"><Facts items={[["Longest run ahead", <>{runT(r.week?.up)}<span className="block text-[14px] font-normal text-muted-foreground">{runD(r.week?.up)}</span></>], ["Longest run behind", <>{runT(r.week?.down)}<span className="block text-[14px] font-normal text-muted-foreground">{runD(r.week?.down)}</span></>], ["By month", mo ? <>{units(mo.n, "month")}<span className="block text-[14px] font-normal text-muted-foreground">{(mo.s > 0 ? "up " : "down ") + since(mo, "month")}</span></> : "Not in yet"]]} /></Fold></div> : null}</>}
  </Card>;
}
/** "12 stores" */
export const stores = (n: number) => num(n) + (n === 1 ? " store" : " stores");
