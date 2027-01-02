// Donuts > Money back: what is left at the end of a day, what bags of it sold through an app such as Too Good To Go could bring, the stores to try first,
// a bag count for tonight with words to paste, and a record of what really came in. What is left comes from dunkin_moneyback (deliveries minus the register,
// kept once a day). The arithmetic is in moneyback.ts, every assumption is a choice on the page, and the record is the one thing typed in (dunkin_moneyback_save).
// Nothing here talks to Too Good To Go: a manager types the count into its own app.
import * as React from "react";
import { Heat } from "@/components/charts";
import { moved } from "@/components/takeaway";
import { Card, Fold, Info, Seg, Tag, Tile, Tiles, copy } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { k } from "@/lib/format";
import { H, addD, count, db, md, mdY, money, num, set, useAsk, wd, where, type View } from "@/dunkin/core";
import { Fixed, Held, PeriodTags, datesOf, heldWhy, notIn, pctOf, runs, type Runs } from "@/dunkin/between";
import { Meter, None, NotLoaded, Pending, Ranked, Shade, SortTable, Stats, Wait, shade, type TC } from "@/dunkin/parts";
import { Names, Reveal, boxH } from "@/dunkin/donutparts";
import { REST, SOFT, TableCard, Tags } from "@/dunkin/parts2";
import { BOX, CREW, MIX, PRESET, REAL_DAYS, WEEKS, YEAR_FEE, bags, clock, crew, first, group, keep, less, listing, windowAt, year, type MAns, type MStore, type Pick, type Real } from "@/dunkin/moneyback";

