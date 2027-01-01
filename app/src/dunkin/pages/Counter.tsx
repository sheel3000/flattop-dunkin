// Today > The counter: Oracle's cards for ONE business day, the day picked at the top. A finished day shows its closing read; a day still
// running shows the latest look, and every card says which it is. All stores together: this reading isn't split by store.
// From dunkin_orc_on(p_day). Nothing is judged: discounts and voids are shown as dollars given away or taken back, in gray and blue.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { H, S, agg, cents, count, md, mdY, money, num, set, useAsk, useS, wd } from "@/dunkin/core";
import { None, Note, Oops, Ranked, Stats, Wait } from "@/dunkin/parts";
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
  const disc = d?.totals?.discounts != null ? Math.abs(Number(d.totals.discounts)) : d?.mix?.total?.discounts != null ? Math.abs(Number(d.mix.total.discounts)) : null;
  return { types, parts, tenders, jobs, groups, items, Q, fig, net, checks, disc, any: !!(types.length || parts.length || tenders.length || jobs.length || groups.length || Q.some((x) => Number(x.net) || Number(x.checks))) };
}

export function CounterPage() {
  // the day picked at the top; or, for a day Oracle has closed that the picker can't reach yet (Crunchtime's sales for it aren't in), that day until the picker moves
  useS(); const [own, setOwn] = React.useState<{ day: string; from: string } | null>(null), day = own && own.from === S.day ? own.day : S.day, q = useAsk<On>("dunkin_orc_on", day ? { p_day: day } : null), d = q.d;
  const goTo = (x: string) => { if (H.all.includes(x)) { setOwn(null); set({ day: x }); } else setOwn({ day: x, from: S.day }); };
  if (!d) return q.err ? <Oops t="Oracle's cards for the day couldn't be read just now" again={q.again} /> : <><Wait h={90} /><Wait h={300} /></>;
  const C = counterOf(d), on = (d.days || []).slice().sort((a, b) => b[0].localeCompare(a[0])), name = day ? wd(day, "long") + ", " + mdY(day) : "";
  if (!C.any) return <Card title={"The counter, " + name} info={["Oracle's cards for this day aren't on file. A day is kept once its closing read is in, early the next morning.", ["On file", on.length ? on.slice(0, 6).map((x) => wd(x[0]) + ", " + md(x[0]) + (x[1] ? "" : " (so far)")).join("; ") + (on.length > 6 ? " and " + (on.length - 6) + " more days." : ".") : "No day is on file yet."]]}><None icon="clock" t="Not loaded yet" s={on.length ? "Latest on file: " + wd(on[0][0]) + ", " + md(on[0][0]) + (on[0][1] ? "" : ", so far") : "No day is on file yet"} />
    {on.length && on[0][0] !== day ? <Button variant="outline" size="sm" className="mb-4 self-center" onClick={() => goTo(on[0][0])}>Go to {wd(on[0][0], "long")}, {md(on[0][0])}</Button> : null}</Card>;
  const done = !!d.closed, at = clock(d.read_at), /* a finished day says so once, at the top; while a day is still running every card says it */ tags = done ? undefined : <Tag icon="clock">{"So far, " + (at.split(",")[0] || at)}</Tag>, L = agg(H.stores.map((s) => s.code), day || ""), oh = d.labor?.hours == null ? null : Number(d.labor.hours);
  const read: Why[] = [["Read", (done ? "Oracle's closing read for " : "So far: ") + name + ", taken at " + at + "."]], adj = (d.totals?.adjustments || []).filter((x) => Number(x.count) || Number(x.amount)), before = C.net != null && C.disc != null ? C.net + C.disc : null, P = C.tenders.slice().sort((x, y) => y.amount - x.amount);
  const figs = (d.totals?.sales || []).filter((x) => Number(x.amount)).map((x) => ({ n: x.name === "Total Discounts" ? "Discounts given away" : x.name, v: x.name === "Total Discounts" ? Math.abs(Number(x.amount)) : Number(x.amount) })), figM = Math.max(1, ...figs.map((x) => x.v));
  return <>
    <Note about="this reading" more={[done ? "Oracle's closing read for " + name + ", taken at " + at + ". These numbers are final for the day." : name + " as Oracle had it at " + at + ". The day isn't finished, so these numbers will grow; they stay as they are until the next read.", "All stores together: this reading isn't split by store" + (S.scope.type === "all" ? "." : ", so it doesn't follow the state picked."), day !== S.day && "The day picker can't reach this day yet, because Crunchtime's sales for it aren't in."]}><b className="font-medium text-foreground">{done ? "Finished day" : "So far, " + (at.split(",")[0] || at)}</b>, {wd(day)} {md(day)}{S.scope.type === "all" ? "" : ", all stores together"}{day !== S.day ? <>. <button type="button" onClick={() => setOwn(null)} className="font-medium text-foreground underline decoration-fu-line-strong underline-offset-4">Back to {wd(S.day)}, {md(S.day)}</button></> : null}</Note>
    <Stats items={[["Net sales", C.net == null ? "Not in yet" : money(C.net)], ["Checks", C.checks == null ? "Not in yet" : num(C.checks)], ["Average check", C.net != null && C.checks ? cents(C.net / C.checks) : "Not in yet"], ["Labor of net sales", L.pct == null ? "Not in yet" : L.pct.toFixed(1) + "%", "From Crunchtime"]]} />
    {C.types.length ? <OrderTypes types={C.types} title="How orders came in" tags={tags} read={read} /> : null}
    <DayLine quarters={C.Q} parts={C.parts} title="Through the day" tags={tags} read={read} />
    {C.disc != null || adj.length ? <Card title="Given away and taken back" tags={tags} sub="Discounts, voids and returns" info={["Discounts given at the register, and what was voided, returned or cancelled, as Oracle names them. Shown, not judged.", ["Gross", "Sales before discounts."], "Oracle lists discounts and voids as minus numbers; here they are the dollars given away or taken back.", ["Error correct", "A line rung and removed before the check was sent."], ...read]}>
      <Tiles>{C.disc != null ? <Tile l="Discounts" v={money(C.disc)} d={before ? share(C.disc, before) + " of gross" : undefined} /> : null}
        {adj.filter((x) => x.name !== "Manager Voids" || Number(x.count)).map((x) => <Tile key={x.name} l={x.name === "Error Corrects" ? "Error corrects" : x.name === "Manager Voids" ? "Manager voids" : x.name} v={money(Math.abs(Number(x.amount)))} d={count(x.count, "time")} />)}</Tiles></Card> : null}
    {P.length ? <Paid tenders={P} total={P.reduce((t, x) => t + Number(x.amount || 0), 0)} count={P.reduce((t, x) => t + Number(x.count || 0), 0)} title="How it was paid" tags={tags} read={read} /> : null}
    {C.groups.length ? <Sold groups={C.groups} title="What sold" tags={tags} read={read} /> : null}
    {C.items.length ? <Card title="Top sellers" tags={tags} sub="By net sales" info={["The " + Math.min(60, C.items.length) + " biggest of " + num(d.mix?.total?.items ?? C.items.length) + " items rung, all stores together. The price is for one, before discounts.", ...read]}><Ranked wide first={8} word="items" rows={C.items.slice(0, 60).map((x, i) => ({ k: i + x.name, name: x.name, sub: num(x.qty) + " sold" + (x.price != null ? " at " + cents(x.price) : ""), t: money(x.net), v: x.net }))} /></Card> : null}
    {done || L.hours != null ? <Hours labor={L} oracle={done ? oh : null} title="Hours worked" read={read} /> : null}
    {figs.length ? <Card title="The day's totals" tags={tags} sub="As Oracle has them" info={["Oracle's own sales figures for the business day, by the names Oracle gives them. Each bar is held against the biggest.", ...read]}><Ranked wide max={figM} first={12} word="figures" rows={figs.map((x) => ({ k: x.n, name: x.n, t: money(x.v), v: x.v }))} /></Card> : null}
  </>;
}
