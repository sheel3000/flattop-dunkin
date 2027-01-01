// Donuts > Orders > Suggested: pick a day, every store with what it takes now against what we would order, and one store's order sheet by flavor.
// It only shows. There is no button here that orders, sends or saves anything. What is picked is in the address (#/donuts/suggest?day=..&store=..&cost=..).
import * as React from "react";
import { Card, Drawer, Fold, Info, Insight, Seg, See, Stat, Tag, copy } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { H, S, count, fmtD, go, md, mdY, money, num, set, street, useAsk, useS, wd, where } from "@/dunkin/core";
import { None, NotLoaded, SortTable, Stats, Wait, type TC } from "@/dunkin/parts";
import { TableCard, Tags } from "@/dunkin/parts2";
import { GAPS, RULE, SURE, byStore, kindsLever, packs, said, sheetText, slow, sureWhy, total, unit, verdict, weekday, why, type Both, type Group, type Grp, type Line, type One, type Sug, type Test } from "@/dunkin/donutsuggest";

const asked = () => new URLSearchParams(location.hash.split("?")[1] || ""), yes = (d: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
const link = (q: Record<string, string>) => { const t = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString(); return "#/donuts/suggest" + (t ? "?" + t : ""); };
const turn = (q: Record<string, string>) => { history.replaceState(history.state, "", link(q)); set({}); };
const nm = (c: string, n?: string | null) => H.by[c]?.short || street(n || c), inView = (c: string) => S.scope.type === "all" || (H.by[c]?.state || "No state") === S.scope.value;
const usd = (v: number) => (Math.abs(v) < 0.5 ? "$0" : (v < 0 ? "−" : "+") + money(Math.abs(v))), c2 = (v: number) => "$" + v.toFixed(2), GR: Grp[] = ["Donuts", "Munchkins"];
const Sent = () => <Tag icon="info">Suggestion. Nothing is sent.</Tag>;
const COST: [string, string] = ["What one short costs", "A donut that isn't there when somebody wants it. We start from $1.60, the price of the donut alone. If the drink walks out with it, it is two or three times that. The more it costs, the fuller the order. Nobody has told us yet, so you can switch it."];
const LEFT: [string, string] = ["Left", "Delivered minus rung up. It is the most that could be left, not a count: some is given away or never rung up."];

function Days({ d, day, on }: { d: { days: { day: string; name: string | null }[] | null; today: string }; day: string; on: (x: string) => void }) {
  const L = (d.days || []).filter((x) => x.day > d.today); return <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Day to order for">{L.map((x) => <button key={x.day} type="button" aria-pressed={x.day === day} onClick={() => on(x.day)} className={cn("flex min-h-12 min-w-[72px] shrink-0 flex-col items-center justify-center rounded-xl border px-3 text-[15px] leading-tight", x.day === day ? "border-foreground bg-foreground text-background" : "border-input bg-card text-foreground hover:bg-accent")}><span className="font-medium">{wd(x.day)}</span><span className={cn("text-[13px]", x.day === day ? "" : "text-muted-foreground")}>{md(x.day)}</span></button>)}</div>;
}
const COSTS = ["$1.60", "$3.20", "$4.80"];
const Cost = ({ t, on }: { t: number; on: (n: number) => void }) => <div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center text-[15px] text-fu-body">One donut short costs<Info t="what one short costs" b={[COST, "For a Munchkin it is 44 cents, and two and three times that."]} /></span><Seg o={COSTS} v={COSTS[t - 1]} on={(v) => on(COSTS.indexOf(v) + 1)} /></div>;

// ---- how good it is
function Good({ t, times, name }: { t: Test; times: number; name: (c: string) => string }) {
  const [g, setG] = React.useState<Grp>("Donuts"), v = verdict(t, g, times), costs = [1, 2, 3].map((x) => verdict(t, g, x)), R = t.rules.filter((r) => r.g === g && r.times === times && r.lead === 1), two = verdict(t, g, times, 2), big = (t.big || []).find((x) => x.g === g && x.times === times), S2 = t.stores.filter((s) => s[0] === g), lose = S2.filter((s) => s[3] > s[4] + 0.005).sort((a, b) => b[3] - b[4] - (a[3] - a[4])), out = t.out["may have sold out"] || 0, sp = (t.special || []).filter((x) => x.g === g);
  if (!v) return null;
  const say = v.saves > 0.5 ? "It would have cost " + c2(v.saves) + " a store and day less than the standing orders." : v.saves < -0.5 ? "It would have cost " + c2(-v.saves) + " a store and day more than the standing orders." : "It came out the same as the standing orders.";
  const order = ["shown", "standing", ...(["mid20", "mid40", "last20", "last40"] as const)], lab = (k: string) => (k === "shown" ? "Suggested" : RULE[k as keyof typeof RULE]);
  return <Card id="good" title="How good is it" sub={"Tested on " + count(t.days, "day") + ", " + md(t.from) + " to " + mdY(t.to)} tags={t.clean ? <Tag>Days it had never seen</Tag> : <Tag>First look, {count(t.days, "day")}</Tag>} right={<Seg o={GR} v={g} on={(x) => setG(x as Grp)} />} info={[["How it was tested", "For each store and day we worked the order out again from only what was known the morning before, then held it against what was rung up. Cost is what was left at the kitchen's price, plus what ran short at the price picked at the top."], LEFT, ["Left out", count(out, "store-day") + " that may have sold out, because what people wanted can't be seen (the line under the three costs puts them back in), and holidays, which are listed on their own."], ["The plain rules", "What the same weekday sold a week before, or the middle of the last 8, plus 20% or 40%, in full packs. If one of them did better at a store, that store is shown the plain rule."], t.clean ? "The settings were picked on earlier days and not touched after." : "The settings were picked while looking at these same days, so it may look a little better than it is. Earlier days are still to come in."]}>
    <p className="text-[17px] leading-snug text-foreground">{say} Better at <b className="font-medium">{v.own.better} of {v.own.stores} stores</b>.</p>
    <p className="mt-1 text-[15px] leading-snug text-fu-body">The best plain rule is {RULE[v.plain.rule as keyof typeof RULE].toLowerCase()}: {Math.abs(v.overPlain) < 0.25 ? "about the same cost" : c2(Math.abs(v.overPlain)) + (v.overPlain > 0 ? " more" : " less")}, short on {v.plain.short_days}% of days against {v.ours.short_days}%.</p>
    <div className="mt-4 overflow-x-auto"><table className="w-full text-[14px] tabular-nums sm:text-[15px]"><thead className="text-muted-foreground"><tr className="border-b border-border"><th scope="col" className="py-2 text-left font-medium">A store and day</th>{["Order", "Left", "Days short", "Cost"].map((h) => <th key={h} scope="col" className="py-2 pl-2 text-right font-medium">{h}</th>)}</tr></thead>
      <tbody>{order.map((k) => R.find((r) => r.rule === k)).filter((r) => r != null).map((r) => <tr key={r.rule} className={cn("border-b border-border last:border-b-0", r.rule === "shown" && "font-medium")}><th scope="row" className={cn("py-2 text-left leading-tight", r.rule === "shown" ? "font-medium" : "font-normal")}>{lab(r.rule)}</th><td className="pl-2 text-right">{num(r.order)}</td><td className="pl-2 text-right">{num(r.left)}</td><td className="pl-2 text-right">{r.short_days}%</td><td className="pl-2 text-right">{c2(r.cost)}</td></tr>)}</tbody></table></div>
    <h3 className="mb-2 mt-5 text-[15px] font-medium text-foreground">It turns on what one short costs</h3>
    <div className="grid grid-cols-3 gap-2">{costs.map((x, i) => x ? <div key={i} className={cn("rounded-xl px-3 py-2.5", i + 1 === times ? "bg-fu-track" : "bg-fu-track-soft")}><p className="text-[13px] text-muted-foreground">{["Low", "Middle", "High"][i]}, {g === "Donuts" ? COSTS[i] : ["44¢", "88¢", "$1.32"][i]}</p><p className="text-[17px] font-medium text-foreground">{x.saves >= 0 ? c2(x.saves) + " less" : c2(-x.saves) + " more"}</p><p className="text-[13px] text-fu-body">{x.own.better} of {x.own.stores} stores</p></div> : null)}</div>
    {big ? <p className="mt-3 text-[15px] leading-snug text-fu-body">With the days that rang up as much as came: {c2(big.shown)} against {c2(big.standing)}, better at {big.better} of {big.stores} stores, short on {big.short_days}% of days against {big.short_days_standing}%.</p> : null}
    {two ? <p className="mt-3 text-[14px] text-muted-foreground">Two days ahead instead of one: {c2(two.ours.cost)} against {c2(v.ours.cost)}.</p> : null}
    <div className="mt-3">{lose.length ? <Fold l="Where the standing order did better, at the low cost" n={lose.length}><dl className="text-[14px]">{lose.map((s) => <div key={s[1]} className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0"><dt className="text-fu-body">{name(s[1])}</dt><dd className="text-right tabular-nums">{c2(s[3] - s[4])} a day, {count(s[2], "day")}</dd></div>)}</dl></Fold> : null}
      {sp.length ? <Fold l="Holidays, on their own" n={sp.length}><dl className="text-[14px]">{sp.map((x) => <div key={x.day} className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0"><dt className="text-fu-body">{x.name}, {md(x.day)}</dt><dd className="text-right tabular-nums">sold {num(x.sold)}, suggested {num(x.suggested)}, short at {x.short_days} of {x.n}</dd></div>)}</dl></Fold> : null}</div>
  </Card>;
}
function Shadow({ d }: { d: Sug }) {
  const R = d.score.rows, D = [...new Set(R.map((r) => r.day))]; const T = (g: Grp) => { const L = R.filter((r) => r.g === g && r.stores && r.cost_ours != null && r.cost_theirs != null), n = L.reduce((t, r) => t + r.stores, 0); return n ? { n, a: L.reduce((t, r) => t + r.cost_ours!, 0) / n, b: L.reduce((t, r) => t + r.cost_theirs!, 0) / n } : null; };
  return <Card title="Kept score" sub="Each morning's suggestion against what came and what was rung up" info={["A suggestion is kept as it stood the morning before and never changed after. It is scored once both the order and the register are in. Days that may have sold out are left out.", "Orders come from Supplyit, which is still read by hand, so a day can wait for its score."]}>
    {D.length ? <><Stats items={GR.map((g) => { const x = T(g); return [g, x ? c2(x.a) + " a day" : "Not in", x ? "stores' own order " + c2(x.b) + ", " + count(x.n, "store-day") : ""] as [string, string, string]; })} />
      <div className="mt-3"><Fold l="Day by day" n={D.length}><dl className="text-[14px]">{R.map((r) => <div key={r.day + r.g} className="flex items-baseline justify-between gap-3 border-b border-border py-2 last:border-b-0"><dt className="text-fu-body">{md(r.day)}, {r.g}</dt><dd className="text-right tabular-nums">{r.stores ? num(r.ours!) + " suggested, " + num(r.theirs!) + " came, " + num(r.sold!) + " sold" : "left out"}</dd></div>)}</dl></Fold></div></> : <None icon="clock" t="The first score comes after the first day" s="Suggestions are being kept. A day is scored when its order and its register are both on file." />}</Card>;
}
const ask = (d: Sug) => <div className="rounded-xl bg-fu-track px-4 py-3"><p className="text-[13px] text-muted-foreground">Ask Bud first</p><p className="text-[17px] font-medium leading-snug text-foreground">When a donut runs out, what do you lose: just that sale, or the drink with it?</p>{d.question?.state === "answered" && d.question.answer ? <p className="mt-1 text-[15px] text-fu-body">Answer: {d.question.answer}</p> : <See onClick={() => go("money", "questions")}>All questions</See>}</div>;
const Gaps = ({ d }: { d: Sug }) => <Card title="What we don't know yet" sub="What we do meanwhile, and who can tell us">{ask(d)}<dl className="mt-3">{GAPS.map((g) => <div key={g.gap} className="grid gap-x-4 border-b border-border py-2.5 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_150px]"><dt className="text-[15px] font-medium text-foreground">{g.gap}</dt><dd className="text-[15px] leading-snug text-fu-body">{g.now}</dd><dd className="text-[14px] text-muted-foreground sm:text-right">{g.who}</dd></div>)}</dl></Card>;
function Kinds({ rows }: { rows: Sug["rows"] }) {
  const L = GR.map((g) => ({ g, k: kindsLever(rows, g) }));
  return <Card title="Could a slow store carry one kind fewer?" sub="A question for you, not a suggestion" info={["Every kind is at least one full pack: 12 donuts, 6 coffee rolls or fritters, or 120 Munchkins. A store that takes one pack of each can't order less without dropping a kind. Dunkin' may have rules on which ones it must carry, and we don't have them."]}>
    <div className="grid grid-cols-2 gap-4">{L.map(({ g, k }) => <Stat key={g} l={g} v={k.at + " of " + k.of} d={k.at ? "stores take one pack of each kind. One kind fewer: " + c2(k.usd) + " less a store that day" : "stores take one pack of each kind"} />)}</div></Card>;
}

// ---- every store
const pk = (r: Both["d"], i: 2 | 3) => (r ? r[i] / (r[1] === "Donuts" ? 12 : 120) : null), f = (g: Grp) => (v: number) => packs(v * (g === "Donuts" ? 12 : 120), g);
const COLS: TC<Both>[] = [
  { k: "dn", l: "Donuts now, dozen", s: "Now", get: (r) => pk(r.d, 2), fmt: f("Donuts"), phone: true, adds: true }, { k: "ds", l: "Suggested, dozen", s: "Order", get: (r) => pk(r.d, 3), fmt: (v) => <b className="font-medium">{f("Donuts")(v)}</b>, text: f("Donuts"), phone: true, adds: true },
  { k: "mn", l: "Munchkins now, packs", get: (r) => pk(r.m, 2), fmt: f("Munchkins"), adds: true }, { k: "ms", l: "Suggested, packs", get: (r) => pk(r.m, 3), fmt: (v) => <b className="font-medium">{f("Munchkins")(v)}</b>, text: f("Munchkins"), adds: true },
  { k: "usd", l: "Dollars that day", s: "Dollars", get: (r) => r.usd, fmt: (v) => usd(v), phone: true, adds: true },
];
function Every({ times }: { times: number }) {
  const q = asked(), want = q.get("day"), a = useAsk<Sug>("dunkin_donut_suggest", { p_day: yes(want) ? want : null, p_times: times }), d = a.d, keep = React.useRef<Sug | null>(null); if (d) keep.current = d;
  const x = d || keep.current, to = (k: Record<string, string>) => turn({ day: want || "", cost: times > 1 ? String(times) : "", ...k });
  if (!x) return a.err ? <NotLoaded title="Suggested orders" what="They couldn't be read just now. Try again in a minute." /> : <><Wait h={60} /><Wait h={320} /></>;
  if (!x.day || !x.rows.length) return <Card><None icon="clock" t="No suggestions yet" s="They are worked out each morning at 7:52." /></Card>;
  const rows = x.rows.filter((r) => inView(r[0])), L = byStore(rows), D = total(rows, "Donuts"), M = total(rows, "Munchkins"), name = (c: string) => nm(c, x.names[c]), ch = L.filter((r) => r.change).length, day = weekday(x.day) + ", " + mdY(x.day), open = (c: string) => { location.hash = link({ store: c, day: x.day!, cost: times > 1 ? String(times) : "" }); };
  return <div className={cn("flex flex-col gap-4", !d && "opacity-60")} aria-busy={!d}>
    <Tags><Sent />{x.holiday ? <Tag icon="calendar">{x.holiday}</Tag> : null}</Tags>
    <Days d={x} day={x.day} on={(v) => to({ day: v })} /><Cost t={times} on={(n) => to({ cost: n > 1 ? String(n) : "" })} />
    <Stats items={[["Donuts, dozen", packs(D.sug, "Donuts"), "now " + packs(D.now, "Donuts")], ["Munchkins, packs", packs(M.sug, "Munchkins"), "now " + packs(M.now, "Munchkins")], ["Donut bill that day", usd(D.usd + M.usd), "against what they take now"], ["Stores with a change", ch + " of " + L.length, "tap one for its order"]]} />
    <TableCard title="Every store" sub={day} info={[["Now", "What the store took on its latest " + weekday(x.day) + " that wasn't a holiday. Where it changes that day's order by hand, the middle of the last four."], ["Order", "What we would order, in the packs the kitchen sends: dozens of donuts, 120 Munchkins. A half is six coffee rolls or fritters."], ["What it knows", "The register to " + (x.known_to ? md(x.known_to) : "the day before yesterday") + " and orders to " + (x.orders_to ? md(x.orders_to) : "the last load") + "."], LEFT]}>
      <SortTable rows={L} cols={COLS} id={(r) => r.code} name={(r) => name(r.code)} sub={(r) => (r.m ? "Munchkins " + packs(r.m[2], "Munchkins") + (r.m[3] !== r.m[2] ? " to " + said(r.m[3], "Munchkins") : " " + unit("Munchkins", packs(r.m[2], "Munchkins"))) : H.by[r.code] ? where(H.by[r.code]) : "#" + r.code)} nameL="Store" first="usd" up={L.some((r) => r.usd < -0.5)} show={15} word="stores" onPick={(r) => open(r.code)} /></TableCard>
    {x.test ? <Good t={x.test} times={times} name={name} /> : null}
    <div className="grid gap-4 lg:grid-cols-2"><Kinds rows={rows} /><Shadow d={x} /></div>
    <Gaps d={x} />
  </div>;
}

// ---- one store
const FROM: Record<Line["share"], string> = { picked: "Split by the flavors picked at the register", counted: "Split by what sold in the counts", today: "Split as it is today" };
function Lines({ g }: { g: Group }) {
  const L = g.lines, by = [...new Set(L.filter((l) => !l.over).map((l) => l.share))], src = by.includes("counted") ? "counted" : by.includes("picked") ? "picked" : "today";
  return <><table className="mt-3 w-full text-[15px] tabular-nums"><thead className="text-[14px] text-muted-foreground"><tr className="border-b border-border"><th scope="col" className="py-2 text-left font-medium">Flavor</th><th scope="col" className="py-2 pl-2 text-right font-medium">Now</th><th scope="col" className="py-2 pl-2 text-right font-medium">Order</th></tr></thead>
    <tbody>{L.map((l) => { const c = l.suggested - l.now; return <tr key={l.code} className="border-b border-border last:border-b-0"><th scope="row" className="py-2.5 pr-2 text-left font-normal leading-tight text-foreground">{l.product}{l.over ? <span className="block text-[13px] text-muted-foreground">last day {md(l.over)}</span> : l.new ? <span className="block text-[13px] text-muted-foreground">new on the standing order</span> : l.standing !== l.now ? <span className="block text-[13px] text-muted-foreground">standing {num(l.standing)}</span> : null}</th><td className="pl-2 text-right text-muted-foreground">{num(l.now)}</td><td className="w-[92px] pl-2 text-right"><span className="text-[17px] font-medium text-foreground">{num(l.suggested)}</span>{c ? <span className="block text-[13px] text-fu-body">{c > 0 ? "+" : "−"}{num(Math.abs(c))}</span> : null}</td></tr>; })}</tbody></table>
    <p className="mt-2 text-[14px] text-muted-foreground">{FROM[src]}.</p></>;
}
function GroupCard({ g, o }: { g: Group; o: One }) {
  const W = why(g, o.holiday), s = slow(g, o.kinds.days), less = (g.suggested - g.usual) * (g.price || 0);
  return <Card title={g.grp} tags={<Tag>{SURE[g.sure]} footing</Tag>} info={[["Footing", "How much this rests on: good is six or more of this weekday on file and steady sales, thin is under three or a holiday. Here: " + sureWhy(g, o.holiday) + ", " + g.days_known + " days in all."], ["What would change it", "Snow of an inch or more in the forecast, a holiday, a closing count, a free donut offer we are told about, or a different cost for running short."], ["Expected to sell", num(g.expect) + (g.visits && g.per100 ? ": about " + num(g.visits) + " checks at " + g.per100.toFixed(g.grp === "Donuts" ? 0 : 0) + " " + g.grp.toLowerCase() + " for every 100." : ".")], LEFT]}>
    <p className="flex flex-wrap items-baseline gap-x-3"><span className="text-[34px] font-medium leading-none tracking-tight text-foreground">{said(g.suggested, g.grp)}</span><span className="text-[17px] text-muted-foreground">now {packs(g.usual, g.grp)}{Math.abs(less) >= 0.5 ? ", " + usd(less) : ""}</span></p>
    <div className="mt-3 text-[16px] leading-snug text-fu-body">{W.map((t) => <p key={t} className="mt-1">{t}</p>)}</div>
    <p className="mt-2 text-[15px] text-foreground">Likely to sell {g.low != null && g.high != null ? num(g.low) + " to " + num(g.high) : num(g.expect)}.</p>
    <Lines g={g} />
    {s ? <p className="mt-3 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">{s.product} is picked by name about {num(Math.max(1, s.week))} times a week here, the fewest. Does this store have to carry it?</p> : null}
  </Card>;
}
function Store({ code, times }: { code: string; times: number }) {
  const q = asked(), want = q.get("day"), a = useAsk<One>("dunkin_donut_suggest_store", { p_store: code, p_day: yes(want) ? want : null, p_times: times }), keep = React.useRef<One | null>(null); if (a.d) keep.current = a.d; const d = a.d || keep.current, [done, setDone] = React.useState(false), to = (k: Record<string, string>) => turn({ store: code, day: want || "", cost: times > 1 ? String(times) : "", ...k });
  const back = <Button size="sm" variant="outline" onClick={() => { location.hash = link({ day: want || "", cost: times > 1 ? String(times) : "" }); }}><Icon name="chevron-right" size={16} className="rotate-180" />Every store</Button>;
  if (!d) return <>{back}{a.err ? <NotLoaded title="Order sheet" what="It couldn't be read just now. Try again in a minute." /> : <><Wait h={60} /><Wait h={320} /></>}</>;
  const name = nm(code, d.name), less = d.groups.reduce((t, g) => t + (g.suggested - g.usual) * (g.price || 0), 0);
  return <div className={cn("flex flex-col gap-4", !a.d && "opacity-60")} aria-busy={!a.d}>
    <div className="flex flex-wrap items-center gap-2">{back}<Sent />{d.holiday ? <Tag icon="calendar">{d.holiday}</Tag> : null}</div>
    <div><h2 className="text-[22px] font-medium leading-tight text-foreground">{name}</h2><p className="text-[15px] text-muted-foreground">{d.day ? weekday(d.day) + ", " + mdY(d.day) : ""}{d.groups.length ? ". " + usd(less) + " that day" : ""}</p></div>
    {d.day ? <Days d={d} day={d.day} on={(v) => to({ day: v })} /> : null}<Cost t={times} on={(n) => to({ cost: n > 1 ? String(n) : "" })} />
    {d.groups.length ? <><div className="grid items-start gap-4 lg:grid-cols-2">{d.groups.map((g) => <GroupCard key={g.grp} g={g} o={d} />)}</div>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => copy(sheetText(d, name, weekday(d.day!) + ", " + mdY(d.day!)), () => { setDone(true); setTimeout(() => setDone(false), 2000); })}>{done ? "Copied" : "Copy this order"}</Button><Button size="sm" variant="outline" onClick={() => { location.hash = "#/donuts/orders?store=" + code; }}>What it ordered</Button></div></> : <Card><None icon="calendar" t="No suggestion for this day" s="The store has too few days on file, or takes no order that weekday." /></Card>}
  </div>;
}
export function DonutSuggest() {
  useS(); const q = asked(), store = q.get("store"), times = Math.min(3, Math.max(1, Number(q.get("cost")) || 1)); return store ? <Store key={store} code={store} times={times} /> : <Every times={times} />;
}