type LRow = { store: string; day: string; listed: number; sold: number; money: number; at: string; me: boolean };
type Log = { allowed: boolean; first: string | null; last: string | null; total: { rows: number; stores: number; listed: number; sold: number; money: number }; rows: LRow[] };
const nm = (c: string) => H.by[c]?.short || c, town = (c: string) => H.by[c]?.city || "", DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], c2 = (v: number) => "$" + v.toFixed(2), pc = (v: number) => Math.round(v * 100) + "%";
/** Today in Chicago, whatever the clock on this device says */
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }), dowOf = (d: string) => (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7;
/** Towns of ours where the app's public pages showed bags for sale when this was looked up on Jan 1, 2027. A dated note, not a live reading */
const SEEN = ["Naperville", "Wheaton", "Aurora"];
const WHY: Record<string, string> = { store: "That store isn't on file.", day: "Pick a day up to today.", bags: "Bags have to be whole numbers, 200 at most.", sold: "More bags were sold than listed. Check the two numbers.", money: "The money has to be a number, $5,000 at most." };
const LIMIT: [string, string] = ["The most it could be", "Pieces the kitchen delivered minus pieces rung up. Some of it is thrown out earlier in the day, given away or never rung up. Nobody counts what is on the shelf at close, so how much could really be sold is not known yet."];
const Choice = ({ l, o, v, on }: { l: string; o: string[]; v: string; on: (v: string) => void }) => <div className="min-w-0"><p className="mb-1 text-[14px] text-muted-foreground">{l}</p><Seg o={o} v={v} on={on} /></div>;
const Field = ({ l, children }: { l: string; children: React.ReactNode }) => <label className="flex min-w-0 flex-col gap-1 text-[14px] text-muted-foreground">{l}{children}</label>;
const Pickstore = ({ codes, v, on, full }: { codes: string[]; v: string; on: (v: string) => void; full?: boolean }) => <Select value={v} onValueChange={on}><SelectTrigger aria-label="Store" className={"h-10 w-full min-w-0 " + (full ? "[&>span]:truncate" : "sm:w-[280px]")}><SelectValue placeholder="Pick a store" /></SelectTrigger><SelectContent className="max-h-[60vh]">{codes.map((c) => <SelectItem key={c} value={c}>{nm(c) + (town(c) ? ", " + town(c) : "")}</SelectItem>)}</SelectContent></Select>;
const bx = (n: number) => n + (n === 1 ? " box" : " boxes");
const reals = (rows: LRow[]) => { const o: Record<string, Real> = {}; for (const r of rows) { const x = (o[r.store] ||= { days: 0, listed: 0, sold: 0, money: 0 }); x.days++; x.listed += r.listed; x.sold += r.sold; x.money += Number(r.money) || 0; } return o; };

type LStore = { code: string; w: ((number | null)[] | null)[] };
type LAns = { on_file: number; from: string | null; to: string | null; days_on_file: Runs | null; total: { stores: number; store_days: number; days: number; donuts: number | null; munchkins: number | null; cost: number | null }; held: Partial<Record<"prev" | "year", { stores: number; store_days: number; donuts: number; donuts0: number; munchkins: number; munchkins0: number; cost: number; cost0: number }>> | null; stores: LStore[]; typed: { rows: number; stores: number; listed: number; sold: number; money: number } };
function Left({ S, p, cols }: { S: LStore[]; p: View; /** the days of the week with anything in them, Monday is 0 */ cols: number[] }) {
  const [m, setM] = React.useState("Donuts"), [all, setAll] = React.useState(false), i = m === "Donuts" ? 0 : 1, wide = innerWidth >= 640, sum = (s: LStore) => s.w.reduce((t, w) => t + (w?.[i] || 0), 0), L = S.slice().sort((a, b) => sum(b) - sum(a)), one = cols.length === 1, show = all ? L : L.slice(0, 8), hi = Math.max(1, ...L.flatMap((s) => s.w.map((w) => w?.[i] || 0)));
  return <Card title={"Not rung up, by store" + (one ? "" : " and weekday")} sub={p.days <= 7 ? "Pieces, " + p.label : "Pieces on a usual day, " + p.label} tags={<Tag>The most it could be</Tag>} right={one ? undefined : <Shade />} info={[LIMIT, p.days <= 7 ? "" : ["A usual day", "The middle one of the days on file for that weekday in the days picked, the lower of the two when there is an even number. Holidays are left out."], (one ? "" : "Darker is more. ") + "Most on top. Tap a store to open it."]}>
    <div className="mb-3"><Seg o={["Donuts", "Munchkins"]} v={m} on={setM} /></div>
    {one ? <Ranked key={m} wide word="stores" first={6} rows={L.map((s) => { const v = s.w[cols[0]]?.[i]; return { k: s.code, name: nm(s.code), t: v == null ? "Not on file" : num(v), v: v ?? null, store: H.by[s.code] ? s.code : undefined }; })} /> : <Names><Heat top h={boxH()} head={wide ? 190 : 104} rows={show.map((s) => ({ k: s.code, l: nm(s.code) }))} cols={cols.map((c) => DOW[c])} onPick={(r) => { if (show[r] && H.by[show[r].code]) set({ peek: show[r].code }); }} cell={(r, c0) => { const c = cols[c0], w = show[r].w[c], v = w?.[i]; return v == null ? { t: 0, plain: true, dim: true, s: "–", tip: nm(show[r].code) + ", " + LONG[c] + ": not on file" } : { t: shade(v, 0, hi), s: num(v), tip: nm(show[r].code) + (p.days <= 7 ? ", " : ", a usual ") + LONG[c] + ": " + num(v) + " " + m + " not rung up" + (p.days <= 7 ? "" : ", from " + count(w![4] || 0, "day")) }; }} /></Names>}
    {!one && L.length > 8 ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + L.length + " stores"}</button> : null}</Card>;
}

