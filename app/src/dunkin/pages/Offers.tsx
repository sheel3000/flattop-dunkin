// Offers: the dollars given away at the register by offer, for the day picked or the days up to it, and by day.
// From Oracle's Discounts report (dunkin_orc_offers), all stores together, one business day at a time. Shown, not judged.
// Under them, the group month by month for two years: discounts as a share of gross sales and dollars given away a check (dunkin_orc_store_months).
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Seg } from "@/components/kit";
import { k } from "@/lib/format";
import { H, S, addD, cents, md, mdY, money, num, set, stretch, useAsk, useS, wd } from "@/dunkin/core";
import { Find, Note, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { GivenCard, givenOf, read as readMonths, type SM } from "@/dunkin/pages/Months";

type Offers = { from?: string | null; to?: string | null; on_file?: { first: string | null; last: string | null; days: number } | null; total?: { uses: number | null; amount: number | null; days: number } | null; columns?: string[]; rows?: any[][]; by_day?: any[][] };
type Row = { name: string; uses: number; amount: number; avg: number | null; share: number | null };
const COLS: TC<Row>[] = [{ k: "amount", l: "Given away", get: (r) => r.amount, fmt: (v) => money(v), phone: true }, { k: "uses", l: "Times used", s: "Used", get: (r) => r.uses, fmt: (v) => num(v), phone: true }, { k: "avg", l: "Each time", get: (r) => r.avg, fmt: (v) => cents(v) }, { k: "share", l: "Share of the dollars", get: (r) => r.share, fmt: (v) => (100 * v).toFixed(1) + "%" }];
const SPANS = ["Day", "7 days", "28 days"];
const NotIn = ({ what }: { what: string }) => <div className="flex flex-col items-center gap-1.5 py-8 text-center"><p className="text-[15px] font-medium text-foreground">Not loaded yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">{what}</p></div>;

export function OffersTab() {
  useS(); const day = S.day || H.LATEST, [span, setSpan] = React.useState("Day"), [find, setFind] = React.useState("");
  // the 28 days up to the day picked come first: they draw the days; then the shorter stretch asked for, one read at a time
  const long = useAsk<Offers>("dunkin_orc_offers", day ? { p_from: addD(day, -27), p_to: day } : null), from = span === "Day" ? day : span === "7 days" ? addD(day, -6) : addD(day, -27);
  const short = useAsk<Offers>("dunkin_orc_offers", day && span !== "28 days" && (long.d || long.err) ? { p_from: from, p_to: day } : null), q = span === "28 days" ? long : short, d = q.d;
  // then the group's months, all stores together. The function's month rows are for all stores whatever store is asked, so one store is asked for: a small answer
  const sDone = span === "28 days" || !!short.d || !!short.err, mq = useAsk<SM>("dunkin_orc_store_months", (long.d || long.err) && sDone && H.stores[0] ? { p_code: H.stores[0].code } : null), RM = readMonths(mq.d), GM = givenOf(RM);
  const byMonth = GM.pts.some((x) => x.s1 != null) ? <GivenCard pts={GM.pts} Y={GM.Y} off={RM.off} who="All stores together, from Oracle's monthly totals" perCheck foot="The by-day and by-offer parts above come from Oracle's Discounts report, which is on file for fewer days." /> : mq.d || mq.err || !sDone ? null : <Wait h={260} />;
  if (!long.d) return long.err ? <><Card title="Offers"><NotIn what="Oracle's discounts by offer couldn't be read just now. They fill in by themselves once that reading answers." /></Card>{byMonth}</> : <><Wait h={90} /><Wait h={300} /></>;
  const f = long.d.on_file, have = f && f.first && f.last ? "On file: " + stretch(f.first, f.last) + (f.days ? " (" + f.days + " days)" : "") + "." : "No days are on file yet.", days = (long.d.by_day || []).map((r) => ({ day: String(r[0]), uses: Number(r[1]) || 0, amount: Number(r[2]) || 0 })).sort((a, b) => a.day.localeCompare(b.day)), top = days.reduce((b, x) => (x.amount > (b?.amount ?? -1) ? x : b), null as (typeof days)[number] | null), others = days.filter((x) => x !== top), usual = others.length ? others.map((x) => x.amount).sort((a, b) => a - b)[Math.floor(others.length / 2)] : null;
  const C = d?.columns || [], ix = (n: string) => C.indexOf(n), rows: Row[] = !d ? [] : (d.rows || []).map((r) => ({ name: String(r[ix("offer")] ?? r[0] ?? "").trim() || "Not named", uses: Number(r[ix("uses")]) || 0, amount: Number(r[ix("amount")]) || 0, avg: r[ix("avg_amount")] == null ? null : Number(r[ix("avg_amount")]), share: r[ix("share_of_amount")] == null ? null : Number(r[ix("share_of_amount")]) })), t = find.trim().toLowerCase(), list = rows.filter((r) => !t || r.name.toLowerCase().includes(t)), T = d?.total;
  const name = span === "Day" ? wd(day, "long") + ", " + mdY(day) : md(from) + " to " + mdY(day), none = !!d && (!T || !T.days || !rows.length);
  return <>
    <Note>Dollars given away at the register by offer: meal deals, loyalty rewards, coupons and the like, as Oracle's Discounts report lists them. All stores together: it isn't split by store. {have} Shown, not judged.</Note>
    {days.length > 1 ? <Card title="Given away by day" sub={"The days on file in the 28 days to " + wd(day) + ", " + mdY(day) + ". The darker bar is the day picked. Tap a bar to see that day's offers"}>
      <Columns height={innerWidth < 640 ? 200 : 240} name="Given away" fmt={k} values={innerWidth >= 640 && days.length <= 12} sel={days.findIndex((x) => x.day === day)} onSel={(i) => { if (days[i]) { if (H.all.includes(days[i].day)) set({ day: days[i].day }); setSpan("Day"); } }} data={days.map((x) => ({ l: wd(x.day).slice(0, 2), l2: String(Number(x.day.slice(8))), t: wd(x.day) + ", " + md(x.day), v: x.amount, f: money(x.amount) + ", used " + num(x.uses) + " times" }))} />
      {top && usual && top.amount > usual * 1.5 ? <p className="pt-2 text-[14px] leading-snug text-muted-foreground">The tallest day is {wd(top.day, "long")}, {md(top.day)}: {money(top.amount)}, against {money(usual)} on the middle day of the others. Tap it to see which offer it was.</p> : null}</Card> : null}
    {!d ? (q.err ? <Card title="Offers"><NotIn what="This stretch couldn't be read just now." /></Card> : <Wait h={300} />) : <>
      {none ? null : <Stats items={[["Given away", money(T!.amount), name], ["Times an offer was used", num(T!.uses)], ["Each time, on average", T!.uses ? cents(Number(T!.amount) / Number(T!.uses)) : "Not in"], ["Days on file in it", num(T!.days), span === "Day" ? undefined : "of " + (span === "7 days" ? 7 : 28)]]} />}
      <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><div className="min-w-0 flex-1 basis-[260px]"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">By offer, {name}</h2><p className="text-[14px] text-muted-foreground">{none ? "Nothing on file for this" : "Most dollars first. Tap a heading to sort"}</p></div><Seg o={SPANS} v={span} on={setSpan} /></div>{none ? null : <Find v={find} on={setFind} t="Find an offer" />}</div>
        {none ? <div className="border-t border-border"><NotIn what={"Oracle's discounts aren't on file for " + name + ". " + have + " More days are loading."} /></div> : <SortTable key={span + day + t} rows={list} cols={COLS} id={(r) => r.name} name={(r) => r.name} nameL="Offer" first="amount" show={12} word="offers" />}</Card></>}
    {byMonth}
  </>;
}
