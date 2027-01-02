// Profit > Results: did the money come back? Somebody takes a finding on (or says it is fixed), and from that day its own number is followed at that store, before and after, against similar stores nobody is working on.
// Everything comes from dunkin_results, worked out each morning; the words are in results.ts. What Find money lists is shown as found, never as won, and a finding that went away by itself is nobody's win.
import * as React from "react";
import { Trend } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, Insight, Legend, Page, See, Tag, Tile, Tiles, Wide, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { k } from "@/lib/format";
import { S, addD, count, fmtD, go, ids, money, useAsk, useS } from "@/dunkin/core";
import { None, Oops, Wait } from "@/dunkin/parts";
import { ICON, city, nm, type IList, type Kind } from "@/dunkin/money/parts";
import { day, short, stamp, useMark, useResults } from "@/dunkin/money/mark";
import { ORDER, SAID, STATE, dollarsSince, found, nextRead, numbers, peers, startWith, stateOf, totals, waitFor, why, type Mark, type OpenRow, type Read, type State } from "@/dunkin/results";

const ABOUT: Why[] = ["Take a finding on and say from which day. Its number is then followed at that store: the 13 weeks before, against the weeks since.",
  ["Similar stores", "Up to 20 stores in the same state group with the nearest visit count, where nobody is working on the same thing. What they did over the same days is taken off, so a busy month or a price rise everywhere isn't counted as yours."],
  ["Moved", "The change is clearly better than the swing among similar stores (19 times in 20), and at least a quarter of what the finding said."], ["Didn't move", "Even at its best the change is under half of the finding, or it went the other way."], ["Can't tell", "In between: small, or too noisy."],
  ["How often it's wrong", "Tried on 145 readings of stores nobody had touched, about 1 in 20 came out as moved by chance."],
  ["When it's read", "Every 4 weeks, so a good or bad day can't tip it. Prices take two weeks. Bacon and bought but not rung up need about 12 weeks of Crunchtime's book."], ["Dollars", "The change a day, times the days since. For the last hour they are worked out, not measured: the staff cost is assumed. It says what changed after that day. It can't prove what caused it."]];
