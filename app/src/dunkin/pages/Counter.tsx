// Today > The counter: Oracle's cards for ONE business day, the day picked at the top. A finished day shows its closing read; a day still
// running shows the latest look, and every card says which it is. All stores together: this reading isn't split by store.
// From dunkin_orc_on(p_day). Nothing is judged: discounts and voids are shown as dollars given away or taken back, in gray and blue.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, Fold, Tag, type Why } from "@/components/kit";
import { lead } from "@/components/takeaway";
import { H, S, agg, cents, count, md, mdY, money, num, set, useAsk, useS, wd, type View } from "@/dunkin/core";
import { PeriodHours } from "@/dunkin/PeriodMore";
import { total, usePeriodData } from "@/dunkin/periodData";
import { OFF } from "@/dunkin/pages/Months";
import type { GM } from "@/dunkin/pages/OrderMonths";
import { None, Note, Oops, Ranked, Stats, Wait, type RankRow } from "@/dunkin/parts";
import { Facts } from "@/dunkin/parts2";
import { DayLine, Hours, OrderTypes, Paid, Sold, clock, share } from "@/dunkin/oracle";

type Amt = { name: string; amount: number }; type Adj = { name: string; count: number; amount: number };
export type On = { allowed?: boolean; day?: string | null; closed?: boolean; read_at?: string | null; days?: [string, boolean][];
  types?: { name: string; net: number; checks: number; avg_check: number | null }[]; tenders?: { name: string; amount: number; count: number }[];
  quarters?: { minutes: number; daypart: string | null; net: number; checks: number }[]; dayparts?: { name: string; net: number; checks: number }[];
  jobs?: { name: string; hours: number; overtime: number }[]; labor?: { hours: number | null; overtime: number | null; pay: number | null; share: number | null } | null;
  totals?: { discounts?: number | null; voids?: { count: number; amount: number } | null; sales?: Amt[]; adjustments?: Adj[] } | null;
  mix?: { total?: { net: number | null; gross: number | null; discounts: number | null; qty: number | null; items: number } | null; groups?: { name: string; net: number; discounts: number; qty: number }[]; items?: { group: string; family: string; name: string; net: number; discounts: number; qty: number; price: number | null }[] } | null };

/** What the answer holds for its day: the pieces that have anything in them */
export function counterOf(d: On | null) {
  const types = (d?.types || []).filter((x) => Number(x.net) || Number(x.checks)), parts = (d?.dayparts || []).filter((x) => Number(x.net) || Number(x.checks)), tenders = (d?.tenders || []).filter((x) => Number(x.amount) || Number(x.count)), jobs = (d?.jobs || []).filter((x) => Number(x.hours)), groups = (d?.mix?.groups || []).filter((x) => Number(x.net)), items = (d?.mix?.items || []).filter((x) => Number(x.net) > 0), Q = (d?.quarters || []).slice().sort((a, b) => a.minutes - b.minutes);
  const fig = (n: string) => { const x = (d?.totals?.sales || []).find((s) => s.name === n); return x ? Number(x.amount) : null; };
  // the day's net sales and checks: Oracle's own Net Sales line first; the day parts add up to it and hold every check once
  const net = fig("Net Sales") ?? (parts.length ? parts.reduce((t, x) => t + Number(x.net || 0), 0) : types.length ? types.reduce((t, x) => t + Number(x.net || 0), 0) : null), checks = parts.length ? parts.reduce((t, x) => t + Number(x.checks || 0), 0) : types.length ? types.reduce((t, x) => t + Number(x.checks || 0), 0) : null;
  const guest = Number(types.find((x) => x.name === GUEST)?.checks || 0);
  const disc = d?.totals?.discounts != null ? Math.abs(Number(d.totals.discounts)) : d?.mix?.total?.discounts != null ? Math.abs(Number(d.mix.total.discounts)) : null;
  return { types, parts, tenders, jobs, groups, items, Q, fig, net, checks: checks == null ? null : checks - guest, guest, disc, any: !!(types.length || parts.length || tenders.length || jobs.length || groups.length || Q.some((x) => Number(x.net) || Number(x.checks))) };
}

