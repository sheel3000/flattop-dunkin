// Offers: the dollars given away at the register by offer and by day, for the day, week, month or range picked, beside matching days before or a year ago.
// From Oracle's Discounts report (dunkin_offers_span), all stores together, one business day at a time. Shown, not judged.
// Under them, the group month by month for two years: discounts as a share of gross sales and dollars given away a check (dunkin_orc_store_months).
import * as React from "react";
import { Columns } from "@/components/charts";
import { Card, Insight, Tile, Tiles } from "@/components/kit";
import { k } from "@/lib/format";
import { H, addD, cents, chg, count, fmtD, md, mdY, money, monday, num, set, stretch, useAsk, usePeriod, wd } from "@/dunkin/core";
import { Find, None, SortTable, Wait, type TC } from "@/dunkin/parts";
import { TableCard, Tags } from "@/dunkin/parts2";
import { Against, NoDays, OnFile, SidePick, fair, pctUp, useSides } from "@/dunkin/spans";
import { GivenCard, givenOf, read as readMonths, type SM } from "@/dunkin/pages/Months";

type Cmp = { days: number; uses_now: number; amount_now: number; net_now: number; store_days_now: number; uses: number; amount: number; net: number; store_days: number };
type Offers = { on_file?: { first: string | null; last: string | null; days: number } | null; total: { uses: number | null; amount: number | null; days: number; net: number | null; store_days: number | null }; cmp: Cmp | null;
  /** [offer, used, dollars, used and dollars on matching days, used and dollars then, app] */ rows: [string, number, number, number | null, number | null, number | null, number | null, string | null][]; /** [day, used, dollars, net sales] */ by_day: [string, number, number, number | null][] };
type Row = { name: string; uses: number; amount: number; avg: number | null; share: number | null; up: number | null };
const COLS: TC<Row>[] = [{ k: "amount", l: "Given away", get: (r) => r.amount, fmt: (v) => money(v), phone: true, bar: true, adds: true }, { k: "uses", l: "Times used", s: "Used", get: (r) => r.uses, fmt: (v) => num(v), phone: true }, { k: "avg", l: "Each time", get: (r) => r.avg, fmt: (v) => cents(v) }, { k: "share", l: "Share of the dollars", get: (r) => r.share, fmt: (v) => (100 * v).toFixed(1) + "%" }];
type Bar = { from: string; to: string; uses: number; amount: number };
/** One bar a day up to two months, a week up to half a year, a month past that */
function bars(d: Offers["by_day"]): Bar[] { const g = d.length > 185 ? (x: string) => x.slice(0, 7) + "-01" : d.length > 62 ? monday : (x: string) => x, out: Bar[] = []; for (const [day, u, a] of d) { const key = g(day), b = out[out.length - 1]; if (b && g(b.from) === key) { b.to = day; b.uses += Number(u) || 0; b.amount += Number(a) || 0; } else out.push({ from: day, to: day, uses: Number(u) || 0, amount: Number(a) || 0 }); } return out; }

