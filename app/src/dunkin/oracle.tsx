// The cards Today so far and The counter share, from Oracle's registers: how orders came in, the day by quarter-hour,
// how it was paid and what sold; and the day's hours, which come from Crunchtime. All stores together. Nothing is judged.
import * as React from "react";
import { Trend } from "@/components/charts";
import { Card, Fold, Seg, Tile, Tiles, type Why } from "@/components/kit";
import { Share } from "@/components/look";
import { lead } from "@/components/takeaway";
import { k } from "@/lib/format";
import { cents, hrs, money, num, wd, type Agg } from "@/dunkin/core";
import { None, Ranked } from "@/dunkin/parts";
import { ClockTag } from "@/dunkin/clock";

export const clock = (t?: string | null) => (t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + ", " + new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
/** The date at the stores (Central) a reading was taken on, and today's. A reading that isn't from today is called by its own day, never "today" */
export const dateAt = (t?: string | null) => (t ? new Date(t) : new Date()).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), today = () => dateAt(), weekday = (d: string) => wd(d, "long");
/** The register's short names in the words the other pages use */
const PLAIN: Record<string, string> = { "Drive Thru": "Drive-thru", "Mobile DT": "App, drive-thru", "Mobile Walk In": "App, walk-in", "Eat In": "Eat in", "Kiosk Eat In": "Kiosk, eat in" }, plain = (n: string) => PLAIN[n.trim()] || n.replace(/:\s*/, ": ");
export const oclock = (m: number, long = true) => { const h = Math.floor(m / 60) % 24, q = m % 60, t = (h % 12 || 12) + (q ? ":" + String(q).padStart(2, "0") : ""); return long ? t + (h < 12 ? " AM" : " PM") : (h % 12 || 12) + (h < 12 ? "a" : "p"); };
export const share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in"), isApp = (n: string) => /doordash|uber|grub/i.test(n), isGift = (n: string) => /gift card/i.test(n), isCash = (n: string) => /^cash$/i.test(n), isCard = (n: string) => /visa|mastercard|discover|american express|amex/i.test(n);
/** Day parts in the order of the clock, whatever order they arrive in */
const order = (n: string) => { const m = /^(\d+)\s*(AM|PM)/i.exec(n); if (!m) return 99; return (Number(m[1]) % 12) + (/pm/i.test(m[2]) ? 12 : 0); };
type Common = { title: string; tags?: React.ReactNode; /** where and when it was read, for behind the "i" */ read: Why[] };
type Type = { name: string; net: number; checks: number; avg_check: number | null };
export function OrderTypes({ types, title, tags, read }: Common & { types: Type[] }) {
  const T = types.reduce((t, x) => t + Number(x.net || 0), 0);
  return <Card title={title} say={lead(types.map((x) => ({ k: plain(x.name), v: Number(x.net || 0) })), (t) => t.k + " brought in the most")} tags={tags} sub="Share of net sales" info={["How each store's registers ring an order. App, drive-thru is an order made in the app and picked up at the window; the register calls it Mobile DT.", "Share is of the net sales across these types. Avg is net sales for each check.", "All stores together: this reading isn't split by store.", ...read]}><Ranked wide first={6} whole={{ n: "All net sales", v: T }} word="order types" rows={types.map((x) => ({ k: x.name, name: plain(x.name), sub: num(x.checks) + " checks" + (x.avg_check != null ? ", " + cents(x.avg_check) + " avg" : ""), side: share(x.net, T), t: money(x.net), v: x.net }))} /></Card>;
}
export function DayLine({ quarters, parts, title, tags, read }: Common & { quarters: { minutes: number; daypart: string | null; net: number; checks: number }[]; parts: { name: string; net: number; checks: number }[] }) {
  const [m, setM] = React.useState("Sales"), Q0 = quarters; let a = 0, z = Q0.length - 1; while (a < z && !Number(Q0[a].net) && !Number(Q0[a].checks)) a++; while (z > a && !Number(Q0[z].net) && !Number(Q0[z].checks)) z--;
  const Q = Q0.slice(a, z + 1), step = innerWidth < 640 ? 180 : 120, names = Q.map((x, i) => (x.minutes % step === 0 ? i : -1)).filter((i) => i >= 0), P = parts.slice().sort((x, y) => order(x.name) - order(y.name));
  if (Q.length < 3) return null;
  const long = (n: string) => n.replace(/\s-\s/, " to "), busy = lead(P.map((x) => ({ k: x.name, v: Number(m === "Sales" ? x.net : x.checks) || 0 })), (t) => t.k), at = busy ? Q.map((x, i) => (x.daypart === busy ? i : -1)).filter((i) => i >= 0) : [];
  return <Card title={title} say={busy ? long(busy) + " brought in the most" + (m === "Sales" ? "" : " checks") : null} tags={tags} sub="Every 15 minutes" right={<Seg o={["Sales", "Checks"]} v={m} on={setM} />} info={["Net sales and checks rung in each quarter-hour, and the same added up by Oracle's day parts.", "All stores together: this reading isn't split by store.", ...read]}>
    <div className={P.length ? "grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]" : ""}><Trend latest={false} span={innerWidth < 640 && at.length > 1 && at[at.length - 1] - at[0] === at.length - 1 ? { a: at[0], z: at[at.length - 1], t: "" } : undefined} height={innerWidth < 640 ? 210 : 290} fmt={m === "Sales" ? k : (v) => num(v)} exact={m === "Sales" ? money : (v) => num(v)} names={names} labels={Q.map((x) => oclock(x.minutes, false))} titles={Q.map((x) => oclock(x.minutes) + " to " + oclock(x.minutes + 15) + (x.daypart ? ": part of " + x.daypart.replace(/\s-\s/, " to ") : ""))} series={[{ n: m === "Sales" ? "Net sales" : "Checks", v: Q.map((x) => Number(m === "Sales" ? x.net : x.checks) || 0), area: true }]} />
      {P.length ? <div className="flex flex-col"><Ranked whole={{ n: "The whole day" }} word="parts" rows={P.map((x) => ({ k: x.name, name: x.name.replace(/\s-\s/, " to "), side: m === "Sales" ? num(x.checks) + " checks" : money(x.net), t: m === "Sales" ? money(x.net) : num(x.checks), v: m === "Sales" ? x.net : x.checks }))} /></div> : null}</div></Card>;
}
/** The day's hours, from Crunchtime only. Oracle's own hours are never shown as worked: jobs with no hourly pay there are left clocked in all day */
export function Hours({ labor: A, oracle, title, read }: Common & { /** Crunchtime's sums for the day, every store */ labor: Agg; /** the hours Oracle holds for the same day */ oracle: number | null }) {
  const times = A.hours && oracle ? oracle / A.hours : null;
  return <Card title={title} sub="From Crunchtime" tags={<ClockTag every />} info={["Hours worked and what they cost, every store together, from Crunchtime. Labor of sales counts stores with both hours and at least $100 in sales.", "Shown, not judged: no labor targets are set.",
    ["Why not Oracle's hours", "Oracle counts people who never clock out there as working all 24 hours. Nearly all of them are in jobs with no hourly pay, mostly managers and franchisees, and few of those hours reach Crunchtime. So Oracle's hours by job aren't shown."], ...read]}>
    <Tiles n={4}><Tile l="Hours" v={A.hours == null ? "Not in yet" : num(A.hours)} /><Tile l="Overtime hours" v={A.hours == null ? "Not in yet" : A.ot == null ? "None on file" : hrs(A.ot)} /><Tile l="Labor cost" v={A.cost == null ? "Not in yet" : money(A.cost)} /><Tile l="Labor of sales" v={A.pct == null ? "Not in yet" : A.pct.toFixed(1) + "%"} /></Tiles>
    <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{times != null && times >= 1.1 ? "Oracle shows " + num(oracle!) + " hours for the same day, " + times.toFixed(1) + " times as many, because some people never clock out there." : "Oracle's own hours aren't used, because some people never clock out there."} Most managers with no hourly pay aren't in Crunchtime's hours.</p></Card>;
}
/** How it was paid: the kinds as one split bar, with every way to pay and the delivery apps under it. On a phone those two open on a tap */
export function Paid({ tenders: P, total, count: n, title, tags, read }: Common & { tenders: { name: string; amount: number; count: number }[]; total: number; count: number }) {
  const sum = (f: (n: string) => boolean) => P.filter((x) => f(x.name)).reduce((t, x) => t + Number(x.amount || 0), 0), apps = P.filter((x) => isApp(x.name)), kinds: [string, number][] = [["Cards", sum((q) => isCard(q) && !isGift(q))], ["Gift cards", sum(isGift)], ["Cash", sum(isCash)], ["Delivery apps", sum(isApp)]], rest = total - kinds.reduce((t, x) => t + x[1], 0), parts = kinds.filter((x) => x[1] > 0).map(([k, v]) => ({ k, v, t: money(v) }));
  const phone = innerWidth < 768, ways = <Ranked first={6} whole={{ n: "Everything paid", v: total }} word="ways to pay" rows={P.map((x) => ({ k: x.name, name: x.name.replace(/ Tender$/, ""), sub: num(x.count) + " payments", side: share(x.amount, total), t: money(x.amount), v: x.amount }))} />, app = apps.length ? <Ranked whole={{ n: "Everything paid", v: total }} word="apps" rows={apps.map((x) => ({ k: x.name, name: x.name.replace(/ Tender$/, ""), sub: num(x.count) + " orders", side: share(x.amount, total), t: money(x.amount), v: x.amount }))} /> : <None t="No delivery app payments in this reading" />;
  return <Card title={title} say={lead(kinds.map(([k, v]) => ({ k, v })), (t) => t.k + " paid for the most")} tags={tags} sub={money(total) + " paid, cash included, in " + num(n) + " payments"} info={["Everything paid, cash included: " + money(total) + " in " + num(n) + " payments. Cards are credit and debit cards.", "All stores together: this reading isn't split by store.", ...read]}>
    <Share label="How it was paid" parts={rest > 0.5 ? [...parts, { k: "Other", v: rest, t: money(rest), rest: true }] : parts} />
    {phone ? <div className="mt-3"><Fold l="Every way to pay" n={P.length}>{ways}</Fold><Fold l="Delivery apps" n={apps.length}>{app}</Fold></div>
      : <div className="mt-5 grid gap-x-10 gap-y-5 border-t border-border pt-4 md:grid-cols-2"><div className="flex min-w-0 flex-col"><p className="pb-1 text-[14px] text-muted-foreground">Every way to pay</p>{ways}</div><div className="min-w-0"><p className="pb-1 text-[14px] text-muted-foreground">Delivery apps, share of everything paid</p>{app}</div></div>}</Card>;
}
export function Sold({ groups, title, tags, read, sum }: Common & { /** say what the discounts add up to across the groups, where no other card does */ sum?: boolean; groups: { name: string; net: number; discounts: number; qty: number }[] }) {
  const T = groups.reduce((t, x) => t + Number(x.net || 0), 0), D = groups.reduce((t, x) => t + Math.abs(Number(x.discounts || 0)), 0);
  return <Card title={title} say={lead(groups.map((x) => ({ k: x.name.trim(), v: Number(x.net || 0) })), (t) => t.k + " brought in the most")} tags={tags} sub="Share of net sales" info={["Oracle sorts every item into a major group such as Beverage, Bakery or Food AM. Groups with no dollars, such as flavor and size lines, are left out.", "Off is what was given away in discounts" + (sum ? ": " + money(D) + " across these groups" : "") + ". Shown, not judged.", "All stores together: this reading isn't split by store.", ...read]}><Ranked wide first={6} whole={{ n: "All net sales", v: T }} word="groups" rows={groups.map((x) => ({ k: x.name, name: x.name.trim(), sub: num(x.qty) + " sold" + (Number(x.discounts) ? ", " + money(Math.abs(Number(x.discounts))) + " off" : ""), side: share(x.net, T), t: money(x.net), v: x.net }))} /></Card>;
}
