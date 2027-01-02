// Donuts > Orders > Suggested: what to change on each store's standing order. Munchkins first; donuts are left alone, with what is worth asking about.
// It only shows. There is no button here that orders, sends or saves anything. The store picked is in the address (#/donuts/suggest?store=..).
import * as React from "react";
import { Card, Fold, Info, See, SortTh, Tag, copy, type Sort } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { H, S, count, go, md, mdY, money, num, street, useAsk, useS, wd, where } from "@/dunkin/core";
import { LONG, None, NotLoaded, SortTable, Stats, Turn, Wait, type TC } from "@/dunkin/parts";
import { Arrow, Tuck, Tucked, sorted } from "@/dunkin/donutparts";
import { Tags } from "@/dunkin/parts2";
import { AllDay, useHours } from "@/dunkin/storehours";
import { asking, byStore, changes, dayName, dayWords, listText, off, packsOff, proof, risk, startSet, subLine, type Row, type SRow, type Standing } from "@/dunkin/donutstanding";

const store = () => new URLSearchParams(location.hash.split("?")[1] || "").get("store"), open = (c: string | null) => { location.hash = "#/donuts/suggest" + (c ? "?store=" + c : ""); };
const inView = (c: string) => S.scope.type === "all" || (H.by[c]?.state || "No state") === S.scope.value, pct = (v: number) => Math.round(v) + "%";
const Head = ({ children }: { children?: React.ReactNode }) => <Tags><Tag icon="info">Suggestion. Nothing is sent.</Tag><Tag icon="clock">Early: being tested</Tag>{children}</Tags>;
const HOW = "For each weekday: the middle of what was rung up the last 8 times, plus 5%. Packs come off down to that. Whole packs, a fifth of the order at most, and one pack of each kind stays.";
const COST: [string, string] = ["Kitchen cost off", "What those packs cost at the kitchen's price. It is money not spent, not a saving: what it does to sales is being tested. The kitchen's weekly fees don't change with the order."];
const RANG: [string, string] = ["Rang up", "Pieces on the register, against pieces that came. The rest isn't all thrown out: some is given away, eaten, moved, or sold and not rung up. Nobody counts it."];

/** The stores that brought most of the two tests' result. Store numbers only, no dollars */
const useStart = () => { const q = useAsk<{ stores?: string[] }>("dunkin_donut_start", {}); return q.d?.stores || []; };
const WORTH = "On 56 days in three seasons the rule had never seen, this would have been worth about $4 to $6 a store a day if people take another kind when theirs is gone, and about $2 to $4 if only half do. No store came out worse. Nobody has tried it in a store yet.";
const Worth = ({ n }: { n: number }) => <Tuck icon="wallet" t="What it would be worth" sub="Munchkins, worked out on past days" info={["Worked out from what came and what was rung up: 14 days in November, 21 in March and 21 in July and August. 46 Illinois stores that order from the donut kitchen. A second check, made from the raw records, agrees.", ["Any simple way does as well", "The gain comes from ordering a little less, a fifth at most, with one pack of each kind kept."], ["No yearly figure", "56 days aren't a year, and nobody has counted what is given away."]]}>
  <p className="text-[15px] leading-snug text-foreground">{WORTH}</p>
  <h3 className="mt-4 text-[15px] font-medium text-foreground">What could erase it</h3>
  <ul className="mt-1 list-disc pl-5 text-[15px] leading-snug text-fu-body"><li>Nobody takes another kind when theirs is gone.</li><li>A quarter of what isn't rung up is given away during the day, and only half the people take another kind.</li></ul>
  {n ? <p className="mt-3 text-[15px] leading-snug text-fu-body">{num(n)} stores brought about four fifths of it. Those with a change now say Start here in the list above.</p> : null}</Tuck>;

