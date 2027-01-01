// One store, one story, top to bottom: where it stands among the stores and why, what is worth a look, then sales, checks,
// labor, food cost, donuts, prices, cash and the kitchen screen. Each part says what it is held against and links to its page.
// Store totals only. Nothing is judged except next to the owner's food cost line, and that is not colored yet.
import * as React from "react";
import { BLUE, Columns, Mark } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Card, Empty, Page, Pager, Seg, Tile } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, cents, go, hrs, md, mdY, money, num, range, scoped, set, useAsk, useS, wd, where } from "@/dunkin/core";
import { None, Note, Wait } from "@/dunkin/parts";
import { LookRow } from "@/dunkin/pages/Home";
import { StoreOrder } from "@/dunkin/pages/Order";
import { StoreMonths, type CM, type SM } from "@/dunkin/pages/Months";
import { BOOK, LINE, checkChg, checkOf, compPct, foodAt, holIn, laborPct, laborPct7, looks, middle, monthName, otPremium, pc1, rankIn, signed, span, txChg, priceOf, useStoreWorth, voidPct, whySales, yearChg, type Look, type WStore } from "@/dunkin/worth";

type Kitchen = { columns?: string[]; rows?: any[][]; from?: string | null; to?: string | null; under_seconds?: number };
const READS: Record<string, string> = { believable: "Under 5 minutes on most days, which reads as a service time.", "cleared late": "The screen is cleared late at this store, so this is not a service time.", "no expediter time": "No expediter time on file for this store." };
const mmss = (s: number | null) => (s == null || !isFinite(s) ? "Not in yet" : Math.floor(s / 60) + " min " + String(Math.round(s % 60)).padStart(2, "0") + " s");
const place = (r: { at: number; of: number } | null, what: string) => (r ? "No. " + r.at + " of " + r.of + ", " + what : null);
const Part = ({ t, sub, to, children }: { t: string; sub?: React.ReactNode; to?: { l: string; run: () => void }; children: React.ReactNode }) => <Card title={t} sub={sub} right={to ? <Button size="sm" variant="ghost" onClick={to.run}>{to.l}</Button> : null}>{children}</Card>;
const Four = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{children}</div>;
const Say = ({ children }: { children: React.ReactNode }) => <p className="pt-3 text-[14px] leading-snug text-muted-foreground">{children}</p>;

