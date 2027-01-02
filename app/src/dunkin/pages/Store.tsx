// One store, one story, top to bottom: where it stands among the stores and why, what is worth a look, then sales, checks,
// labor, food cost, donuts, prices, cash and the kitchen screen. Each part says what it is held against and links to its page.
// Store totals only. Nothing is judged except next to the owner's food cost line, and that is not colored yet.
import * as React from "react";
import { BLUE, Columns, Trend } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Card, Empty, Insight, Legend, Page, Pager, See, Seg, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, cents, go, hasOt, hrs, md, mdY, money, num, otOnly, otWhy, range, scoped, set, useAsk, usePeriod, useS, wd, where } from "@/dunkin/core";
import { SETTLING, useSettling } from "@/dunkin/visits";
import { Fixed, Part as PartTag, PeriodHead, PeriodLine } from "@/dunkin/PeriodCards";
import { StoreCash, StorePlaces, placeOn, useStorePeriod } from "@/dunkin/PeriodStores";
import { periodLooks } from "@/dunkin/periodLooks";
import { Meter, Move, None, Oops, Wait } from "@/dunkin/parts";
import { StoreUse } from "@/dunkin/pages/Use";
import { StoreDonutOrders } from "@/dunkin/pages/DonutOrders";
import { StoreEarn } from "@/dunkin/pages/DonutMoney";
import { StoreProfit } from "@/dunkin/pages/Profit";
import { LaborTime } from "@/dunkin/LaborTime";
import { ClockTag } from "@/dunkin/clock";
import { StoreReviews } from "@/dunkin/reviews/parts";
import { fact, useWeather } from "@/dunkin/weatherparts";
import { StoreAhead, SurpriseLine } from "@/dunkin/forecastparts";
import { StoreSlip, StoreStreak } from "@/dunkin/streakparts";
import { FoodBar, LookRow } from "@/dunkin/pages/Home";
import { StoreOrder } from "@/dunkin/pages/Order";
import { StoreInsights } from "@/dunkin/money/parts";
import { StoreGoals } from "@/dunkin/goalparts";
import { StoreHoursCard, useHours } from "@/dunkin/storehours";
import { StoreQuestions } from "@/dunkin/money/questions";
import { StoreDo } from "@/dunkin/storeactions";
import { StoreMonths, type CM, type SM } from "@/dunkin/pages/Months";
import { BOOK, LINE, checkChg, checkOf, compPct, foodAt, holIn, laborPct, laborPct7, looks, middle, monthName, otPremium, pc1, rankIn, signed, span, txChg, priceOf, useStoreWorth, voidPct, whySales, yearChg, type Look, type WStore, type Worth } from "@/dunkin/worth";

