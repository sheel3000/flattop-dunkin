// One store, top to bottom: how it's doing (where it stands among the stores, sales, its run, food cost), what needs attention, then the detail,
// six rows that each show one number and open into their own cards. Each part says what it is held against and links to its page.
// Store totals only. Nothing is judged except next to the owner's food cost line, and that is not colored yet.
import * as React from "react";
import { Columns, GRAY, Trend } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { TabLine } from "@/components/places";
import { Card, Empty, Insight, Page, Pager, See, Seg, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, cents, go, hasOt, hrs, md, mdY, money, num, otOnly, otWhy, range, scoped, set, useAsk, usePeriod, useS, wd, where } from "@/dunkin/core";
import { SETTLING, useSettling } from "@/dunkin/visits";
import { Fixed, Part as PartTag, PeriodHead, PeriodLine } from "@/dunkin/PeriodCards";
import { StoreCash, StorePlaces, useStorePeriod } from "@/dunkin/PeriodStores";
import { total } from "@/dunkin/periodData";
import { Against } from "@/components/look";
import { moved } from "@/components/takeaway";
import { Head, Opens, Spots, standsOut, type Spot } from "@/dunkin/storeparts";
import { add as addUp, daysIn, pct as shareOfNet, whole, wholeMonths, type Months as ProfitMonths } from "@/dunkin/profit";
import { periodLooks } from "@/dunkin/periodLooks";
import { Meter, Move, None, Oops, Wait } from "@/dunkin/parts";
import { StoreUse } from "@/dunkin/pages/Use";
import { StoreDonutOrders } from "@/dunkin/pages/DonutOrders";
import { StoreEarn } from "@/dunkin/pages/DonutMoney";
import { StoreProfit } from "@/dunkin/pages/Profit";
import { LaborTime } from "@/dunkin/LaborTime";
import { HireLine } from "@/dunkin/OvertimeCost";
import { ClockTag } from "@/dunkin/clock";
import { StoreReviews } from "@/dunkin/reviews/parts";
import { StoreReviewActs } from "@/dunkin/reviews/actparts";
import { fact, useWeather } from "@/dunkin/weatherparts";
import { StoreAhead, SurpriseLine, useAhead } from "@/dunkin/forecastparts";
import { StoreSlip, StoreStreak } from "@/dunkin/streakparts";
import { LookRow } from "@/dunkin/pages/Home";
import { StoreOrder } from "@/dunkin/pages/Order";
import { StoreInsights } from "@/dunkin/money/parts";
import { StoreGoals } from "@/dunkin/goalparts";
import { StoreHoursCard, useHours } from "@/dunkin/storehours";
import { StoreQuestions } from "@/dunkin/money/questions";
import { StoreOnline } from "@/dunkin/onlineparts";
import { StoreSellMore } from "@/dunkin/sellmoreparts";
import { StorePlan } from "@/dunkin/superstarparts";
import { StoreMonths, type CM, type SM } from "@/dunkin/pages/Months";
import { BOOK, LINE, checkChg, checkOf, compPct, foodAt, holIn, laborPct, laborPct7, looks, middle, monthName, otPremium, pc1, rankIn, signed, span, txChg, priceOf, useStoreWorth, voidPct, whySales, yearChg, type Look, type WStore, type Worth } from "@/dunkin/worth";