const COLS: TC<SRow>[] = [
  { k: "packs", l: "Packs off a week", s: "Packs", get: (r) => r.packs, fmt: (v) => (v ? "−" + num(v) : "0"), phone: true, adds: true },
  { k: "usd", l: "Kitchen cost off a week", s: "A week", get: (r) => r.usd, fmt: (v) => <b className="font-medium">{v ? money(v) : "$0"}</b>, text: (v) => money(v), phone: true, adds: true },
  { k: "came", l: "Came, a day", get: (r) => r.came, fmt: (v) => num(v) }, { k: "rang", l: "Rang up, a day", get: (r) => r.rang, fmt: (v) => num(v) },
  { k: "share", l: "Rang up, of what came", s: "Rang up", get: (r) => r.share, fmt: pct, phone: true },
];
const L = ({ t, s, v, onClick }: { t: string; s?: string; v: React.ReactNode; onClick?: () => void }) => { const b = <><span className="min-w-0 flex-1 text-[15px] text-foreground">{t}{s ? <span className="block text-[13px] text-muted-foreground">{s}</span> : null}</span><span className="shrink-0 text-right text-[15px] font-medium tabular-nums text-foreground">{v}</span></>; return onClick ? <button type="button" onClick={onClick} className="flex w-full items-baseline gap-3 border-b border-border py-2.5 text-left last:border-b-0 hover:bg-accent">{b}</button> : <div className="flex items-baseline gap-3 border-b border-border py-2.5 last:border-b-0">{b}</div>; };

