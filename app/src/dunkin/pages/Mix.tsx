// Sales by menu category and how the day was paid, from Crunchtime's accounts for the newest day on file. All stores together.
import { Card } from "@/components/kit";
import { BLUE, GREEN } from "@/lib/palette";
import { S, count, md, money, num, useAsk, wd } from "@/dunkin/core";
import { None, Note, Pending, Ranked, Stats } from "@/dunkin/parts";

type Line = { account: string; name: string; amount: number; stores: number };
type Mix = { day: string | null; stores: number | null; payments?: Line[]; sales?: Line[]; discounts?: Line[]; paid_outs?: Line[] };
const sum = (l: Line[]) => l.reduce((t, x) => t + Number(x.amount || 0), 0), share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "Not in");
const isApp = (n: string) => /doordash|uber|grub/i.test(n), isGift = (n: string) => /gift card/i.test(n), isCard = (n: string) => /visa|mastercard|discover|amex|credit card/i.test(n);
const cat = (n: string) => { const m = /^Sales\s+(DD|BR)\s+(.+)$/.exec(n); return m ? { n: m[2], br: m[1] === "BR" } : { n: n.replace(/^Sales\s+/, ""), br: false }; };
function Scope({ d }: { d: Mix }) { void d; return S.scope.type === "all" ? null : <Note>All stores together: Crunchtime's account lines aren't split by state here yet.</Note>; }
/** The one day these account lines are on file for */
export function useMixDay(on: boolean): string | null { const { d } = useAsk<Mix>("dunkin_more", on ? { p_what: "mix" } : null); return d?.day || null; }
export function Categories() {
  const { d, err, again } = useAsk<Mix>("dunkin_more", { p_what: "mix" }); if (!d) return <Pending err={err} again={again} />;
  const L = (d.sales || []).map((x) => ({ ...x, c: cat(x.name) })).sort((a, b) => b.amount - a.amount), T = sum(L), br = sum(L.filter((x) => x.c.br)), disc = d.discounts || [];
  if (!L.length) return <Card><None t="Sales by category aren't on file yet." /></Card>;
  return <>
    <Stats items={[["Sales in these categories", money(T), d.day ? wd(d.day, "long") + ", " + md(d.day) : undefined], ["Biggest category", L[0].c.n, share(L[0].amount, T) + " of it"], ["Baskin-Robbins share", share(br, T), money(br)], ["Stores read", num(d.stores)]]} />
    <Scope d={d} />
    <Card title="Sales by category" sub="Crunchtime's sales accounts. Baskin-Robbins lines are marked"><Ranked wide first={14} word="categories" rows={L.map((x) => ({ k: x.account + x.name, name: x.c.n, sub: [x.c.br ? "Baskin-Robbins" : "", share(x.amount, T) + " of these sales", count(x.stores, "store")].filter(Boolean).join(", "), t: money(x.amount), v: x.amount }))} /></Card>
    {disc.length ? <Card title="Discounts and refunds" sub="As Crunchtime's accounts have them. Shown, not judged"><Ranked color="var(--fu-normal)" word="lines" rows={disc.map((x) => ({ k: x.account, name: x.name.replace(/^DDSales/, "Sales").replace(/^BR Sales/, "Baskin-Robbins sales"), sub: count(x.stores, "store") + (T ? ", " + share(x.amount, T) + " of category sales" : ""), t: money(x.amount), v: Math.abs(x.amount) }))} /></Card> : null}
  </>;
}
export function Paid() {
  const { d, err, again } = useAsk<Mix>("dunkin_more", { p_what: "mix" }); if (!d) return <Pending err={err} again={again} />;
  const P = (d.payments || []).slice().sort((a, b) => b.amount - a.amount), T = sum(P), apps = P.filter((x) => isApp(x.name)), gift = P.filter((x) => isGift(x.name)), cards = P.filter((x) => !isApp(x.name) && !isGift(x.name) && isCard(x.name)), outs = (d.paid_outs || []).filter((x) => Number(x.amount));
  if (!P.length) return <Card><None t="Payments aren't on file yet." /></Card>;
  return <>
    <Stats items={[["Card, gift card and delivery payments", money(T), d.day ? wd(d.day, "long") + ", " + md(d.day) : undefined], ["Credit and debit cards", money(sum(cards)), share(sum(cards), T) + " of these payments"], ["Gift cards", money(sum(gift)), share(sum(gift), T) + " of these payments"], ["Delivery apps", money(sum(apps)), share(sum(apps), T) + " of these payments"]]} />
    <Note>Cash is not in this feed, so this is not everything the stores took in: it is card, gift card and delivery payments only. For cash, see <a href="#/today/sofar" className="font-medium text-foreground underline underline-offset-4">Today so far</a>, which is read from the registers and includes it.</Note>
    <Scope d={d} />
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card title="How customers paid" sub="Card, gift card and delivery payments. Cash is not in this feed"><Ranked first={12} word="ways to pay" rows={P.map((x) => ({ k: x.account + x.name, name: x.name.replace(/^Delivery:\s*/, "").replace(/^Credit Card - /, ""), sub: share(x.amount, T) + " of these payments, " + count(x.stores, "store"), t: money(x.amount), v: x.amount }))} /></Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Delivery apps" sub="Their share of the card, gift card and delivery payments">{apps.length ? <Ranked color={GREEN} word="apps" rows={apps.map((x) => ({ k: x.account, name: x.name.replace(/^Delivery:\s*/, ""), sub: share(x.amount, T) + " of these payments, " + count(x.stores, "store"), t: money(x.amount), v: x.amount }))} /> : <None t="No delivery app payments on file for this day." />}</Card>
        <Card className="flex-1" title="Paid outs" sub="Negative numbers, as Crunchtime has them: charged tips, gift cards sold and fees">{outs.length ? <Ranked color="var(--fu-normal)" word="lines" rows={outs.map((x) => ({ k: x.account, name: x.name.replace(/^Fee Exempt - /, ""), sub: count(x.stores, "store"), t: money(x.amount), v: Math.abs(x.amount) }))} /> : <None t="No paid outs on file for this day." />}</Card>
      </div>
    </div>
  </>;
}
void BLUE;