type Kitchen = { columns?: string[]; rows?: any[][]; from?: string | null; to?: string | null; under_seconds?: number };
const READS: Record<string, [string, string]> = { believable: ["Reads as a service time", "Under 5 minutes on most days, which reads as a service time."], "cleared late": ["Screen cleared late", "The screen is cleared late at this store, so this is not a service time."], "no expediter time": ["No expediter time", "No expediter time on file for this store."] };
const mmss = (s: number | null) => (s == null || !isFinite(s) ? "Not in yet" : Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s");
const place = (r: { at: number; of: number } | null) => (r ? "No. " + r.at + " of " + r.of : null);
const Part = ({ t, sub, tags, info, to, children }: { t: string; sub?: React.ReactNode; tags?: React.ReactNode; info?: Why[]; to?: { l: string; run: () => void }; children: React.ReactNode }) => <Card title={t} sub={sub} tags={tags} info={info} right={to ? <See label={t + ": " + to.l} onClick={to.run}>{to.l}</See> : null}>{children}</Card>;
const Four = ({ children }: { children: React.ReactNode }) => <Tiles n={4}>{children}</Tiles>;
const Pulse = () => <div role="status" aria-label="Loading" className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />;
const Later = ({ s }: { s: string }) => <None icon="clock" t="Not in yet" s={s} />;

/** What the short list would be while a longer stretch is showing: nothing on this page reads it then */
const NOTHING = { allowed: true, day: null, last: null, head: { cmp: {} }, items: [], missing: [], stores: [], kinds: {} } as unknown as Worth;
export function Store() {
  useS(); const id = S.sub, s = H.by[id], day = S.day, v = usePeriod(), long = v.k !== "day" && !!s, /* a longer stretch has its own answer, then the same reads follow it one at a time */ { one, all } = useStorePeriod(long && v.have.length ? v : null, id), ready = !long || !!all || !!one.err || !v.have.length, { w, dn, fd, sq, latest, next: worthIn } = useStoreWorth(s && ready ? id : null, long), wx = useWeather(!!s && worthIn, id), sky = wx.by, /* the weather before the rest: one read at a time */ settled = worthIn && (!!wx.d || !!wx.err), [m, setM] = React.useState("Sales"), [laborIn, setLaborIn] = React.useState(""), here = id + "|" + day;
  // then labor over time, and the kitchen screen once that has answered: one read at a time
  const mine = useSettling(null, day || null, !!s && !long).find((r) => r.code === id);
  const kq = useAsk<Kitchen>("dunkin_orc_kitchen", s && day && settled && laborIn === here ? { p_from: long ? v.from : addD(day, -27), p_to: long ? v.to : day, p_under: 300 } : null);
  // then Oracle's months for this store, then how people order: still one read at a time
  // the store's months: Crunchtime's first (the only ones shown as fact), then Oracle's to fill what Crunchtime does not hold in both years
  const cmq = useAsk<CM>("dunkin_years", s && (kq.d || kq.err) ? { p_what: "months", p_store: id } : null), mq = useAsk<SM>("dunkin_orc_store_months", s && (cmq.d || cmq.err) ? { p_code: id } : null);
  const open24 = useHours().all;
  if (!s) return <Page title="Store"><Card><Empty icon="store" t="That store isn't on file" /></Card></Page>;
  const all24 = open24.has(id), list = scoped().some((x) => x.code === id) ? scoped() : H.stores, at = list.findIndex((x) => x.code === id), next = (n: number) => go("store", list[(at + n + list.length) % list.length].code);
  const title = <span className="flex items-center gap-2"><IconButton icon="arrow-left" label="Home" onClick={() => go("home")} className="mr-1 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{s.short}</span></span>, right = <><Button size="sm" variant="outline" onClick={() => go("stores", id)}>Day view</Button>{list.length > 1 ? <Pager at={at} of={list.length} what="store" on={next} /> : null}</>;
  const d = long ? NOTHING : w.d && w.d.day ? w.d : null;
  if (!d) return <Page title={title} sub={where(s)} right={right}>{w.err ? <Oops t={w.err} again={w.again} /> : <><Wait h={150} /><Wait h={330} /><Wait h={260} /></>}</Page>;
  const All = d.stores, x: WStore | undefined = All.find((q) => q.code === id), f = foodAt(fd.d, day), fs = fd.d && f ? (fd.d.stores || []).find((q) => q.code === id) : undefined;
  const yr = x ? yearChg(x.year, 14) : null, yr7 = x ? yearChg(x.year7, 4) : null, b7 = x && x.before7 && x.before7.prev > 0 ? (x.before7.cur / x.before7.prev - 1) * 100 : null, lp = x ? laborPct(x) : null, lp7 = x ? laborPct7(x) : null, ck = x ? checkOf(x) : null;
  const rYr = rankIn(All, (q) => yearChg(q.year, 14), id), rNet = rankIn(All, (q) => q.net, id), rLab = rankIn(All, laborPct, id), otHere = hasOt(id), rOt = rankIn(All, (q) => (q.labor && hasOt(q.code) ? q.labor.ot : null), id), rCk = rankIn(All, checkOf, id);
  const midYr = middle(All.map((q) => yearChg(q.year, 14))), midLab = middle(All.map(laborPct)), midVoid = middle(All.map(voidPct)), midComp = middle(All.map(compPct)), why = x ? whySales(x.year) : "";
  const PL = long && one.d ? periodLooks(one.d, [id]) : [], spot = long && all ? placeOn(all, id, (c) => (all.stores.cur[c].days ? all.stores.cur[c].net : null)) : null, L: Look[] = long ? [] : looks(d, dn.d, null, fd.d, [id], false), ps = sq.d?.steps, pw = sq.d?.window, dz = dn.d?.stores?.[id], hol = long ? [] : holIn(d), cm = d.head.cmp.month_year, c7 = d.head.cmp.week_year;
  // day by day, from the days kept in the browser
  const ds = range(addD(day, -27), 28).filter((q) => H.sales[q]), val = (q: string): number | null => { const a = H.sales[q]?.[id], c = H.checks[q]?.[id]; return m === "Sales" ? (a ? a[0] : null) : c ? c[0] : null; }, shown = ds.filter((q) => val(q) != null), fm = (v: number) => (m === "Sales" ? k(v) : num(v));
  // kitchen screen
  const K = kq.d, C = K?.columns || [], ci = (n: string) => C.indexOf(n), kr = K && ci("store") >= 0 ? (K.rows || []).find((r) => r[ci("store")] === id) : undefined;
  const months = fd.d && fs ? (fd.d.store_months || []).map((mo, i) => ({ mo, food: fs.food_pct[i], both: fs.food_paper_pct[i], all: fs.purchases_pct[i], net: fs.net[i] })).filter((q) => q.both != null).slice(-6) : [], fm0 = f && fs ? { food: fs.food_pct[f.i], both: fs.food_paper_pct[f.i], all: fs.purchases_pct[f.i], net: fs.net[f.i] } : null;
  const prem = x ? otPremium(x) : null;
  const cleared = kr ? READS[String(kr[ci("reading")] || "")] : undefined, trend28 = range(addD(day, -27), 28).map((q) => H.sales[q]?.[id]?.[0] ?? null), holLine = hol.length ? hol.join(" and ") + (hol.length === 1 ? " is" : " are") + " in the last 7 days" : "";
  const os = x && x.over_short && x.over_short.keyed_days ? x.over_short : null, upTo = "the 28 days to " + wd(day) + ", " + mdY(day);
  return <Page title={title} sub={where(s) + (long ? ". " + v.label : "")} right={right} tags={rYr && yr != null ? <Tag icon="store">No. {rYr.at} of {rYr.of} on growth</Tag> : undefined} info={[!long && ["Where it stands", rYr && yr != null ? "No. " + rYr.at + " of " + rYr.of + " stores on sales against a year ago: " + signed(yr) + " over 28 days" + (why ? ", " + why : "") + "." : x && x.net ? money(x.net) + " in the 28 days to " + md(day) + "." : "No sales on file for the 28 days to " + md(day) + "."], ["Source", "Read from Crunchtime, the vendors' bills and Oracle. Store totals only: nothing here is about any one person."], ["No grades", "Only food cost has a target; every other number is this store against its own history or the middle store."]]}>
    <StoreDo key={"do" + id} code={id} settled={settled} />
    {!long ? null : !v.have.length ? <Card><Later s={"Nothing is on file for " + v.label + "."} /></Card> : !one.d ? one.err ? <Oops t={one.err} again={one.again} /> : <><Wait h={330} /><Wait h={260} /></> : <>
      <PeriodHead v={v} d={one.d} codes={[id]} place={spot ? <Tag icon="store">No. {spot.at} of {spot.of} on sales</Tag> : undefined} />
      <PeriodLine v={v} d={one.d} /></>}
    {long ? null : <Part t="Sales" sub={"28 days to " + wd(day) + ", " + md(day)} tags={hol.length ? <Tag icon="calendar">Holiday week</Tag> : undefined} to={{ l: "Years", run: () => go("stores", "years") }} info={["Net sales for " + upTo + ", against the same weekdays a year ago.", x && x.year && yr != null && ["A year ago", money(x.year.cur) + " against " + money(x.year.prev) + " over the " + x.year.days + " days both years have sales" + (cm ? ", " + span(cm.was_from, cm.was_to) + " a year ago" : "") + "." + (why ? " What moved it: " + why + "." : "")], midYr != null && ["Middle store", signed(midYr) + " against a year ago. Half the stores are above it and half below."], !!hol.length && !!c7 && ["Holiday", hol.join(" and ") + " fall in the last 7 days, on different weekdays than a year ago."], ["Place", "No. 1 is the biggest."]]}>
      {x && x.net ? <Four>
        <Tile l="Sales, 28 days" v={money(x.net)} d={place(rNet)} trend={trend28} />
        <Tile l="On a year ago" v={yr == null ? (mine ? SETTLING : "Not in yet") : signed(yr)} d={yr == null ? (mine ? (mine.sales == null ? "no year ago yet" : signed(mine.sales) + " on its opening weeks") : "that stretch isn't on file") : midYr != null ? "middle store " + signed(midYr) : null} />
        <Tile l="Last 7 days" v={x.week ? money(x.week.net) : "Not in yet"} d={yr7 == null ? null : signed(yr7) + " on a year ago"} />
        <Tile l="On the 7 days before" v={b7 == null ? "Not in yet" : signed(b7)} d={x.before7 ? "from " + money(x.before7.prev) : null} /></Four> : <None t="No sales on file for these 28 days" />}</Part>}

    <StoreStreak key={"st" + id} code={id} />
    {settled ? <StoreGoals key={"go" + id} code={id} /> : null}

    {settled ? <StoreHoursCard key={"hr" + id} code={id} /> : null}
    {settled ? <StoreInsights key={"in" + id} code={id} tag={long} /> : null}
    {settled ? <StoreQuestions key={"q" + id} code={id} /> : null}

    {long ? null : <Card title="Day by day" sub={"28 days to " + md(day)} info={["The days on file in " + upTo + ". The darker bar is the day picked; tap a bar to move to it."]} right={<Seg o={["Sales", "Checks"]} v={m} on={setM} />}>
      {shown.length ? <Columns height={200} name={m} fmt={fm} sel={shown.indexOf(day)} onSel={(i) => { if (shown[i]) set({ day: shown[i] }); }} data={shown.map((q) => ({ l: wd(q).slice(0, 1), l2: Number(q.slice(8)) % 7 === 1 || q === shown[0] ? String(Number(q.slice(8))) : "", t: wd(q) + ", " + md(q) + fact(sky, q), v: val(q)!, f: m === "Sales" ? money(val(q)) : num(val(q)) + " checks" }))} /> : <None t={m + " isn't on file for these days"} />}</Card>}

    {latest ? <StoreAhead key={"ah" + id} code={id} ok={worthIn} /> : null}

    {long && one.d ? <><Part t="Worth a look here" sub={"Against itself, " + v.label} tags={<PartTag v={v} d={one.d} labor />} to={{ l: "All stores", run: () => go("home", "worth") }} info={["The store above the stretch before (" + v.prev.label + ") and above a year ago (" + v.year.label + "), both. The dollars are what it is over the higher of the two, as a week."]}>{PL.length ? <><StoreSlip code={id} /><ol>{PL.map((r) => <LookRow key={r.id} r={r} showStore={false} />)}</ol></> : <StoreSlip code={id} none={<None icon="check" t="Nothing stands out" s="It isn't above both the stretch before and a year ago on anything." />} />}</Part>
      {all ? <StorePlaces v={v} d={all} id={id} /> : <Wait h={300} />}
      <StoreCash v={v} d={one.d} id={id} /></> : null}
    {long ? null : <Part t="Worth a look here" sub="Against its own history" to={{ l: "All stores", run: () => go("home", "worth") }} info={["For " + wd(day, "long") + ", " + mdY(day) + ". The store against its own last four weeks, and what the vendors' bills show. Most dollars a week first."]}>
      {L.length || (ps && ps.totals.rises_month_cost > 0) ? <><SurpriseLine code={id} wait={!worthIn} /><StoreSlip code={id} /><ol>{L.map((r) => <LookRow key={r.id} r={r} showStore={false} />)}{ps && ps.totals.rises_month_cost > 0 ? <li className="border-t border-border first:border-t-0"><Insight icon="trending-up" t={num(ps.totals.rises) + " vendor " + (ps.totals.rises === 1 ? "price" : "prices") + " stepped up"} sub="The list is further down" v={money(ps.totals.rises_month_cost)} vsub="a month" tag="Estimate" /></li> : null}</ol></> : <StoreSlip code={id} none={<None icon="check" t="Nothing stands out" s="Against this store's own last four weeks." />} />}</Part>}

    {long ? null : <><Part t="Checks and average check" sub="28 days, and on a year ago" info={["Checks here are the registers' own daily count, the same on both sides of every comparison. A year ago is the same weekdays."]}>
      {x && x.tx ? <Four>
        <Tile l="Checks" v={num(x.tx)} d={x.days ? num(x.tx / x.days) + " a day" : null} />
        <Tile l="Average check" v={ck == null ? "Not in yet" : cents(ck)} d={place(rCk)} />
        <Tile l="Checks, on a year ago" v={txChg(x.year) == null ? "Not in yet" : signed(txChg(x.year)!)} />
        <Tile l="Avg check, on a year ago" v={checkChg(x.year) == null ? "Not in yet" : signed(checkChg(x.year)!)} /></Four> : <None t="Checks aren't on file for these 28 days" />}</Part>

    <Part t="Labor against usual" sub="Share of net sales" tags={<><ClockTag code={id} wait={!settled} />{all24 ? <Tag icon="clock">Open 24 hours</Tag> : null}</>} to={{ l: "Labor", run: () => go("labor") }} info={["Labor dollars as a share of net sales. Store totals only.", all24 && ["Open 24 hours", "It needs people on all night, when few come in. Most stores it is placed against close, so read its place with that in mind."], ["Not judged", "No labor target is set: the store is shown against its own last four weeks and the middle store."], x && x.labor && x.labor.hours > 0 && ["Sales an hour", cents(x.labor.net / x.labor.hours) + " of sales for each hour worked."], !!holLine && ["Holiday", holLine + ", and a slow day pushes the share up."], ["Place", "Among the stores, over the 28 days to " + md(day) + ". No. 1 is the highest share, or the most overtime. The middle store has half the stores above it and half below."], otWhy(H.stores.map((q) => q.code)), prem && ["Half-time", "About " + money(prem.usd) + ": an estimate from the store's own cost an hour. Payroll would give the real figure."]]}>
      {x && x.labor ? <Four>
        <Tile l="Labor, 7 days" v={lp7 == null ? "Not in yet" : pc1(lp7)} d={x.week?.labor_usual != null ? "usual " + pc1(x.week.labor_usual) : null} />
        <Tile l="Place on labor" v={place(rLab) || "Not in yet"} d={lp == null ? null : pc1(lp) + (midLab != null ? ", middle " + pc1(midLab) : "")} />
        <Tile l="Overtime, 7 days" v={!otHere ? "None on file" : x.week?.ot != null ? hrs(x.week.ot) + " h" : "Not in yet"} d={prem ? money(prem.usd) + ", estimate" : null} />
        <Tile l="Place on overtime" v={!otHere ? "None on file" : place(rOt) || "Not in yet"} d={!otHere ? null : hrs(x.labor.ot) + " h in 28 days" + (otOnly(H.stores.map((q) => q.code)) ? ", " + otOnly(H.stores.map((q) => q.code)) : "")} /></Four> : <None t="No clock-ins on file for these 28 days" />}</Part></>}

    {settled ? <LaborTime key={"lt" + id} store={id} onSettled={() => setLaborIn(here)} /> : <Wait h={420} />}

    {settled && laborIn === here ? <StoreReviews key={"rv" + id} code={id} /> : null}

    <Part t={"Food cost" + (f ? ", " + monthName(f.m.month, false) : "")} sub="Share of sales" tags={<>{long && v.k !== "month" ? <Fixed>By month</Fixed> : null}<Tag>What was bought</Tag>{dz && f && Number(f.m.donut_kitchen) === 0 ? <Tag>Donuts left out, reads low</Tag> : null}</>} to={{ l: "All stores", run: () => go("home", "food") }} info={["Every vendor's bills in the month over that month's sales, next to the owner's 28% line. A month with one more delivery reads high.", BOOK, fd.d?.used_note && fd.d.used_note !== BOOK ? fd.d.used_note : "", ["Why no color", "The owner has not said whether 28% counts paper, so neither is colored."], dz && f && Number(f.m.donut_kitchen) === 0 && ["Donuts left out", "The donut kitchen delivers to this store, but none of its bills are in Crunchtime for " + monthName(f.m.month) + ". So this month's food cost leaves the donuts out and reads low."], months.length > 1 && ["Month by month, food and with paper", months.map((q) => monthName(q.mo, false) + " " + (q.food == null ? "not in" : pc1(q.food)) + " / " + pc1(q.both!)).join(", ") + "."]]}>
      {!fd.d ? (fd.err ? <Later s="Food cost didn't load." /> : <Pulse />) : fm0 && fm0.both != null ? <>
        <Four><Tile l="Food" v={fm0.food == null ? "Not in yet" : pc1(fm0.food)} /><Tile l="Food and paper" v={pc1(fm0.both)} /><Tile l="All bills" v={fm0.all == null ? "Not in yet" : pc1(fm0.all)} /><Tile l="The owner's line" v={LINE + "%"} /></Four>
        <div className="mt-4"><FoodBar food={fm0.food} both={fm0.both} /><div className="mt-2"><Legend items={[[BLUE, "Food"], ["color-mix(in srgb, " + BLUE + " 38%, transparent)", "Paper on top"], ["var(--fu-ink)", "28% line", "line"]]} /></div></div>
        {months.length > 2 ? <div className="mt-4 border-t border-border pt-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-[14px] text-muted-foreground">Month by month</p><Legend items={[[BLUE, "Food"], ["#a6a6a6", "With paper"], ["var(--fu-ink)", "28%", "dash"]]} /></div><Trend height={170} labels={months.map((q) => monthName(q.mo, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} series={[{ n: "Food", v: months.map((q) => q.food) }, { n: "With paper", v: months.map((q) => q.both), color: "#a6a6a6" }, { n: "The 28% line", v: months.map(() => LINE), dash: true, thin: true, color: "var(--fu-ink)" }]} /></div> : null}</> : <Later s="This store has no month with whole sales and bills on file." />}</Part>

    <StoreProfit key={"pf" + id} code={id} ok={!!mq.d || !!mq.err} />

    <StoreUse key={"us" + id} code={id} ok={!!mq.d || !!mq.err} />

    <Part t="Donuts rung up" sub={dn.d && dn.d.from && dn.d.to ? md(dn.d.from) + " to " + md(dn.d.to) : "The latest days with items on file"} tags={dz ? <Tag>Upper limit</Tag> : undefined} to={{ l: "Donuts", run: () => go("donuts", "rung") }} info={["Share of what the donut kitchen delivered that was rung up under any button" + (dz ? ", over " + dz.days + " days" : "") + ". The line on each bar is the middle store.", ["Upper limit", "What was not rung up is an upper limit, not a count of anything thrown out: pieces given away or sampled are in it. The dollars are at the kitchen's price, with Munchkins."]]}>
      {!latest ? <None icon="calendar" t="Only for the latest days on file" s="Pick the latest day, or a stretch that ends on it." /> : !dn.d ? (dn.err ? <Later s="It didn't load." /> : <Pulse />) : dz ? <>
        <div className="mb-4 grid gap-x-8 gap-y-3 sm:grid-cols-2"><Meter l="Donuts" t={dz.donut_pct == null ? "Not in yet" : pc1(dz.donut_pct)} v={dz.donut_pct || 0} max={100} mark={dn.d.donut_middle ?? undefined} markL={dn.d.donut_middle != null ? "middle store " + pc1(dn.d.donut_middle) : undefined} /><Meter l="Munchkins" t={dz.munchkin_pct == null ? "Not in yet" : pc1(dz.munchkin_pct)} v={dz.munchkin_pct || 0} max={100} mark={dn.d.munchkin_middle ?? undefined} markL={dn.d.munchkin_middle != null ? "middle store " + pc1(dn.d.munchkin_middle) : undefined} /></div>
        <Tiles n={2}><Tile l="Donuts not rung up" v={dz.donuts_left == null ? "Not in yet" : num(dz.donuts_left)} d={dz.donuts_delivered != null ? "of " + num(dz.donuts_delivered) : null} /><Tile l="At the kitchen's price" v={dz.donut_left_cost == null ? "Not in yet" : money((dz.donut_left_cost || 0) + (dz.munchkin_left_cost || 0))} d="with Munchkins" /></Tiles></> : <None t="Not on the donut kitchen's sign-in" s="So there is nothing to compare." />}</Part>

    <StoreEarn code={id} p={v} ok={!!mq.d || !!mq.err} />
    <StoreDonutOrders code={id} ok={!!mq.d || !!mq.err} />

    <Part t="Vendor prices that stepped" sub={pw ? md(pw.from) + " to " + md(pw.to) : undefined} tags={<Tag>Estimate</Tag>} to={{ l: "Prices", run: () => go("prices") }} info={["From this store's bills" + (pw ? ", " + span(pw.from, pw.to) : "") + ", against its own earlier price.", ["A step", "A price 1% or more away from this store's own earlier price on every delivery since."], ["Dollars a month", "An estimate: the step times what the store bought in the latest 28 days. They hold only if the price and the volume hold."]]}>
      {!sq.d ? (sq.err ? <Later s="Prices didn't load." /> : <Pulse />) : ps && (ps.rises.length || ps.falls.length) ? <>
        <Tiles n={2}><Tile l="Stepped up" v={num(ps.totals.rises)} d={"about " + money(ps.totals.rises_month_cost) + " a month"} /><Tile l="Stepped down" v={num(ps.totals.falls)} d={ps.totals.falls_month_cost < 0 ? "about " + money(-ps.totals.falls_month_cost) + " a month" : "$0 a month"} /></Tiles>
        {ps.rises.length ? <div className="mt-2">{ps.rises.slice(0, 6).map((t) => <Insight key={t.vendor + t.item} t={t.product || "Item " + t.item} sub={(t.pack ? t.pack + ", " : "") + priceOf(t.was) + " to " + priceOf(t.now) + (t.step_day ? ", " + md(t.step_day) : "")} v={"+" + Number(t.pct).toFixed(1) + "%"} vsub={money(t.month_cost) + " a month"} />)}</div> : null}</> : <None icon="check" t="No price stepped and stayed" s="On its bills in these 90 days." />}</Part>

    {long ? null : <Part t="Cash, voids and comps" sub="28 days" info={["Over or short counts only days a deposit was keyed, " + span(d.kinds.over_short?.from || addD(day, -28), d.kinds.over_short?.to || addD(day, -1)) + ".", ["Days with no deposit", "Left out: such a day reads as short by the whole day's cash, which is not cash missing. A deposit keyed late or split would also read as short. Worth a look at the store, and nothing more than that."], ["Voids and comps", "As a share of net sales, next to the middle store."], x && x.over_short ? ["Days on file", (os ? os.keyed_days : 0) + " days with a deposit keyed, of " + x.over_short.days + " with sales."] : ""]}>
      {x ? <Four>
        <Tile l="Over or short" v={os ? (Number(os.total) < 0 ? money(-Number(os.total)) + " short" : money(Number(os.total)) + " over") : "Not in yet"} d={os ? "on " + os.keyed_days + " days keyed" : "no deposit keyed"} />
        <Tile l="Days short" v={os ? os.short_days + " of " + os.keyed_days : "Not in yet"} />
        <Tile l="Voids" v={voidPct(x) == null ? "Not in yet" : voidPct(x)!.toFixed(2) + "%"} d={midVoid != null ? "middle store " + midVoid.toFixed(2) + "%" : "of sales"} />
        <Tile l="Comps" v={compPct(x) == null ? "Not in yet" : pc1(compPct(x)!)} d={midComp != null ? "middle store " + pc1(midComp) : "of sales"} /></Four> : <Later s="Nothing on file for this store." />}</Part>}

    <Part t="Time on the kitchen screen" sub={K && K.from && K.to ? md(K.from) + " to " + md(K.to) : long ? v.label : "4 weeks, from Oracle"} tags={cleared ? <Tag>{cleared[0]}</Tag> : undefined} to={{ l: "All stores", run: () => go("today", "sofar") }} info={["As Oracle reports each business day" + (K && K.from && K.to ? ", " + span(K.from, K.to) : "") + ". The middle day is the one with half the days above it and half below.", cleared && ["This store", cleared[1]], ["What it is", "How long orders stay on the screens before someone clears them; it is only a service time where each order is cleared when it is handed out."]]}>
      {!K ? (kq.err ? <Later s="Oracle's times couldn't be read just now." /> : <Pulse />) : kr ? <Four>
        <Tile l="Until cleared" v={mmss(kr[ci("median_expediter_seconds")] == null ? null : Number(kr[ci("median_expediter_seconds")]) || null)} d="middle day" />
        <Tile l="Prep screen" v={mmss(kr[ci("median_prep_seconds")] == null ? null : Number(kr[ci("median_prep_seconds")]) || null)} d="middle day" />
        <Tile l="Days under 5 min" v={kr[ci("share_of_days_under")] == null || !Number(kr[ci("days_with_expediter_time")]) ? "Not in yet" : Math.round(Number(kr[ci("share_of_days_under")]) * Number(kr[ci("days_with_expediter_time")])) + " of " + Number(kr[ci("days_with_expediter_time")])} />
        <Tile l="Days on file" v={num(Number(kr[ci("days")]) || 0) + " of " + (long ? v.days : 28)} /></Four> : <Later s={"No kitchen screen times for this store in " + (long ? v.label : "these 4 weeks") + "."} />}</Part>

    <StoreMonths id={id} q={mq} c={cmq} />
    <StoreOrder id={id} ok={!!mq.d || !!mq.err} />
    <Card className="py-1.5 sm:py-1.5"><Insight icon="calendar-check" t="Plan this store's week" sub="From its own sales and checks by hour" onClick={() => go("schedule")} /><Insight icon="calendar" t="Day view" sub="Hours, items, stock and orders" onClick={() => go("stores", id)} /></Card>
  </Page>;
}
