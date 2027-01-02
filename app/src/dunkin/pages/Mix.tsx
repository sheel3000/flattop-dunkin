// Sales by menu category for any stretch (dunkin_items_span), and how guests paid: every way to pay from Oracle, by month or by closed day (dunkin_orc_span),
// then Crunchtime's own payment, discount and paid-out lines, which are on file for its newest day only. All stores together, except the categories.
import { Card, Fold, Tag, Tile, Tiles } from "@/components/kit";
import { Share, type SharePart } from "@/components/look";
import { lead } from "@/components/takeaway";
import { chg, count, md, money, num, useAsk, useS, wd } from "@/dunkin/core";
import { None, Only, Pending, Ranked, Wait } from "@/dunkin/parts";
import { Against, ByMonth, NoDays, SidePick, monthsName, pctUp } from "@/dunkin/spans";
import { orcAbout, orcMonths, orcNew, orcVs, orcWhen, orcWhy, useOrc, type OrcRow } from "@/dunkin/orc";
import { MATCH, SoldTags, useSold } from "@/dunkin/pages/Items";

type Line = { account: string; name: string; amount: number; stores: number };
type Mix = { day: string | null; stores: number | null; payments?: Line[]; sales?: Line[]; discounts?: Line[]; paid_outs?: Line[] };
const sum = (l: Line[]) => l.reduce((t, x) => t + Number(x.amount || 0), 0), share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in");
const isApp = (n: string) => /doordash|uber|grub|postmates|^delivery/i.test(n), isGift = (n: string) => /gift card/i.test(n), isCard = (n: string) => /visa|mastercard|discover|amex|american express|credit card/i.test(n);
/** Sales by category for the stretch picked. The category comes from the item's name, which lands close to Crunchtime's accounts on the day both are on file */
export function Categories() {
  const { p, q } = useSold(), d = q.d, mq = useAsk<Mix>("dunkin_more", d ? { p_what: "mix" } : null), m = mq.d; if (!d) return <Pending err={q.err} again={q.again} />;
  if (!d.days.length) return <Card><NoDays what="Items" f={d.on_file} p={p} /></Card>;
  const L = d.kinds.filter((x) => x[0] !== "Discounts" && x[1] > 0), T = L.reduce((t, x) => t + x[1], 0), off = d.kinds.find((x) => x[0] === "Discounts"), br = L.find((x) => x[0] === "Baskin-Robbins")?.[1] || 0, c = q.side ? d.cmp : null, vs = q.with?.label || "", disc = m?.discounts || [];
  const was = d.kinds.filter((x) => x[0] !== "Discounts").reduce((t, x) => t + x[4], 0), now = d.kinds.filter((x) => x[0] !== "Discounts").reduce((t, x) => t + x[3], 0);
  return <>
    <SoldTags d={d} of={p.days} />
    <Tiles n={4}><Tile l="Before discounts" v={money(T)} d={c ? <Against v={pctUp(now, was)} on={vs} /> : p.days > 1 ? "over " + count(d.days.length, "day") + " on file" : count(d.stores, "store")} /><Tile l="Biggest category" v={L[0][0]} d={share(L[0][1], T)} /><Tile l="Baskin-Robbins share" v={share(br, T)} d={money(br)} /><Tile l="Discounts" v={off ? money(-off[1]) : "None"} d={off ? share(-off[1], T) + " of these sales" : undefined} /></Tiles>
    <Card title="Sales by category" say={lead(L.map((x) => ({ k: x[0], v: x[1] })), (x) => x.k + (/s$|matcha$/.test(x.k) ? " sell" : " sells") + " the most")} sub={c ? "Change is on " + vs + (c.days < d.days.length ? ", " + count(c.days, "matching day") : "") : undefined} right={<SidePick q={q} />} info={["Item sales before discounts, for the days on file.", ["Where a category comes from", "The item's name. On Dec 30, 2026, the one day also on file from Crunchtime's own accounts, the big ones agree within about 2%: donuts $62,604 against $62,761, hot coffee $41,973 against $41,993."], c ? MATCH : "The gray percent is each one's share of these sales."]}><Ranked wide first={8} whole={{ n: "All of these", v: T }} word="categories" rows={L.map((x) => { const g = c && x[4] >= 50 ? pctUp(x[3], x[4]) : null; return { k: x[0], name: x[0], sub: (c ? share(x[1], T) + " of sales, " : "") + count(x[5], "item"), side: c ? (g == null ? undefined : chg(g)) : share(x[1], T), more: [["Sold", num(x[2])], ["Share", share(x[1], T)], ...(c ? [["Matching days now", money(x[3])], ["Then", money(x[4])]] : [])] as [string, string][], t: money(x[1]), v: x[1] }; })} /></Card>
    {disc.length && m?.day ? <Card title="Discounts and refunds" sub="As Crunchtime's accounts have them" tags={<Only t={"Only has " + wd(m.day) + ", " + md(m.day)} />} info={["On file for that one day, all stores together. Shown, not judged. The days picked don't change it."]}><Fold l="See the lines" n={disc.length}><Ranked color="var(--fu-normal)" word="lines" rows={disc.map((x) => ({ k: x.account, name: x.name.replace(/^DDSales/, "Sales").replace(/^BR Sales/, "Baskin-Robbins sales"), sub: count(x.stores, "store"), t: money(x.amount), v: Math.abs(x.amount) }))} /></Fold></Card> : null}
  </>;
}
const tidy = (n: string) => n.replace(/ Tender$/, "").replace(/^Gift Card Redeem$/, "Gift cards").replace(/^Delivery:\s*/, "").replace(/^Credit Card - /, "");
export function Paid() {
  useS(); const { p, q } = useOrc("tender"), d = q.d, m = useAsk<Mix>("dunkin_more", d || q.err ? { p_what: "mix" } : null);
  if (!d) return <Pending err={q.err} again={q.again} />;
  if (!d.rows.length) return <><Card title="Every way to pay"><None icon="calendar" t={"Payments aren't on file for " + p.label} s={d.on_file?.first ? "On file by month from " + monthsName([d.on_file.first]) + "." : undefined} /></Card><OneDay q={m} /></>;
  const R = d.rows.filter((r) => r[2] > 0 || (r[6] || 0) > 0), T = R.reduce((t, r) => t + Math.max(0, r[2]), 0), C = d.cmp ? R.reduce((t, r) => t + Math.max(0, r[4] || 0), 0) : 0, W = d.cmp ? R.reduce((t, r) => t + Math.max(0, r[6] || 0), 0) : 0, when = orcWhen(d, p.label), vs = orcVs(d, p.prev.label), why = orcWhy(d);
  const of = (f: (n: string) => boolean) => R.filter((r) => f(r[0])), cards = of((n) => !isApp(n) && !isGift(n) && isCard(n)), gift = of(isGift), apps = of(isApp), cash = of((n) => /^cash/i.test(n)), rest = R.filter((r) => ![cards, gift, apps, cash].some((L) => L.includes(r))), add = (L: OrcRow[]) => L.reduce((t, r) => t + Math.max(0, r[2]), 0), part = (k: string, L: OrcRow[], left?: boolean): SharePart => ({ k, v: add(L), t: money(add(L)), p: share(add(L), T), rest: left }), most = [part("Cards", cards), part("Gift cards", gift), part("Cash", cash), part("Delivery apps", apps)].find((x) => x.v > T / 2);
  const pts = (r: OrcRow) => (!d.cmp || !C || !W ? null : (100 * (r[4] || 0)) / C - (100 * (r[6] || 0)) / W), sg = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1)) + " pts";
  return <>
    <Card title="How guests paid" say={most ? "More than half is paid with " + ({ Cards: "credit and debit cards", "Gift cards": "gift cards", Cash: "cash", "Delivery apps": "delivery apps" } as Record<string, string>)[most.k] : null} sub={when} tags={<>{d.basis === "months" ? <ByMonth m={orcMonths(d)} p={p} /> : null}<Tag>Oracle only</Tag></>} info={["Everything taken at the registers, cash included, with sales tax, tips and gift cards sold, all stores together. So it comes to more than net sales plus tax.", why, orcAbout(d, "payments"), orcNew(d), !!d.left_out?.length && ["Left out", monthsName(d.left_out) + ": its payments don't agree with its sales in Oracle."]]}>
      {why ? <p data-why className="-mt-1 mb-3 text-[14px] text-muted-foreground">{why}</p> : null}
      <p className="mb-4 flex flex-wrap items-baseline gap-x-2.5"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{money(T)}</b>{d.cmp && W ? <span className="text-[14px] text-muted-foreground"><Against v={pctUp(C / Math.max(1, d.cmp.store_days), W / Math.max(1, d.cmp.was_store_days))} on={vs + ", a store a day"} /></span> : null}</p>
      <Share label="How guests paid" parts={[part("Cards", cards), part("Gift cards", gift), part("Cash", cash), part("Delivery apps", apps), part("Other", rest, true)]} /></Card>
    <Card title="Every way to pay" say={lead(R.map((r) => ({ k: tidy(r[0]), v: r[2] })), (x) => x.k + " takes in the most")} sub={d.cmp ? "Share of payments, change on " + vs : "Share of payments"} info={["The gray number is the change in its share, in points" + (d.cmp ? "" : ", shown when both sides are on file") + ".", "Average is dollars for each payment."]}><Ranked wide first={5} whole={{ n: "Everything paid", v: T }} word="ways to pay" rows={R.filter((r) => r[2] > 0).map((r) => { const x = pts(r); return { k: r[0], name: tidy(r[0]), sub: num(r[3]) + " payments", side: x == null ? undefined : sg(x), more: [["Share", share(r[2], T)], ["Dollars", money(r[2])], ["Average", r[3] ? "$" + (r[2] / r[3]).toFixed(2) : "Not in"], ...(d.cmp && W ? [["Share then", share(r[6] || 0, W)]] : [])] as [string, string][], t: share(r[2], T), v: r[2] }; })} /></Card>
    <OneDay q={m} />
  </>;
}
/** Crunchtime's own lines, on file for one day: paid outs and the delivery apps store count. Says its day, and doesn't move with the picker */
function OneDay({ q }: { q: { d: Mix | null; err: string } }) {
  const d = q.d; if (!d) return q.err ? null : <Wait h={200} />; if (!d.day) return null;
  const P = (d.payments || []).slice().sort((a, b) => b.amount - a.amount), T = sum(P), outs = (d.paid_outs || []).filter((x) => Number(x.amount)), only = <Only t={"Only has " + wd(d.day) + ", " + md(d.day)} />;
  // one day's lines from the other system: for looking up, so they stay folded
  return <Card title="The same in Crunchtime" sub="Its own lines, for looking up" tags={only} info={["Crunchtime's payment lines for that one day, with how many stores had each. Cash is not in this feed. The days picked don't change it.", ["Paid outs", "Negative numbers, as Crunchtime has them: charged tips, gift cards sold and fees."]]}>
    {P.length ? <Fold l="Card, gift card and delivery payments" n={P.length}><Ranked first={7} whole={{ n: "All of these", v: T }} word="ways to pay" rows={P.map((x) => ({ k: x.account + x.name, name: tidy(x.name), sub: count(x.stores, "store"), side: share(x.amount, T), t: money(x.amount), v: x.amount }))} /></Fold> : null}
    {outs.length ? <Fold l="Paid outs: tips, gift cards, fees" n={outs.length}><Ranked color="var(--fu-normal)" word="lines" rows={outs.map((x) => ({ k: x.account, name: x.name.replace(/^Fee Exempt - /, ""), sub: count(x.stores, "store"), t: money(x.amount), v: Math.abs(x.amount) }))} /></Fold> : <p className="border-t border-border pt-3 text-[14px] text-muted-foreground">No paid outs on file for this day</p>}</Card>;
}