/** An order type that is nearly all checks with no money on them. Everywhere else a visit leaves it out (docs/visits_and_comps.md); its few dollars stay in sales */
const GUEST = "Mobile Guest";
const guestWhy = (n: number): Why => (n ? ["Checks", num(n) + " Mobile Guest checks are left out of the count and of the average. Nearly all of them come to $0, and Crunchtime never counted them. Their few dollars stay in net sales."] : "");
/** A month at the counter: Oracle keeps how orders came in and how they were paid by month. The rest of its day cards exist for one day only, and the page says so */
function CounterMonth({ v }: { v: View }) {
  const p = v.from.slice(0, 7), to = useAsk<GM>("dunkin_orc_group_months", { p_kind: "order_type" }), pay = useAsk<GM>("dunkin_orc_group_months", to.d || to.err ? { p_kind: "tender" } : null), { d: P } = usePeriodData(v), T = P ? total(P, H.stores.map((s) => s.code)) : null;
  if (!to.d) return to.err ? <Oops t="Oracle's months couldn't be read just now" again={to.again} /> : <><Wait h={90} /><Wait h={300} /></>;
  const types = (to.d.rows || []).filter((r) => r[0] === p).map((r) => ({ name: String(r[1]), net: Number(r[3]) || 0, checks: Number(r[4]) || 0, avg_check: r[5] == null ? null : Number(r[5]) })).filter((x) => x.net || x.checks).sort((a, b) => b.net - a.net), tenders = (pay.d?.rows || []).filter((r) => r[0] === p).map((r) => ({ name: String(r[1]), amount: Number(r[2]) || 0, count: Number(r[3]) || 0 })).filter((x) => x.amount || x.count).sort((a, b) => b.amount - a.amount), sum = (to.d.totals || []).find((r) => r[0] === p), net = sum ? Number(sum[1]) : null, guest = types.find((x) => x.name === GUEST)?.checks || 0, tx = sum ? Number(sum[2]) - guest : null, months = (to.d.periods || []).slice().sort(), last = months[months.length - 1];
  const read: Why[] = [["Read", "Oracle's own totals for " + v.label + ", all stores together" + (to.d.read_at ? ", read at " + clock(to.d.read_at) : "") + "."]], odd = OFF.includes(p), tag = <>{odd ? <Tag>In question</Tag> : null}<Tag icon="calendar">Whole month, from Oracle</Tag></>, left = new Map<string, string>(((pay.d as any)?.left_out || []).map((x: [string, string]) => [x[0], x[1]]));
  if (!types.length) return <Card title={"The counter, " + v.label}><None icon="clock" t="Not on file for this month" s={months.length ? "Oracle's months go from " + md(months[0] + "-01").split(" ")[0] + " " + months[0].slice(0, 4) + " to " + md(last + "-01").split(" ")[0] + " " + last.slice(0, 4) + "." : undefined} /></Card>;
  return <>
    <Note about="this month" more={["Oracle's monthly totals, all stores together" + (S.scope.type === "all" ? "." : ", so they don't follow the state picked."), ["Kept for one day only", "Sales every 15 minutes, discounts and voids by name, what sold by group and top sellers: Oracle gives those cards one business day at a time. Pick a day to see them."], guestWhy(guest), odd && ["In question", "Oracle's totals for " + v.label + " run high against Crunchtime's, so read them with care."]]}><b className="font-medium text-foreground">{v.label}</b>{S.scope.type === "all" ? "" : ", all stores together"}</Note>
    <Stats items={[["Net sales", net == null ? "Not in yet" : money(net), "From Oracle"], ["Checks", tx == null ? "Not in yet" : num(tx), guest ? "Mobile Guest left out" : undefined], ["Average check", net != null && tx ? cents(net / tx) : "Not in yet"], ["Labor of net sales", T?.pct == null ? "Not in yet" : T.pct.toFixed(1) + "%", "From Crunchtime"]]} />
    <OrderTypes types={types} title="How orders came in" tags={tag} read={read} />
    {tenders.length ? <Paid tenders={tenders} total={tenders.reduce((t, x) => t + x.amount, 0)} count={tenders.reduce((t, x) => t + x.count, 0)} title="How it was paid" tags={tag} read={read} /> : pay.d ? <Card title="How it was paid"><None icon="clock" t={"Not shown for " + v.label} s={left.get(p) ? "Oracle's payments for this month don't agree with its sales." : "Payments aren't on file for this month."} /></Card> : <Wait h={300} />}
    <PeriodHours v={v} codes={null} />
    <Card title="Every 15 minutes, discounts, voids and what sold" tags={<Tag icon="calendar">One day at a time</Tag>}><None icon="calendar" t="Oracle keeps these for one day, not a month" s="Pick a day at the top, or open the latest one." /><Button variant="outline" size="sm" className="mb-3 self-center" onClick={() => set({ day: v.last })}>Open {wd(v.last, "long")}, {md(v.last)}</Button></Card>
  </>;
}
export const CounterPage = ({ v }: { v: View }) => (v.k === "month" ? <CounterMonth v={v} /> : <CounterDay />);
function CounterDay() {
  // the day picked at the top; or, for a day Oracle has closed that the picker can't reach yet (Crunchtime's sales for it aren't in), that day until the picker moves
  useS(); const [own, setOwn] = React.useState<{ day: string; from: string } | null>(null), day = own && own.from === S.day ? own.day : S.day, q = useAsk<On>("dunkin_orc_on", day ? { p_day: day } : null), d = q.d;
  const goTo = (x: string) => { if (H.all.includes(x)) { setOwn(null); set({ day: x }); } else setOwn({ day: x, from: S.day }); };
  if (!d) return q.err ? <Oops t="Oracle's cards for the day couldn't be read just now" again={q.again} /> : <><Wait h={90} /><Wait h={300} /></>;
  const C = counterOf(d), on = (d.days || []).slice().sort((a, b) => b[0].localeCompare(a[0])), name = day ? wd(day, "long") + ", " + mdY(day) : "";
  if (!C.any) return <Card title={"The counter, " + name} info={["Oracle's cards for this day aren't on file. A day is kept once its closing read is in, early the next morning.", ["On file", on.length ? on.slice(0, 6).map((x) => wd(x[0]) + ", " + md(x[0]) + (x[1] ? "" : " (so far)")).join("; ") + (on.length > 6 ? " and " + (on.length - 6) + " more days." : ".") : "No day is on file yet."]]}><None icon="clock" t="Not loaded yet" s={on.length ? "Latest on file: " + wd(on[0][0]) + ", " + md(on[0][0]) + (on[0][1] ? "" : ", so far") : "No day is on file yet"} />
    {on.length && on[0][0] !== day ? <Button variant="outline" size="sm" className="mb-4 self-center" onClick={() => goTo(on[0][0])}>Go to {wd(on[0][0], "long")}, {md(on[0][0])}</Button> : null}</Card>;
  const done = !!d.closed, at = clock(d.read_at), /* a finished day says so once, at the top; while a day is still running every card says it */ tags = done ? undefined : <Tag icon="clock">{"So far, " + (at.split(",")[0] || at)}</Tag>, L = agg(H.stores.map((s) => s.code), day || ""), oh = d.labor?.hours == null ? null : Number(d.labor.hours);
  const read: Why[] = [["Read", (done ? "Oracle's closing read for " : "So far: ") + name + ", taken at " + at + "."]], adj = (d.totals?.adjustments || []).filter((x) => Number(x.count) || Number(x.amount)), before = C.net != null && C.disc != null ? C.net + C.disc : null, back: RankRow[] = (C.disc != null ? [{ k: "disc", name: "Discounts", sub: before ? share(C.disc, before) + " of gross" : undefined, t: money(C.disc), v: C.disc }] as RankRow[] : []).concat(adj.filter((x) => x.name !== "Manager Voids" || Number(x.count)).map((x) => ({ k: x.name, name: x.name === "Error Corrects" ? "Taken off before sending" : x.name === "Manager Voids" ? "Manager voids" : x.name, sub: count(x.count, "time"), t: money(Math.abs(Number(x.amount))), v: Math.abs(Number(x.amount)) }))).sort((x, y) => (y.v || 0) - (x.v || 0)), P = C.tenders.slice().sort((x, y) => y.amount - x.amount);
  const figs = (d.totals?.sales || []).filter((x) => Number(x.amount)).map((x) => ({ n: x.name === "Total Discounts" ? "Discounts given away" : x.name, v: x.name === "Total Discounts" ? Math.abs(Number(x.amount)) : Number(x.amount) }));
  return <>
    <Note about="this reading" more={[done ? "Oracle's closing read for " + name + ", taken at " + at + ". These numbers are final for the day." : name + " as Oracle had it at " + at + ". The day isn't finished, so these numbers will grow; they stay as they are until the next read.", guestWhy(C.guest), "All stores together: this reading isn't split by store" + (S.scope.type === "all" ? "." : ", so it doesn't follow the state picked."), day !== S.day && "The day picker can't reach this day yet, because Crunchtime's sales for it aren't in."]}><b className="font-medium text-foreground">{done ? "Finished day" : "So far, " + (at.split(",")[0] || at)}</b>, {wd(day)} {md(day)}{S.scope.type === "all" ? "" : ", all stores together"}{day !== S.day ? <>. <button type="button" onClick={() => setOwn(null)} className="font-medium text-foreground underline decoration-fu-line-strong underline-offset-4">Back to {wd(S.day)}, {md(S.day)}</button></> : null}</Note>
    <Stats items={[["Net sales", C.net == null ? "Not in yet" : money(C.net)], ["Checks", C.checks == null ? "Not in yet" : num(C.checks), C.guest ? "Mobile Guest left out" : undefined], ["Average check", C.net != null && C.checks ? cents(C.net / C.checks) : "Not in yet"], ["Labor of net sales", L.pct == null ? "Not in yet" : L.pct.toFixed(1) + "%", "From Crunchtime"]]} />
    {C.types.length ? <OrderTypes types={C.types} title="How orders came in" tags={tags} read={read} /> : null}
    <DayLine quarters={C.Q} parts={C.parts} title="Through the day" tags={tags} read={read} />
    {C.disc != null || adj.length ? <Card title="Given away and taken back" say={lead(back.map((x) => ({ k: x.name, v: x.v })), (t) => t.k + " were the biggest part")} tags={tags} sub="Discounts, voids and returns" info={["Discounts given at the register, and what was voided, returned or cancelled, as Oracle names them. Shown, not judged.", ["Gross", "Sales before discounts."], "Oracle lists discounts and voids as minus numbers; here they are the dollars given away or taken back.", ["Taken off before sending", "A line rung and removed before the check was sent. Oracle calls it an error correct."], ...read]}>
      <Ranked wide first={8} word="kinds" rows={back} /></Card> : null}
    {P.length ? <Paid tenders={P} total={P.reduce((t, x) => t + Number(x.amount || 0), 0)} count={P.reduce((t, x) => t + Number(x.count || 0), 0)} title="How it was paid" tags={tags} read={read} /> : null}
    {C.groups.length ? <Sold groups={C.groups} title="What sold" tags={tags} read={read} /> : null}
    {C.items.length ? <Card title="Top sellers" say={lead(C.items.slice(0, 2).map((x) => ({ k: x.name, v: x.net })), (t) => t.k + " sold the most")} tags={tags} sub="By net sales" info={["The " + Math.min(60, C.items.length) + " biggest of " + num(d.mix?.total?.items ?? C.items.length) + " items rung, all stores together. The price is for one, before discounts.", ...read]}><Ranked wide first={innerWidth < 640 ? 5 : 8} word="items" rows={C.items.slice(0, 60).map((x, i) => ({ k: i + x.name, name: x.name, sub: num(x.qty) + " sold" + (x.price != null ? " at " + cents(x.price) : ""), t: money(x.net), v: x.net }))} /></Card> : null}
    {done || L.hours != null ? <Hours labor={L} oracle={done ? oh : null} title="Hours worked" read={read} /> : null}
    {figs.length ? <Card title="The day's totals" tags={tags} sub="As Oracle has them" info={["Oracle's own sales figures for the business day, by the names Oracle gives them.", ...read]}><Fold l="Tax, service charges and the rest" n={figs.length}><Facts items={figs.map((x) => [x.n, money(x.v)])} /></Fold></Card> : null}
  </>;
}