function Donuts({ d, name }: { d: Standing; name: (c: string) => string }) {
  const R = d.rows.filter((r) => r[2] === "Donuts" && inView(r[0])), C = [...new Set(R.filter((r) => r[6] > 0).map((r) => r[0]))], more = R.filter((r) => r[8] > 0), A = asking(d, inView), by = [...new Set(more.map((r) => r[0]))];
  return <Card id="donuts" title="Donuts" sub="Leave them as they are for now" info={[["Why", "Five kinds have no button on the register, and boxes rarely say what went in. So nobody can tell which flavors run out when fewer come."], RANG, ["What would settle it", "Counting what is left at close, by flavor, or tapping in the flavor at each sale. Sales by hour can't tell: a slow evening looks the same as a sell-out."]]}>
    <p className="mt-1 text-[16px] leading-snug text-fu-body">We can't yet tell which flavors run out, so there is no general cut.</p>
    <div className="mt-3">
      <Tuck t="Worth asking" sub="They ring up least of what comes" v={num(A.length)}>{A.map((a) => <L key={a.code} t={name(a.code)} s={num(a.came) + " came a day, " + num(a.rang) + " rang up" + (a.most != null ? ". Best day " + (a.most >= 99.5 ? "all of it" : pct(a.most)) : "")} v={pct(a.share)} onClick={() => open(a.code)} />)}</Tuck>
      {C.length ? <Tuck t="A tenth less, early" sub="Never rang up 70% on any day" v={num(C.length)}>{C.map((c) => { const x = R.filter((r) => r[0] === c); return <L key={c} t={name(c)} s={num(x.reduce((t, r) => t + r[6], 0) / 12) + " dozen a week"} v={money(off(x))} onClick={() => open(c)} />; })}</Tuck> : null}
      {by.length ? <Tuck t="A dozen more" sub="On days that ring up nearly all of it" v={num(by.length)}>{by.map((c) => <L key={c} t={name(c)} s={dayWords(more.filter((r) => r[0] === c).map((r) => r[1]))} v="+1 dozen" onClick={() => open(c)} />)}</Tuck> : null}
    </div></Card>;
}
/** One store reads like an order: which days, what to change, and what comes off in a week */
function Changes({ T, M, name, start, night }: { T: SRow[]; M: Row[]; name: (c: string) => string; start: Set<string>; night: Set<string> }) {
  const [all, setAll] = React.useState(false), [page, setPage] = React.useState(0), long = T.length > LONG, show = long ? T.slice(page * 5, page * 5 + 5) : all ? T : T.slice(0, 5);
  return <><ul>{show.map((r) => { const C = changes(M.filter((x) => x[0] === r.code)).change; return <li key={r.code} className="border-t border-border first:border-t-0"><button type="button" onClick={() => open(r.code)} className="-mx-2 flex w-[calc(100%+16px)] items-start gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-accent"><span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-3"><b className="min-w-0 text-[15px] font-medium leading-snug text-foreground [overflow-wrap:anywhere]">{name(r.code)}</b>{r.usd ? <span className="shrink-0 text-[15px] tabular-nums text-foreground"><b className="font-medium">{money(r.usd)}</b><span className="text-muted-foreground"> a week</span></span> : null}</span>
      {C.length ? C.slice(0, 2).map((c) => <span key={c.days.join()} className="mt-0.5 block text-[15px] leading-snug text-foreground">{dayWords(c.days) + ": " + c.lines.join(", ")}</span>) : <span className="mt-0.5 block text-[15px] leading-snug text-fu-body">No change</span>}{C.length > 2 ? <span className="block text-[14px] text-muted-foreground">And more on other days</span> : null}
      <span className="mt-1 block text-[14px] leading-snug text-muted-foreground">{[r.packs ? "−" + num(r.packs) + (r.packs === 1 ? " pack" : " packs") + " a week" : "", r.share == null ? "" : pct(r.share) + " rung up"].filter(Boolean).join(", ")}</span>{start.has(r.code) || night.has(r.code) ? <span className="mt-1.5 flex flex-wrap gap-1.5">{start.has(r.code) ? <Tag icon="star">Start here</Tag> : null}{night.has(r.code) ? <Tag icon="moon">Open 24 hours</Tag> : null}</span> : null}</span><Icon name="chevron-right" size={18} className="mt-0.5 shrink-0 text-fu-faint" /></button></li>; })}</ul>
    {long ? <Turn className="border-t border-border pt-3" at={page} per={5} n={T.length} on={setPage} /> : T.length > 5 ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + T.length + " stores"}</button> : null}</>;
}
function Every({ d }: { d: Standing }) {
  const name = (c: string) => H.by[c]?.short || street(d.names[c] || c), T = byStore(d, inView), M = d.rows.filter((r) => r[2] === "Munchkins" && inView(r[0])), ch = T.filter((r) => r.packs > 0), came = T.reduce((t, r) => t + r.came, 0), rang = T.reduce((t, r) => t + r.rang, 0), N = d.named || [], night = useHours().all, tested = useStart(), start = startSet(tested, T);
  return <><Head />
    <Stats items={[["Munchkin packs, a week", packsOff(M) ? "−" + num(packsOff(M)) : "0", "off the standing orders"], ["Kitchen cost off, a week", money(off(M)), "not bought"], ["Stores with a change", ch.length + " of " + T.length, "tap one for its list"], ["Munchkins rung up", came ? pct((100 * rang) / came) : "-", "of what came, last 4 weeks"]]} />
    <Card title="Munchkins: what to change" sub="Nearly any second pack of the same kind isn’t rung up" info={[["How a change is chosen", HOW], ["Is this the best way?", "Any simple way of trimming does as well. The limits decide, not the formula."], COST, RANG, ["Start here", "The stores that brought most of the result in the two tests on past days. Only those with a change now are marked."], ["Open 24 hours", "What sells from midnight until the delivery comes is from the day before's order, so read those stores with care."], ["What it knows", "The register to " + (d.register_to ? md(d.register_to) : "the last load") + ", orders to " + (d.orders_to ? md(d.orders_to) : "the last load") + ". Named days are left out."]]}>
      <Changes T={T} M={M} name={name} start={start} night={night} /></Card>
    <Donuts d={d} name={name} />
    <div><h2 className="text-[19px] font-medium tracking-[-0.02em] text-foreground">Before you change anything</h2><p className="text-[15px] leading-snug text-muted-foreground">Nobody has tried this in a store yet</p></div>
    <Tucked>
      <Worth n={tested.length} />
      <Tuck icon="alert" t="What could go wrong" sub="Said before it's tried"><dl className="text-[15px]">{[["A kind runs out", "With one pack instead of two, a kind can be gone by evening. Some people take another, some don't."], ["It wasn't all left over", "What isn't rung up also holds what is given away or not rung up. If half of it is, this can lose money."], ["Not tried in a store yet", "It passed two tests on past days. A live test runs January 4 to February 2, read on February 5."]].map(([a, b]) => <div key={a} className="border-b border-border py-2.5 last:border-b-0"><dt className="font-medium text-foreground">{a}</dt><dd className="leading-snug text-fu-body">{b}</dd></div>)}</dl></Tuck>
      <Tuck icon="calendar" t="Days on their own" sub="These changes are for normal weeks"><div>{N.map(([x, n]) => <L key={x} t={n} s={wd(x, "long") + ", " + md(x)} v="By hand" />)}<L t="Snow, a big pre-order, a free donut day" v="By hand" /></div></Tuck>
      <Tuck table icon="store" t="Every store in a table" sub="Munchkins: packs, cost and what was rung up" v={num(T.length)} info={[["How a change is chosen", HOW], COST, RANG]}><SortTable rows={T} cols={COLS} id={(r) => r.code} name={(r) => name(r.code)} sub={(r) => subLine(M.filter((x) => x[0] === r.code), start.has(r.code), night.has(r.code))} nameL="Store" first="usd" show={15} word="stores" onPick={(r) => open(r.code)} /></Tuck>
    </Tucked>
    <div><See onClick={() => go("money", "questions")}>Questions for the stores</See></div></>;
}
/** The last four of each weekday, as they fell, or by the heading that is tapped */
function Weeks({ R }: { R: Row[] }) {
  const [by, setBy] = React.useState<Sort<"day" | "came" | "rang" | "share">>({ k: "day", d: 1 }), all = [...R].sort((a, b) => a[1] - b[1]).flatMap((r) => r[10].map((x, i) => ({ w: r[1], x, i, last: i === r[10].length - 1 }))), own = by.k === "day";
  const L = own ? (by.d > 0 ? all : all.slice().sort((a, b) => b.w - a.w || a.i - b.i)) : sorted(all, by, { came: (r) => r.x[1], rang: (r) => r.x[2], share: (r) => r.x[2] / r.x[1] });
  return <table className="w-full text-[14px] tabular-nums"><thead className="text-muted-foreground"><tr className="border-b border-border"><SortTh f="day" l="Day" first={1} left by={by} on={setBy} c="px-0" /><SortTh f="came" l="Came" by={by} on={setBy} c="px-0" /><SortTh f="rang" l="Rang up" by={by} on={setBy} c="px-0" /><SortTh f="share" l="Share" first={1} by={by} on={setBy} c="px-0" /></tr></thead><tbody>{L.map(({ w, x, i, last }) => <tr key={w + x[0]} className={!own || last ? "border-b border-border" : ""}><th scope="row" className="py-1.5 text-left font-normal text-foreground">{own && i ? "" : dayName(w).slice(0, 3) + " "}<span className="text-muted-foreground">{md(x[0])}{x[3] ? ", raised" : ""}</span></th><td className="py-1.5 text-right">{num(x[1])}</td><td className="py-1.5 text-right">{num(x[2])}</td><td className="py-1.5 text-right text-muted-foreground">{pct((100 * x[2]) / x[1])}</td></tr>)}</tbody></table>;
}
function Group({ R, t }: { R: Row[]; t: "Munchkins" | "Donuts" }) {
  const c = changes(R), usd = off(R), all = off(R, true), w = t === "Munchkins" ? risk(R) : "";
  return <Card title={t} sub={usd ? money(usd) + " of kitchen cost off a week" : c.change.length ? "A little more" : "No change"} info={t === "Munchkins" ? [["How a change is chosen", HOW], COST, RANG] : [["Why so little", "We can't tell which flavors run out, so there is no general cut for donuts."], COST, RANG]}>
    {c.change.length ? <div>{c.change.map((x) => <div key={x.days.join()} className="border-b border-border py-3 last:border-b-0"><div className="flex items-baseline justify-between gap-3"><h3 className="text-[16px] font-medium text-foreground">{dayWords(x.days)}</h3>{x.usd ? <span className="shrink-0 text-[15px] tabular-nums text-fu-body">{money(x.usd)} a week</span> : null}</div><ul className="mt-1 text-[16px] leading-snug text-foreground">{x.lines.map((l) => <li key={l}>{l}</li>)}</ul><p className="mt-1 text-[14px] text-muted-foreground">{proof(x.rows)}</p></div>)}{c.same.length ? <p className="py-3 text-[15px] text-fu-body">{dayWords(c.same)}: no change</p> : null}</div>
      : <p className="mt-1 text-[16px] leading-snug text-fu-body">{t === "Donuts" ? "Leave donuts as they are for now." : R.some((r) => r[9] === "one pack a kind") ? "It takes one pack of each kind already, or a pack would be more than a fifth of the order." : "It rings up enough of what comes."}</p>}
    {w ? <p className="mt-2 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">{w}</p> : null}
    {t === "Munchkins" && all > usd + 0.5 ? <p className="mt-3 text-[14px] leading-snug text-muted-foreground">Without the limit of a fifth it would be {money(all)} a week. Not before somebody counts what is left.</p> : null}
    {R.length ? <div className="mt-3"><Fold l="Last four of each weekday" start={!c.change.length && t === "Munchkins"}><Weeks R={R} /></Fold></div> : null}
  </Card>;
}
function Store({ d, code }: { d: Standing; code: string }) {
  const [done, setDone] = React.useState(false), first = useStart().includes(code), night = useHours().all.has(code), name = H.by[code]?.short || street(d.names[code] || code), M = d.rows.filter((r) => r[0] === code && r[2] === "Munchkins"), D = d.rows.filter((r) => r[0] === code && r[2] === "Donuts"), own = (d.stores || []).filter((s) => s[0] === code).reduce((t, s) => Math.max(t, s[6] || 0), 0);
  const list = byStore(d, inView).map((r) => r.code), ix = list.indexOf(code);
  return <><div className="flex items-center justify-between gap-2"><Button size="sm" variant="outline" className="h-11" onClick={() => open(null)}><Icon name="chevron-right" size={16} className="rotate-180" />Every store</Button>{ix < 0 ? null : <span className="flex items-center gap-2"><span className="text-[14px] tabular-nums text-muted-foreground">{num(ix + 1)} of {num(list.length)}</span><Arrow d={-1} l="The store before" off={ix < 1} on={() => open(list[ix - 1])} /><Arrow d={1} l="The next store" off={ix >= list.length - 1} on={() => open(list[ix + 1])} /></span>}</div>
    <Head>{first && M.some((r) => r[6] > 0) ? <Tag icon="star">Start here</Tag> : null}<AllDay code={code} /></Head>
    <div><h2 className="text-[22px] font-medium leading-tight text-foreground">{name}</h2><p className="text-[15px] text-muted-foreground">What to change on the standing order{H.by[code] ? ". " + where(H.by[code]) : ""}</p></div>
    {M.length || D.length ? <><div className="grid items-start gap-4 lg:grid-cols-2"><Group R={M} t="Munchkins" /><Group R={D} t="Donuts" /></div>
      {night ? <p className="text-[15px] text-fu-body">Open 24 hours. What sells from midnight until the delivery comes is from the day before's order, so check a change here with the manager.</p> : null}
      {own ? <p className="text-[15px] text-fu-body">This store raised its own order {count(own, "time")} in four weeks. What it adds by hand stays on top.<Info t="raised by the store" b={["A day counts as raised when the store's own change was a tenth of its standing order or more."]} /></p> : null}
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => copy(listText(name, M, D), () => { setDone(true); setTimeout(() => setDone(false), 2000); })}>{done ? "Copied" : "Copy this list"}</Button><Button size="sm" variant="outline" onClick={() => { location.hash = "#/donuts/orders?store=" + code; }}>What it ordered</Button></div></> : <Card><None icon="calendar" t="Nothing on file for this store" s="It needs ten days of orders and register items." /></Card>}</>;
}
export function DonutStanding() {
  useS(); const a = useAsk<Standing>("dunkin_donut_standing", {}), d = a.d, c = store();
  if (!d) return a.err ? <NotLoaded title="Standing orders" what="They couldn't be read just now. Try again in a minute." /> : <><Wait h={60} /><Wait h={320} /></>;
  if (!d.rows?.length) return <Card><None icon="clock" t="Nothing yet" s="It is worked out each morning at 7:57." /></Card>;
  return <div className="flex flex-col gap-4">{c ? <Store key={c} d={d} code={c} /> : <Every d={d} />}<p className="text-[13px] text-muted-foreground">Worked out {d.made_at ? mdY(new Date(d.made_at).toLocaleDateString("en-CA", { timeZone: "America/Chicago" })) : ""} from the register to {d.register_to ? md(d.register_to) : "the last load"}.</p></div>;
}