export function OffersTab() {
  const p = usePeriod(), [find, setFind] = React.useState(""), q = useSides<Offers>("dunkin_offers_span", p, {}, (d) => fair(d.cmp?.days, d.total.days)), d = q.d, one = p.days === 1, over = !!d || !!q.err;
  // one day on its own is drawn among the 28 days up to it
  const around = useAsk<Offers>("dunkin_offers_span", d && one ? { p_from: addD(p.to, -27), p_to: p.to } : null), aDone = !one || !!around.d || !!around.err;
  // then the group's months, all stores together. The function's month rows are for all stores whatever store is asked, so one store is asked for: a small answer
  const mq = useAsk<SM>("dunkin_orc_store_months", over && aDone && H.stores[0] ? { p_code: H.stores[0].code } : null), RM = readMonths(mq.d), GM = givenOf(RM);
  const byMonth = GM.pts.some((x) => x.s1 != null) ? <GivenCard pts={GM.pts} Y={GM.Y} off={RM.off} who="All stores together, from Oracle's monthly totals" perCheck foot="Every month on file, whatever days are picked. The parts above come from Oracle's Discounts report, one day at a time." /> : mq.d || mq.err || !over ? null : <Wait h={260} />;
  if (!d) return q.err ? <><Card title="Offers"><None icon="clock" t="Not loaded" s="Oracle's discounts couldn't be read just now." again={q.again} /></Card>{byMonth}</> : <><Wait h={90} /><Wait h={300} /></>;
  const T = d.total; if (!T.days) return <><Card><NoDays what="Offers" f={d.on_file} p={p} /></Card>{byMonth}</>;
  const f = d.on_file, c = q.side ? d.cmp : null, vs = q.with?.label || "", amt = Number(T.amount) || 0, uses = Number(T.uses) || 0, each = uses ? amt / uses : null, share = T.net ? (100 * amt) / T.net : null, was = c && c.net ? (100 * c.amount) / c.net : null, now = c && c.net_now ? (100 * c.amount_now) / c.net_now : null, k1 = c ? c.store_days_now || 1 : 1, k0 = c ? c.store_days || 1 : 1;
  const B = bars(one ? around.d?.by_day || d.by_day : d.by_day), grain = B.some((b) => b.from !== b.to) ? (d.by_day.length > 185 ? "month" : "week") : "day", top = B.reduce((b, x) => (x.amount > (b?.amount ?? -1) ? x : b), null as Bar | null), others = B.filter((x) => x !== top).map((x) => x.amount).sort((a, b) => a - b), usual = others.length ? others[Math.floor(others.length / 2)] : null, nameB = (b: Bar) => (grain === "day" ? wd(b.from) + ", " + md(b.from) : grain === "month" ? fmtD(b.from, { month: "long", year: "numeric" }) + (b.from.slice(8) === "01" && addD(b.to, 1).slice(8) === "01" ? "" : ", part of it") : stretch(b.from, b.to));
  const rows: Row[] = d.rows.map((r) => ({ name: String(r[0]).trim() || "Not named", uses: Number(r[1]) || 0, amount: Number(r[2]) || 0, avg: r[1] ? r[2] / r[1] : null, share: amt ? r[2] / amt : null, up: c && Number(r[6]) >= 20 ? pctUp(Number(r[4]) / k1, Number(r[6]) / k0) : null })), t = find.trim().toLowerCase(), list = rows.filter((r) => !t || r.name.toLowerCase().includes(t)), cols: TC<Row>[] = c ? [...COLS.slice(0, 2), { k: "up", l: "Change, a store a day", s: "Change", get: (r) => r.up, fmt: (v) => chg(v), phone: innerWidth >= 360 }, ...COLS.slice(2)] : COLS;
  const same = c ? "For one store a day, on " + (c.days < T.days ? count(c.days, "matching day") : "matching days") : "";
  return <>
    {T.days < p.days || q.both ? <div className="flex flex-wrap items-center justify-between gap-2"><Tags><OnFile n={T.days} of={p.days} /></Tags><SidePick q={q} /></div> : null}
    <Tiles n={4}><Tile l="Given away" v={money(amt)} d={c ? <Against v={pctUp(c.amount_now / k1, c.amount / k0)} on={vs} /> : one ? "all stores" : "over " + count(T.days, "day")} /><Tile l="Share of net sales" v={share == null ? "Not in" : share.toFixed(1) + "%"} d={was != null && now != null ? (Math.abs(now - was) < 0.05 ? "the same as " : (now > was ? "+" : "\u2212") + Math.abs(now - was).toFixed(1) + " pts on ") + vs : undefined} /><Tile l="Times an offer was used" v={num(uses)} d={c ? <Against v={pctUp(c.uses_now / k1, c.uses / k0)} on={vs} /> : undefined} /><Tile l="Each time, on average" v={each == null ? "Not in" : cents(each)} d={c && c.uses ? "was " + cents(c.amount / c.uses) : undefined} /></Tiles>
    {B.length > 1 ? <Card title={"Given away by " + grain} sub={one ? "28 days to " + md(p.to) + ". Tap a bar for that day" : grain === "day" ? "Tap a bar for that day's offers" : undefined} info={["Dollars given away at the register by offer: meal deals, loyalty rewards, coupons and the like, as Oracle's Discounts report lists them.", ["What is on file", f?.first && f.last ? stretch(f.first, f.last) + " (" + num(f.days) + " days)." : "No days yet."], "All stores together: it isn't split by store. Shown, not judged."]}>
      <Columns height={innerWidth < 640 ? 200 : 240} name="Given away" fmt={k} sel={one ? B.findIndex((x) => x.from === p.to) : undefined} onSel={grain === "day" ? (i) => { if (B[i] && H.all.includes(B[i].from)) set({ day: B[i].from }); } : undefined} data={B.map((x) => ({ ...(grain === "day" ? { l: wd(x.from).slice(0, 2), l2: String(Number(x.from.slice(8))) } : { l: grain === "month" ? fmtD(x.from, { month: "short" }) : md(x.from) }), t: nameB(x) + ": " + num(x.uses) + " uses", v: x.amount, f: money(x.amount) }))} />
      {grain === "day" && top && usual && top.amount > usual * 1.5 ? <div className="pt-2"><Insight icon="trending-up" t={"Tallest: " + nameB(top)} sub={"Middle day of the others " + money(usual)} v={money(top.amount)} onClick={() => { if (H.all.includes(top.from)) set({ day: top.from }); }} /></div> : null}</Card> : null}
    <TableCard title="By offer" sub={c ? "Change for one store a day, " + (c.days < T.days ? count(c.days, "matching day") + ", " : "") + "on " + vs : p.label} info={["Most dollars first. Tap a heading to sort.", c ? ["Change", same + ". Only days on file on both sides count: " + mdY(p.from) + " to " + mdY(p.to) + " against " + vs + "."] : "A change shows when enough matching days are on file.", "As Oracle's Discounts report lists them, all stores together. Shown, not judged."]} tools={<Find v={find} on={setFind} t="Find an offer" />}>
      <SortTable key={p.from + p.to + t + !!c} rows={list} cols={cols} id={(r) => r.name} name={(r) => r.name} nameL="Offer" first="amount" show={12} word="offers" /></TableCard>
    {byMonth}
  </>;
}