/** The store against similar ones, week by week, as a change from before */
function Weeks({ r }: { r: Read }) {
  const W = (Array.isArray(r.weeks) ? r.weeks : []).filter((w) => w[1] != null); if (W.length < 4) return null;
  const usd = r.unit === "labor" || r.unit === "hour", f = (v: number) => (r.how === "log" ? Math.round(v) + "%" : r.unit === "share" ? Math.round(100 * v) + " pts" : usd ? money(v) : String(Math.round(v))), at = (w: number) => addD(r.from!, 7 * (w + 13)), zero = W.findIndex((w) => w[0] >= 0);
  return <div className="mt-3"><div className="mb-1 flex flex-wrap items-center justify-between gap-2"><p className="text-[14px] text-muted-foreground">Change from before, by week{zero > 0 ? ". Taken on the week of " + day(at(W[zero][0])) : ""}</p><Legend items={[[BLUE, "This store", "line"], ["var(--fu-axis)", "Similar stores", "dash"]]} /></div>
    <Trend height={innerWidth < 640 ? 170 : 190} zero latest labels={W.map((w) => day(at(w[0])))} titles={W.map((w) => "Week of " + day(at(w[0])) + (w[0] < 0 ? ": before" : ": since"))} fmt={f} series={[{ n: "This store", v: W.map((w) => w[1]) }, { n: "Similar stores", v: W.map((w) => w[2]), dash: true, thin: true, color: "var(--fu-axis)" }]} /></div>;
}
function Row({ m, edit }: { m: Mark; edit: () => void }) {
  const r = m.read, st = stateOf(m), $ = r ? dollarsSince(r) : null, said = SAID[m.state] + " since " + day(m.fixed_on || m.since), say = r ? numbers(r) : "", other = r ? peers(r) : "", no = why(r, day);
  return <Insight icon={ICON[m.kind as Kind] || "sparkle"} tone={st === "moved" ? "good" : undefined} t={m.code ? nm(m.code) : "Every store"} sub={short(m.kind) + ". " + said} v={$ ? k($.v) : st === "early" && r?.when ? day(r.when) : STATE[st]} vsub={$ ? (r!.money === "sales" ? "more sales" : "less spent") : st === "early" && r?.when ? "first read" : undefined}>
    <div className="rounded-xl bg-fu-track px-3.5 py-3 text-[15px] leading-snug text-fu-body">{say ? <p className="text-foreground">{say}.</p> : null}{other ? <p>{other}.</p> : null}{no ? <p>{no}.</p> : null}{st === "not" && r?.worse ? <p>It went the other way.</p> : null}
      {$ ? <p className="mt-1">About {money($.v)} {r!.money === "sales" ? "more in sales" : "less spent"} since{$.range ? ", somewhere from " + $.range : ""}. {m.kind === "hour" ? "Worked out, with an assumed staff cost." : ""}</p> : null}
      {r?.to && st !== "early" ? <p className="mt-1 text-[14px] text-muted-foreground">Read through {day(r.to)}{r.next ? ". Next on " + day(r.next) : ""}</p> : null}</div>
    {m.note ? <p className="mt-2.5 text-[15px] leading-snug text-fu-body [overflow-wrap:anywhere]">Changed: {m.note}</p> : null}
    {r && st !== "early" ? <Weeks r={r} /> : null}
    <p className="mt-2.5 text-[14px] leading-snug text-muted-foreground">It said: {m.claim}{m.usd ? ", " + k(m.usd) + " a year" : ""}. Marked {stamp(m.at)}{m.name ? " by " + m.name : ""}</p>
    <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={edit}>Change</Button><Button size="sm" variant="outline" onClick={() => go("money", m.kind)}>Open finding</Button>{m.code ? <Button size="sm" variant="outline" onClick={() => go("store", m.code)}>Open store</Button> : null}</div></Insight>;
}
/** What was found, by kind of money. Nobody has earned any of it by being on this list */
function Found({ list }: { list: IList }) {
  const f = found(list.rows);
  return <Card title="Found, not won" sub={count(f.n, "finding") + " on Find money now, dollars a year"} info={["The low end of each finding, added up by kind. Findings overlap, so the real total is smaller: closing an hour earlier also cuts labor.", "Cost to cut is money spent. Lost sales are sales, not profit. They are never added together."]} right={<See onClick={() => go("money")} label="Open Find money">Findings</See>}>
    <Tiles n={3}><Tile l="Cost to cut" v={k(f.cost)} d="a year" /><Tile l="Lost sales" v={k(f.sales)} d="a year, not profit" /><Tile l="To ask about" v={k(f.ask)} d="a year" /></Tiles></Card>;
}
function Gone({ rows, from }: { rows: { kind: string; code: string; from: string; to: string; usd: number | null; v: number; now: number }[]; from: string | null }) {
  const say = (g: { kind: string; v: number; now: number }) => (g.kind === "labor" ? money(Math.abs(g.v)) + " a day over, now " + money(Math.max(0, g.now)) : "");
  return <Card title="Went away by itself" sub="Nobody marked these, so they're nobody's win" info={["Listed before, off the list for four weeks or more, and its number down by half or more. It could have been fixed without a word here, or the weeks simply changed.", from ? "Labor could be worked out again for past dates, back to " + fmtD(from, { month: "long", year: "numeric" }) + ". The others start the day their number was first kept." : "", "A finding whose math changed isn't counted here."]}>
    {rows.length ? <div>{rows.map((g) => <Insight key={g.kind + g.code} icon={ICON[g.kind as Kind] || "sparkle"} t={nm(g.code)} sub={short(g.kind) + ", last listed " + day(g.to)} tag={say(g) || undefined} v={g.usd ? k(g.usd) : undefined} vsub={g.usd ? "a year, then" : undefined} onClick={() => go("store", g.code)} />)}</div> : <None t="None so far" icon="minus" />}</Card>;
}
export function Results() {
  useS(); const q = useResults(), d = q.d, list = useAsk<IList>("dunkin_insights", d ? { p_what: "list" } : null).d, view = new Set(ids()), all = S.scope.type === "all", mine = (d?.marks || []).filter((m) => all || !m.code || view.has(m.code)), M = mine.filter((m) => !m.undone), back = mine.filter((m) => m.undone), openQ = useAsk<{ rows: OpenRow[] }>("dunkin_results", d && !M.length ? { p_what: "open" } : null).d, [open, panel] = useMark();
  const page = (kids: React.ReactNode, right?: React.ReactNode) => <Page title="Results" sub="Did the money come back?" info={ABOUT} right={right}>{kids}</Page>;
  if (!d) return page(q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={90} /><Wait h={320} /></>);
  const T = totals(M), next = nextRead(M, d.today), starts = openQ ? startWith(openQ.rows.filter((r) => all || !r[1] || view.has(r[1]))) : [], range = (x: { lo: number; hi: number }) => (x.lo !== x.hi ? k(x.lo) + " to " + k(x.hi) : ""), t = d.test, gone = d.gone.filter((g) => all || view.has(g.code));
  return page(<>
    {M.length ? <Tiles n={4}><Tile l="Moved" v={T.moved} d={[T.cost ? k(T.cost.v) + " less spent" : "", T.sales ? k(T.sales.v) + " more sales" : ""].filter(Boolean).join(", ") || "none yet"} /><Tile l="Didn't move" v={T.not} d={T.not ? "try something else" : "none"} /><Tile l="Can't tell" v={T.unsure} d="small or noisy" /><Tile l="Too early" v={T.early} d={next ? "next read " + day(next) : "not read yet"} /></Tiles> : null}
    <Wide className="items-start"><div className="flex min-w-0 flex-col gap-4">
      {M.length ? ORDER.map((s: State) => { const L = M.filter((m) => stateOf(m) === s), $ = s === "moved" ? [T.cost && "Less spent: " + range(T.cost), T.sales && "More sales: " + range(T.sales)].filter((x): x is string => !!x && !/: $/.test(x)) : []; return L.length ? <Card key={s} title={STATE[s]} sub={count(L.length, "mark")} tags={$.length ? <>{$.map((x) => <Tag key={x}>{x}</Tag>)}</> : undefined}><div>{L.map((m) => <Row key={m.id} m={m} edit={() => open({ mark: m })} />)}</div></Card> : null; })
        : <Card title="Nothing has been taken on yet" sub="So there is nothing to read yet"><ol className="flex flex-col gap-3 text-[15px] leading-snug text-fu-body">{["Pick a finding and the stores, and say the day it started.", "Change the one thing at those stores. Leave the others as they are.", "Four weeks later this page says if it moved, and by how much."].map((x, i) => <li key={x} className="flex gap-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium text-foreground">{i + 1}</span><span className="pt-0.5">{x}</span></li>)}</ol>
          {starts.length ? <><p className="mb-1 mt-5 text-[14px] text-muted-foreground">Good ones to start with</p><div>{starts.map((r) => <Insight key={r[0]} icon={ICON[r[0] as Kind] || "sparkle"} t={r[1] ? nm(r[1]) : "Every store"} sub={r[3]} tag={"Read after " + waitFor(r[0])} v={k(r[2]!)} vsub="a year, found" onClick={() => open({ kind: r[0], codes: [r[1]] })} />)}</div></> : openQ ? null : <div className="mt-5"><None t="Loading" /></div>}
          <div className="mt-4"><Button onClick={() => open({})}>Take a finding on</Button></div></Card>}
      {back.length ? <Card title="Taken back" sub="Kept for 30 days"><div>{back.map((m) => <Insight key={m.id} icon={ICON[m.kind as Kind] || "sparkle"} t={m.code ? nm(m.code) : "Every store"} sub={short(m.kind) + ". Taken back " + stamp(m.undone!)} onClick={() => open({ mark: m })} />)}</div></Card> : null}
    </div><div className="flex min-w-0 flex-col gap-4">
      {list ? <Found list={list} /> : <Wait h={180} />}
      {t ? <Card title="Munchkin order test" sub={d.today < t.started ? "Starts " + day(t.started) : d.today <= t.last ? "Running since " + day(t.started) : d.today < t.read ? "Days are in" : "Ready to read"} info={["A rule for smaller Munchkin orders, tried on paper each morning. No store's order is changed by it.", "It is read once, on the day set before it began. Looking earlier would spoil it."]} right={<See onClick={() => go("donuts", "suggest")} label="Open suggested donut orders">Orders</See>}><Tiles n={2}><Tile l="Days" v={day(t.started)} d={"to " + day(t.last)} /><Tile l="Read on" v={day(t.read)} d={d.today < t.read ? "nothing said before" : "see Orders"} /></Tiles></Card> : null}
      <Gone rows={gone} from={d.again_from} />
      {d.kept_from ? <p className="px-1 text-[14px] leading-snug text-muted-foreground">Each finding's number has been kept every morning since {day(d.kept_from)}.</p> : null}
    </div></Wide>{panel}</>, M.length ? <Button size="sm" onClick={() => open({})}>Take a finding on</Button> : undefined);
}