function Worth({ d, S, p, setP, real }: { d: MAns; S: MStore[]; p: Pick; setP: (p: Pick) => void; real: Record<string, Real> }) {
  const chk = d.evening_check || 0, days = d.days?.length || 28, g = group(S, p, chk, false, real), a = group(S, p, chk, true), lo = group(S, PRESET.Low, chk), hi = group(S, PRESET.High, chk), sv = less(d.total!, days, p.hand), top = Math.max(sv, g.usd, a.usd, 1), one = keep(p, chk), ten = crew(g.stores), pr = d.price || {}, box = p.bag === BOX;
  const put = (x: Partial<Pick>) => setP({ ...p, ...x }), sets = Object.keys(PRESET), name = sets.find((n) => (Object.keys(p) as (keyof Pick)[]).every((x) => PRESET[n][x] === p[x])) || "My own";
  return <Card title="What selling it could bring" say={moved(sv, g.usd, (up) => (up ? "Ordering less is worth more than selling what's left" : "Selling what's left is worth more than ordering less"))} sub="A year, before crew time" tags={<Tag>Estimate</Tag>} info={[
    "Bags a store could list on each weekday, times the share that sells, times what is kept of each bag. " + d.stores!.length + " stores take donuts from the kitchen and are in here. A store that would lose money is counted as not taking part.",
    ["On the shelf near close", "The share of what is left that is still there to sell. This is the biggest unknown: counting leftovers at close for a week at the first five stores below settles it."],
    ["Most bags a day", "Too Good To Go said in August 2025 that over 17,000 US partners save more than 1 million meals a month, about two bags a day each. Middle lists three and sells three in four."],
    ["What is in a bag", "A box is 12 donuts or 50 Munchkins; the register gets " + (pr["12 Donuts"] ? c2(pr["12 Donuts"]) + " and " + c2(pr["50 Munchkins"] || 0) : "over $15") + " for those. A mix is 6 donuts and 10 Munchkins" + (pr["6 Donuts"] ? ", " + c2(pr["6 Donuts"] + (pr["10 Munchkins"] || 0)) + " at the register" : "") + ". Other Dunkin' stores were listing a dozen or 50 for $4.99 to $5.99."],
    ["What the app keeps", "$1.79 a bag and $" + YEAR_FEE + " a year for each store, as Axios reported in May 2025. The company's own page of September 2026 says there is no subscription. Get the real terms in writing."],
    ["Full-price sales lost", "The share of bag buyers who would have paid full price for something. Each one costs an average check after 5 PM, " + c2(chk) + "."],
    ["Ordering less", "What came over the smallest packs and over what was rung up, at the kitchen's price: " + money(less(d.total!, days, 1)) + " a year if every day's sales were known ahead. The bar takes the same share of it as the share on the shelf, so both ideas get the same caution."],
    ["Never counted twice", "The last bar is what would still be left to sell once orders are down at the smallest packs. Only that one adds to ordering less."],
    ["Crew time", CREW.min + " minutes a night to count, pack and hand over, at $" + CREW.usd + " an hour, Illinois' minimum wage: " + money(ten) + " a year. If the people on shift do it with time they already have, it costs nothing extra."], "Not in here: boxes, royalty on the bag money, tax, and anything extra people buy when they come in."]}
    right={<Seg o={name === "My own" ? sets.concat(name) : sets} v={name} on={(n) => { if (PRESET[n]) setP(PRESET[n]); }} />}>
    <div className="flex flex-wrap items-baseline gap-x-3"><b className="text-[34px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{g.usd >= 1 ? k(g.usd) : "Nothing"}</b><span className="text-[15px] text-muted-foreground">a year. Low {k(lo.usd)}, {name === "Middle" ? "" : "middle " + k(group(S, PRESET.Middle, chk, false, real).usd) + ", "}high {k(hi.usd)}</span></div>
    <div className="mt-4 flex flex-col gap-4 ">
      <Meter l={"Order less, at cost, catching " + pc(p.hand) + " of the extra"} t={k(sv)} v={sv} max={top} /><Meter l="Sell what is left, orders as they are" t={k(g.usd)} v={g.usd} max={top} color={SOFT} /><Meter l="Order at the smallest packs, then sell what is still left" t={k(a.usd)} v={a.usd} max={top} color={REST} /></div>
    <Tiles n={4} className="mt-5"><Tile l="Kept of each bag" v={one < 0 ? "−" + c2(-one) : c2(one)} d={"of a " + c2(p.price) + " bag"} bad={one <= 0} /><Tile l="Bags sold" v={num(g.sold / 365)} d="a day, all stores" /><Tile l="A store a day" v={g.stores ? c2(g.usd / g.stores / 365) : "$0"} d={count(g.stores, "store")} /><Tile l="After crew time" v={k(g.usd - ten)} d={CREW.min + " minutes a night at $" + CREW.usd} bad={ten >= g.usd} /></Tiles>
    <p className="mt-3 text-[14px] leading-snug text-muted-foreground">{box ? "A bag is 12 donuts or 50 Munchkins" : "A bag is 6 donuts and 10 Munchkins"}{" for " + c2(p.price)}{g.real ? ". " + count(g.real, "store") + " on real money" : ""}</p>
    <div className="mt-3"><Fold l="Change the guess"><div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
      <Choice l="On the shelf near close" o={["10%", "25%", "50%"]} v={pc(p.hand)} on={(v) => put({ hand: parseFloat(v) / 100 })} />
      <Choice l="Most bags a day, each store" o={["2", "3", "5"]} v={String(p.cap)} on={(v) => put({ cap: Number(v) })} />
      <Choice l="Bags that sell" o={["60%", "75%", "90%"]} v={pc(p.sold)} on={(v) => put({ sold: parseFloat(v) / 100 })} />
    </div>
    <div className="grid gap-x-6 gap-y-3 mt-3 pb-2 sm:grid-cols-2 xl:grid-cols-4">
      <Choice l="In a bag" o={[BOX.k, MIX.k]} v={p.bag.k} on={(v) => put(v === BOX.k ? { bag: BOX, price: 4.99 } : { bag: MIX, price: 3.99 })} />
      <Choice l="Price" o={["$3.99", "$4.99", "$5.99"]} v={c2(p.price)} on={(v) => put({ price: Number(v.slice(1)) })} />
      <Choice l="What the app keeps" o={["$1.79", "$2.00", "$2.50"]} v={c2(p.fee)} on={(v) => put({ fee: Number(v.slice(1)) })} />
      <Choice l="Full-price sales lost" o={["5%", "10%", "20%"]} v={pc(p.lost)} on={(v) => put({ lost: parseFloat(v) / 100 })} />
    </div></Fold></div>
  </Card>;
}

