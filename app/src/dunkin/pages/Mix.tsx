// Sales by menu category and how the day was paid, from Crunchtime's accounts for the newest day on file. All stores together.
import { Card, Key, Tag } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { count, md, money, num, useAsk, wd } from "@/dunkin/core";
import { None, Pending, Ranked, Stats } from "@/dunkin/parts";
import { REST, SOFT, Stack, type Part } from "@/dunkin/parts2";

type Line = { account: string; name: string; amount: number; stores: number };
type Mix = { day: string | null; stores: number | null; payments?: Line[]; sales?: Line[]; discounts?: Line[]; paid_outs?: Line[] };
const sum = (l: Line[]) => l.reduce((t, x) => t + Number(x.amount || 0), 0), share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in");
const isApp = (n: string) => /doordash|uber|grub/i.test(n), isGift = (n: string) => /gift card/i.test(n), isCard = (n: string) => /visa|mastercard|discover|amex|credit card/i.test(n);
const cat = (n: string) => { const m = /^Sales\s+(DD|BR)\s+(.+)$/.exec(n); return m ? { n: m[2], br: m[1] === "BR" } : { n: n.replace(/^Sales\s+/, ""), br: false }; };
/** The one day these account lines are on file for */
export function useMixDay(on: boolean): string | null { const { d } = useAsk<Mix>("dunkin_more", on ? { p_what: "mix" } : null); return d?.day || null; }
export function Categories() {
  const { d, err, again } = useAsk<Mix>("dunkin_more", { p_what: "mix" }); if (!d) return <Pending err={err} again={again} />;
  const L = (d.sales || []).map((x) => ({ ...x, c: cat(x.name) })).sort((a, b) => b.amount - a.amount), T = sum(L), br = sum(L.filter((x) => x.c.br)), disc = d.discounts || [];
  if (!L.length) return <Card><None t="Sales by category aren't on file yet" /></Card>;
  return <>
    <Stats items={[["Sales in these categories", money(T), d.day ? wd(d.day, "long") + ", " + md(d.day) : undefined], ["Biggest category", L[0].c.n, share(L[0].amount, T)], ["Baskin-Robbins share", share(br, T), money(br)], ["Stores read", num(d.stores)]]} />
    <Card title="Sales by category" right={<Key items={[[BLUE, "Dunkin'"], [SOFT, "Baskin-Robbins"]]} />} info={["Crunchtime's sales accounts. The gray percent is each one's share of these sales.", "Lighter bars are Baskin-Robbins lines."]}><Ranked wide first={14} whole={{ n: "All sales", v: T }} word="categories" rows={L.map((x) => ({ k: x.account + x.name, name: x.c.n, sub: count(x.stores, "store"), side: share(x.amount, T), color: x.c.br ? SOFT : BLUE, t: money(x.amount), v: x.amount }))} /></Card>
    {disc.length ? <Card title="Discounts and refunds" sub="Share is of category sales" info={["As Crunchtime's accounts have them. Shown, not judged."]}><Ranked color="var(--fu-normal)" word="lines" rows={disc.map((x) => ({ k: x.account, name: x.name.replace(/^DDSales/, "Sales").replace(/^BR Sales/, "Baskin-Robbins sales"), sub: count(x.stores, "store"), side: T ? share(x.amount, T) : undefined, t: money(x.amount), v: Math.abs(x.amount) }))} /></Card> : null}
  </>;
}
export function Paid() {
  const { d, err, again } = useAsk<Mix>("dunkin_more", { p_what: "mix" }); if (!d) return <Pending err={err} again={again} />;
  const P = (d.payments || []).slice().sort((a, b) => b.amount - a.amount), T = sum(P), apps = P.filter((x) => isApp(x.name)), gift = P.filter((x) => isGift(x.name)), cards = P.filter((x) => !isApp(x.name) && !isGift(x.name) && isCard(x.name)), outs = (d.paid_outs || []).filter((x) => Number(x.amount)), rest = P.filter((x) => !apps.includes(x) && !gift.includes(x) && !cards.includes(x));
  if (!P.length) return <Card><None t="Payments aren't on file yet" /></Card>;
  const part = (k: string, l: Line[], color: string): Part => ({ k, v: sum(l), t: money(sum(l)), p: share(sum(l), T), color });
  return <>
    <Card title="Card, gift card and delivery payments" tags={<Tag icon="wallet">Cash is not in this feed</Tag>} info={["Cash is not in this feed, so this is not everything the stores took in: it is card, gift card and delivery payments only.", ["For cash", "See Today so far, on the Today page. It is read from the registers and includes cash."]]} right={<a href="#/today/sofar" className="inline-flex h-9 items-center rounded-full px-3 text-[14px] font-medium text-fu-body hover:bg-accent hover:text-foreground">See cash today</a>}>
      <p className="mb-4 flex flex-wrap items-baseline gap-x-2.5"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{money(T)}</b>{d.day ? <span className="text-[14px] text-muted-foreground">{wd(d.day, "long")}, {md(d.day)}</span> : null}</p>
      <Stack label="How customers paid" parts={[part("Credit and debit cards", cards, BLUE), part("Gift cards", gift, SOFT), part("Delivery apps", apps, "var(--fu-normal)")].concat(rest.length ? [part("Other", rest, REST)] : [])} /></Card>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card title="Every way to pay" info={["The gray percent is the share of the card, gift card and delivery payments. Cash is not in this feed."]}><Ranked first={9} whole={{ n: "Everything paid", v: T }} word="ways to pay" rows={P.map((x) => ({ k: x.account + x.name, name: x.name.replace(/^Delivery:\s*/, "").replace(/^Credit Card - /, ""), sub: count(x.stores, "store"), side: share(x.amount, T), t: money(x.amount), v: x.amount }))} /></Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Delivery apps" info={["Their share of the card, gift card and delivery payments."]}>{apps.length ? <Ranked whole={{ n: "Everything paid", v: T }} word="apps" rows={apps.map((x) => ({ k: x.account, name: x.name.replace(/^Delivery:\s*/, ""), sub: count(x.stores, "store"), side: share(x.amount, T), t: money(x.amount), v: x.amount }))} /> : <None t="No delivery app payments on file for this day" />}</Card>
        <Card className="flex-1" title="Paid outs" sub="Charged tips, gift cards sold and fees" info={["Negative numbers, as Crunchtime has them: charged tips, gift cards sold and fees."]}>{outs.length ? <Ranked color="var(--fu-normal)" word="lines" rows={outs.map((x) => ({ k: x.account, name: x.name.replace(/^Fee Exempt - /, ""), sub: count(x.stores, "store"), t: money(x.amount), v: Math.abs(x.amount) }))} /> : <None t="No paid outs on file for this day" />}</Card>
      </div>
    </div>
  </>;
}
