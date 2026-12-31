// Today so far, from single readings of the registers (Oracle MICROS): sales by store, how today was paid (cash included), what sold by major group, and speed of service as Oracle reports it.
import * as React from "react";
import { Card } from "@/components/kit";
import { Icon } from "@/components/ui/icons";
import { GREEN } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { H, S, cents, count, ids, md, money, num, set, useAsk, wd } from "@/dunkin/core";
import { None, Note, Oops, Ranked, Stats, Wait } from "@/dunkin/parts";

type Live = { day: string | null; read_at: string | null; net: number | null; checks: number | null; by_store?: { code: string; name: string; city: string | null; state: string | null; net: number; checks: number; avg: number | null }[] };
type Tender = { read_at: string | null; total?: { amount: number; count: number }; tenders?: { name: string; amount: number; count: number }[] };
type Groups = { read_at: string | null; total?: { qty: number; gross: number; discounts: number; net: number }; groups?: { name: string; qty: number; gross: number; discounts: number; net: number }[] };
type Speed = { read_at: string | null; stores?: { code: string; name: string; city: string | null; state: string | null; net: number; checks: number; speed: number | null; prep: number | null }[] };
export const clock = (t?: string | null) => (t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + ", " + new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in"), isApp = (n: string) => /doordash|uber|grub/i.test(n), isGift = (n: string) => /gift card/i.test(n), isCash = (n: string) => /^cash$/i.test(n), isCard = (n: string) => /visa|mastercard|discover|american express|amex/i.test(n);
/** Lines with the same name are one line: Oracle lists each once for every kind of register */
function fold<T extends { name: string }>(rows: T[], keys: (keyof T)[]): T[] { const o = new Map<string, T>(); for (const r of rows) { const n = String(r.name || "").trim() || "Not named", x = o.get(n); if (!x) o.set(n, { ...r, name: n }); else for (const k of keys) (x as any)[k] = Number(x[k] || 0) + Number(r[k] || 0); } return [...o.values()]; }
const AllOnly = () => (S.scope.type === "all" ? null : <Note>How today was paid and what sold are for all stores together: those two Oracle readings aren't split by store. The store lists on this page follow the state picked.</Note>);

function Paid() {
  const { d, err, again } = useAsk<Tender>("dunkin_extra", { p_what: "tender" }); if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const P = fold(d.tenders || [], ["amount", "count"]).filter((x) => Number(x.amount) || Number(x.count)).sort((a, b) => b.amount - a.amount), T = d.total?.amount || P.reduce((t, x) => t + x.amount, 0), sum = (f: (n: string) => boolean) => P.filter((x) => f(x.name)).reduce((t, x) => t + x.amount, 0), apps = P.filter((x) => isApp(x.name));
  if (!P.length) return <Card title="How today was paid"><None t="Oracle's payments haven't been read yet today." /></Card>;
  return <>
    <Stats items={[["Cash", money(sum(isCash)), share(sum(isCash), T) + " of today's payments"], ["Credit and debit cards", money(sum((n) => isCard(n) && !isGift(n))), share(sum((n) => isCard(n) && !isGift(n)), T) + " of today's payments"], ["Gift cards", money(sum(isGift)), share(sum(isGift), T) + " of today's payments"], ["Delivery apps", money(sum(isApp)), share(sum(isApp), T) + " of today's payments"]]} />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card title="How today was paid" sub={money(T) + " in " + count(d.total?.count, "payment") + ", cash included. Read from Oracle at " + clock(d.read_at)}><Ranked first={8} word="ways to pay" rows={P.map((x) => ({ k: x.name, name: x.name.replace(/ Tender$/, ""), sub: share(x.amount, T) + " of today's payments, " + count(x.count, "payment"), t: money(x.amount), v: x.amount }))} /></Card>
      <Card title="Delivery apps today" sub="Their share of everything paid today, cash included">{apps.length ? <Ranked color={GREEN} word="apps" rows={apps.map((x) => ({ k: x.name, name: x.name.replace(/ Tender$/, ""), sub: share(x.amount, T) + " of today's payments, " + count(x.count, "order"), t: money(x.amount), v: x.amount }))} /> : <None t="No delivery app payments in this reading." />}</Card>
    </div>
  </>;
}
function Sold() {
  const { d, err, again } = useAsk<Groups>("dunkin_extra", { p_what: "groups" }); if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const G = fold(d.groups || [], ["qty", "gross", "discounts", "net"]).filter((x) => Number(x.gross) !== 0).sort((a, b) => b.net - a.net), T = G.reduce((t, x) => t + x.net, 0), disc = G.reduce((t, x) => t + Number(x.discounts || 0), 0);
  return <Card title="What sold today" sub={"Net sales by Oracle's major groups. Read from Oracle at " + clock(d.read_at)} info={["Oracle sorts every item into a major group such as Beverage, Bakery or Food AM.", "Discounts are negative numbers, shown as Oracle has them.", "Groups with no dollars, such as flavor and size lines, are left out."]}>{G.length ? <><Ranked wide first={8} word="groups" rows={G.map((x) => ({ k: x.name, name: x.name, sub: [share(x.net, T) + " of net sales", num(x.qty) + " sold", Number(x.discounts) ? money(x.discounts) + " in discounts" : ""].filter(Boolean).join(", "), t: money(x.net), v: x.net }))} /><p className="pt-2 text-[14px] text-muted-foreground">Discounts across these groups: {money(disc)}. Shown, not judged.</p></> : <None t="Oracle's sales by group haven't been read yet today." />}</Card>;
}
type SK = "name" | "net" | "checks" | "speed" | "prep";
/** Speed of service and prep time, exactly as Oracle gives them. The unit isn't confirmed, so nothing is converted and nothing is called slow or fast */
function SpeedTable() {
  const { d, err, again } = useAsk<Speed>("dunkin_extra", { p_what: "speed" }), [by, setBy] = React.useState<{ k: SK; d: 1 | -1 }>({ k: "net", d: -1 }), [open, setOpen] = React.useState(false), on = new Set(ids());
  if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const rows = (d.stores || []).filter((r) => on.has(r.code) || (S.scope.type === "all" && !H.by[r.code])).map((r) => ({ ...r, short: H.by[r.code] ? H.by[r.code].short : r.name })), val = (r: (typeof rows)[number]) => (by.k === "name" ? r.short : r[by.k]);
  const sorted = rows.slice().sort((a, b) => { const p = val(a), q = val(b); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : (typeof p === "string" ? p.localeCompare(q as string) : p - (q as number)) * by.d; }), list = open ? sorted : sorted.slice(0, 12), n = (v: number | null) => (v == null ? "–" : String(v));
  const Th = ({ f, l, s, c }: { f: SK; l: string; s?: string; c?: string }) => { const is = by.k === f; return <th scope="col" aria-sort={is ? (by.d < 0 ? "descending" : "ascending") : undefined} className={cn("px-1 py-0 font-medium sm:px-2", f === "name" ? "pl-4 text-left sm:pl-5" : "text-right last:pr-4 sm:last:pr-5", c)}><button type="button" onClick={() => setBy({ k: f, d: is ? (-by.d as 1 | -1) : f === "name" ? 1 : -1 })} className={cn("inline-flex min-h-11 items-center gap-0.5 text-right leading-tight hover:text-foreground", is && "text-foreground")}>{is ? <Icon name="chevron-down" size={13} className={cn("shrink-0", by.d > 0 && "rotate-180")} /> : null}<span className="sm:hidden">{s || l}</span><span className="max-sm:hidden">{l}</span></button></th>; };
  return <Card className="overflow-hidden p-0 sm:p-0"><div className="p-4 sm:px-5"><h2 className="text-[17px] font-medium tracking-[-0.015em] text-foreground">Speed of service today</h2><p className="text-[14px] text-muted-foreground">Average speed of service and average prep time by store, as Oracle reports it; unit not confirmed yet. Nothing is converted or judged. Read from Oracle at {clock(d.read_at)}</p></div>
    {rows.length ? <><table className="w-full table-fixed text-[15px] max-[23.4rem]:text-[13px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><Th f="name" l="Store" /><Th f="net" l="Net sales so far" c="w-[16%] max-sm:hidden" /><Th f="checks" l="Checks" c="w-[19%] sm:w-[12%]" /><Th f="speed" l="Average speed of service" s="Speed of service" c="w-[22%]" /><Th f="prep" l="Average prep time" s="Prep time" c="w-[19%]" /></tr></thead>
      <tbody>{list.map((r) => <tr key={r.code} onClick={() => { if (H.by[r.code]) set({ peek: r.code }); }} className="cursor-pointer border-b border-border text-foreground last:border-b-0 hover:bg-fu-sunken"><td className="py-2.5 pl-4 pr-1 sm:pl-5"><span className="block font-medium leading-tight [overflow-wrap:anywhere]">{r.short}</span><span className="block truncate text-[13px] leading-tight text-muted-foreground">{[r.city, r.state].filter(Boolean).join(", ")}</span></td><td className="px-2 text-right tabular-nums max-sm:hidden">{money(r.net)}</td><td className="px-1 text-right tabular-nums sm:px-2">{num(r.checks)}</td><td className="px-1 text-right tabular-nums sm:px-2">{n(r.speed)}</td><td className="px-1 pr-4 text-right tabular-nums sm:px-2 sm:pr-5">{n(r.prep)}</td></tr>)}</tbody></table>
      {sorted.length > 12 ? <button type="button" onClick={() => setOpen(!open)} className="h-12 w-full border-t border-border px-4 text-left text-[15px] font-medium text-muted-foreground hover:text-foreground sm:px-5">{open ? "Show fewer" : "Show all " + sorted.length + " stores"}</button> : null}</> : <p className="border-t border-border px-5 py-10 text-center text-[15px] text-muted-foreground">Oracle's speed of service hasn't been read yet today.</p>}</Card>;
}
/** The whole "Today so far" tab */
export function SoFarPage() {
  const { d, err, again } = useAsk<Live>("dunkin_more", { p_what: "live" }), on = new Set(ids()), all = S.scope.type === "all";
  if (!d) return err ? <Oops t={err} again={again} /> : <Wait h={300} />;
  const rows = (d.by_store || []).filter((r) => all || on.has(r.code)).sort((a, b) => b.net - a.net), net = all && d.net != null ? d.net : rows.reduce((t, r) => t + Number(r.net || 0), 0), tx = all && d.checks != null ? d.checks : rows.reduce((t, r) => t + Number(r.checks || 0), 0);
  if (!d.day || !rows.length) return <Card><None t="Oracle hasn't been read yet today." /></Card>;
  return <>
    <Stats items={[["Net sales so far", money(net), wd(d.day, "long") + ", " + md(d.day)], ["Checks", num(tx)], ["Average check", tx ? cents(net / tx) : "Not in"], ["Stores with sales", rows.length + " of " + on.size]]} />
    <Note>Each part of this page is one reading of the registers (Oracle MICROS), with its time shown. It is not a running count: it stays as it is until the next read. Sales by store were read at {clock(d.read_at)}.</Note>
    <AllOnly />
    <Paid />
    <Sold />
    <Card title="Sales so far by store" sub={"Read from Oracle at " + clock(d.read_at)}><Ranked wide first={10} word="stores" rows={rows.map((r) => ({ k: r.code, name: H.by[r.code] ? H.by[r.code].short : r.name, sub: [[r.city, r.state].filter(Boolean).join(", "), count(r.checks, "check"), r.avg != null ? cents(r.avg) + " average" : ""].filter(Boolean).join(", "), t: money(r.net), v: r.net, store: H.by[r.code] ? r.code : undefined }))} /></Card>
    <SpeedTable />
  </>;
}