function First({ S, p }: { S: MStore[]; p: Pick }) {
  const L = first(S, p).slice(0, 15), late = (s: MStore) => { const h = s.w.map((w) => w[5]).filter((x): x is number => x != null).sort((a, b) => a - b); return h[Math.floor(h.length / 2)]; };
  return <Card title="Stores to try first" sub="Most visits after 5 PM on top" tags={<Tag>Start with the top five</Tag>} info={["Stores that still ring at 7 PM on five days of the week or more, and have at least one bag to list on five or more, with the choices above. Most visits after 5 PM on top: those have the most people passing when a bag is ready.", ["How dense the area is", "Not on file, so it isn't used. Visits after 5 PM stand in for it."], ["Bags seen in town", "The app's public pages showed other shops' bags in " + SEEN.slice(0, -1).join(", ") + " and " + SEEN[SEEN.length - 1] + " when we looked on Jan 1, 2027. Not seen elsewhere doesn't mean none."], ["Open all night", "These go last, however busy: with no closing time there is no moment to count what is left. Their old tray ends when the new delivery comes in, so ask the manager when that is."]]}>
    <Ranked wide word="stores" first={5} empty="No store fits with these choices" rows={L.map((s) => ({ k: s.code, name: nm(s.code), sub: [town(s.code), count(s.w.reduce((t, w) => t + bags(w, p).n, 0), "bag") + " a week", s.night ? "open all night" : "rings in the " + clock(late(s)).replace(":00", "") + " hour", SEEN.includes(town(s.code)) ? "bags seen in town" : ""].filter(Boolean).join(", "), t: num(s.ev || 0) + " visits", v: s.ev, store: s.code }))} /></Card>;
}

