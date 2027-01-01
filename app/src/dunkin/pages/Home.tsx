// Home: what changed and what is worth a look, for the owner. The day and the week against a week and a year earlier,
// the things that stand out sized in dollars, the stores that moved, food cost next to the 28% line, and what is not in yet.
// Nothing is judged except against the owner's one target, and that one is colored only once he says what it counts.
import * as React from "react";
import { BLUE, Mark, Trend } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Card, Chips, Page, Seg, SubTabs, Tile } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { H, S, STATE, cents, go, hrs, ids, md, mdY, money, num, scopeLabel, useS, wd } from "@/dunkin/core";
import { Move, None, Note, SortTable, Wait, type TC } from "@/dunkin/parts";
import { BOOK, FOOD_ALL, FLOOR, KINDS, LINE, MISSING, chgOf, checkOf, foodAt, foodRows, foodSum, headFor, holIn, laborPct, laborPct7, looks, middle, monthName, nameOf, otPremium, pc1, placeOf, signed, span, txChg, upDown, useWorth, whySales, yearChg, type Food, type FoodRow, type Head, type Look, type Side, type WStore, type Worth } from "@/dunkin/worth";

const TABS = [{ k: "", l: "Overview" }, { k: "worth", l: "Worth a look" }, { k: "ranks", l: "Ranks" }, { k: "food", l: "Food cost" }];
const open = (code: string) => go("store", code);

