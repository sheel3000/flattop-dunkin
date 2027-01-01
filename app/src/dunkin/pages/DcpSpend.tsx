// National DCP, from the lines of its invoices: what one store was delivered each month, split into food, paper and other.
// One store at a time (dunkin_dcp_spend with a store). Only the stores whose invoices have been read are on file; the card says which.
// Dollars only: food cost as a share of sales is Home's job and is not worked out here.
import * as React from "react";
import { BLUE } from "@/components/charts";
import { Tips } from "@/components/hover";
import { Card, Key, Tag, Tile, Tiles } from "@/components/kit";
import { soft } from "@/components/ui/chart-kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { H, fmtD, money, num, useAsk, useS, street } from "@/dunkin/core";
import { None, Ranked } from "@/dunkin/parts";
import { Facts } from "@/dunkin/parts2";

type PStore = { code: string; name: string | null; from: string | null; to: string | null; deliveries: number };
type SMonth = { store: string; name: string | null; month: string; deliveries: number; food: number; paper: number; other: number; delivered: number; direct: number; credits: number; returns: number; charges: number; net: number };
type SCat = { month: string; category: string | null; basket: string; lines: number; cases: number; total: number };
type Spend = { store: string | null; baskets?: Record<string, string>; months?: SMonth[]; categories?: SCat[] };