type Kitchen = { columns?: string[]; rows?: any[][]; from?: string | null; to?: string | null; under_seconds?: number };
const READS: Record<string, [string, string]> = { believable: ["Reads as a service time", "Under 5 minutes on most days, which reads as a service time."], "cleared late": ["Screen cleared late", "The screen is cleared late at this store, so this is not a service time."], "no expediter time": ["No expediter time", "No expediter time on file for this store."] };
const mmss = (s: number | null) => (s == null || !isFinite(s) ? "Not in yet" : Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s");
const Part = ({ t, say, sub, tags, info, to, children }: { t: string; say?: string | null; sub?: React.ReactNode; tags?: React.ReactNode; info?: Why[]; to?: { l: string; run: () => void }; children: React.ReactNode }) => <Card title={t} say={say} sub={sub} tags={tags} info={info} right={to ? <See label={t + ": " + to.l} onClick={to.run}>{to.l}</See> : null}>{children}</Card>;
const Four = ({ children }: { children: React.ReactNode }) => <Tiles n={4}>{children}</Tiles>;
const Pulse = () => <div role="status" aria-label="Loading" className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />;
const Later = ({ s }: { s: string }) => <None icon="clock" t="Not in yet" s={s} />;

/** What the short list would be while a longer stretch is showing: nothing on this page reads it then */
const NOTHING = { allowed: true, day: null, last: null, head: { cmp: {} }, items: [], missing: [], stores: [], kinds: {} } as unknown as Worth;
/** The four parts of a store's page. Stepping to the next store keeps the one that is open; coming from anywhere else starts at the plan */
const TABS = ["Plan", "Selling", "Numbers", "Detail"];
let open0 = { tab: TABS[0], left: -1e9 };
function useTab(): [string, (t: string) => void] { const [tab, setTab] = React.useState(() => (performance.now() - open0.left < 600 ? open0.tab : TABS[0])); React.useEffect(() => { open0.tab = tab; return () => { open0 = { tab, left: performance.now() }; }; }, [tab]); return [tab, setTab]; }
export function Store() {
  useS(); const [tab, setTab] = useTab(), id = S.sub, warn = useAsk<{ alerts?: unknown[] }>("dunkin_sellmore", H.by[id] ? { p_store: id } : null).d?.alerts?.length, s = H.by[id], day = S.day, v = usePeriod(), long = v.k !== "day" && !!s, /* a longer stretch has its own answer, then the same reads follow it one at a time */ { one, all } = useStorePeriod(long && v.have.length ? v : null, id), ready = !long || !!all || !!one.err || !v.have.length, { w, dn, fd, sq, latest, next: worthIn } = useStoreWorth(s && ready ? id : null, long), wx = useWeather(!!s && worthIn, id), sky = wx.by, /* the weather before the rest: one read at a time */ settled = worthIn && (!!wx.d || !!wx.err), [m, setM] = React.useState("Sales"), [on, setOn] = React.useState<Record<string, boolean>>({}), /* the rows of the detail that are open. They stay open from one store to the next */ row = (n: string) => ({ on: !!on[n], set: (x: boolean) => setOn((o) => ({ ...o, [n]: x })) });
  // what a closed row shows, one read after another: the forecast, Google's rating, what is left. What a row holds is asked for once it is open
  const mine = useSettling(null, day || null, !!s && !long).find((r) => r.code === id);
  const kq = useAsk<Kitchen>("dunkin_orc_kitchen", s && day && settled && on.guests ? { p_from: long ? v.from : addD(day, -27), p_to: long ? v.to : day, p_under: 300 } : null);
  const aq = useAhead(!!s && worthIn, id), rvq = useAsk<{ rating?: number | null; count?: number | null; listed?: boolean }>("dunkin_reviews", s && settled ? { p_what: "store", p_store: id } : null), pfq = useAsk<ProfitMonths>("dunkin_profit_months", s && settled && (rvq.d || rvq.err) ? { p_store: id } : null);
  // the store's months: Crunchtime's first (the only ones shown as fact), then Oracle's to fill what Crunchtime does not hold in both years
  const cmq = useAsk<CM>("dunkin_years", s && settled && on.sales ? { p_what: "months", p_store: id } : null), mq = useAsk<SM>("dunkin_orc_store_months", s && (cmq.d || cmq.err) ? { p_code: id } : null);
  const open24 = useHours().all;
  if (!s) return <Page title="Store"><Card><Empty icon="store" t="That store isn't on file" /></Card></Page>;
  const all24 = open24.has(id), list = scoped().some((x) => x.code === id) ? scoped() : H.stores, at = list.findIndex((x) => x.code === id), next = (n: number) => go("store", list[(at + n + list.length) % list.length].code);
  const title = <span className="flex items-center gap-2"><IconButton icon="arrow-left" label="Home" onClick={() => go("home")} className="mr-1 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{s.short}</span></span>, right = <><Button size="sm" variant="outline" onClick={() => go("stores", id)}>Day view</Button>{list.length > 1 ? <Pager at={at} of={list.length} what="store" on={next} /> : null}</>;
  const d = long ? NOTHING : w.d && w.d.day ? w.d : null;
  if (!d) return <Page title={title} sub={where(s)} right={right}>{w.err ? <Oops t={w.err} again={w.again} /> : <><Wait h={150} /><Wait h={330} /><Wait h={260} /></>}</Page>;
  const All = d.stores, x: WStore | undefined = All.find((q) => q.code === id), f = foodAt(fd.d, day), fs = fd.d && f ? (fd.d.stores || []).find((q) => q.code === id) : undefined;
  const yr = x ? yearChg(x.year, 14) : null, yr7 = x ? yearChg(x.year7, 4) : null, b7 = x && x.before7 && x.before7.prev > 0 ? (x.before7.cur / x.before7.prev - 1) * 100 : null, lp = x ? laborPct(x) : null, lp7 = x ? laborPct7(x) : null, ck = x ? checkOf(x) : null;
  const otHere = hasOt(id), rYr = rankIn(All, (q) => yearChg(q.year, 14), id);
  const midVoid = middle(All.map(voidPct)), midComp = middle(All.map(compPct)), why = x ? whySales(x.year) : "";
  const PL = long && one.d ? periodLooks(one.d, [id]) : [], L: Look[] = long ? [] : looks(d, dn.d, null, fd.d, [id], false), ps = sq.d?.steps, pw = sq.d?.window, dz = dn.d?.stores?.[id], hol = long ? [] : holIn(d), cm = d.head.cmp.month_year, c7 = d.head.cmp.week_year;
  // day by day, from the days kept in the browser
  const ds = range(addD(day, -27), 28).filter((q) => H.sales[q]), val = (q: string): number | null => { const a = H.sales[q]?.[id], c = H.checks[q]?.[id]; return m === "Sales" ? (a ? a[0] : null) : c ? c[0] : null; }, shown = ds.filter((q) => val(q) != null), fm = (v: number) => (m === "Sales" ? k(v) : num(v));
  // kitchen screen
  const K = kq.d, C = K?.columns || [], ci = (n: string) => C.indexOf(n), kr = K && ci("store") >= 0 ? (K.rows || []).find((r) => r[ci("store")] === id) : undefined;
  const months = fd.d && fs ? (fd.d.store_months || []).map((mo, i) => ({ mo, food: fs.food_pct[i], both: fs.food_paper_pct[i], all: fs.purchases_pct[i], net: fs.net[i] })).filter((q) => q.both != null).slice(-6) : [], fm0 = f && fs ? { food: fs.food_pct[f.i], both: fs.food_paper_pct[f.i], all: fs.purchases_pct[f.i], net: fs.net[f.i] } : null;
  const prem = x ? otPremium(x) : null;
  const cleared = kr ? READS[String(kr[ci("reading")] || "")] : undefined, holLine = hol.length ? hol.join(" and ") + (hol.length === 1 ? " is" : " are") + " in the last 7 days" : "";
  const os = x && x.over_short && x.over_short.keyed_days ? x.over_short : null, upTo = "the 28 days to " + wd(day) + ", " + mdY(day);
  // where it stands: every store's number, this one's and the middle store's
  const spot = (q: { k: string; l: string; on: string; get: (z: WStore) => number | null; fmt: (v: number) => string; only?: string; run?: () => void }): Spot => { const pts = All.map((z) => ({ id: z.code, n: H.by[z.code]?.short || z.code, v: q.get(z) })).filter((z): z is { id: string; n: string; v: number } => z.v != null); return { ...q, id, pts, mid: middle(pts.map((z) => z.v)) }; }, ot1 = otOnly(H.stores.map((q) => q.code)), hour28 = (n: number) => hrs(n) + " h";
  const stands: Spot[] = x ? [spot({ k: "net", l: "Sales", on: "sales", get: (q) => q.net, fmt: money, run: () => go("stores") }), spot({ k: "yr", l: "Sales on a year ago", on: "growth", get: (q) => yearChg(q.year, 14), fmt: signed, run: () => go("stores", "years") }), spot({ k: "lab", l: "Labor, share of sales", on: "labor", get: laborPct, fmt: pc1, run: () => go("labor") }), ...(otHere ? [spot({ k: "ot", l: "Overtime", on: "overtime", get: (q) => (q.labor && hasOt(q.code) ? q.labor.ot : null), fmt: hour28, only: ot1 || undefined, run: () => go("labor", "overtime") })] : []), spot({ k: "ck", l: "Average check", on: "average check", get: checkOf, fmt: cents, run: () => go("stores", "compare") })] : [];
  // what the closed rows say
  const week7 = aq.d?.weeks?.["7"], pm = pfq.d ? wholeMonths(pfq.d).map(([mo, l]) => ({ mo, r: l[0] })).filter((q) => whole(q.r, daysIn(q.mo)) && q.mo <= day.slice(0, 7)).pop() : undefined, left = pm ? addUp([pm.r]) : null, T = long && one.d ? total(one.d, [id]) : null, wait = (q: { d: unknown; err: string }, ok: boolean) => (ok && !q.d && !q.err ? undefined : null), foodWord = f ? monthName(f.m.month, false) : "";
  return <Page title={title} sub={where(s) + (long ? ". " + v.label : "")} right={right} tabs={<TabLine label="Parts of this store" items={TABS.map((l) => ({ k: l, l, n: l === "Selling" ? warn || undefined : undefined, on: l === tab, run: () => setTab(l) }))} />} info={[!long && ["Where it stands", rYr && yr != null ? "No. " + rYr.at + " of " + rYr.of + " stores on sales against a year ago: " + signed(yr) + " over 28 days" + (why ? ", " + why : "") + "." : x && x.net ? money(x.net) + " in the 28 days to " + md(day) + "." : "No sales on file for the 28 days to " + md(day) + "."], ["Source", "Read from Crunchtime, the vendors' bills and Oracle. Store totals only: nothing here is about any one person."], ["No grades", "Only food cost has a target; every other number is this store against its own history or the middle store."]]}>
    {tab === "Plan" ? <StorePlan key={"do" + id} code={id} /> : null}
    {tab === "Selling" ? <><StoreSellMore key={"sm" + id} code={id} /><StoreOnline code={id} /></> : null}
    {tab === "Numbers" ? <>{!long ? null : !v.have.length ? <Card><Later s={"Nothing is on file for " + v.label + "."} /></Card> : !one.d ? one.err ? <Oops t={one.err} again={one.again} /> : <><Wait h={330} /><Wait h={260} /></> : <>
      <PeriodHead v={v} d={one.d} codes={[id]} />
      {all ? <StorePlaces v={v} d={all} id={id} /> : <Wait h={300} />}
      <PeriodLine v={v} d={one.d} /></>}
    {long || !stands.length ? null : <Card data-stands title="Among the stores" say={standsOut(stands)} sub={"28 days to " + md(day)} tags={<><ClockTag code={id} wait={!settled} />{all24 ? <Tag icon="clock">Open 24 hours</Tag> : null}</>} info={["Every thin line is one store. The blue dot is this one. The middle store has half the stores above it and half below.", ["Higher is not better", "It is only higher. No target is set for any of these, so nothing is colored."], all24 && ["Open 24 hours", "It needs people on all night, when few come in. Most stores it is held against close, so read its labor with that in mind."], otWhy(H.stores.map((q) => q.code))]}><Spots rows={stands} /></Card>}

    {long ? null : <Part t="Sales" say={moved(x?.year?.days && x.year.days >= 14 ? x.year.cur : null, x?.year?.prev, (up) => "Sales are " + (up ? "up" : "down") + " on a year ago", { gap: 0.01 })} sub={"28 days to " + wd(day) + ", " + md(day)} tags={hol.length ? <Tag icon="calendar">Holiday week</Tag> : undefined} to={{ l: "Years", run: () => go("stores", "years") }} info={["Net sales for " + upTo + ", against the same weekdays a year ago.", x && x.year && yr != null && ["A year ago", money(x.year.cur) + " against " + money(x.year.prev) + " over the " + x.year.days + " days both years have sales" + (cm ? ", " + span(cm.was_from, cm.was_to) + " a year ago" : "") + "." + (why ? " What moved it: " + why + "." : "")], !!hol.length && !!c7 && ["Holiday", hol.join(" and ") + " fall in the last 7 days, on different weekdays than a year ago."], x && x.before7 && x.before7.days < 7 && ["On the 7 days before", "Only the " + x.before7.days + " days open in both weeks: " + money(x.before7.cur) + " against " + money(x.before7.prev) + "."], ["Checks", "The registers' own daily count, the same on both sides of every comparison."], "The darker bar is the day picked; tap a bar to move to it."]}>
      {x && x.net ? <Tiles n={3}>
        <Tile l="28 days" v={money(x.net)} d={yr == null ? (mine ? SETTLING + ", " + (mine.sales == null ? "no year ago yet" : signed(mine.sales) + " on its opening weeks") : "a year ago isn't on file") : signed(yr) + " on a year ago"} />
        <Tile l="Last 7 days" v={x.week ? money(x.week.net) : "Not in yet"} d={yr7 == null ? null : signed(yr7) + " on a year ago"} />
        <Tile l="On the 7 days before" v={b7 == null ? "Not in yet" : signed(b7)} d={x.before7 ? "from " + money(x.before7.prev) + (x.before7.days < 7 ? ", " + x.before7.days + " days open in both" : "") : null} /></Tiles> : <None t="No sales on file for these 28 days" />}
      <div className="mb-1 mt-5 flex flex-wrap items-center justify-between gap-2"><h3 className="text-[15px] font-medium text-foreground">Day by day</h3><Seg o={["Sales", "Checks"]} v={m} on={setM} /></div>
      {shown.length ? <Columns height={200} name={m} fmt={fm} sel={shown.indexOf(day)} onSel={(i) => { if (shown[i]) set({ day: shown[i] }); }} data={shown.map((q) => ({ l: wd(q).slice(0, 1), l2: Number(q.slice(8)) % 7 === 1 || q === shown[0] ? String(Number(q.slice(8))) : "", t: wd(q) + ", " + md(q) + fact(sky, q), v: val(q)!, f: m === "Sales" ? money(val(q)) : num(val(q)) + " checks" }))} /> : <None t={m + " isn't on file for these days"} />}
      {x && x.tx ? <Tiles n={2} className="mt-4">
        <Tile l="Checks" v={num(x.tx)} d={[txChg(x.year) == null ? "" : signed(txChg(x.year)!) + " on a year ago", x.days ? num(x.tx / x.days) + " a day" : ""].filter(Boolean).join(", ")} />
        <Tile l="Average check" v={ck == null ? "Not in yet" : cents(ck)} d={checkChg(x.year) == null ? null : signed(checkChg(x.year)!) + " on a year ago"} /></Tiles> : null}</Part>}

    <StoreStreak key={"st" + id} code={id} />
    <Part t={"Food cost" + (f ? ", " + foodWord : "")} sub="Share of sales, next to the 28% line" tags={<>{long && v.k !== "month" ? <Fixed>By month</Fixed> : null}<Tag>What was bought</Tag>{dz && f && Number(f.m.donut_kitchen) === 0 ? <Tag>Donuts left out, reads low</Tag> : null}</>} to={{ l: "All stores", run: () => go("home", "food") }} info={["Every vendor's bills in the month over that month's sales, next to the owner's 28% line. A month with one more delivery reads high.", BOOK, fd.d?.used_note && fd.d.used_note !== BOOK ? fd.d.used_note : "", ["Why no color", "The owner has not said whether 28% counts paper, so neither is colored."], dz && f && Number(f.m.donut_kitchen) === 0 && ["Donuts left out", "The donut kitchen delivers to this store, but none of its bills are in Crunchtime for " + monthName(f.m.month) + ". So this month's food cost leaves the donuts out and reads low."], months.length > 1 && ["Month by month, food and with paper", months.map((q) => monthName(q.mo, false) + " " + (q.food == null ? "not in" : pc1(q.food)) + " / " + pc1(q.both!)).join(", ") + "."]]}>
      {!fd.d ? (fd.err ? <Later s="Food cost didn't load." /> : <Pulse />) : fm0 && fm0.both != null ? <Against un={LINE + "% line"} rows={[...(fm0.food == null ? [] : [{ k: "food", name: "Food", v: fm0.food, t: pc1(fm0.food), was: LINE, wt: "" }]), { k: "both", name: "Food and paper", v: fm0.both, t: pc1(fm0.both), was: LINE, wt: "" }]} /> : <Later s="This store has no month with whole sales and bills on file." />}</Part>
    {settled ? <StoreGoals key={"go" + id} code={id} /> : null}</> : null}

    {tab === "Plan" ? <>{long && one.d ? <Part t="Worth a look here" sub={"Against itself, " + v.label} tags={<PartTag v={v} d={one.d} labor />} to={{ l: "All stores", run: () => go("home", "worth") }} info={["The store above the stretch before (" + v.prev.label + ") and above a year ago (" + v.year.label + "), both. The dollars are what it is over the higher of the two, as a week."]}>{PL.length ? <><StoreSlip code={id} /><ol>{PL.map((r) => <LookRow key={r.id} r={r} showStore={false} />)}</ol></> : <StoreSlip code={id} none={<None icon="check" t="Nothing stands out" s="It isn't above both the stretch before and a year ago on anything." />} />}</Part> : null}
    {long ? null : <Part t="Worth a look here" sub="Against its own history" to={{ l: "All stores", run: () => go("home", "worth") }} info={["For " + wd(day, "long") + ", " + mdY(day) + ". The store against its own last four weeks, and what the vendors' bills show. Most dollars a week first."]}>
      {L.length || (ps && ps.totals.rises_month_cost > 0) ? <><SurpriseLine code={id} wait={!worthIn} /><StoreSlip code={id} /><ol>{L.map((r) => <LookRow key={r.id} r={r} showStore={false} />)}{ps && ps.totals.rises_month_cost > 0 ? <li className="border-t border-border first:border-t-0"><Insight icon="trending-up" t={num(ps.totals.rises) + " vendor " + (ps.totals.rises === 1 ? "price" : "prices") + " stepped up"} sub="The list is under Detail, Food and buying" v={money(ps.totals.rises_month_cost)} vsub="a month" tag="Estimate" /></li> : null}</ol></> : <StoreSlip code={id} none={<None icon="check" t="Nothing stands out" s="Against this store's own last four weeks." />} />}</Part>}
    {settled ? <StoreQuestions key={"q" + id} code={id} /> : null}</> : null}

    {tab === "Detail" ? <>{settled ? <StoreReviewActs key={"ra" + id} code={id} /> : null}
    {settled ? <StoreInsights key={"in" + id} code={id} tag={long} /> : null}
    <Head t="Everything on file" s="Tap a row to open it" />
    <div className="flex flex-col gap-4">
    <Opens icon="chart-capsule" t="Sales ahead and by month" sub={latest ? "The next 7 days, then each month" : "Each month on a year ago"} tags={week7 ? <Tag>Forecast</Tag> : undefined} v={week7 ? k(week7.net) : latest ? wait(aq, worthIn) : null} vsub="next 7 days" {...row("sales")}>
      {latest ? <StoreAhead key={"ah" + id} code={id} ok={worthIn} /> : null}
      <StoreMonths id={id} q={mq} c={cmq} /></Opens>
    <Opens icon="clock" t="Labor and hours" sub="By day, week or month, and when it opens" v={long ? (T?.pct == null ? null : pc1(T.pct)) : lp7 == null ? null : pc1(lp7)} vsub={long ? "of sales" : "of sales, last 7 days"} {...row("labor")}>
      {long ? null : <Part t="Labor, last 7 days" say={moved(lp7, x?.week?.labor_usual, (up) => "Labor ran " + (up ? "higher" : "lower") + " than usual", { pct: true })} sub="Share of sales, next to its own last four weeks" tags={<><ClockTag code={id} wait={!settled} />{all24 ? <Tag icon="clock">Open 24 hours</Tag> : null}</>} to={{ l: "Labor", run: () => go("labor") }} info={["Labor dollars as a share of net sales. Store totals only.", all24 && ["Open 24 hours", "It needs people on all night, when few come in."], ["Not judged", "No labor target is set: the store is shown against its own last four weeks and the middle store."], x && x.labor && x.labor.hours > 0 && ["Sales an hour", cents(x.labor.net / x.labor.hours) + " of sales for each hour worked."], !!holLine && ["Holiday", holLine + ", and a slow day pushes the share up."], otWhy(H.stores.map((q) => q.code)), prem && ["Half-time", "About " + money(prem.usd) + ": an estimate from the store's own cost an hour. Payroll would give the real figure."]]}>
        {x && x.labor ? <>{lp7 == null ? <Later s="Labor isn't in for these 7 days." /> : <Against un="Usual" rows={[{ k: "l7", name: "Labor", v: lp7, t: pc1(lp7), was: x.week?.labor_usual ?? null, wt: x.week?.labor_usual != null ? pc1(x.week.labor_usual) : "" }]} />}
        <div className="mt-3"><Tiles n={2}><Tile l="Overtime, 7 days" v={!otHere ? "None on file" : x.week?.ot != null ? hrs(x.week.ot) + " h" : "Not in yet"} d={ot1 && otHere ? ot1 : null} />{prem ? <Tile l="What the overtime adds" v={money(prem.usd)} d="extra half-time, estimate" /> : null}</Tiles></div></> : <None t="No clock-ins on file for these 28 days" />}</Part>}
      <HireLine key={"hl" + id} code={id} />
      <LaborTime key={"lt" + id} store={id} />
      <StoreHoursCard key={"hr" + id} code={id} /></Opens>
    <Opens icon="chef-hat" t="Food and buying" sub="By month, never rung up, vendor prices" tags={<Tag>What was bought</Tag>} v={fm0?.both != null ? pc1(fm0.both) : wait(fd, true)} vsub={"food and paper, " + foodWord} {...row("food")}>
      {months.length > 2 && fm0 ? <Part t="Food cost by month" sub="Share of sales" tags={<Tag>What was bought</Tag>} to={{ l: "All stores", run: () => go("home", "food") }} info={["Every vendor's bills in the month over that month's sales, next to the owner's 28% line. A month with one more delivery reads high.", BOOK, fd.d?.used_note && fd.d.used_note !== BOOK ? fd.d.used_note : "", ["Why no color", "The owner has not said whether 28% counts paper, so neither is colored."], dz && f && Number(f.m.donut_kitchen) === 0 && ["Donuts left out", "The donut kitchen delivers to this store, but none of its bills are in Crunchtime for " + monthName(f.m.month) + ". So this month's food cost leaves the donuts out and reads low."], months.length > 1 && ["Month by month, food and with paper", months.map((q) => monthName(q.mo, false) + " " + (q.food == null ? "not in" : pc1(q.food)) + " / " + pc1(q.both!)).join(", ") + "."]]}>
        <Trend named height={190} labels={months.map((q) => monthName(q.mo, false).replace(" 20", " '"))} fmt={(v) => v.toFixed(0) + "%"} exact={(v) => v.toFixed(1) + "%"} usual={{ v: LINE, n: "Owner's line" }} series={[{ n: "Food", v: months.map((q) => q.food) }, { n: "With paper", v: months.map((q) => q.both), color: GRAY }]} />
        <p className="mt-3 border-t border-border pt-3 text-[15px] text-fu-body">Every vendor bill together was <b className="font-medium text-foreground">{fm0.all == null ? "not in yet" : pc1(fm0.all)}</b> of sales in {foodWord}.</p></Part> : null}
      <StoreUse key={"us" + id} code={id} ok />
      <Part t="Vendor prices that stepped" sub={pw ? md(pw.from) + " to " + md(pw.to) : undefined} tags={<Tag>Estimate</Tag>} to={{ l: "Prices", run: () => go("prices") }} info={["From this store's bills" + (pw ? ", " + span(pw.from, pw.to) : "") + ", against its own earlier price.", ["A step", "A price 1% or more away from this store's own earlier price on every delivery since."], ["Dollars a month", "An estimate: the step times what the store bought in the latest 28 days. They hold only if the price and the volume hold."]]}>
      {!sq.d ? (sq.err ? <Later s="Prices didn't load." /> : <Pulse />) : ps && (ps.rises.length || ps.falls.length) ? <>
        <Tiles n={2}><Tile l="Stepped up" v={num(ps.totals.rises)} d={"about " + money(ps.totals.rises_month_cost) + " a month"} /><Tile l="Stepped down" v={num(ps.totals.falls)} d={ps.totals.falls_month_cost < 0 ? "about " + money(-ps.totals.falls_month_cost) + " a month" : "$0 a month"} /></Tiles>
        {ps.rises.length ? <div className="mt-2">{ps.rises.slice(0, 6).map((t) => <Insight key={t.vendor + t.item} t={t.product || "Item " + t.item} sub={(t.pack ? t.pack + ", " : "") + priceOf(t.was) + " to " + priceOf(t.now) + (t.step_day ? ", " + md(t.step_day) : "")} v={"+" + Number(t.pct).toFixed(1) + "%"} vsub={money(t.month_cost) + " a month"} />)}</div> : null}</> : <None icon="check" t="No price stepped and stayed" s="On its bills in these 90 days." />}</Part></Opens>
    <Opens icon="wallet" t="Money left and cash" sub="After food and labor. Cash, voids, comps" tags={<Tag>Not profit</Tag>} v={left ? money(left.left) : wait(pfq, settled)} vsub={pm && left ? pc1(shareOfNet(left.left, left.net)!) + " of sales, " + monthName(pm.mo, false) : undefined} {...row("money")}>
      <StoreProfit key={"pf" + id} code={id} ok />
      {long && one.d ? <StoreCash v={v} d={one.d} id={id} /> : null}
      {long ? null : <Part t="Cash, voids and comps" sub="28 days" info={["Over or short counts only days a deposit was keyed, " + span(d.kinds.over_short?.from || addD(day, -28), d.kinds.over_short?.to || addD(day, -1)) + ".", ["Days with no deposit", "Left out: such a day reads as short by the whole day's cash, which is not cash missing. A deposit keyed late or split would also read as short. Worth a look at the store, and nothing more than that."], ["Voids and comps", "As a share of net sales, next to the middle store."], x && x.over_short ? ["Days on file", (os ? os.keyed_days : 0) + " days with a deposit keyed, of " + x.over_short.days + " with sales."] : ""]}>
      {x ? <Four>
        <Tile l="Over or short" v={os ? (Number(os.total) < 0 ? money(-Number(os.total)) + " short" : money(Number(os.total)) + " over") : "Not in yet"} d={os ? "on " + os.keyed_days + " days keyed" : "no deposit keyed"} />
        <Tile l="Days short" v={os ? os.short_days + " of " + os.keyed_days : "Not in yet"} />
        <Tile l="Voids" v={voidPct(x) == null ? "Not in yet" : voidPct(x)!.toFixed(2) + "%"} d={midVoid != null ? "middle store " + midVoid.toFixed(2) + "%" : "of sales"} />
        <Tile l="Comps" v={compPct(x) == null ? "Not in yet" : pc1(compPct(x)!)} d={midComp != null ? "middle store " + pc1(midComp) : "of sales"} /></Four> : <Later s="Nothing on file for this store." />}</Part>}</Opens>
    <Opens icon="store" t="Donuts" sub={dn.d && !dz ? "Not on the donut kitchen's sign-in" : "Rung up, what they earn, orders"} v={dz?.donut_pct != null ? pc1(dz.donut_pct) : latest ? wait(dn, true) : null} vsub="of donuts rung up" {...row("donuts")}>
      <Part t="Donuts rung up" sub={dn.d && dn.d.from && dn.d.to ? md(dn.d.from) + " to " + md(dn.d.to) : "The latest days with items on file"} tags={dz ? <Tag>Upper limit</Tag> : undefined} to={{ l: "Donuts", run: () => go("donuts", "rung") }} info={["Share of what the donut kitchen delivered that was rung up under any button" + (dz ? ", over " + dz.days + " days" : "") + ". The line on each bar is the middle store.", ["Upper limit", "What was not rung up is an upper limit, not a count of anything thrown out: pieces given away or sampled are in it. The dollars are at the kitchen's price, with Munchkins."]]}>
      {!latest ? <None icon="calendar" t="Only for the latest days on file" s="Pick the latest day, or a stretch that ends on it." /> : !dn.d ? (dn.err ? <Later s="It didn't load." /> : <Pulse />) : dz ? <>
        <div className="mb-4 grid gap-x-8 gap-y-3 sm:grid-cols-2"><Meter l="Donuts" t={dz.donut_pct == null ? "Not in yet" : pc1(dz.donut_pct)} v={dz.donut_pct || 0} max={100} mark={dn.d.donut_middle ?? undefined} markL={dn.d.donut_middle != null ? "middle store " + pc1(dn.d.donut_middle) : undefined} /><Meter l="Munchkins" t={dz.munchkin_pct == null ? "Not in yet" : pc1(dz.munchkin_pct)} v={dz.munchkin_pct || 0} max={100} mark={dn.d.munchkin_middle ?? undefined} markL={dn.d.munchkin_middle != null ? "middle store " + pc1(dn.d.munchkin_middle) : undefined} /></div>
        <Tiles n={2}><Tile l="Donuts not rung up" v={dz.donuts_left == null ? "Not in yet" : num(dz.donuts_left)} d={dz.donuts_delivered != null ? "of " + num(dz.donuts_delivered) : null} /><Tile l="At the kitchen's price" v={dz.donut_left_cost == null ? "Not in yet" : money((dz.donut_left_cost || 0) + (dz.munchkin_left_cost || 0))} d="with Munchkins" /></Tiles></> : <None t="Not on the donut kitchen's sign-in" s="So there is nothing to compare." />}</Part>
      <StoreEarn code={id} p={v} ok />
      <StoreDonutOrders code={id} ok /></Opens>
    <Opens icon="star" t="Guests" sub="Reviews, how people order, kitchen screen" v={rvq.d?.rating != null ? Number(rvq.d.rating).toFixed(1) : wait(rvq, settled)} vsub={"on Google, " + num(rvq.d?.count) + " reviews"} {...row("guests")}>
      <StoreReviews key={"rv" + id} code={id} />
      <StoreOrder id={id} ok={!!kq.d || !!kq.err} />
      <Part t="Time on the kitchen screen" sub={K && K.from && K.to ? md(K.from) + " to " + md(K.to) : long ? v.label : "4 weeks, from Oracle"} tags={cleared ? <Tag>{cleared[0]}</Tag> : undefined} to={{ l: "All stores", run: () => go("today", "sofar") }} info={["As Oracle reports each business day" + (K && K.from && K.to ? ", " + span(K.from, K.to) : "") + ". The middle day is the one with half the days above it and half below.", cleared && ["This store", cleared[1]], ["What it is", "How long orders stay on the screens before someone clears them; it is only a service time where each order is cleared when it is handed out."]]}>
      {!K ? (kq.err ? <Later s="Oracle's times couldn't be read just now." /> : <Pulse />) : kr ? <Four>
        <Tile l="Until cleared" v={mmss(kr[ci("median_expediter_seconds")] == null ? null : Number(kr[ci("median_expediter_seconds")]) || null)} d="middle day" />
        <Tile l="Prep screen" v={mmss(kr[ci("median_prep_seconds")] == null ? null : Number(kr[ci("median_prep_seconds")]) || null)} d="middle day" />
        <Tile l="Days under 5 min" v={kr[ci("share_of_days_under")] == null || !Number(kr[ci("days_with_expediter_time")]) ? "Not in yet" : Math.round(Number(kr[ci("share_of_days_under")]) * Number(kr[ci("days_with_expediter_time")])) + " of " + Number(kr[ci("days_with_expediter_time")])} />
        <Tile l="Days on file" v={num(Number(kr[ci("days")]) || 0) + " of " + (long ? v.days : 28)} /></Four> : <Later s={"No kitchen screen times for this store in " + (long ? v.label : "these 4 weeks") + "."} />}</Part></Opens>
    </div>
    <Card className="py-1.5 sm:py-1.5"><Insight icon="calendar-check" t="Plan this store's week" sub="From its own sales and checks by hour" onClick={() => go("schedule")} /><Insight icon="calendar" t="Day view" sub="Hours, items, stock and orders" onClick={() => go("stores", id)} /></Card></> : null}
  </Page>;
}