export function Store() {
  useS(); const id = S.sub, s = H.by[id], day = S.day, { w, dn, fd, sq, latest, next: settled } = useStoreWorth(s ? id : null), [m, setM] = React.useState("Sales");
  // the kitchen screen last, after the store's own answers: one read at a time
  const kq = useAsk<Kitchen>("dunkin_orc_kitchen", s && day && settled ? { p_from: addD(day, -27), p_to: day, p_under: 300 } : null);
  // then Oracle's months for this store, then how people order: still one read at a time
  // the store's months: Crunchtime's first (the only ones shown as fact), then Oracle's to fill what Crunchtime does not hold in both years
  const cmq = useAsk<CM>("dunkin_years", s && (kq.d || kq.err) ? { p_what: "months", p_store: id } : null), mq = useAsk<SM>("dunkin_orc_store_months", s && (cmq.d || cmq.err) ? { p_code: id } : null);
  if (!s) return <Page title="Store"><Card><Empty icon="store" t="That store isn't on file" /></Card></Page>;
  const list = scoped().some((x) => x.code === id) ? scoped() : H.stores, at = list.findIndex((x) => x.code === id), next = (n: number) => go("store", list[(at + n + list.length) % list.length].code);
  const title = <span className="flex items-center gap-2"><IconButton icon="arrow-left" label="Home" onClick={() => go("home")} className="mr-1 shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{s.short}</span></span>, right = <><Button size="sm" variant="outline" onClick={() => go("stores", id)}>Day view</Button>{list.length > 1 ? <Pager at={at} of={list.length} what="store" on={next} /> : null}</>;
  const d = w.d && w.d.day ? w.d : null;
  if (!d) return <Page title={title} sub={where(s)} right={right}>{w.err ? <Card><None t={w.err} /><Button variant="outline" size="sm" className="self-center" onClick={w.again}>Try again</Button></Card> : <><Wait h={150} /><Wait h={330} /><Wait h={260} /></>}</Page>;
  const All = d.stores, x: WStore | undefined = All.find((q) => q.code === id), f = foodAt(fd.d, day), fs = fd.d && f ? (fd.d.stores || []).find((q) => q.code === id) : undefined;
  const yr = x ? yearChg(x.year, 14) : null, yr7 = x ? yearChg(x.year7, 4) : null, b7 = x && x.before7 && x.before7.prev > 0 ? (x.before7.cur / x.before7.prev - 1) * 100 : null, lp = x ? laborPct(x) : null, lp7 = x ? laborPct7(x) : null, ck = x ? checkOf(x) : null;
  const rYr = rankIn(All, (q) => yearChg(q.year, 14), id), rNet = rankIn(All, (q) => q.net, id), rLab = rankIn(All, laborPct, id), rOt = rankIn(All, (q) => (q.labor ? q.labor.ot : null), id), rCk = rankIn(All, checkOf, id);
  const midYr = middle(All.map((q) => yearChg(q.year, 14))), midLab = middle(All.map(laborPct)), midVoid = middle(All.map(voidPct)), midComp = middle(All.map(compPct)), why = x ? whySales(x.year) : "";
  const lede = [where(s), rYr && yr != null ? "No. " + rYr.at + " of " + rYr.of + " stores on sales against a year ago: " + signed(yr) + " over 28 days" + (why ? ", " + why : "") : x && x.net ? money(x.net) + " in the 28 days to " + md(day) : "No sales on file for the 28 days to " + md(day)].filter(Boolean).join(". ") + ".";
  const L: Look[] = looks(d, dn.d, null, fd.d, [id], false), ps = sq.d?.steps, pw = sq.d?.window, dz = dn.d?.stores?.[id], hol = holIn(d), cm = d.head.cmp.month_year, c7 = d.head.cmp.week_year;
  // day by day, from the days kept in the browser
  const ds = range(addD(day, -27), 28).filter((q) => H.sales[q]), val = (q: string): number | null => { const a = H.sales[q]?.[id], l = H.labor[q]?.[id], c = H.checks[q]?.[id]; return m === "Sales" ? (a ? a[0] : null) : m === "Checks" ? (c ? c[0] : null) : a && l && a[0] > 0 ? (100 * l[2]) / a[0] : null; }, shown = ds.filter((q) => val(q) != null), fm = (v: number) => (m === "Sales" ? k(v) : m === "Checks" ? num(v) : v.toFixed(1) + "%");
  // kitchen screen
  const K = kq.d, C = K?.columns || [], ci = (n: string) => C.indexOf(n), kr = K && ci("store") >= 0 ? (K.rows || []).find((r) => r[ci("store")] === id) : undefined;
  const months = fd.d && fs ? (fd.d.store_months || []).map((mo, i) => ({ mo, food: fs.food_pct[i], both: fs.food_paper_pct[i], all: fs.purchases_pct[i], net: fs.net[i] })).filter((q) => q.both != null).slice(-6) : [], fm0 = f && fs ? { food: fs.food_pct[f.i], both: fs.food_paper_pct[f.i], all: fs.purchases_pct[f.i], net: fs.net[f.i] } : null;
  const prem = x ? otPremium(x) : null;
  return <Page title={title} sub={lede} right={right}>
    <Part t="Worth a look here" sub={"For " + wd(day, "long") + ", " + mdY(day) + ". The store against its own history"} to={{ l: "All stores", run: () => go("home", "worth") }}>
      {L.length ? <ol>{L.map((r) => <LookRow key={r.id} r={r} showStore={false} />)}</ol> : <None t="Nothing stands out against this store's own last four weeks" />}
      {ps && ps.totals.rises_month_cost > 0 ? <Say>{ps.totals.rises} vendor {ps.totals.rises === 1 ? "price" : "prices"} stepped up on its bills, about {money(ps.totals.rises_month_cost)} a month at its recent cases if they hold (estimate). The list is further down.</Say> : null}</Part>

    <Part t="Sales" sub={"The 28 days to " + wd(day) + ", " + mdY(day) + ", against the same weekdays a year ago"} to={{ l: "Years", run: () => go("stores", "years") }}>
      {x && x.net ? <Four>
        <Tile l="Sales, 28 days" v={money(x.net)} d={place(rNet, "biggest first")} />
        <Tile l="Against a year ago" v={yr == null ? "Not in yet" : signed(yr)} d={yr == null ? "that stretch a year ago isn't on file" : (rYr ? "No. " + rYr.at + " of " + rYr.of : "") + (midYr != null ? ", middle store " + signed(midYr) : "")} />
        <Tile l="Last 7 days" v={x.week ? money(x.week.net) : "Not in yet"} d={yr7 == null ? null : signed(yr7) + " on a year ago"} />
        <Tile l="Against the 7 days before" v={b7 == null ? "Not in yet" : signed(b7)} d={x.before7 ? money(x.before7.prev) + " then" : null} /></Four> : <None t="No sales on file for these 28 days" />}
      {x && x.year && yr != null ? <Say>{money(x.year.cur)} against {money(x.year.prev)} over the {x.year.days} days both years have sales{cm ? ", " + span(cm.was_from, cm.was_to) + " a year ago" : ""}. {why ? "What moved it: " + why + "." : ""}{hol.length && c7 ? " " + hol.join(" and ") + " fall in the last 7 days, on different weekdays than a year ago." : ""}</Say> : null}</Part>

    <Card title="Day by day" sub={"The days on file in the 28 days to " + md(day) + ". The darker bar is the day picked; tap a bar to move to it"} right={<Seg o={["Sales", "Checks", "Labor share"]} v={m} on={setM} />}>
      {shown.length ? <Columns height={220} name={m} fmt={fm} values={false} sel={shown.indexOf(day)} onSel={(i) => { if (shown[i]) set({ day: shown[i] }); }} data={shown.map((q) => ({ l: wd(q).slice(0, 1), l2: Number(q.slice(8)) % 7 === 1 || q === shown[0] ? String(Number(q.slice(8))) : "", t: wd(q) + ", " + md(q), v: val(q)!, f: m === "Sales" ? money(val(q)) : m === "Checks" ? num(val(q)) + " checks" : val(q)!.toFixed(1) + "% of sales" }))} /> : <None t={m + " isn't on file for these days"} />}</Card>

    <Part t="Checks and average check" sub="The 28 days, and what moved against a year ago">
      {x && x.tx ? <Four>
        <Tile l="Checks, 28 days" v={num(x.tx)} d={x.days ? num(x.tx / x.days) + " a day" : null} />
        <Tile l="Average check" v={ck == null ? "Not in yet" : cents(ck)} d={place(rCk, "highest first")} />
        <Tile l="Checks, on a year ago" v={txChg(x.year) == null ? "Not in yet" : signed(txChg(x.year)!)} d="same weekdays" />
        <Tile l="Average check, on a year ago" v={checkChg(x.year) == null ? "Not in yet" : signed(checkChg(x.year)!)} d="same weekdays" /></Four> : <None t="Checks aren't on file for these 28 days" />}
      <Say>Checks here are the registers' own daily count, the same on both sides of every comparison.</Say></Part>

    <Part t="Labor" sub="Labor dollars as a share of net sales. Store totals only" to={{ l: "Labor", run: () => go("labor") }}>
      {x && x.labor ? <Four>
        <Tile l="Labor, 28 days" v={lp == null ? "Not in yet" : pc1(lp)} d={(rLab ? "No. " + rLab.at + " of " + rLab.of + ", highest first" : "") + (midLab != null ? ". Middle store " + pc1(midLab) : "")} />
        <Tile l="Labor, last 7 days" v={lp7 == null ? "Not in yet" : pc1(lp7)} d={x.week?.labor_usual != null ? "its four weeks before: " + pc1(x.week.labor_usual) : null} />
        <Tile l="Overtime, 28 days" v={hrs(x.labor.ot) + " h"} d={place(rOt, "most first")} />
        <Tile l="Overtime, last 7 days" v={x.week?.ot != null ? hrs(x.week.ot) + " h" : "Not in yet"} d={prem ? "about " + money(prem.usd) + " of half-time (estimate)" : null} /></Four> : <None t="No clock-ins on file for these 28 days" />}
      <Say>No labor target is set, so nothing is judged: the store is shown against its own last four weeks and the middle store.{x && x.labor && x.labor.hours > 0 ? " " + cents(x.labor.net / x.labor.hours) + " of sales for each hour worked." : ""}{hol.length ? " " + hol.join(" and ") + " are in the last 7 days, and a slow day pushes the share up." : ""}</Say></Part>

    <Part t={"Food cost" + (f ? ", " + monthName(f.m.month) : "")} sub="Every vendor's bills in the month over that month's sales, next to the owner's 28% line. What was bought" to={{ l: "All stores", run: () => go("home", "food") }}>
      {!fd.d ? (fd.err ? <None t="Not in yet. Food cost didn't load" /> : <div className="h-[120px] animate-pulse rounded-lg bg-fu-track-soft" />) : fm0 && fm0.both != null ? <>
        <Four><Tile l="Food" v={fm0.food == null ? "Not in yet" : pc1(fm0.food)} d="of sales" /><Tile l="Food and paper" v={pc1(fm0.both)} d="of sales" /><Tile l="All bills" v={fm0.all == null ? "Not in yet" : pc1(fm0.all)} d="tax, fees, supplies in" /><Tile l="The line" v={LINE + "%"} d="owner's target" /></Four>
        <div className="mt-4"><span className="relative block h-3 w-full rounded-full bg-fu-track-soft" role="img" aria-label={"Food " + (fm0.food == null ? "not in" : pc1(fm0.food)) + ", with paper " + pc1(fm0.both) + ", line 28%"}><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: Math.min(100, (fm0.both / 45) * 100) + "%", background: "color-mix(in srgb, " + BLUE + " 38%, transparent)" }} /><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: Math.min(100, ((fm0.food || 0) / 45) * 100) + "%", background: BLUE }} /><Mark at={(LINE / 45) * 100} /></span></div>
        {months.length > 1 ? <p className="pt-3 text-[14px] leading-snug text-muted-foreground">Month by month, food and with paper: {months.map((q) => monthName(q.mo, false) + " " + (q.food == null ? "not in" : pc1(q.food)) + " / " + pc1(q.both!)).join(", ")}.</p> : null}
        {dz && f && Number(f.m.donut_kitchen) === 0 ? <p className="mt-3 rounded-lg bg-fu-track px-3 py-2 text-[14px] leading-snug text-fu-body">The donut kitchen delivers to this store, but none of its bills are in Crunchtime for {monthName(f.m.month)}. So this month's food cost leaves the donuts out and reads low.</p> : null}
        <Say>The dark line is 28%. Blue is food, the lighter part is paper on top. The owner has not said whether 28% counts paper, so neither is colored. A month with one more delivery reads high. {fd.d?.used_note || BOOK}</Say></> : <None t="Not in yet. This store has no month with whole sales and bills on file" />}</Part>

    <Part t="Donuts delivered and rung up" sub={dn.d && dn.d.from && dn.d.to ? span(dn.d.from, dn.d.to) + ", the latest days with items on file" : "The latest days with items on file"} to={{ l: "Donuts", run: () => go("donuts", "rung") }}>
      {!latest ? <None t="Only worked out for the latest days on file. Pick the latest day to see it" /> : !dn.d ? (dn.err ? <None t="Not in yet. It didn't load" /> : <div className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />) : dz ? <><Four>
        <Tile l="Donuts rung up" v={dz.donut_pct == null ? "Not in yet" : Math.round(dz.donut_pct) + "%"} d={dn.d.donut_middle != null ? "middle store " + Math.round(dn.d.donut_middle) + "%" : null} />
        <Tile l="Munchkins rung up" v={dz.munchkin_pct == null ? "Not in yet" : Math.round(dz.munchkin_pct) + "%"} d={dn.d.munchkin_middle != null ? "middle store " + Math.round(dn.d.munchkin_middle) + "%" : null} />
        <Tile l="Donuts not rung up" v={dz.donuts_left == null ? "Not in yet" : num(dz.donuts_left)} d={dz.donuts_delivered != null ? "of " + num(dz.donuts_delivered) + " delivered" : null} />
        <Tile l="At the kitchen's price" v={dz.donut_left_cost == null ? "Not in yet" : money((dz.donut_left_cost || 0) + (dz.munchkin_left_cost || 0))} d="upper limit, with Munchkins" /></Four>
        <Say>Share of what the donut kitchen delivered that was rung up under any button, over {dz.days} days. What was not rung up is an upper limit, not a count of anything thrown out: pieces given away or sampled are in it.</Say></> : <None t="This store is not on the donut kitchen's sign-in, so there is nothing to compare" />}</Part>

    <Part t="Vendor prices that stepped" sub={pw ? "From this store's bills, " + span(pw.from, pw.to) + ", against its own earlier price" : "From this store's bills, against its own earlier price"} to={{ l: "Prices", run: () => go("prices") }}>
      {!sq.d ? (sq.err ? <None t="Not in yet. Prices didn't load" /> : <div className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />) : ps && (ps.rises.length || ps.falls.length) ? <>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4"><Tile l="Stepped up" v={num(ps.totals.rises)} d="products" /><Tile l="Stepped down" v={num(ps.totals.falls)} d="products" /><Tile l="The rises, a month" v={"about " + money(ps.totals.rises_month_cost)} d="estimate, if it holds" /><Tile l="The falls, a month" v={ps.totals.falls_month_cost < 0 ? "about " + money(-ps.totals.falls_month_cost) : "$0"} d="estimate, off the bills" /></div>
        {ps.rises.length ? <ul className="mt-3 flex flex-col">{ps.rises.slice(0, 6).map((t) => <li key={t.vendor + t.item} className="flex items-start justify-between gap-3 border-t border-border py-2.5 text-[15px] first:border-t-0"><span className="min-w-0"><b className="block font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{t.product || "Item " + t.item}</b><span className="block text-[14px] leading-snug text-muted-foreground">{t.pack ? t.pack + ". " : ""}{priceOf(t.was)} to {priceOf(t.now)}, up {Number(t.pct).toFixed(1)}%{t.step_day ? " from " + md(t.step_day) : ""}</span></span><b className="shrink-0 whitespace-nowrap font-medium tabular-nums text-foreground">{money(t.month_cost)} a month</b></li>)}</ul> : null}
        <Say>A step is a price 1% or more away from this store's own earlier price on every delivery since. Dollars a month are an estimate: the step times what the store bought in the latest 28 days. They hold only if the price and the volume hold.</Say></> : <None t="No price on its bills stepped and stayed in these 90 days" />}</Part>

    <Part t="Cash, voids and comps" sub={"Over or short counts only days a deposit was keyed, " + span(d.kinds.over_short?.from || addD(day, -28), d.kinds.over_short?.to || addD(day, -1))}>
      {x ? <Four>
        <Tile l="Over or short" v={x.over_short && x.over_short.keyed_days ? (Number(x.over_short.total) < 0 ? money(-Number(x.over_short.total)) + " short" : money(Number(x.over_short.total)) + " over") : "Not in yet"} d={x.over_short && x.over_short.keyed_days ? "on " + x.over_short.keyed_days + " days with a deposit keyed" : "no deposit keyed in the 28 days"} />
        <Tile l="Days short" v={x.over_short && x.over_short.keyed_days ? x.over_short.short_days + " of " + x.over_short.keyed_days : "Not in yet"} d={x.over_short ? "of " + x.over_short.days + " days with sales" : null} />
        <Tile l="Voids, 28 days" v={voidPct(x) == null ? "Not in yet" : voidPct(x)!.toFixed(2) + "%"} d={midVoid != null ? "of sales. Middle store " + midVoid.toFixed(2) + "%" : "of sales"} />
        <Tile l="Comps, 28 days" v={compPct(x) == null ? "Not in yet" : pc1(compPct(x)!)} d={midComp != null ? "of sales. Middle store " + pc1(midComp) : "of sales"} /></Four> : <None t="Not in yet" />}
      <Say>A day with no deposit keyed is left out: it reads as short by the whole day's cash, which is not cash missing. A deposit keyed late or split would also read as short. Worth a look at the store, and nothing more than that.</Say></Part>

    <Part t="Time on the kitchen screen" sub={K && K.from && K.to ? span(K.from, K.to) + ", as Oracle reports each business day" : "The 4 weeks to the day picked, from Oracle"} to={{ l: "All stores", run: () => go("today", "sofar") }}>
      {!K ? (kq.err ? <None t="Not in yet. Oracle's times couldn't be read just now" /> : <div className="h-[92px] animate-pulse rounded-lg bg-fu-track-soft" />) : kr ? <><Four>
        <Tile l="Until cleared, middle day" v={mmss(kr[ci("median_expediter_seconds")] == null ? null : Number(kr[ci("median_expediter_seconds")]) || null)} d="expediter screen" />
        <Tile l="Prep screen, middle day" v={mmss(kr[ci("median_prep_seconds")] == null ? null : Number(kr[ci("median_prep_seconds")]) || null)} d="until bumped" />
        <Tile l="Days under 5 minutes" v={kr[ci("share_of_days_under")] == null || !Number(kr[ci("days_with_expediter_time")]) ? "Not in yet" : Math.round(Number(kr[ci("share_of_days_under")]) * Number(kr[ci("days_with_expediter_time")])) + " of " + Number(kr[ci("days_with_expediter_time")])} d="days with a time on file" />
        <Tile l="Days on file" v={num(Number(kr[ci("days")]) || 0)} d="of 28" /></Four>
        <Say>{READS[String(kr[ci("reading")] || "")] || ""} How long orders stay on the screens before someone clears them; it is only a service time where each order is cleared when it is handed out.</Say></> : <None t="Not in yet. No kitchen screen times on file for this store in these 4 weeks" />}</Part>

    <StoreMonths id={id} q={mq} c={cmq} />
    <StoreOrder id={id} ok={!!mq.d || !!mq.err} />
    <Card><div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-[240px] text-[15px] leading-snug text-fu-body"><b className="font-medium text-foreground">Schedule.</b> Plan this store's week from its own sales and checks by hour.</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => go("schedule")}>Open Schedule</Button><Button size="sm" variant="ghost" onClick={() => go("stores", id)}>Day view, hours and items</Button></div></div></Card>
    <Note>Read from Crunchtime, the vendors' bills and Oracle. Store totals only: nothing here is about any one person. Only food cost has a target; every other number is this store against its own history or the middle store.</Note>
  </Page>;
}