// ---- one thing worth a look: what, where, the dollars, and on a tap how it was worked out
export function LookRow({ r, showStore = true }: { r: Look; showStore?: boolean }) {
  const [on, setOn] = React.useState(false), place = r.code ? placeOf(r.code) : "";
  return <li className="border-t border-border first:border-t-0">
    <button type="button" aria-expanded={on} onClick={() => setOn(!on)} className="-mx-2 flex w-[calc(100%+16px)] items-start gap-2 rounded-md px-2 py-3 text-left transition-colors hover:bg-accent">
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] font-medium leading-snug text-foreground">{r.title}</b>
        {showStore ? <span className="mt-0.5 block text-[14px] leading-snug text-muted-foreground">{r.where}{place ? ", " + place : ""}</span> : null}
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1"><b className="text-[15px] font-medium tabular-nums text-foreground">{r.val}</b>{r.tag ? <span className="rounded-full bg-fu-track px-2 py-0.5 text-[13px] leading-tight text-fu-body">{r.tag}</span> : null}</span>
        <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">{r.line}</span>
      </span>
      <Icon name="chevron-down" size={18} className={cn("mt-0.5 shrink-0 text-fu-faint transition-transform", on && "rotate-180")} />
    </button>
    {on ? <div className="pb-4"><p className="text-[14px] font-medium text-foreground">How this is worked out</p><ul className="mt-1.5 flex flex-col gap-1.5 text-[14px] leading-snug text-fu-body">{r.math.map((m) => <li key={m}>{m}</li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2">{r.to ? <Button size="sm" variant="outline" onClick={() => go(r.to!.page, r.to!.sub)}>{r.to.l}</Button> : null}{r.code && showStore && (!r.to || r.to.page !== "store") ? <Button size="sm" variant="ghost" onClick={() => open(r.code!)}>Open store</Button> : null}</div></div> : null}
  </li>;
}

// ---- the day and the week against a week and a year earlier
function Against({ l, s, second, none }: { l: string; s: Side; second?: { l: string; s: Side }; none?: string }) {
  const g = chgOf(s);
  return <div className="border-t border-border py-3 first:border-t-0"><div className="flex items-start justify-between gap-3"><p className="min-w-0 text-[15px] leading-snug text-foreground">{l}{s ? <span className="block text-[14px] text-muted-foreground">{span(s.wasFrom, s.wasTo)}, {money(s.prev)}. {num(s.stores)} {s.stores === 1 ? "store" : "stores"} on both sides</span> : <span className="block text-[14px] text-muted-foreground">{none || "Not in yet"}</span>}</p>{g != null ? <span className="shrink-0 text-right"><Move v={g} className="text-[15px] text-foreground" />{s && s.tx != null ? <span className="block text-[13px] text-muted-foreground">checks {signed(s.tx)}</span> : null}</span> : null}</div>
    {s && s.note ? <p className="mt-1.5 rounded-lg bg-fu-track px-3 py-2 text-[14px] leading-snug text-fu-body">{s.note}{second && second.s ? " On the same " + (second.s.from === second.s.to ? "date" : "dates") + ", " + span(second.s.wasFrom, second.s.wasTo) + ": " + signed(chgOf(second.s)!) + " (" + num(second.s.stores) + " stores)." : ""}</p> : null}</div>;
}
function Changed({ h, w, noOt }: { h: Head; w: Worth; /** states whose stores show no overtime hours at all */ noOt: string[] }) {
  const day = wd(h.day, "long"), hol = holIn(w);
  return <Card title="What changed" sub="Sales against a week earlier and a year earlier. Always the same stores on both sides, and the same weekdays" info={["A year earlier means the same weekdays, 364 days back: a Wednesday against a Wednesday. Traffic here follows the day of the week, so the same date a year ago would mislead.", "When either side touches a holiday it is said next to the number, with the same-date figure as a second reading.", "Every comparison counts only stores with $100 or more of sales on both days, and says how many stores that is.", "Shown, not judged: no sales target is set."]}>
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
      <div className="min-w-0"><p className="text-[14px] text-muted-foreground">{day}, {mdY(h.day)}</p><p className="mb-2 flex flex-wrap items-baseline gap-x-3"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{h.net == null ? "Not in yet" : money(h.net)}</b>{h.net != null ? <span className="text-[14px] text-muted-foreground">{num(h.stores)} stores{h.tx ? ", " + num(h.tx) + " checks" : ""}</span> : null}</p>
        <Against l={"Against the " + day + " before"} s={h.dayWeek} none={"The " + day + " before isn't on file"} />
        <Against l={"Against the same " + day + " a year ago"} s={h.dayYear} second={{ l: "", s: h.dayDate }} none={h.dayYearAll ? "Worked out for all stores together. Pick All stores to see it" : "That day a year ago isn't on file"} /></div>
      <div className="min-w-0"><p className="text-[14px] text-muted-foreground">Last 7 days, {span(h.week.from, h.week.to)}</p><p className="mb-2 flex flex-wrap items-baseline gap-x-3"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{h.week.net == null ? "Not in yet" : money(h.week.net)}</b>{h.week.net != null ? <span className="text-[14px] text-muted-foreground">{num(h.week.stores)} stores, {h.week.days} days on file</span> : null}</p>
        <Against l="Against the 7 days before" s={h.weekBefore} none="The 7 days before aren't on file" />
        <Against l="Against the same weekdays a year ago" s={h.weekYear} second={{ l: "", s: h.weekDate }} none="Those days a year ago aren't on file" /></div>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      <Tile l={"Labor, " + wd(h.day)} v={h.laborDay == null ? "Not in yet" : pc1(h.laborDay)} d="of net sales" />
      <Tile l="Labor, 7 days" v={h.labor7 == null ? "Not in yet" : pc1(h.labor7)} d={h.laborUsual == null ? null : "four weeks before: " + pc1(h.laborUsual)} />
      <Tile l="Overtime, 7 days" v={h.ot7 == null ? "Not in yet" : hrs(h.ot7) + " h"} d={h.ot7 == null ? null : "at " + num(h.otStores) + (h.otStores === 1 ? " store" : " stores")} />
      <Tile l="Average check" v={h.tx && h.net ? cents(h.net / h.tx) : "Not in yet"} d={wd(h.day) + ", " + md(h.day)} /></div>
    {hol.length ? <p className="pt-3 text-[14px] leading-snug text-muted-foreground">{hol.join(" and ")} {hol.length === 1 ? "is" : "are"} in these 7 days, so anything held against a usual week reads high or low this week.</p> : null}
    {noOt.length ? <p className="pt-2 text-[14px] leading-snug text-muted-foreground">No {noOt.join(" or ")} store shows any overtime hours in Crunchtime for the 28 days to {md(h.day)}. That may be how those stores' hours reach Crunchtime, not a real zero.</p> : null}
  </Card>;
}

// ---- the list
const RULES = ["Each row is a store against its own history, or against the middle store, or what the vendors' bills show. No target is used, because only one is set: food cost at 28% of sales.", "Most dollars a week first. A row's own stretch of days is in its words: 7 days for labor, overtime and voids, 28 days for over or short, a month for food cost and vendor prices.", "An estimate says so, with its math. An upper limit is never called waste.", "Rows under $" + FLOOR + " a week are counted in one line at the bottom. That cut only keeps the list short; it is not a target.", "Tap a row to see how it was worked out."];
function WorthCard({ L, ready, err, again, rest }: { L: Look[]; ready: boolean; err: string; again: () => void; /** what is only worked out once the whole list is opened */ rest: string }) {
  const big = L.filter((r) => r.usdWeek >= FLOOR), shown = big.slice(0, 6);
  if (!ready) return err ? <Card title="Worth a look"><None t={err} /><Button variant="outline" size="sm" className="self-center" onClick={again}>Try again</Button></Card> : <Wait h={innerWidth < 768 ? 560 : 340} />;
  return <Card title="Worth a look" sub="Most dollars first. Stores against their own history, and what the vendors' bills show. No targets" info={RULES} right={<Button size="sm" variant="ghost" onClick={() => go("home", "worth")}>{rest ? "Open the list" : "See all " + L.length}</Button>}>
    {shown.length ? <ol className="grid gap-x-10 lg:grid-cols-2">{shown.map((r) => <LookRow key={r.id} r={r} />)}</ol> : <None t={L.length ? "Nothing over $" + FLOOR + " a week. " + L.length + " smaller ones are on the Worth a look tab" : "Nothing stands out against each store's own history"} />}
    {rest ? <button type="button" onClick={() => go("home", "worth")} className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-lg bg-fu-track px-3 py-2 text-left text-[14px] leading-snug text-fu-body hover:text-foreground"><span>{rest} They are worked out from the bills when you open the list, so this page opens fast.</span><Icon name="chevron-right" size={18} className="shrink-0 text-fu-faint" /></button> : null}
  </Card>;
}
function WorthTab({ L, ready, w, missing, busy }: { L: Look[]; ready: boolean; w: Worth; missing: Worth["missing"]; /** what is still being read, in words */ busy: string }) {
  const [kind, setKind] = React.useState("All"), [small, setSmall] = React.useState(false), [n, setN] = React.useState(20), kinds = Object.keys(KINDS).filter((x) => L.some((r) => r.kind === x)), of = (x: string) => (x === "All" ? L : L.filter((r) => KINDS[r.kind] === x)), cur = of(kind), big = cur.filter((r) => r.usdWeek >= FLOOR), rest = cur.filter((r) => r.usdWeek < FLOOR);
  if (!ready) return <Wait h={620} />;
  return <><Card title={big.length ? big.length + (big.length === 1 ? " thing" : " things") + " worth a look" : "Worth a look"} sub={"For " + wd(w.day!, "long") + ", " + mdY(w.day!) + ". Most dollars a week first. The rows are not added up: some are estimates and some are upper limits"} info={RULES}>
      <div className="mb-2"><Chips label="Kind" o={["All"].concat(kinds.map((x) => KINDS[x]))} v={kind} on={(x) => { setKind(x); setSmall(false); setN(20); }} n={(x) => of(x).filter((r) => r.usdWeek >= FLOOR).length} /></div>
      {busy ? <p role="status" className="mb-1 flex items-center gap-2.5 rounded-lg bg-fu-track px-3 py-2 text-[14px] leading-snug text-fu-body"><i className="size-2 shrink-0 animate-pulse rounded-full" style={{ background: BLUE }} />{busy}</p> : null}
      {big.length ? <ol>{big.slice(0, n).map((r) => <LookRow key={r.id} r={r} />)}</ol> : <None t="Nothing over $100 a week here" />}
      {big.length > n ? <button type="button" onClick={() => setN(big.length)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">Show all {big.length}</button> : null}
      {rest.length ? <div className="border-t border-border pt-1"><button type="button" aria-expanded={small} onClick={() => setSmall(!small)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px] text-muted-foreground hover:text-foreground"><span>{rest.length} smaller {rest.length === 1 ? "one" : "ones"}, under ${FLOOR} a week each</span><Icon name="chevron-down" size={18} className={cn("shrink-0 transition-transform", small && "rotate-180")} /></button>{small ? <ol>{rest.map((r) => <LookRow key={r.id} r={r} />)}</ol> : null}</div> : null}
    </Card>
    <Missing w={w} missing={missing} /></>;
}
function Missing({ w, missing }: { w: Worth; missing: Worth["missing"] }) {
  const by = Object.keys(MISSING).map((x) => ({ k: x, L: missing.filter((m) => m.kind === x) })).filter((g) => g.L.length);
  if (!by.length) return null;
  return <Card title="Not in yet" sub="Stores missing from something. Said so it is not read as a zero">
    <div className="flex flex-col">{by.map((g) => <div key={g.k} className="border-t border-border py-3 first:border-t-0"><p className="text-[15px] font-medium text-foreground">{MISSING[g.k]} <span className="font-normal text-muted-foreground">{g.L.length} {g.L.length === 1 ? "store" : "stores"}</span></p><p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[14px] text-muted-foreground">{g.L.slice(0, 12).map((m) => <button key={m.code} type="button" onClick={() => open(m.code)} className="text-left underline decoration-fu-faint underline-offset-2 hover:text-foreground">{nameOf(m.code, w)}</button>)}{g.L.length > 12 ? <span>and {g.L.length - 12} more</span> : null}</p>
      {g.k === "no_deposit" ? <p className="mt-1 text-[14px] text-muted-foreground">Over or short can't be read for these stores: with no deposit keyed, every day reads as short by the whole day's cash.</p> : null}</div>)}</div></Card>;
}

// ---- the stores that moved most
function Movers({ w, L }: { w: Worth; L: WStore[] }) {
  const [per, setPer] = React.useState("7 days"), seven = per === "7 days", c = w.head.cmp[seven ? "week_year" : "month_year"], min = seven ? 4 : 14;
  const R = L.map((s) => ({ s, p: seven ? s.year7 : s.year })).filter((x) => x.p && x.p.days >= min && x.p.prev > 0).map((x) => ({ s: x.s, p: x.p!, d: x.p!.cur - x.p!.prev, g: (x.p!.cur / x.p!.prev - 1) * 100 })), down = R.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 4), up = R.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 4), M = Math.max(1, ...down.concat(up).map((x) => Math.abs(x.d)));
  const row = (x: (typeof R)[number]) => <button key={x.s.code} type="button" onClick={() => open(x.s.code)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="flex items-start justify-between gap-3 text-[15px]"><span className="min-w-0"><b className="block font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{nameOf(x.s.code, w)}</b><span className="block text-[14px] leading-snug text-muted-foreground">{whySales(x.p) || money(x.p.cur) + " against " + money(x.p.prev)}</span></span><span className="shrink-0 text-right"><b className="block font-medium tabular-nums text-foreground">{(x.d > 0 ? "+" : "−") + money(Math.abs(x.d)).replace("−", "")}</b><span className="block text-[14px] tabular-nums text-muted-foreground">{signed(x.g)}</span></span></span><span className="mt-2 block h-2 rounded-full bg-fu-track-soft"><i className="block h-full rounded-full" style={{ width: (Math.abs(x.d) / M) * 100 + "%", background: x.d < 0 ? "var(--fu-axis)" : BLUE }} /></span></button>;
  return <Card title="Stores that moved most" sub={c ? "Against the same weekdays a year ago, " + span(c.was_from, c.was_to) + ". Only days both years have sales" : "Against the same weekdays a year ago"} right={<Seg o={["7 days", "28 days"]} v={per} on={setPer} />}>
    {R.length ? <div className="grid gap-x-10 gap-y-4 md:grid-cols-2"><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Down the most, in dollars</p>{down.length ? down.map(row) : <None t="No store is down" />}</div><div className="min-w-0"><p className="text-[14px] text-muted-foreground">Up the most, in dollars</p>{up.length ? up.map(row) : <None t="No store is up" />}</div></div> : <None t="Those days a year ago aren't on file yet" />}
    <p className="mt-auto pt-3 text-[14px] text-muted-foreground">Blue is up, gray is down. Shown, not judged. Tap a store for its whole story.</p></Card>;
}

// ---- food cost next to the owner's line
const CAUTION = ["What was bought: every vendor's bills dated in the month, over that month's net sales. Most stores had five distributor deliveries in December, and a month with one more delivery reads high.", BOOK, "The owner's line is 28% of sales. He has not yet said whether that means food alone or food and paper, so both are shown next to the line and neither is colored.", "A store counts in a month only when its sales for the month are whole and it has bills."];
function FoodBar({ food, both, max = 45 }: { food: number | null; both: number | null; max?: number }) {
  const a = Math.max(0, Math.min(max, food || 0)), b = Math.max(a, Math.min(max, both || 0));
  return <span className="relative block h-3 w-full rounded-full bg-fu-track-soft" role="img" aria-label={"Food " + (food == null ? "not in" : pc1(food)) + ", with paper " + (both == null ? "not in" : pc1(both)) + ", line 28%"}><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: (b / max) * 100 + "%", background: "color-mix(in srgb, " + BLUE + " 38%, transparent)" }} /><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: (a / max) * 100 + "%", background: BLUE }} /><Mark at={(LINE / max) * 100} /></span>;
}
const FoodKey = () => <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: BLUE }} />Food</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: "color-mix(in srgb, " + BLUE + " 38%, transparent)" }} />Paper on top</span><span className="inline-flex items-center gap-1.5"><i className="h-3.5 w-[2.5px] bg-foreground" />The 28% line</span></p>;
/** Shown wherever food cost for every store would be, while that read is switched off (FOOD_ALL in worth.ts). No request is made */
const Preparing = ({ title }: { title?: string }) => <Card title={title}><div data-food-preparing className="flex flex-1 flex-col items-center justify-center gap-1.5 py-8 text-center"><p className="text-[15px] font-medium text-foreground">Food cost is being prepared</p><p className="max-w-[440px] text-[14px] leading-snug text-muted-foreground">Eighteen months of bills are being added up so this reads quickly. Until it is ready, one store's food cost is on that store's page.</p></div></Card>;
function FoodCard({ fd, err, day, on, all }: { fd: Food | null; err: string; day: string; on: Set<string>; all: boolean }) {
  const f = foodAt(fd, day);
  if (!FOOD_ALL) return <Preparing title="Food cost" />;
  if (!fd || !fd.months) return err ? <Card title="Food cost"><None t="Not in yet. Food cost didn't load; it will be asked again in a minute" /></Card> : <Wait h={250} />;
  if (!f) return <Card title="Food cost"><None t="Not in yet. No month has both whole sales and bills on file" /></Card>;
  const m = f.m, rows = foodRows(fd, f.i, on), top = rows.filter((r) => r.food != null).sort((a, b) => b.food! - a.food!).slice(0, 4), byStore = !all && rows.length > 0, g = byStore ? foodSum(rows) : { stores: m.stores, food: m.food_pct, both: m.food_paper_pct };
  const V = ([["The distributor", m.distributor], ["The donut kitchen", m.donut_kitchen], ["Other vendors", m.other_vendors]] as [string, number | null][]).filter((x) => x[1] != null && x[1] > 0), VM = Math.max(1, ...V.map((x) => x[1]!));
  return <Card title={"Food cost, " + monthName(m.month)} sub={num(g.stores) + (byStore ? " stores in view" : " stores") + " with a whole month of sales and bills" + (all || byStore ? "" : ", all stores together") + ". What was bought"} info={CAUTION} right={<Button size="sm" variant="ghost" onClick={() => go("home", "food")}>By store</Button>}>
    <div className="grid grid-cols-3 gap-2"><Tile l="Food" v={g.food == null ? "Not in yet" : pc1(g.food)} d="of sales" /><Tile l="With paper" v={g.both == null ? "Not in yet" : pc1(g.both)} d="of sales" /><Tile l="The line" v={LINE + "%"} d="owner's target" /></div>
    <div className="mt-4"><FoodBar food={g.food} both={g.both} /><div className="mt-2"><FoodKey /></div></div>
    {top.length ? <div className="mt-4 border-t border-border pt-3"><p className="text-[14px] text-muted-foreground">Highest on food alone</p>{top.map((r) => <button key={r.code} type="button" onClick={() => open(r.code)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-2 text-left hover:bg-accent"><span className="flex items-baseline justify-between gap-3 text-[15px]"><b className="min-w-0 truncate font-medium text-foreground">{r.name}</b><span className="shrink-0 tabular-nums text-foreground">{pc1(r.food!)}<span className="text-muted-foreground">{r.both != null ? ", " + pc1(r.both) + " with paper" : ""}</span></span></span><span className="mt-1.5 block"><FoodBar food={r.food} both={r.both} /></span></button>)}</div>
      : V.length ? <div className="mt-4 border-t border-border pt-3"><p className="text-[14px] text-muted-foreground">Who the bills came from, all stores</p>{V.map(([l, v]) => <div key={l} className="py-2"><p className="flex items-baseline justify-between gap-3 text-[15px]"><span className="text-foreground">{l}</span><b className="font-medium tabular-nums text-foreground">{money(v)}</b></p><span className="mt-1.5 block h-2 rounded-full bg-fu-track-soft"><i className="block h-full rounded-full" style={{ width: (v! / VM) * 100 + "%", background: BLUE }} /></span></div>)}</div> : null}
    <p data-food-book className="mt-auto pt-3 text-[14px] leading-snug text-muted-foreground">Not colored yet: the owner has not said whether 28% counts paper. {fd.used_note || BOOK}</p></Card>;
}
function FoodTab({ fd, err, again, day, on, all }: { fd: Food | null; err: string; again: () => void; day: string; on: Set<string>; all: boolean }) {
  const months = (fd?.months || []).filter((m) => m.stores > 0 && m.food_paper_pct != null), f0 = foodAt(fd, day), [pick, setPick] = React.useState(""), m = months.find((x) => x.month === pick) || f0?.m || null, i = m ? (fd?.store_months || []).indexOf(m.month) : -1;
  if (!FOOD_ALL) return <Preparing />;
  if (!fd || !fd.months) return err ? <Card><None t="Food cost didn't load" /><Button variant="outline" size="sm" className="self-center" onClick={again}>Try again</Button></Card> : <><Wait h={200} /><Wait h={420} /></>;
  if (!m) return <Card title="Food cost"><None t="Not in yet. No month has both whole sales and bills on file" /></Card>;
  const rows = foodRows(fd, i, on), over = rows.filter((r) => r.food != null && r.food > LINE).length, overBoth = rows.filter((r) => r.both != null && r.both > LINE).length;
  const cols: TC<FoodRow>[] = [{ k: "food", l: "Food", get: (r) => r.food, fmt: (v) => pc1(v), phone: true }, { k: "both", l: "Food and paper", s: "With paper", get: (r) => r.both, fmt: (v) => pc1(v), phone: true }, { k: "bar", l: "Against 28%", get: (r) => r.both, fmt: (_, r) => <span className="inline-block w-[150px] align-middle"><FoodBar food={r.food} both={r.both} /></span> }, { k: "all", l: "All bills", get: (r) => r.all, fmt: (v) => pc1(v) }, { k: "net", l: "Sales", get: (r) => r.net, fmt: (v) => money(v) }];
  const line = months.length > 1 && all, g = foodSum(rows), have = !!fd.stores, notLoaded = (fd.months || []).filter((x) => !(x.stores > 0) || x.food_paper_pct == null);
  return <>
    {all || !have ? null : <Card title={"Food cost, " + monthName(m.month) + ", " + scopeLabel()} sub={num(g.stores) + " stores in view with a whole month of sales and bills, weighted by their sales. What was bought"} info={CAUTION}><div className="grid grid-cols-2 gap-2 md:grid-cols-4"><Tile l="Food" v={g.food == null ? "Not in yet" : pc1(g.food)} d="of sales" /><Tile l="Food and paper" v={g.both == null ? "Not in yet" : pc1(g.both)} d="of sales" /><Tile l="All bills" v={g.all == null ? "Not in yet" : pc1(g.all)} d="tax, fees and supplies in" /><Tile l="The owner's line" v={LINE + "%"} d="of sales" /></div><div className="mt-4"><FoodBar food={g.food} both={g.both} /><div className="mt-2"><FoodKey /></div></div></Card>}
    <Card title={"Food cost, " + monthName(m.month) + (all ? "" : ", all stores")} sub={num(m.stores) + " stores with a whole month of sales and bills, all together. Every vendor's bills dated in the month, over net sales. What was bought"} info={CAUTION} right={months.length > 1 ? <Select value={m.month} onValueChange={setPick}><SelectTrigger aria-label="Month" className="min-w-[150px]"><SelectValue /></SelectTrigger><SelectContent align="end">{months.slice().reverse().map((x) => <SelectItem key={x.month} value={x.month}>{monthName(x.month)}</SelectItem>)}</SelectContent></Select> : null}>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4"><Tile l="Food" v={m.food_pct == null ? "Not in yet" : pc1(m.food_pct)} d={m.food != null ? money(m.food) + " bought" : null} /><Tile l="Food and paper" v={m.food_paper_pct == null ? "Not in yet" : pc1(m.food_paper_pct)} d={m.paper_pct != null ? "paper is " + pc1(m.paper_pct) : null} /><Tile l="All bills" v={m.purchases_pct == null ? "Not in yet" : pc1(m.purchases_pct)} d="tax, fees and supplies in" /><Tile l="The owner's line" v={LINE + "%"} d="of sales" /></div>
      <div className="mt-4"><FoodBar food={m.food_pct} both={m.food_paper_pct} /><div className="mt-2"><FoodKey /></div></div>
      <p data-food-book className="pt-3 text-[14px] leading-snug text-muted-foreground">{fd.used_note || BOOK} Of what was bought, {money(m.distributor)} came from the distributor, {money(m.donut_kitchen)} from the donut kitchen and {money(m.other_vendors)} from other vendors.</p></Card>
    {notLoaded.length ? <p className="px-1 text-[14px] leading-snug text-muted-foreground">Sales not loaded yet for {notLoaded.length === 1 ? monthName(notLoaded[0].month) : notLoaded.length + " months between " + monthName(notLoaded[0].month) + " and " + monthName(notLoaded[notLoaded.length - 1].month)}, so {notLoaded.length === 1 ? "it has" : "they have"} no food cost yet and {notLoaded.length === 1 ? "is" : "are"} not in the month picker or the chart. Past months are still loading.</p> : null}
    <Note>The owner has not yet said whether 28% means food alone or food and paper. Until he does, both sit next to the line and nothing here is red or green.{have ? " In " + monthName(m.month) + ", " + over + " of " + rows.length + " stores in view bought more than 28% of sales in food alone, and " + overBoth + " with paper counted." : ""}</Note>
    {line ? <Card title="Month by month" sub="All stores with a whole month on file. The dashed line is 28%"><Trend height={230} labels={months.map((x) => monthName(x.month, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} series={[{ n: "Food", v: months.map((x) => x.food_pct) }, { n: "Food and paper", v: months.map((x) => x.food_paper_pct), color: "#a6a6a6" }, { n: "The 28% line", v: months.map(() => LINE), dash: true, thin: true, color: "var(--fu-ink)" }]} /></Card> : months.length > 1 ? null : <Card><p className="text-[15px] text-muted-foreground">{monthName(m.month)} is the only month with whole sales and bills on file so far. Earlier months fill in as their sales and bills finish loading.</p></Card>}
    <Card className="overflow-hidden p-0 sm:p-0" title={undefined}><div className="px-4 pt-4 sm:px-5 sm:pt-5"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">By store, {monthName(m.month)}</h2><p className="mb-3 text-[14px] text-muted-foreground">{rows.length} {rows.length === 1 ? "store" : "stores"} in view. What each store bought, as a share of its sales. Tap a heading to sort, a store to open it</p></div>
      {!have ? <div role="status" aria-label="Loading" className="mx-4 mb-4 h-[320px] animate-pulse rounded-lg bg-fu-track-soft sm:mx-5 sm:mb-5" /> : rows.length ? <SortTable key={m.month} rows={rows} cols={cols} id={(r) => r.code} name={(r) => r.name} sub={(r) => placeOf(r.code)} nameL="Store" first="food" show={25} word="stores" onPick={(r) => open(r.code)} /> : <None t="No store in view has a whole month on file" />}</Card>
  </>;
}

// ---- every store ranked, with what drives its place
type RK = { l: string; get: (s: WStore, F: Record<string, FoodRow>) => number | null; fmt: (v: number) => string; high: string; why: (s: WStore, F: Record<string, FoodRow>) => string; note: string };
const RANKS: RK[] = [
  { l: "Sales against a year ago", get: (s) => yearChg(s.year, 14), fmt: signed, high: "Biggest gain first", why: (s) => [s.year ? money(s.year.cur) + " against " + money(s.year.prev) + " over " + s.year.days + " days" : "", whySales(s.year)].filter(Boolean).join(". "), note: "The 28 days ending on the day picked against the same weekdays a year ago, counting only days both years have sales." },
  { l: "Sales", get: (s) => s.net, fmt: (v) => money(v), high: "Biggest first", why: (s) => [s.days ? money((s.net || 0) / s.days) + " a day over " + s.days + " days" : "", checkOf(s) != null ? "average check " + cents(checkOf(s)) : ""].filter(Boolean).join(", "), note: "Net sales over the 28 days ending on the day picked." },
  { l: "Labor share", get: (s) => laborPct(s), fmt: pc1, high: "Highest share first", why: (s) => [laborPct7(s) != null ? "last 7 days " + pc1(laborPct7(s)!) + (s.week?.labor_usual != null ? ", four weeks before " + pc1(s.week.labor_usual) : "") : "", s.labor && s.labor.hours > 0 ? cents(s.labor.net / s.labor.hours) + " of sales an hour worked" : ""].filter(Boolean).join(". "), note: "Labor dollars as a share of net sales over the 28 days. No labor target is set, so this is an order, not a grade." },
  { l: "Overtime hours", get: (s) => (s.labor ? s.labor.ot : null), fmt: (v) => hrs(v) + " h", high: "Most hours first", why: (s) => { const p = otPremium(s); return [s.labor && s.labor.hours > 0 ? pc1((100 * s.labor.ot) / s.labor.hours) + " of all hours worked" : "", s.week?.ot ? hrs(s.week.ot) + " in the last 7 days" + (p ? ", about " + money(p.usd) + " of extra half-time (estimate)" : "") : ""].filter(Boolean).join(". "); }, note: "Overtime hours over the 28 days, store totals only. The half-time dollars are an estimate from the store's own cost an hour. A state whose stores all show zero may simply not send overtime to Crunchtime." },
  { l: "Food bought", get: (s, F) => F[s.code]?.food ?? null, fmt: pc1, high: "Highest share first", why: (s, F) => { const r = F[s.code]; return r ? [r.both != null ? pc1(r.both) + " with paper" : "", r.all != null ? pc1(r.all) + " on all bills" : "", "sales " + money(r.net)].filter(Boolean).join(", ") : ""; }, note: "Food bought in the month as a share of that month's sales, next to the owner's 28% line. " + BOOK },
];
function RanksTab({ w, L, fd, day, by, setBy }: { w: Worth; L: WStore[]; fd: Food | null; day: string; by: string; setBy: (x: string) => void }) {
  const [all, setAll] = React.useState(false), r = RANKS.find((x) => x.l === by) || RANKS[0], f = foodAt(fd, day), F = Object.fromEntries(foodRows(fd, f ? f.i : -1).map((x) => [x.code, x]));
  const R = L.map((s) => ({ s, v: r.get(s, F) })).filter((x): x is { s: WStore; v: number } => x.v != null).sort((a, b) => b.v - a.v), mid = middle(R.map((x) => x.v)), lo = Math.min(0, ...R.map((x) => x.v)), hi = Math.max(0, ...R.map((x) => x.v)), W = hi - lo || 1, list = all ? R : R.slice(0, 15), food = r.l === "Food bought";
  return <Card title="Every store, ranked" sub={(food && f ? monthName(f.m.month) : span(w.month.from, w.month.to)) + ". " + r.high + (mid != null ? ". Middle store: " + r.fmt(mid) : "")} info={["Pick what to rank by. Each store shows its place, its number and the numbers that drive it.", r.note, "Nothing here is a grade. Only food cost has a target, and it is shown next to its line, not colored, until the owner says what the 28% counts."]}>
    <div className="mb-3"><Chips label="Rank by" o={RANKS.map((x) => x.l)} v={by} on={(x) => { setBy(x); setAll(false); }} /></div>
    {food && !FOOD_ALL ? <div data-food-preparing className="flex flex-col items-center gap-1.5 py-10 text-center"><p className="text-[15px] font-medium text-foreground">Food cost is being prepared</p><p className="max-w-[440px] text-[14px] leading-snug text-muted-foreground">Eighteen months of bills are being added up so this reads quickly. Until it is ready, one store's food cost is on that store's page.</p></div> : food && !(fd && fd.stores && fd.months) ? <div role="status" aria-label="Loading" className="h-[320px] animate-pulse rounded-lg bg-fu-track-soft" /> : R.length ? <ol>{list.map((x, i) => <li key={x.s.code} className="border-t border-border first:border-t-0"><button type="button" onClick={() => open(x.s.code)} className="-mx-2 grid w-[calc(100%+16px)] grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-2 rounded-md px-2 py-2.5 text-left hover:bg-accent"><span className="pt-px text-[14px] tabular-nums text-muted-foreground">{i + 1}</span><span className="min-w-0"><b className="block text-[15px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{nameOf(x.s.code, w)}</b><span className="block text-[14px] leading-snug text-muted-foreground">{r.why(x.s, F) || placeOf(x.s.code)}</span>
        <span className="relative mt-2 block h-2 rounded-full bg-fu-track-soft">{lo < 0 ? <i className="absolute inset-y-[-3px] w-px bg-fu-line-strong" style={{ left: ((0 - lo) / W) * 100 + "%" }} /> : null}<i className="absolute inset-y-0 rounded-full" style={{ left: ((Math.min(0, x.v) - lo) / W) * 100 + "%", width: Math.max(0.8, (Math.abs(x.v) / W) * 100) + "%", background: x.v < 0 ? "var(--fu-axis)" : BLUE }} />{food ? <i className="absolute inset-y-[-3px] w-[2.5px] bg-foreground" style={{ left: "calc(" + ((LINE - lo) / W) * 100 + "% - 1.25px)" }} /> : null}</span></span>
      <b className="whitespace-nowrap text-[15px] font-medium tabular-nums text-foreground">{r.fmt(x.v)}</b></button></li>)}</ol> : <None t="Not in yet for these stores" />}
    {R.length > 15 ? <button type="button" onClick={() => setAll(!all)} className="mt-auto h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + R.length + " stores"}</button> : null}
    {L.length > R.length && !(food && !FOOD_ALL) ? <p className="pt-2 text-[14px] text-muted-foreground">{L.length - R.length} {L.length - R.length === 1 ? "store isn't" : "stores aren't"} ranked: not enough on file for this number.</p> : null}
    {food && FOOD_ALL ? <p data-food-book className="pt-2 text-[14px] leading-snug text-muted-foreground">The dark line is 28%. {BOOK}</p> : null}</Card>;
}

export function Home() {
  useS(); const all = S.scope.type === "all", codes = ids(), sub = TABS.some((t) => t.k === S.sub) ? S.sub : "", [rankBy, setRankBy] = React.useState(RANKS[0].l), foodRank = sub === "ranks" && rankBy === "Food bought";
  // the short list first. Food cost and vendor prices are read from the bills one at a time, and only on the screens that show them
  const { w, dn, pr, fd, latest, asked } = useWorth({ months: sub === "" || sub === "worth" || sub === "food" || foodRank, stores: sub === "worth" || sub === "food" || foodRank, prices: sub === "worth" });
  const short = !!w.d && (!latest || !!dn.d || !!dn.err), key = S.day + "|" + S.scope.type + S.scope.value;
  const L = React.useMemo(() => (short ? looks(w.d, dn.d, pr.d, fd.d, codes, all) : []), [short, w.d, dn.d, pr.d, fd.d, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = <SubTabs page="home" cur={sub} tabs={TABS} />;
  if (!H.LATEST) return <Page title="Home" sub="Read from Crunchtime"><Card><None t="No sales days are on file yet." /></Card></Page>;
  const d = w.d && w.d.day ? w.d : null, h = d ? headFor(d, codes, all) : null, on = new Set(codes), St = d ? d.stores.filter((s) => on.has(s.code)) : [], missing = d ? d.missing.filter((m) => on.has(m.code)) : [];
  const day = wd(S.day, "long"), g1 = h ? chgOf(h.dayWeek) : null, g2 = h ? chgOf(h.dayYear) : null;
  const ot: Record<string, { n: number; ot: number }> = {}; for (const x of St) if (x.labor && x.labor.hours > 0 && x.state) { const q = (ot[x.state] ||= { n: 0, ot: 0 }); q.n++; q.ot += x.labor.ot; }
  const noOt = Object.keys(ot).filter((q) => ot[q].n >= 3 && ot[q].ot === 0).sort().map((q) => STATE[q] || q);
  const lede = h && h.net != null ? day + ", " + mdY(S.day) + (all ? "" : ", " + scopeLabel()) + ". Sales were " + money(h.net) + " at " + num(h.stores) + " stores" + (g1 != null ? ", " + upDown(g1) + " the " + day + " before" : "") + (g2 != null ? (g1 != null ? " and " : ", ") + upDown(g2) + " the same " + day + " a year ago" : "") + "." : day + ", " + mdY(S.day) + (all ? "" : ", " + scopeLabel());
  const waitFood = FOOD_ALL && !(fd.d && fd.d.stores) && !fd.err, waitPrices = all && !pr.d && !pr.err, busy = sub === "worth" && (waitFood || waitPrices) ? "Still working out " + [waitFood ? "food cost by store" : "", waitPrices ? "vendor prices" : ""].filter(Boolean).join(" and ") + " from the bills. They join the list when they are in." : "";
  const rest = [!asked.stores ? "Food cost by store" : "", all && !asked.prices ? "vendor prices" : ""].filter(Boolean).join(" and "), restLine = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) + (rest.includes(" and ") ? " are not in this short list." : (rest.startsWith("F") ? " is" : " are") + " not in this short list.") : "";
  return <Page title="Home" sub={lede} tabs={tabs}>
    {w.err && !d ? <Card><None t={w.err} /><Button variant="outline" size="sm" className="self-center" onClick={w.again}>Try again</Button></Card> : !d || !h ? <><Wait h={innerWidth < 768 ? 520 : 330} /><Wait h={340} /></> :
      sub === "worth" ? <WorthTab L={L} ready={short} w={d} missing={missing} busy={busy} /> :
      sub === "ranks" ? <RanksTab w={d} L={St} fd={fd.d} day={S.day} by={rankBy} setBy={setRankBy} /> :
      sub === "food" ? <FoodTab fd={fd.d} err={fd.err} again={fd.again} day={S.day} on={on} all={all} /> : <>
        <Changed h={h} w={d} noOt={noOt} />
        <WorthCard L={L} ready={short} err="" again={w.again} rest={restLine} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><Movers w={d} L={St} /><FoodCard fd={fd.d} err={fd.err} day={S.day} on={on} all={all} /></div>
        <Missing w={d} missing={missing} />
        <Note>Read from Crunchtime, which has each day the morning after. Today as it happens is on the Today page. Nothing here is a grade: only food cost has a target, and every other number is a store against its own history or against the middle store.</Note>
      </>}
  </Page>;
}