function Tonight({ S, p, store, setStore }: { S: MStore[]; p: Pick; store: string; setStore: (c: string) => void }) {
  const [dw, setDw] = React.useState(DOW[dowOf(today())]), [done, setDone] = React.useState(false), i = DOW.indexOf(dw), s = S.find((x) => x.code === store), w = s?.w[i], b = bags(w, p), at = windowAt(w), text = listing(p, at);
  const split = p.bag.mix ? b.n + " of 6 donuts and 10 Munchkins" : [b.d ? bx(b.d) + " of 12 donuts" : "", b.m ? bx(b.m) + " of 50 Munchkins" : ""].filter(Boolean).join(", "), codes = S.map((x) => x.code).sort((a, z) => nm(a).localeCompare(nm(z)));
  const cols: TC<MStore>[] = [{ k: "n", l: "Bags", get: (r) => bags(r.w[i], p).n, fmt: (v) => num(v), phone: true, bar: true, adds: true }, { k: "at", l: "Pick up from", s: "From", get: (r) => windowAt(r.w[i]), fmt: (v) => clock(v), phone: true }, { k: "d", l: "Donuts left, usual", get: (r) => r.w[i]?.[0] ?? null, fmt: (v) => num(v) }, { k: "m", l: "Munchkins left, usual", get: (r) => r.w[i]?.[1] ?? null, fmt: (v) => num(v) }];
  return <>
    <Card title={dw === DOW[dowOf(today())] ? "Tonight's bags" : LONG[i] + "'s bags"} sub="A count to type into Too Good To Go" tags={<Tag>A suggestion: count the shelf first</Tag>} info={["Worked out from that weekday's usual leftovers with the choices above. It is not a count of tonight's shelf: if there is less there, list less.", ["Pick-up time", "Half an hour inside the last hour that rings on most days, 9 PM at the latest. Check it against the store's closing time."], ["Canceling", "The app's store terms ask not to cancel a bag less than 2 hours before pick-up. Listing too few costs less than canceling."], ["The words", "No Dunkin' name or logo. The allergens are the ones in Dunkin's own guide dated June 10, 2026. Ask Dunkin' before the first listing goes up."], "Flattop doesn't send anything to Too Good To Go. Someone types the count in."]}>
      <div className="flex flex-wrap items-end gap-3"><Pickstore codes={codes} v={store} on={setStore} /><Seg o={DOW} v={dw} on={setDw} /></div>
      {!s ? <div className="mt-3"><None icon="store" t="Pick a store" s="Its bag count and listing words show here." /></div> : <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="min-w-0"><p className="flex items-baseline gap-2"><b className="text-[52px] font-medium leading-none tracking-[-0.04em] tabular-nums text-foreground">{b.n}</b><span className="text-[17px] text-fu-body">{b.n === 1 ? "bag" : "bags"}</span></p><p className="mt-2 text-[15px] leading-snug text-fu-body">{b.n ? split : w && w[5] != null && w[5] < 17 ? "None. It closes before 5 PM that day." : "None. Too little is usually left."}</p>
          {b.n && at != null ? <p className="mt-1 text-[15px] leading-snug text-fu-body">Pick up {clock(at)} to {clock(at, true)}, {c2(p.price)} each</p> : null}<p className="mt-1 text-[14px] leading-snug text-muted-foreground">Usually left: {num(w?.[0] || 0)} donuts, {num(w?.[1] || 0)} Munchkins at most</p></div>
        {b.n ? <div className="min-w-0 rounded-xl bg-fu-track p-4"><p className="whitespace-pre-line text-[15px] leading-snug text-fu-body" data-listing>{text}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => copy(text, () => { setDone(true); setTimeout(() => setDone(false), 1800); })}>{done ? "Copied" : "Copy the words"}</Button></div> : null}</div>}</Card>
    <TableCard title={"Every store, " + LONG[i]} sub={count(S.reduce((t, r) => t + bags(r.w[i], p).n, 0), "bag") + " in all"} info={["The same count for every store. Tap a store to set it above."]}><SortTable key={dw} rows={S} cols={cols} id={(r) => r.code} name={(r) => nm(r.code)} sub={(r) => (H.by[r.code] ? where(H.by[r.code]) : "#" + r.code)} nameL="Store" first="n" show={6} word="stores" onPick={(r) => setStore(r.code)} /></TableCard>
  </>;
}