const PAPER = soft(BLUE, 0.55), OTHER = "var(--fu-allowed)";
const short = street, sname = (s: { code: string; name?: string | null }) => (H.by[s.code] ? H.by[s.code].short : short(s.name) || s.code);
const mY = (m: string) => fmtD(m.slice(0, 7) + "-01", { month: "long", year: "numeric" }), mS = (m: string) => fmtD(m.slice(0, 7) + "-01", { month: "short" });
const share = (v: number, t: number) => (t > 0 ? ((100 * v) / t).toFixed(1) + "%" : "");
/** "On file: 19 stores. 1201 S. Naper Blvd has July 2025 to December 2026. 18 stores have December 2026 only." */
export function onFile(stores: PStore[]): string {
  const G = new Map<string, PStore[]>(); for (const s of stores) { if (!s.from || !s.to) continue; const k = s.from.slice(0, 7) + "|" + s.to.slice(0, 7); G.set(k, (G.get(k) || []).concat([s])); }
  const parts = [...G.entries()].sort((a, b) => a[1].length - b[1].length).map(([k, L]) => { const [a, z] = k.split("|"), span = a === z ? mY(a) + " only" : mY(a) + " to " + mY(z); return (L.length <= 2 ? L.map(sname).join(" and ") + (L.length === 1 ? " has " : " have ") : L.length + " stores have ") + span + "."; });
  return "On file: " + (stores.length === 1 ? "1 store" : stores.length + " stores") + ". " + parts.join(" ");
}
let PICK = "";
/** Three stacked shades for each month: food, paper, other. Tap a month for its numbers */
function Months({ months, sel, on }: { months: SMonth[]; sel: string; on: (m: string) => void }) {
  const top = Math.max(1, ...months.map((m) => m.delivered)), tight = months.length > 12;
  return <Tips mode="x" role="group" aria-label="Months" get={(k) => { const m = months.find((x) => x.month === k); return m ? { t: mY(m.month), tv: money(m.delivered), rows: [{ k: "Other", v: money(m.other), c: OTHER }, { k: "Paper", v: money(m.paper), c: PAPER }, { k: "Food", v: money(m.food), c: BLUE }], open: m.month === sel ? undefined : "Show this month" } : null; }} className="flex items-end gap-[3px] sm:gap-1.5">{months.map((m) => { const is = m.month === sel, h = (v: number) => Math.max(0, (v / top) * 100) + "%"; return <button key={m.month} type="button" data-i={m.month} data-picked={is || undefined} aria-pressed={is} aria-label={mY(m.month) + ": " + money(m.delivered) + " delivered, " + money(m.food) + " food, " + money(m.paper) + " paper, " + money(m.other) + " other"} onClick={() => on(m.month)} className="flex min-w-0 flex-1 flex-col items-stretch gap-1 rounded-md pt-1 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      <span data-b className="flex h-[170px] flex-col justify-end overflow-hidden rounded-[5px]" style={{ opacity: is ? 1 : 0.55 }}><i className="block" style={{ height: h(m.other), background: OTHER }} /><i className="block" style={{ height: h(m.paper), background: PAPER }} /><i className="block" style={{ height: h(m.food), background: BLUE }} /></span>
      <span className={"block truncate text-center text-[12px] leading-tight " + (is ? "font-medium text-foreground" : "text-muted-foreground")}>{tight ? mS(m.month).slice(0, 1) : mS(m.month)}<span className="block text-[12px] font-normal text-fu-axis">{m.month.slice(5) === "01" || m === months[0] ? "'" + m.month.slice(2, 4) : "\u00a0"}</span></span></button>; })}</Tips>;
}
export function SpendSplit() {
  useS(); const list = useAsk<{ stores?: PStore[] }>("dunkin_dcp_prices", { p_store: null, p_item: null, p_limit: 1 }), stores = (list.d?.stores || []).slice().sort((a, b) => b.deliveries - a.deliveries || sname(a).localeCompare(sname(b)));
  const [pick, setPick0] = React.useState(PICK), cur = stores.find((s) => s.code === pick) || stores[0] || null, q = useAsk<Spend>("dunkin_dcp_spend", cur ? { p_store: cur.code } : null), [m0, setM] = React.useState("");
  const title = "Food, paper and other by month";
  if (!list.d) return <Card title={title}><None icon="clock" t={list.err ? "Not in yet" : "Loading"} s={list.err ? "It shows here once the reading of National DCP's invoice lines answers." : undefined} /></Card>;
  if (!cur) return <Card title={title}><None t="Not in yet. No National DCP invoices have been read line by line." /></Card>;
  const months = (q.d?.months || []).slice().sort((a, b) => a.month.localeCompare(b.month)), m = months.find((x) => x.month === m0) || months[months.length - 1] || null, cats = m ? (q.d?.categories || []).filter((c) => c.month === m.month).sort((a, b) => b.total - a.total) : [], B = q.d?.baskets || {};
  const also = m ? [m.direct ? ["Shipped by someone else", money(m.direct)] : null, m.charges ? ["Charges", money(m.charges)] : null, m.credits ? ["Credits", money(m.credits)] : null, m.returns ? ["Returns", money(m.returns)] : null].filter(Boolean) as [string, string][] : [];
  return <Card title={title} right={stores.length > 1 ? <Select value={cur.code} onValueChange={(v) => { PICK = v; setPick0(v); setM(""); }}><SelectTrigger aria-label="Store" className="min-w-0 max-w-full sm:max-w-[280px] [&>span]:block [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{stores.map((s) => <SelectItem key={s.code} value={s.code}>{sname(s)}</SelectItem>)}</SelectContent></Select> : null}
    sub="What National DCP delivered, by ship date" tags={<Tag icon="store">{stores.length === 1 ? "1 store on file" : stores.length + " stores on file"}</Tag>}
    info={["What National DCP delivered to " + sname(cur) + ", from the lines of its invoices, by ship date" + (months.length ? ", " + (months.length === 1 ? mY(months[0].month) : mY(months[0].month) + " to " + mY(months[months.length - 1].month)) : "") + ". Dollars only: nothing here is held against sales.", ["Which stores are on file", onFile(stores)], ["Shipped by someone else", "Billed through National DCP and shipped by someone else."], "Paper is " + (B.paper || "cups and lids, boxes and trays, bags, paper and plastic, liners, register tape") + ".", "Other is " + (B.other || "janitorial, chemicals, signs, uniforms, equipment, retail merchandise, office supplies, service fees") + ".", "Food is everything else.", "Delivered is food plus paper plus other on delivery invoices, by the date they shipped. Credits, returns and charges are listed beside it and are not in the bars.", "Only the stores whose National DCP invoices were read line by line are here. Food cost for every store comes from Crunchtime's bills, on Home."]}>
    {!q.d ? <p className="py-8 text-center text-[15px] text-muted-foreground">{q.err || "Loading"}</p> : !m ? <None t={"Not in yet. No invoice lines on file for " + sname(cur) + "."} /> : <>
      {months.length > 1 ? <><Months months={months} sel={m.month} on={setM} /><div className="pt-2"><Key items={[[BLUE, "Food"], [PAPER, "Paper"], [OTHER, "Other"]]} /></div></> : null}
      <h3 className="pt-4 text-[15px] font-medium text-foreground">{mY(m.month)}, {m.deliveries === 1 ? "1 delivery" : num(m.deliveries) + " deliveries"}</h3>
      <Tiles n={4} className="mt-2"><Tile l="Food" v={money(m.food)} d={share(m.food, m.delivered)} /><Tile l="Paper" v={money(m.paper)} d={share(m.paper, m.delivered)} /><Tile l="Other" v={money(m.other)} d={share(m.other, m.delivered)} /><Tile l="Delivered" v={money(m.delivered)} d="all three" /></Tiles>
      {also.length ? <><h3 className="pb-2 pt-4 text-[14px] text-muted-foreground">Also on {mY(m.month)}'s invoices</h3><Facts items={also.concat([["All together", money(m.net)]])} /></> : null}
      {cats.length ? <><h3 className="pt-4 text-[15px] font-medium text-foreground">By category, {mY(m.month)}</h3><div className="pt-1"><Ranked wide first={8} whole={m.delivered ? { n: "All delivered", v: m.delivered } : undefined} word="categories" rows={cats.map((c) => ({ k: c.category || "Other", name: c.category || "Not named", sub: c.basket ? c.basket.charAt(0).toUpperCase() + c.basket.slice(1) : undefined, more: [["Cases", num(c.cases)], ["Invoice lines", num(c.lines)], ["Share of delivered", share(c.total, m.delivered) || "Not in"]] as [string, string][], t: money(c.total), v: c.total }))} /></div></> : null}
    </>}</Card>;
}
