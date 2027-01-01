// Home: what changed and what is worth a look, for the owner. The day and the week against a week and a year earlier,
// the things that stand out sized in dollars, the stores that moved, food cost next to the 28% line, and what is not in yet.
// Nothing is judged except against the owner's one target, and that one is colored only once he says what it counts.
import { TopInsights } from "@/dunkin/money/parts";
import { HomeQuestions } from "@/dunkin/money/questions";
import { ClockTag } from "@/dunkin/clock";
import * as React from "react";
import { BLUE, Mark, Trend } from "@/components/charts";
import { Tips, change } from "@/components/hover";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icons";
import { Big, Card, CardHead, Chips, Fold, Insight, Legend, Page, See, Seg, SubTabs, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
<<<<<<< HEAD
import { H, S, cents, go, hasOt, hrs, ids, md, mdY, money, num, otOnly, otWhy, scopeLabel, usePeriod, useS, wd, type View } from "@/dunkin/core";
import { Meter, Move, None, Oops, Ranked, SortTable, Wait, type TC } from "@/dunkin/parts";
=======
import { H, S, cents, go, hasOt, hrs, ids, md, mdY, money, num, otOnly, otWhy, scopeLabel, useS, wd } from "@/dunkin/core";
import { Meter, Move, None, Oops, Ranked, SameTag, SortTable, Wait, type TC } from "@/dunkin/parts";
>>>>>>> origin/main
import { HomeReviews } from "@/dunkin/reviews/parts";
import { Fixed, Part, PeriodGaps, PeriodHead, PeriodLine, usePicked } from "@/dunkin/PeriodCards";
import { asStores, enough, foodWhole, type PData } from "@/dunkin/periodData";
import { periodLooks } from "@/dunkin/periodLooks";
import { DayLine, DayReasons } from "@/dunkin/weatherparts";
import { HomeStreaks, SlipLine } from "@/dunkin/streakparts";
import { BOOK, FOOD_ALL, FLOOR, KINDS, LINE, MISSING, chgOf, checkChg, checkOf, foodAt, foodRows, foodSum, headFor, holIn, laborPct, laborPct7, looks, middle, monthName, nameOf, otPremium, pc1, placeOf, signed, span, txChg, upDown, useWorth, whySales, yearChg, type Food, type FoodRow, type Head, type Look, type Side, type WStore, type Worth } from "@/dunkin/worth";

const TABS = [{ k: "", l: "Overview" }, { k: "worth", l: "Worth a look" }, { k: "ranks", l: "Ranks" }, { k: "food", l: "Food cost" }];
const open = (code: string) => go("store", code);

// ---- one thing worth a look: what, where, the dollars a week it is ranked by, and on a tap how it was worked out
const WHAT: Record<string, { i: IconName; t: string }> = { labor: { i: "clock", t: "Labor higher than usual" }, overtime: { i: "clock", t: "More overtime than usual" }, voids: { i: "minus", t: "Voids higher than usual" }, comps: { i: "star", t: "Comps higher than usual" }, over_short: { i: "wallet", t: "Short on most deposit days" }, donuts: { i: "chef-hat", t: "Fewer donuts rung up than most" }, prices: { i: "trending-up", t: "Vendor prices stepped up" }, lists: { i: "invoice", t: "Two price lists on the bills" }, food: { i: "truck", t: "Food bought over 28% of sales" } };
export function LookRow({ r, showStore = true }: { r: Look; showStore?: boolean }) {
<<<<<<< HEAD
  const k = WHAT[r.kind], place = r.code ? placeOf(r.code) : "", what = r.what || (k ? k.t : r.title);
  return <li data-look className="border-t border-border first:border-t-0"><Insight icon={k ? k.i : "info"} t={showStore ? r.where : what} sub={showStore ? what : undefined} v={money(r.usdWeek)} vsub="a week" tag={r.tag}>
=======
  const k = WHAT[r.kind], place = r.code ? placeOf(r.code) : "", what = k ? k.t : r.title, clk = (r.kind === "labor" || r.kind === "overtime") && !!r.code && H.adjusted.has(r.code);
  return <li data-look className="border-t border-border first:border-t-0"><Insight icon={k ? k.i : "info"} t={showStore ? r.where : what} sub={showStore ? what : undefined} v={money(r.usdWeek)} vsub="a week" tag={clk ? <>{r.tag ? <Tag>{r.tag}</Tag> : null}<Tag>Manager clock left out</Tag></> : r.tag}>
>>>>>>> origin/main
    <div className="rounded-xl bg-fu-track px-3.5 py-3"><p className="text-[15px] font-medium leading-snug text-foreground">{r.title}</p><p className="mt-0.5 text-[14px] leading-snug text-fu-body"><b className="font-medium text-foreground">{r.val}.</b> {r.line}{place && showStore ? ". " + place : ""}</p>
      {r.kind === "labor" || r.kind === "overtime" ? <div className="mt-2 empty:hidden [&>button]:bg-card"><ClockTag code={r.code || null} /></div> : null}<p className="mt-3 text-[14px] font-medium text-foreground">How this is worked out</p><ul className="mt-1 flex flex-col gap-1.5 text-[14px] leading-snug text-fu-body">{r.math.map((m) => <li key={m}>{m}</li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2">{r.to ? <Button size="sm" variant="outline" onClick={() => go(r.to!.page, r.to!.sub)}>{r.to.l}</Button> : null}{r.code && showStore && (!r.to || r.to.page !== "store") ? <Button size="sm" variant="ghost" onClick={() => open(r.code!)}>Open store</Button> : null}</div></div></Insight></li>;
}

// ---- the day and the week against a week and a year earlier
/** One comparison: what it is held against, a bar that grows left or right from the middle, and the change. Blue is up, gray is down: shown, not judged */
function Against({ l, s, max, none }: { l: string; s: Side; max: number; none?: string }) {
  const g = chgOf(s);
  if (!s || g == null) return <div className="py-2.5"><p className="text-[15px] text-foreground">{l}</p><p className="text-[14px] text-muted-foreground">{none || "Not in yet"}</p></div>;
  return <div className="py-2.5"><div className="flex items-baseline justify-between gap-3"><p className="min-w-0 text-[15px] text-foreground">{l}</p><Move v={g} className="h-auto text-[15px] text-foreground" /></div>
    <Tips as="span" className="block" get={() => ({ t: l, tv: signed(g), rows: [{ k: s.from === s.to ? md(s.from) : md(s.from) + " to " + md(s.to), v: money(s.cur), c: BLUE }, { k: s.wasFrom === s.wasTo ? mdY(s.wasFrom) : md(s.wasFrom) + " to " + mdY(s.wasTo), v: money(s.prev), c: "var(--fu-axis)" }] })}><span data-i="0" data-bar-row className="relative my-1.5 block h-2.5 rounded-full bg-fu-track-soft"><i className="absolute inset-y-[-3px] left-1/2 w-px bg-fu-line-strong" /><i data-b className="absolute inset-y-0 rounded-[4px]" style={{ width: Math.max(1, Math.min(50, (Math.abs(g) / max) * 50)) + "%", [g < 0 ? "right" : "left"]: "50%", background: g < 0 ? "var(--fu-axis)" : BLUE }} /></span></Tips>
    <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] text-muted-foreground"><span>{s.from === s.to ? wd(s.wasFrom) + ", " + md(s.wasFrom) : md(s.wasFrom) + " to " + md(s.wasTo)}, {money(s.prev)}</span>{s.note ? <Tag>Holiday</Tag> : null}</p></div>;
}
/** The same comparison in words, for behind the "i": dates, stores on both sides, checks, and the holiday with its second reading */
const inWords = (l: string, s: Side, second?: Side): Why => !!s && [l, span(s.wasFrom, s.wasTo) + ": " + money(s.cur) + " against " + money(s.prev) + " at the " + num(s.stores) + (s.stores === 1 ? " store" : " stores") + " on both sides." + (s.tx != null ? " Checks " + signed(s.tx) + "." : "") + (s.note ? " " + s.note : "") + (s.note && second ? " On the same " + (second.from === second.to ? "date" : "dates") + ", " + span(second.wasFrom, second.wasTo) + ": " + signed(chgOf(second)!) + " (" + num(second.stores) + " stores)." : "")];
function Changed({ h, w, ok }: { h: Head; w: Worth; /** the short list is in, so the weather may be asked for */ ok: boolean }) {
  const day = wd(h.day, "long"), hol = holIn(w), only = otOnly(), M = Math.max(10, ...[h.dayWeek, h.dayYear, h.weekBefore, h.weekYear].map((s) => Math.abs(chgOf(s) || 0)));
  return <Card title="What changed" sub="Against a week and a year ago" tags={<>{hol.length ? <Tag icon="calendar">Holiday week</Tag> : null}<SameTag /></>} info={[
      inWords("Against the " + day + " before", h.dayWeek), inWords("Against the same " + day + " a year ago", h.dayYear, h.dayDate), inWords("Against the 7 days before", h.weekBefore), inWords("Against the same weekdays a year ago", h.weekYear, h.weekDate),
      ["A year ago", "The same weekdays, 364 days back: a Wednesday against a Wednesday. Traffic here follows the day of the week, so the same date a year ago would mislead."],
      ["Same stores", "Every comparison counts only stores with $100 or more of sales on both days."],
      !!hol.length && ["Holiday", hol.join(" and ") + (hol.length === 1 ? " is" : " are") + " in these 7 days, so anything held against a usual week reads high or low this week."],
      otWhy(),
      ["Usual labor", "The share in the four weeks before these 7 days."], ["No red or green", "Shown, not judged: no sales target is set. Blue is up, gray is down."]]}>
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
      <div className="min-w-0"><Big l={day + ", " + md(h.day)} v={h.net == null ? "Not in yet" : money(h.net)} d={h.net != null ? num(h.stores) + " stores" + (h.tx ? ", " + num(h.tx) + " checks" : "") : null} />
        <div className="mt-1.5"><Against max={M} l={"The " + day + " before"} s={h.dayWeek} none={"The " + day + " before isn't on file"} /><Against max={M} l={"The same " + day + " a year ago"} s={h.dayYear} none={h.dayYearAll ? "Pick All stores to see it" : "That day a year ago isn't on file"} /></div></div>
      <div className="min-w-0 max-lg:border-t max-lg:border-border max-lg:pt-4"><Big l={"Last 7 days, " + md(h.week.from) + " to " + md(h.week.to)} v={h.week.net == null ? "Not in yet" : money(h.week.net)} d={h.week.net != null ? num(h.week.stores) + " stores, " + h.week.days + " days on file" : null} />
        <div className="mt-1.5"><Against max={M} l="The 7 days before" s={h.weekBefore} none="The 7 days before aren't on file" /><Against max={M} l="The same weekdays a year ago" s={h.weekYear} none="Those days a year ago aren't on file" /></div></div>
    </div>
    <Tiles n={4} className="mt-3">
      <Tile l={"Labor, " + wd(h.day)} v={h.laborDay == null ? "Not in yet" : pc1(h.laborDay)} d="of sales" />
      <Tile l="Labor, 7 days" v={h.labor7 == null ? "Not in yet" : pc1(h.labor7)} d={h.laborUsual == null ? null : "usual " + pc1(h.laborUsual)} />
      <Tile l="Overtime, 7 days" v={h.ot7 == null ? "Not in yet" : only === "None on file" ? only : hrs(h.ot7) + " h"} d={h.ot7 == null || only === "None on file" ? null : num(h.otStores) + (h.otStores === 1 ? " store" : " stores") + (only ? ", " + only : "")} />
      <Tile l="Average check" v={h.tx && h.net ? cents(h.net / h.tx) : "Not in yet"} d={wd(h.day)} /></Tiles>
    <DayReasons day={h.day} ok={ok} />
  </Card>;
}

// ---- the list
const RULES: Why[] = ["Each row is a store against its own history, or against the middle store, or what the vendors' bills show. No target is used, because only one is set: food cost at 28% of sales.", ["The dollars", "Most dollars a week first, and every row shows its dollars as a week. A row's own stretch of days is in its words: 7 days for labor, overtime and voids, 28 days for over or short, a month for food cost and vendor prices."], ["Not added up", "Some rows are estimates and some are upper limits, so there is no total."], "An estimate says so, with its math. An upper limit is never called waste.", ["Usual", "A store's own last four weeks: higher than usual means above every one of them."], "Rows under $" + FLOOR + " a week are counted in one line at the bottom. That cut only keeps the list short; it is not a target.", "Tap a row to see how it was worked out."];
function WorthCard({ L, ready, err, again, rest, top, v, tags }: { /** a month or a range: its own rules */ v?: View; tags?: React.ReactNode; L: Look[]; ready: boolean; err: string; again: () => void; /** what is only worked out once the whole list is opened */ rest: string; /** shown above the list: the group's top insights (branch insights) */ top?: React.ReactNode }) {
  const big = L.filter((r) => r.usdWeek >= FLOOR), shown = big.slice(0, 6);
  if (!ready) return err ? <Oops t={err} again={again} /> : <Wait h={innerWidth < 768 ? 460 : 340} />;
  const RU = v ? periodRules(v) : RULES;
  return <Card title="Worth a look" sub="Most dollars a week first" tags={tags} info={rest ? [...RU, ["Not in this short list", rest + " They are worked out from the bills when you open the list, so this page opens fast."]] : RU} right={<See label="Open the whole Worth a look list" onClick={() => go("home", "worth")}>{rest ? "Open the list" : "See all " + L.length}</See>}>
    {top}
    {shown.length ? <ol className="grid gap-x-10 lg:grid-cols-2 lg:[&>li:nth-child(2)]:border-t-0">{shown.map((r) => <LookRow key={r.id} r={r} />)}</ol> : <None icon="check" t={L.length ? "Nothing over $" + FLOOR + " a week" : "Nothing stands out against each store's own history"} s={L.length ? L.length + " smaller ones are on the Worth a look tab" : undefined} />}
  </Card>;
}
const periodRules = (v: View): Why[] => ["Each row is a store against itself: above the stretch before (" + v.prev.label + ") and above a year ago (" + v.year.label + "), both. Its dollars are what it is over the higher of the two.", "No target is used, because only one is set: food bought at 28% of sales.", ["The dollars", "Shown as a week, so a month and a range can be held side by side. Most dollars first."], ["Not added up", "Some rows are estimates, so there is no total. An estimate says so, with its math."], "Rows under $" + FLOOR + " a week are counted in one line at the bottom. That cut only keeps the list short; it is not a target.", "Tap a row to see how it was worked out."];
function WorthTab({ L, ready, w, missing, busy, v, tags }: { /** a month or a range */ v?: View; tags?: React.ReactNode; L: Look[]; ready: boolean; w: Worth | null; missing: Worth["missing"]; /** what is still being read, in words */ busy: string }) {
  const [kind, setKind] = React.useState("All"), [small, setSmall] = React.useState(false), [n, setN] = React.useState(20), kinds = Object.keys(KINDS).filter((x) => L.some((r) => r.kind === x)), of = (x: string) => (x === "All" ? L : L.filter((r) => KINDS[r.kind] === x)), cur = of(kind), big = cur.filter((r) => r.usdWeek >= FLOOR), rest = cur.filter((r) => r.usdWeek < FLOOR);
  if (!ready) return <Wait h={620} />;
  return <><Card title={big.length ? big.length + (big.length === 1 ? " thing" : " things") + " worth a look" : "Worth a look"} sub={"Most dollars a week first, " + (v ? v.label : wd(w!.day!) + " " + md(w!.day!))} tags={tags} info={v ? periodRules(v) : RULES}>
      <div className="mb-2"><Chips label="Kind" o={["All"].concat(kinds.map((x) => KINDS[x]))} v={kind} on={(x) => { setKind(x); setSmall(false); setN(20); }} n={(x) => of(x).filter((r) => r.usdWeek >= FLOOR).length} /></div>
      {busy ? <p role="status" className="mb-1 flex items-center gap-2.5 rounded-lg bg-fu-track px-3 py-2 text-[14px] leading-snug text-fu-body"><i className="size-2 shrink-0 animate-pulse rounded-full" style={{ background: BLUE }} />{busy}</p> : null}
      {kind === "All" ? <SlipLine /> : null}
      {big.length ? <ol>{big.slice(0, n).map((r) => <LookRow key={r.id} r={r} />)}</ol> : <None icon="check" t="Nothing over $100 a week here" />}
      {big.length > n ? <button type="button" onClick={() => setN(big.length)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">Show all {big.length}</button> : null}
      {rest.length ? <div className="border-t border-border pt-1"><button type="button" aria-expanded={small} onClick={() => setSmall(!small)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] text-muted-foreground hover:text-foreground"><span>{rest.length} smaller {rest.length === 1 ? "one" : "ones"}, under ${FLOOR} a week each</span><Icon name="chevron-down" size={18} className={cn("shrink-0 transition-transform", small && "rotate-180")} /></button>{small ? <ol>{rest.map((r) => <LookRow key={r.id} r={r} />)}</ol> : null}</div> : null}
    </Card>
    {w ? <Missing w={w} missing={missing} /> : null}</>;
}
function Missing({ w, missing }: { w: Worth; missing: Worth["missing"] }) {
  const by = Object.keys(MISSING).map((x) => ({ k: x, L: missing.filter((m) => m.kind === x) })).filter((g) => g.L.length);
  if (!by.length) return null;
  return <Card title="Not in yet" sub="Missing, so it isn't read as a zero" info={["Stores missing from something, said so that it is not read as a zero.", by.some((g) => g.k === "no_deposit") && [MISSING.no_deposit, "Over or short can't be read for these stores: with no deposit keyed, every day reads as short by the whole day's cash."]]}>
    <div>{by.map((g) => <Fold key={g.k} l={MISSING[g.k]} n={g.L.length}><p className="flex flex-wrap gap-1.5">{g.L.map((m) => <button key={m.code} type="button" onClick={() => open(m.code)} className="h-9 rounded-full border border-input bg-card px-3 text-left text-[14px] text-fu-body hover:bg-accent hover:text-foreground">{nameOf(m.code, w)}</button>)}</p></Fold>)}</div></Card>;
}

// ---- the stores that moved most
function Movers({ w, L, at }: { w: Worth | null; L: WStore[]; /** a week, a month or a range: its own stretch, and the days a store needs on both sides */ at?: { v: View; min: number } }) {
  const [per, setPer] = React.useState("7 days"), seven = !at && per === "7 days", c = w ? w.head.cmp[seven ? "week_year" : "month_year"] : null, min = at ? at.min : seven ? 4 : 14, now = at ? at.v.label : seven ? "These 7 days" : "These 28 days";
  const R = L.map((s) => ({ s, p: seven ? s.year7 : s.year })).filter((x) => x.p && x.p.days >= min && x.p.prev > 0).map((x) => ({ s: x.s, p: x.p!, d: x.p!.cur - x.p!.prev, g: (x.p!.cur / x.p!.prev - 1) * 100 })), down = R.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 4), up = R.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 4), M = Math.max(1, ...down.concat(up).map((x) => Math.abs(x.d)));
  const row = (x: (typeof R)[number]) => <button key={x.s.code} type="button" data-i={x.s.code} data-bar-row onClick={() => open(x.s.code)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="flex items-start justify-between gap-3 text-[15px]"><span className="min-w-0"><b className="block font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{nameOf(x.s.code, w)}</b><span className="block text-[13px] leading-snug text-muted-foreground">{moved(x.p) || money(x.p.cur) + " from " + money(x.p.prev)}</span></span><span className="shrink-0 text-right"><b className="block font-medium tabular-nums text-foreground">{(x.d > 0 ? "+" : "−") + money(Math.abs(x.d)).replace("−", "")}</b><span className="block text-[14px] tabular-nums text-muted-foreground">{signed(x.g)}</span></span></span><span className="mt-2 block h-2 rounded-full bg-fu-track-soft"><i data-b className="block h-full rounded-full" style={{ width: (Math.abs(x.d) / M) * 100 + "%", background: x.d < 0 ? "var(--fu-axis)" : BLUE }} /></span></button>;
  return <Card title="Stores that moved most" sub={"Dollars, on a year ago" + (at ? ", " + at.v.label : "")} tags={at ? <Part v={at.v} /> : undefined} info={["Net sales against the same " + (at && at.v.k === "month" ? "dates" : "weekdays") + " a year ago" + (at ? ", " + at.v.year.label : c ? ", " + span(c.was_from, c.was_to) : "") + ". Only days both years have sales.", "Blue is up, gray is down. Shown, not judged.", "Tap a store for its whole story, with what moved it: checks, or the average check."]} right={at ? null : <Seg o={["7 days", "28 days"]} v={per} on={setPer} />}>
    {R.length ? <Tips get={(k) => { const x = R.find((q) => q.s.code === k); return x ? { t: nameOf(k, w), tv: signed(x.g), rows: [{ k: now, v: money(x.p.cur), c: x.d < 0 ? "var(--fu-axis)" : BLUE }, { k: "A year ago", v: money(x.p.prev) }, { k: "Difference", v: (x.d > 0 ? "+" : "\u2212") + money(Math.abs(x.d)) }], open: "Open" } : null; }} className="grid gap-x-10 gap-y-4 md:grid-cols-2"><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Down the most</p>{down.length ? down.map(row) : <None t="No store is down" />}</div><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Up the most</p>{up.length ? up.map(row) : <None t="No store is up" />}</div></Tips> : <None t="Those days a year ago aren't on file yet" />}
</Card>;
}

// ---- food cost next to the owner's line
const CAUTION: Why[] = [["What was bought", "Every vendor's bills dated in the month, over that month's net sales. Most stores had five distributor deliveries in December, and a month with one more delivery reads high."], BOOK, ["The 28% line", "The owner's line is 28% of sales. He has not yet said whether that means food alone or food and paper, so both are shown next to the line and neither is colored."], "A store counts in a month only when its sales for the month are whole and it has bills."];
export function FoodBar({ food, both, max = 45, t = "Food cost", opens }: { food: number | null; both: number | null; max?: number; /** the store or the month, for its card */ t?: string; /** it sits in a row that opens something */ opens?: boolean }) {
  const a = Math.max(0, Math.min(max, food || 0)), b = Math.max(a, Math.min(max, both || 0));
  return <Tips as="span" className="block w-full" get={() => ({ t, rows: [{ k: "Food", v: food == null ? "Not in" : pc1(food), c: BLUE }, { k: "Food and paper", v: both == null ? "Not in" : pc1(both), c: "color-mix(in srgb, " + BLUE + " 38%, transparent)" }, { k: "The line", v: LINE + "%", c: "var(--fu-ink)", as: "line" }], s: [food == null ? null : "Food alone: " + change(food, LINE, "The line", true)], open: opens ? "Open" : undefined })}><span data-i="0" data-bar-row className="relative block h-3 w-full rounded-full bg-fu-track-soft" role="img" aria-label={"Food " + (food == null ? "not in" : pc1(food)) + ", with paper " + (both == null ? "not in" : pc1(both)) + ", line 28%"}><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: (b / max) * 100 + "%", background: "color-mix(in srgb, " + BLUE + " 38%, transparent)" }} /><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: (a / max) * 100 + "%", background: BLUE }} /><Mark at={(LINE / max) * 100} /></span></Tips>;
}
const FoodKey = () => <Legend items={[[BLUE, "Food"], ["color-mix(in srgb, " + BLUE + " 38%, transparent)", "Paper on top"], ["var(--fu-ink)", "28% line", "line"]]} />;
const Bought = () => <Tag>What was bought</Tag>;
/** Shown wherever food cost for every store would be, while that read is switched off (FOOD_ALL in worth.ts). No request is made */
const Preparing = ({ title = "Food cost" }: { title?: string }) => <Card title={title} info={["Eighteen months of bills are being added up so this reads quickly. Until it is ready, one store's food cost is on that store's page."]}><div data-food-preparing className="flex flex-1 flex-col"><None icon="clock" t="Food cost is being prepared" s="One store's food cost is on that store's page." /></div></Card>;
function FoodCard({ fd, err, day, on, all }: { fd: Food | null; err: string; day: string; on: Set<string>; all: boolean }) {
  const f = foodAt(fd, day);
  if (!FOOD_ALL) return <Preparing title="Food cost" />;
  if (!fd || !fd.months) return err ? <Card title="Food cost"><None icon="alert" t="Food cost didn't load" s="It will be asked again in a minute." /></Card> : <Wait h={250} />;
  if (!f) return <Card title="Food cost"><None icon="clock" t="Not in yet" s="No month has both whole sales and bills on file." /></Card>;
  const m = f.m, rows = foodRows(fd, f.i, on), top = rows.filter((r) => r.food != null).sort((a, b) => b.food! - a.food!).slice(0, 4), byStore = !all && rows.length > 0, g = byStore ? foodSum(rows) : { stores: m.stores, food: m.food_pct, both: m.food_paper_pct };
  const V = ([["The distributor", m.distributor], ["The donut kitchen", m.donut_kitchen], ["Other vendors", m.other_vendors]] as [string, number | null][]).filter((x) => x[1] != null && x[1] > 0), VM = Math.max(1, ...V.map((x) => x[1]!));
  return <Card title={"Food cost, " + monthName(m.month, false)} sub={num(g.stores) + (byStore ? " stores in view" : " stores") + (all || byStore ? "" : ", all together")} tags={<><Fixed>By month</Fixed><Bought /></>} info={[...CAUTION, fd.used_note && fd.used_note !== BOOK ? fd.used_note : ""]} right={<See label="Food cost by store" onClick={() => go("home", "food")}>By store</See>}>
    <div className="grid grid-cols-3 gap-2"><Tile l="Food" v={g.food == null ? "Not in" : pc1(g.food)} /><Tile l="With paper" v={g.both == null ? "Not in" : pc1(g.both)} /><Tile l="The line" v={LINE + "%"} /></div>
    <div className="mt-4"><FoodBar food={g.food} both={g.both} /><div className="mt-2"><FoodKey /></div></div>
    {top.length ? <div className="mt-4 border-t border-border pt-3"><p className="text-[14px] text-muted-foreground">Highest on food alone</p>{top.map((r) => <button key={r.code} type="button" onClick={() => open(r.code)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-2 text-left hover:bg-accent"><span className="flex items-baseline justify-between gap-3 text-[15px]"><b className="min-w-0 truncate font-medium text-foreground">{r.name}</b><span className="shrink-0 tabular-nums text-foreground">{pc1(r.food!)}<span className="text-muted-foreground">{r.both != null ? ", " + pc1(r.both) + " with paper" : ""}</span></span></span><span className="mt-1.5 block"><FoodBar t={r.name} opens food={r.food} both={r.both} /></span></button>)}</div>
      : V.length ? <div className="mt-4 border-t border-border pt-3"><p className="pb-1 text-[14px] text-muted-foreground">Who the bills came from, all stores</p><Ranked word="vendors" max={VM} rows={V.map(([l, v]) => ({ k: l, name: l, t: money(v), v }))} /></div> : null}</Card>;
}
function FoodTab({ fd, err, again, day, on, all }: { fd: Food | null; err: string; again: () => void; day: string; on: Set<string>; all: boolean }) {
  const months = (fd?.months || []).filter((m) => m.stores > 0 && m.food_paper_pct != null), f0 = foodAt(fd, day), [pick, setPick] = React.useState(""), m = months.find((x) => x.month === pick) || f0?.m || null, i = m ? (fd?.store_months || []).indexOf(m.month) : -1;
  if (!FOOD_ALL) return <Preparing />;
  if (!fd || !fd.months) return err ? <Oops t="Food cost didn't load" again={again} /> : <><Wait h={200} /><Wait h={420} /></>;
  if (!m) return <Card title="Food cost"><None icon="clock" t="Not in yet" s="No month has both whole sales and bills on file." /></Card>;
  const rows = foodRows(fd, i, on), over = rows.filter((r) => r.food != null && r.food > LINE).length, overBoth = rows.filter((r) => r.both != null && r.both > LINE).length;
  const cols: TC<FoodRow>[] = [{ k: "food", l: "Food", get: (r) => r.food, fmt: (v) => pc1(v), phone: true }, { k: "both", l: "Food and paper", s: "With paper", get: (r) => r.both, fmt: (v) => pc1(v), phone: true }, { k: "bar", l: "Against 28%", get: (r) => r.both, fmt: (_, r) => <span className="inline-block w-[150px] align-middle"><FoodBar t={r.name} opens food={r.food} both={r.both} /></span> }, { k: "all", l: "All bills", get: (r) => r.all, fmt: (v) => pc1(v) }, { k: "net", l: "Sales", get: (r) => r.net, fmt: (v) => money(v) }];
  const line = months.length > 1 && all, g = foodSum(rows), have = !!fd.stores, notLoaded = (fd.months || []).filter((x) => !(x.stores > 0) || x.food_paper_pct == null);
  return <>
    {all || !have ? null : <Card title={"Food cost, " + monthName(m.month) + ", " + scopeLabel()} sub={num(g.stores) + " stores in view"} tags={<Bought />} info={["Stores in view with a whole month of sales and bills, weighted by their sales.", ...CAUTION]}><Tiles n={4}><Tile l="Food" v={g.food == null ? "Not in yet" : pc1(g.food)} d="of sales" /><Tile l="Food and paper" v={g.both == null ? "Not in yet" : pc1(g.both)} d="of sales" /><Tile l="All bills" v={g.all == null ? "Not in yet" : pc1(g.all)} d="with tax, fees" /><Tile l="The owner's line" v={LINE + "%"} d="of sales" /></Tiles><div className="mt-4"><FoodBar food={g.food} both={g.both} /><div className="mt-2"><FoodKey /></div></div></Card>}
    <Card title={"Food cost, " + monthName(m.month) + (all ? "" : ", all stores")} sub={num(m.stores) + " stores together"} tags={<Bought />} info={["Stores with a whole month of sales and bills, all together: every vendor's bills dated in the month, over net sales. All bills has tax, fees and supplies in it.", ...CAUTION, fd.used_note && fd.used_note !== BOOK ? fd.used_note : "", !!notLoaded.length && ["Months not in yet", "Sales not loaded yet for " + (notLoaded.length === 1 ? monthName(notLoaded[0].month) : notLoaded.length + " months between " + monthName(notLoaded[0].month) + " and " + monthName(notLoaded[notLoaded.length - 1].month)) + ", so " + (notLoaded.length === 1 ? "it has" : "they have") + " no food cost yet and " + (notLoaded.length === 1 ? "is" : "are") + " not in the month picker or the chart. Past months are still loading."]]} right={months.length > 1 ? <Select value={m.month} onValueChange={setPick}><SelectTrigger aria-label="Month" className="min-w-[150px]"><SelectValue /></SelectTrigger><SelectContent align="end">{months.slice().reverse().map((x) => <SelectItem key={x.month} value={x.month}>{monthName(x.month)}</SelectItem>)}</SelectContent></Select> : null}>
      <Tiles n={4}><Tile l="Food" v={m.food_pct == null ? "Not in yet" : pc1(m.food_pct)} d={m.food != null ? money(m.food) : null} trend={all ? months.map((x) => x.food_pct) : undefined} /><Tile l="Food and paper" v={m.food_paper_pct == null ? "Not in yet" : pc1(m.food_paper_pct)} d={m.paper_pct != null ? "paper " + pc1(m.paper_pct) : null} trend={all ? months.map((x) => x.food_paper_pct) : undefined} /><Tile l="All bills" v={m.purchases_pct == null ? "Not in yet" : pc1(m.purchases_pct)} d="with tax, fees" trend={all ? months.map((x) => x.purchases_pct) : undefined} /><Tile l="The owner's line" v={LINE + "%"} d="of sales" /></Tiles>
      <div className="mt-4"><FoodBar food={m.food_pct} both={m.food_paper_pct} /><div className="mt-2"><FoodKey /></div></div>
      <div className="mt-4 border-t border-border pt-3"><p className="pb-1 text-[14px] text-muted-foreground">Who the bills came from</p><Ranked word="vendors" rows={([["The distributor", m.distributor], ["The donut kitchen", m.donut_kitchen], ["Other vendors", m.other_vendors]] as [string, number | null][]).filter((x) => x[1] != null).map(([l, v]) => ({ k: l, name: l, t: money(v), v }))} /></div></Card>
    {have && rows.length ? <Card title="Stores over the line" sub={monthName(m.month) + ", bought more than 28% of sales"} tags={<Tag>Not judged yet</Tag>} info={["In " + monthName(m.month) + ", " + over + " of " + rows.length + " stores in view bought more than 28% of sales in food alone, and " + overBoth + " with paper counted.", ["Why no color", "The owner has not yet said whether 28% means food alone or food and paper. Until he does, both sit next to the line and nothing here is red or green."]]}><div data-over-line className="grid gap-x-8 gap-y-3 sm:grid-cols-2"><Meter l="On food alone" t={over + " of " + rows.length} v={over} max={rows.length} /><Meter l="With paper counted" t={overBoth + " of " + rows.length} v={overBoth} max={rows.length} /></div></Card> : null}
    {line ? <Card title="Month by month" sub="Share of sales, all stores" info={["All stores with a whole month on file. What was bought, over that month's net sales.", ["New stores", "They are in the later months. Leaving them out moves every month of 2026 by less than a tenth of a point."]]}><div className="mb-2"><Legend items={[[BLUE, "Food"], ["#a6a6a6", "Food and paper"], ["var(--fu-ink)", "28% line", "dash"]]} /></div><Trend height={230} labels={months.map((x) => monthName(x.month, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} series={[{ n: "Food", v: months.map((x) => x.food_pct) }, { n: "Food and paper", v: months.map((x) => x.food_paper_pct), color: "#a6a6a6" }, { n: "The 28% line", v: months.map(() => LINE), dash: true, thin: true, color: "var(--fu-ink)" }]} /></Card> : months.length > 1 ? null : <Card><None icon="clock" t={"Only " + monthName(m.month) + " is whole so far"} s="Earlier months fill in as their sales and bills finish loading." /></Card>}
    <Card className="overflow-hidden p-0 sm:p-0" title={undefined}><CardHead className="p-4 sm:px-5" title={"By store, " + monthName(m.month)} sub={rows.length + (rows.length === 1 ? " store" : " stores") + " in view"} tags={<Bought />} info={["What each store bought, as a share of its sales.", "Tap a heading to sort, a store to open it.", ...CAUTION]} />
      {!have ? <div role="status" aria-label="Loading" className="mx-4 mb-4 h-[320px] animate-pulse rounded-lg bg-fu-track-soft sm:mx-5 sm:mb-5" /> : rows.length ? <SortTable key={m.month} rows={rows} cols={cols} id={(r) => r.code} name={(r) => r.name} sub={(r) => placeOf(r.code)} nameL="Store" first="food" show={25} word="stores" onPick={(r) => open(r.code)} /> : <None t="No store in view has a whole month on file" />}</Card>
  </>;
}

// ---- every store ranked, with what drives its place
type RK = { l: string; get: (s: WStore, F: Record<string, FoodRow>) => number | null; fmt: (v: number) => string; high: string; why: (s: WStore, F: Record<string, FoodRow>) => string; note: string };
/** What moved a store's sales on a year ago: checks, or what each check came to */
const moved = (p: Parameters<typeof checkChg>[0] | undefined) => (txChg(p || null) != null && checkChg(p || null) != null ? "Checks " + signed(txChg(p || null)!) + ", avg " + signed(checkChg(p || null)!) : "");
/** at: the stretch picked when it isn't one day. Without it, the 28 days ending on the day picked */
const ranksOf = (at?: { v: View; min: number }): RK[] => { const days = at ? at.v.label : "the 28 days ending on the day picked", Days = days.charAt(0).toUpperCase() + days.slice(1); return [
  { l: "Sales against a year ago", get: (s) => yearChg(s.year, at ? at.min : 14), fmt: signed, high: "Biggest gain first", why: (s) => [s.year ? money(s.year.cur) + " from " + money(s.year.prev) + ", " + s.year.days + " days" : "", moved(s.year)].filter(Boolean).join("\n"), note: Days + " against " + (at ? at.v.year.label : "the same weekdays a year ago") + ", counting only days both years have sales" + (at ? ", at stores with at least " + at.min + " such days." : ".") },
  { l: "Sales", get: (s) => s.net, fmt: (v) => money(v), high: "Biggest first", why: (s) => [s.days ? money((s.net || 0) / s.days) + " a day over " + s.days + " days" : "", checkOf(s) != null ? "average check " + cents(checkOf(s)) : ""].filter(Boolean).join(", "), note: "Net sales over " + days + "." },
  { l: "Labor share", get: (s) => laborPct(s), fmt: pc1, high: "Highest share first", why: (s) => [laborPct7(s) != null ? "7 days " + pc1(laborPct7(s)!) + (s.week?.labor_usual != null ? ", 4 weeks before " + pc1(s.week.labor_usual) : "") : "", s.labor && s.labor.hours > 0 ? cents(s.labor.net / s.labor.hours) + " of sales an hour worked" : ""].filter(Boolean).join("\n"), note: "Labor dollars as a share of net sales over " + days + ". No labor target is set, so this is an order, not a grade." },
  { l: "Overtime hours", get: (s) => (s.labor && hasOt(s.code) ? s.labor.ot : null), fmt: (v) => hrs(v) + " h", high: "Most hours first", why: (s) => { const p = otPremium(s); return [s.labor && s.labor.hours > 0 ? pc1((100 * s.labor.ot) / s.labor.hours) + " of all hours worked" : "", s.week?.ot ? hrs(s.week.ot) + " h in 7 days" + (p ? ", about " + money(p.usd) + " half-time (estimate)" : "") : ""].filter(Boolean).join("\n"); }, note: "Overtime hours over " + days + ", store totals only." + (at ? "" : " The half-time dollars are an estimate from the store's own cost an hour.") },
  { l: "Food bought", get: (s, F) => F[s.code]?.food ?? null, fmt: pc1, high: "Highest share first", why: (s, F) => { const r = F[s.code]; return r ? [r.both != null ? pc1(r.both) + " with paper" : "", r.all != null ? pc1(r.all) + " on all bills" : "", "sales " + money(r.net)].filter(Boolean).join(", ") : ""; }, note: (at ? "Every vendor's bills dated in " + days + ", food alone," : "Food bought in the month") + " as a share of " + (at ? "the same days'" : "that month's") + " sales, next to the owner's 28% line. " + BOOK },
]; };
const RANKS = ranksOf();
/** Food bought by store over the stretch, in the shape the bars and ranks read. Only stores whose days are whole, and only from 28 days up */
const foodOf = (P: PData): Record<string, FoodRow> => Object.fromEntries(Object.entries(P.stores.cur).filter(([, r]) => foodWhole(P, "cur", r)).map(([code, r]) => { const s = (x: number) => (100 * x) / r.net; return [code, { code, name: H.by[code]?.short || code, net: r.net, food: s(r.food), paper: s(r.paper), both: s(r.food + r.paper), all: s(r.bought) }]; }));
function RanksTab({ w, L, fd, day, by, setBy, P }: { /** the stretch picked, when it isn't one day */ P?: PData; w: Worth | null; L: WStore[]; fd: Food | null; day: string; by: string; setBy: (x: string) => void }) {
  const [all, setAll] = React.useState(false), RK0 = P ? ranksOf({ v: P.v, min: enough(P) }) : RANKS, r = RK0.find((x) => x.l === by) || RK0[0], f = P ? null : foodAt(fd, day), F = P ? foodOf(P) : Object.fromEntries(foodRows(fd, f ? f.i : -1).map((x) => [x.code, x]));
  const R = L.map((s) => ({ s, v: r.get(s, F) })).filter((x): x is { s: WStore; v: number } => x.v != null).sort((a, b) => b.v - a.v), mid = middle(R.map((x) => x.v)), lo = Math.min(0, ...R.map((x) => x.v)), hi = Math.max(0, ...R.map((x) => x.v)), W = hi - lo || 1, list = all ? R : R.slice(0, 15), food = r.l === "Food bought";
<<<<<<< HEAD
  return <Card title="Every store, ranked" sub={(P ? P.v.label : food && f ? monthName(f.m.month) : w ? md(w.month.from) + " to " + md(w.month.to) : "") + ", " + r.high.charAt(0).toLowerCase() + r.high.slice(1)} tags={mid != null || P ? <>{P ? <Part v={P.v} d={P} labor={/Labor|Overtime/.test(r.l)} /> : null}{mid != null ? <Tag>Middle store {r.fmt(mid)}</Tag> : null}{r.l === "Overtime hours" && otOnly() ? <Tag>{otOnly()}</Tag> : null}</> : undefined} info={["Pick what to rank by. Each store shows its place, its number and the numbers that drive it.", r.note, r.l === "Overtime hours" && otWhy(), food && "The dark line on each bar is 28%.", L.length > R.length && !(food && !FOOD_ALL) && ["Not ranked", (L.length - R.length) + (L.length - R.length === 1 ? " store isn't" : " stores aren't") + " ranked: not enough on file for this number."], "Nothing here is a grade. Only food cost has a target, and it is shown next to its line, not colored, until the owner says what the 28% counts."]}>
=======
  return <Card title="Every store, ranked" sub={(food && f ? monthName(f.m.month) : md(w.month.from) + " to " + md(w.month.to)) + ", " + r.high.charAt(0).toLowerCase() + r.high.slice(1)} tags={mid != null ? <><Tag>Middle store {r.fmt(mid)}</Tag>{r.l === "Overtime hours" && otOnly() ? <Tag>{otOnly()}</Tag> : null}{r.l === "Overtime hours" || r.l === "Labor share" ? <ClockTag /> : null}</> : undefined} info={["Pick what to rank by. Each store shows its place, its number and the numbers that drive it.", r.note, r.l === "Overtime hours" && otWhy(), food && "The dark line on each bar is 28%.", L.length > R.length && !(food && !FOOD_ALL) && ["Not ranked", (L.length - R.length) + (L.length - R.length === 1 ? " store isn't" : " stores aren't") + " ranked: not enough on file for this number."], "Nothing here is a grade. Only food cost has a target, and it is shown next to its line, not colored, until the owner says what the 28% counts."]}>
>>>>>>> origin/main
    <div className="mb-3"><Chips label="Rank by" o={RANKS.map((x) => x.l)} v={by} on={(x) => { setBy(x); setAll(false); }} /></div>
    {food && P && !R.length ? <None icon="clock" t="No share of sales for these days" s={P.v.days < 28 ? "Under 28 days one delivery more or less tilts it." : "It needs whole sales and bills on file."} /> : food && !FOOD_ALL ? <div data-food-preparing><None icon="clock" t="Food cost is being prepared" s="One store's food cost is on that store's page." /></div> : food && !P && !(fd && fd.stores && fd.months) ? <div role="status" aria-label="Loading" className="h-[320px] animate-pulse rounded-lg bg-fu-track-soft" /> : R.length ? <Tips as="ol" get={(k) => { const at = R.findIndex((q) => q.s.code === k), x = R[at]; return x ? { t: nameOf(k, w), tv: r.fmt(x.v), rows: [food ? { k: "The line", v: LINE + "%", c: "var(--fu-ink)", as: "line" as const } : null, mid != null ? { k: "Middle store", v: r.fmt(mid) } : null].filter((q) => q != null), s: ["No. " + (at + 1) + " of " + R.length], open: "Open" } : null; }}>{list.map((x, i) => <li key={x.s.code} className="border-t border-border first:border-t-0"><button type="button" data-i={x.s.code} data-bar-row onClick={() => open(x.s.code)} className="-mx-2 grid w-[calc(100%+16px)] grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-2 rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="pt-px text-[14px] tabular-nums text-muted-foreground">{i + 1}</span><span className="min-w-0"><b className="block text-[15px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{nameOf(x.s.code, w)}</b><span className="block whitespace-pre-line text-[13px] leading-snug text-muted-foreground">{r.why(x.s, F) || placeOf(x.s.code)}</span>
        <span className="relative mt-2 block h-2 rounded-full bg-fu-track-soft">{lo < 0 ? <i className="absolute inset-y-[-3px] w-px bg-fu-line-strong" style={{ left: ((0 - lo) / W) * 100 + "%" }} /> : null}<i data-b className="absolute inset-y-0 rounded-full" style={{ left: ((Math.min(0, x.v) - lo) / W) * 100 + "%", width: Math.max(0.8, (Math.abs(x.v) / W) * 100) + "%", background: x.v < 0 ? "var(--fu-axis)" : BLUE }} />{food ? <i className="absolute inset-y-[-3px] w-[2.5px] bg-foreground" style={{ left: "calc(" + ((LINE - lo) / W) * 100 + "% - 1.25px)" }} /> : null}</span></span>
      <b className="whitespace-nowrap text-[15px] font-medium tabular-nums text-foreground">{r.fmt(x.v)}</b></button></li>)}</Tips> : <None icon="clock" t="Not in yet for these stores" />}
    {R.length > 15 ? <button type="button" onClick={() => setAll(!all)} className="mt-auto h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + R.length + " stores"}</button> : null}</Card>;
}

export function Home() {
  useS(); const all = S.scope.type === "all", codes = ids(), sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", [rankBy, setRankBy] = React.useState(RANKS[0].l), v = usePeriod(sub === "food" ? ["month"] : undefined), long = v.k !== "day" && sub !== "food", /* a week has the 7-day list as it is; a longer stretch has its own */ own = long && v.days > 7, foodRank = sub === "ranks" && rankBy === "Food bought" && !long, { d: P, wait } = usePicked(sub === "food" ? { ...v, k: "day" } : v);
  // the short list first. Food cost and vendor prices are read from the bills one at a time, and only on the screens that show them
  const { w, dn, pr, fd, latest, asked } = useWorth({ months: sub === "" || (sub === "worth" && !own) || sub === "food" || foodRank, stores: (sub === "worth" && !own) || sub === "food" || foodRank, prices: sub === "worth" && !own, off: long && (own || sub === "ranks") });
  const short = !!w.d && (!latest || !!dn.d || !!dn.err), key = S.day + "|" + S.scope.type + S.scope.value;
  const L = React.useMemo(() => (short ? looks(w.d, dn.d, pr.d, fd.d, codes, all) : []), [short, w.d, dn.d, pr.d, fd.d, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const PL = React.useMemo(() => (P && own ? periodLooks(P, codes) : []), [P, own, key]), PS = React.useMemo(() => (P ? asStores(P).filter((s) => codes.includes(s.code)) : []), [P, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = <SubTabs page="home" cur={sub} tabs={TABS} />;
  if (!H.LATEST) return <Page title="Home"><Card><None t="No sales days are on file yet" /></Card></Page>;
  const d = w.d && w.d.day ? w.d : null, h = d ? headFor(d, codes, all) : null, on = new Set(codes), St = d ? d.stores.filter((s) => on.has(s.code)) : [], missing = d ? d.missing.filter((m) => on.has(m.code)) : [];
  const day = wd(S.day, "long");
  const lede = day + ", " + mdY(S.day) + (all ? "" : ", " + scopeLabel());
  const waitFood = FOOD_ALL && !(fd.d && fd.d.stores) && !fd.err, waitPrices = all && !pr.d && !pr.err, busy = sub === "worth" && (waitFood || waitPrices) ? "Still working out " + [waitFood ? "food cost by store" : "", waitPrices ? "vendor prices" : ""].filter(Boolean).join(" and ") + " from the bills. They join the list when they are in." : "";
  const rest = [!asked.stores ? "Food cost by store" : "", all && !asked.prices ? "vendor prices" : ""].filter(Boolean).join(" and "), restLine = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) + (rest.includes(" and ") ? " are not in this short list." : (rest.startsWith("F") ? " is" : " are") + " not in this short list.") : "";
  if (long) {
    const at = P ? { v, min: enough(P) } : undefined, list = own ? PL : L, in7 = own ? undefined : <Fixed>7 days to {wd(S.day)}, {md(S.day)}</Fixed>, ready = own ? !!P : short;
    return <Page title="Home" sub={v.label + (all ? "" : ", " + scopeLabel())} tabs={tabs} info={[["Source", "Read from Crunchtime, added up over " + v.label + "."], ["No grades", "Only food cost has a target, and every other number is a store against its own history or against the middle store."]]}>
      {!P ? wait || <Card><None icon="clock" t={"Nothing on file for " + v.label} /></Card> :
        sub === "worth" ? <><WorthTab L={list} ready={ready} w={own ? null : d} missing={own ? [] : missing} busy={own ? "" : busy} v={own ? v : undefined} tags={in7 || <Part v={v} d={P} labor />} />{own ? <PeriodGaps v={v} d={P} /> : null}</> :
        sub === "ranks" ? <RanksTab w={null} L={PS} fd={null} day={S.day} by={rankBy} setBy={setRankBy} P={P} /> : <>
          <PeriodHead v={v} d={P} codes={codes} />
          <PeriodLine v={v} d={P} />
          <WorthCard L={list} ready={ready} err={own ? "" : w.err} again={w.again} rest={own ? "" : restLine} v={own ? v : undefined} top={<SlipLine />} tags={in7 || <Part v={v} d={P} labor />} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><Movers w={null} L={PS} at={at} /><FoodCard fd={fd.d} err={fd.err} day={S.day} on={on} all={all} /></div>
          <HomeStreaks />
          <PeriodGaps v={v} d={P} />
          {all ? <TopInsights n={4} tag /> : null}
          <HomeQuestions wait={false} />
          <HomeReviews />
        </>}
    </Page>;
  }
  return <Page title="Home" sub={lede} tabs={tabs} info={[["Source", "Read from Crunchtime, which has each day the morning after. Today as it happens is on the Today page."], ["No grades", "Only food cost has a target, and every other number is a store against its own history or against the middle store."]]}>
    {w.err && !d ? <Oops t={w.err} again={w.again} /> : !d || !h ? <><Wait h={innerWidth < 768 ? 520 : 330} /><Wait h={340} /></> :
      sub === "worth" ? <WorthTab L={L} ready={short} w={d} missing={missing} busy={busy} /> :
      sub === "ranks" ? <RanksTab w={d} L={St} fd={fd.d} day={S.day} by={rankBy} setBy={setRankBy} /> :
      sub === "food" ? <FoodTab fd={fd.d} err={fd.err} again={fd.again} day={S.day} on={on} all={all} /> : <>
        <DayLine ok={short} />
        <Changed h={h} w={d} ok={short} />
        <WorthCard L={L} ready={short} err="" again={w.again} rest={restLine} top={<SlipLine />} />
        {all && short ? <TopInsights n={4} /> : null}
        <HomeQuestions wait={!short} />
        <HomeStreaks wait={!short} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><Movers w={d} L={St} /><FoodCard fd={fd.d} err={fd.err} day={S.day} on={on} all={all} /></div>
        {short ? <HomeReviews /> : null}
        <Missing w={d} missing={missing} />
      </>}
  </Page>;
}