function Came({ log, err, again, store, setStore }: { log: Log | null; err: string; again: () => void; store: string; setStore: (c: string) => void }) {
  const t0 = today(), [day, setDay] = React.useState(t0), [ls, setLs] = React.useState(""), [sd, setSd] = React.useState(""), [usd, setUsd] = React.useState(""), [busy, setBusy] = React.useState(false), [say, setSay] = React.useState<{ t: string; bad?: boolean } | null>(null), codes = H.stores.map((s) => s.code).sort((a, z) => nm(a).localeCompare(nm(z)));
  const had = (log?.rows || []).find((r) => r.store === store && r.day === day), whole = (x: string) => /^\d{1,3}$/.test(x.trim()), cash = /^\$?\d{1,4}(\.\d{1,2})?$/.test(usd.trim()), ready = !!store && !!day && whole(ls) && whole(sd) && cash;
  async function save() {
    if (!ready || busy) return; if (Number(sd) > Number(ls)) { setSay({ t: WHY.sold, bad: true }); return; } setBusy(true); setSay(null);
    try { const { data, error } = await db.rpc("dunkin_moneyback_save", { p_store: store, p_day: day, p_listed: Number(ls), p_sold: Number(sd), p_money: Number(usd.trim().replace("$", "")) }), r = data as any;
      if (error || !r) setSay({ t: "That wasn't saved. Try again in a minute.", bad: true }); else if (r.allowed === false) setSay({ t: "Your sign-in can't save this.", bad: true }); else if (!r.saved) setSay({ t: WHY[r.why] || "That wasn't saved.", bad: true });
      else { setSay({ t: "Saved: " + nm(store) + ", " + md(day) }); setLs(""); setSd(""); setUsd(""); again(); } }
    catch { setSay({ t: "That wasn't saved. Check your connection and try again.", bad: true }); } setBusy(false);
  }
  if (!log) return err ? <NotLoaded title="What came in" what="The record isn't set up in the database yet." /> : <Wait h={220} />;
  const T = log.total, rows = log.rows, R = reals(rows), by = Object.keys(R), N = { min: "numeric" as const };
  return <Card title="What came in" sub={T.rows ? count(T.stores, "store") + ", " + md(log.first!) + " to " + mdY(log.last!) : "Typed in by hand, a store and a day at a time"} tags={T.rows ? null : <Tag icon="clock">Not started yet</Tag>} info={["Bags listed, bags sold and money received, for each store and day. Money received is what is yours after the app's fee.", ["It replaces the estimate", "Once a store has " + REAL_DAYS + " days typed in, its real money takes the place of its estimate above."], "Saving the same store and day again changes the numbers. Who typed each one, and when, is kept."]}>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto] md:items-end"><div className="col-span-2 flex min-w-0 flex-col gap-1 text-[14px] text-muted-foreground md:col-span-1">Store<Pickstore full codes={codes} v={store} on={setStore} /></div>
      <Field l="Day"><Input type="date" value={day} min={addD(t0, -120)} max={t0} onChange={(e) => setDay(e.target.value)} className="h-10 max-sm:text-[16px]" /></Field>
      <Field l="Bags listed"><Input inputMode={N.min} value={ls} onChange={(e) => setLs(e.target.value)} className="h-10 max-sm:text-[16px]" /></Field>
      <Field l="Bags sold"><Input inputMode={N.min} value={sd} onChange={(e) => setSd(e.target.value)} className="h-10 max-sm:text-[16px]" /></Field>
      <Field l="Money received"><Input inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value)} className="h-10 max-sm:text-[16px]" /></Field>
      <Button className="h-10 max-md:col-span-2" disabled={!ready || busy} onClick={save}>{busy ? "Saving" : had ? "Save over" : "Save"}</Button></div>
    {say || had ? <p role="status" className={"mt-2 text-[14px] leading-snug " + (say?.bad ? "text-fu-negative-text" : "text-muted-foreground")}>{say ? say.t : "Already in for that day: " + had!.listed + " listed, " + had!.sold + " sold, " + c2(Number(had!.money))}</p> : null}
    {T.rows ? <><Tiles n={4} className="mt-4"><Tile l="Money received" v={money(T.money)} d={count(T.rows, "store day")} /><Tile l="Bags sold" v={num(T.sold)} d={"of " + num(T.listed) + " listed"} /><Tile l="Sold of listed" v={T.listed ? pc(T.sold / T.listed) : "–"} /><Tile l="Received a bag" v={T.sold ? c2(T.money / T.sold) : "–"} /></Tiles>
      <div className="mt-3"><Ranked word="stores" first={8} rows={by.sort((a, z) => R[z].money - R[a].money).map((c) => ({ k: c, name: nm(c), sub: count(R[c].days, "day") + " typed in" + (R[c].days >= REAL_DAYS ? ", used above" : ""), side: R[c].sold + " of " + R[c].listed + " bags", t: money(R[c].money), v: R[c].money, store: c }))} /></div></> : null}
  </Card>;
}

export function MoneyBack({ p: picked }: { p: View }) {
  const a = useAsk<LAns>("dunkin_donut_left_between", picked.have.length ? datesOf(picked) : null), q = useAsk<MAns>("dunkin_moneyback", {}), l = useAsk<Log>("dunkin_moneyback_log", {}), [p, setP] = React.useState<Pick>(PRESET.Middle), [store, setStore] = React.useState(""), d = q.d, log = l.d, x = a.d;
  const T = x?.total, hp = x?.held?.prev, hy = x?.held?.year, when = picked.k === "day" ? wd(picked.to, "long") + ", " + mdY(picked.to) : picked.label, cols = [0, 1, 2, 3, 4, 5, 6].filter((i) => (x?.stores || []).some((s) => s.w[i])), t = x?.typed;
  const S = d?.stores || [], n = d?.days?.length || 0, real = reals(log?.rows || []);
  return <>
    {!d ? q.err ? <NotLoaded title="Money back" what="What selling the leftovers could bring couldn't be read just now." /> : <Wait h={320} /> : !S.length || !d.total ? <NotLoaded title="Money back" what="What is left each day, worked out from the kitchen's deliveries and the register." /> : <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><h2 className="text-[21px] font-medium tracking-[-0.02em] text-foreground">Selling what is left</h2><Tags><Fixed t={"Latest " + count(n, "day") + " on file, " + md(d.from!) + " to " + mdY(d.to!)} /><Info t="the days behind it" className="-my-1" b={["The estimate, the stores to try and tonight's bags always use the latest days on file, since they are about what to do next. They don't follow the days picked.", "What came in is everything typed in so far."]} /></Tags></div>
      <Worth d={d} S={S} p={p} setP={setP} real={real} />
      <First S={S} p={p} /></>}
    <div className="mt-2"><h2 className="text-[21px] font-medium tracking-[-0.02em] text-foreground">What wasn't rung up</h2><p className="text-[15px] leading-snug text-muted-foreground">{when}</p></div>
    {!x ? <Pending err={a.err} again={a.again} /> : !T?.store_days ? <Card title="Not rung up"><None icon="clock" t={"The register's items aren't on file for " + when} s={x.days_on_file?.length ? "On file: " + runs(x.days_on_file, 6) + ". The rest is still loading." : undefined} /></Card> : <>
      <Tags><PeriodTags p={picked} missing={notIn(picked, x.days_on_file)}><Tag icon="store">{count(T.stores, "store")}{picked.days > 1 ? ", " + count(T.days, "day") + " on file" : ""}</Tag><Tag>The most it could be</Tag></PeriodTags><Info t="what was not rung up" className="-my-1" b={[LIMIT, heldWhy(picked, "The same stores on the same days, with deliveries and the register's items on file each time."), x.days_on_file?.length ? ["On file", "The register's items are on file for " + runs(x.days_on_file, 8) + ". Other days are left out."] : ""]} /></Tags>
      <Stats items={[["Donuts not rung up", num(T.donuts), <Held key="a" p={picked} prev={hp ? pctOf(hp.donuts, hp.donuts0) : null} year={hy ? pctOf(hy.donuts, hy.donuts0) : null} />], ["Munchkins not rung up", num(T.munchkins), <Held key="b" p={picked} prev={hp ? pctOf(hp.munchkins, hp.munchkins0) : null} year={hy ? pctOf(hy.munchkins, hy.munchkins0) : null} />], ["What they cost", money(T.cost), c2(Number(T.cost) / T.store_days) + " a store a day"], ["Money back", t?.rows ? money(t.money) : "None typed in", t?.rows ? num(t.sold) + " of " + num(t.listed) + " bags sold" : "for these days"]]} />
      <Left S={x.stores} p={picked} cols={cols} /></>}
    <Reveal icon="calendar-check" t="Already selling bags?" sub="Tonight's count, and a place to type in what came in" start={!!log?.total.rows}>
      {S.length && d?.total ? <Tonight S={S} p={p} store={store} setStore={setStore} /> : null}
      <Came log={log} err={l.err} again={l.again} store={store} setStore={setStore} />
    </Reveal>
  </>;
}
