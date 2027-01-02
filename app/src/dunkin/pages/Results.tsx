// Profit > Results: did it work? One tap says "We're on it" at a store; from that day the finding's own number is followed there, before and after, against similar stores nobody is working on, and this page says if it moved.
// Everything comes from dunkin_results, worked out each morning; the words are in results.ts. What Find money lists is found, never won, and a finding that went away by itself is nobody's win.
import * as React from "react";
import { Trend } from "@/components/charts";
import { Badge, type BadgeTone } from "@/components/ui/badge-clean";
import { Button } from "@/components/ui/button-clean";
import { Icon } from "@/components/ui/icons";
import { Card, Fold, Insight, Legend, Page, See, Tile, Tiles, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { k } from "@/lib/format";
import { S, addD, go, ids, money, useAsk, useS } from "@/dunkin/core";
import { Oops, Wait } from "@/dunkin/parts";
import { ICON, TAG, nm, type IList, type Kind } from "@/dunkin/money/parts";
import { TALL, day, fixed, short, stamp, take, useMark, useResults } from "@/dunkin/money/mark";
import { ORDER, STATE, dollarsSince, found, nextRead, numbers, peers, startWith, stateOf, totals, waitFor, why, type Gone, type Mark, type OpenRow, type Read, type State } from "@/dunkin/results";

const ABOUT: Why[] = ["Say you're on it. The store's number is then followed: the 13 weeks before, against the weeks since.",
  ["Similar stores", "Up to 20 stores in the same state group with about the same visits, where nobody is working on the same thing. What they did over the same days is taken off, so a busy month or a price rise everywhere isn't counted as yours."],
  ["Moved", "Clearly better than the swing among similar stores (19 times in 20), and at least a quarter of what the finding said."], ["Didn't move", "Even at its best the change is under half of the finding, or it went the other way."], ["Can't tell", "In between: small, or too noisy."],
  ["How often it's wrong", "Tried on 145 readings of stores nobody had touched, about 1 in 20 came out as moved by chance."],
  ["When it's read", "Every 4 weeks, so one good or bad day can't tip it. Prices take two weeks. Bacon and bought but not rung up need about 12 weeks of Crunchtime's book."], ["Dollars", "The change a day, times the days since. For the last hour they are worked out, not measured: the staff cost is assumed. It says what changed after that day. It can't prove what caused it."]];
const TONE: Record<State, BadgeTone> = { moved: "success", not: "danger", unsure: "neutral", early: "neutral" };
/** The store against similar ones, week by week, as a change from before */
function Weeks({ r }: { r: Read }) {
  const W = (Array.isArray(r.weeks) ? r.weeks : []).filter((w) => w[1] != null); if (W.length < 4) return null;
  const usd = r.unit === "labor" || r.unit === "hour", f = (v: number) => (r.how === "log" ? Math.round(v) + "%" : r.unit === "share" ? Math.round(100 * v) + " pts" : usd ? money(v) : String(Math.round(v))), at = (w: number) => addD(r.from!, 7 * (w + 13)), zero = W.findIndex((w) => w[0] >= 0);
  return <div className="mt-3"><div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><p className="text-[14px] text-muted-foreground">Change by week{zero > 0 ? ". Started " + day(at(W[zero][0])) : ""}</p><Legend items={[[BLUE, "This store", "line"], ["var(--fu-axis)", "Similar stores", "dash"]]} /></div>
    <Trend height={innerWidth < 640 ? 170 : 200} zero labels={W.map((w) => day(at(w[0])))} titles={W.map((w) => "Week of " + day(at(w[0])) + (w[0] < 0 ? ": before" : ": since"))} fmt={f} series={[{ n: "This store", v: W.map((w) => w[1]) }, { n: "Similar stores", v: W.map((w) => w[2]), dash: true, thin: true, color: "var(--fu-axis)" }]} /></div>;
}
function Row({ m, today, edit }: { m: Mark; today: string; edit: () => void }) {
  const r = m.read, st = stateOf(m), $ = r ? dollarsSince(r) : null, say = r ? numbers(r) : "", other = r ? peers(r) : "", no = why(r, day), [busy, setBusy] = React.useState(false);
  return <Insight icon={ICON[m.kind as Kind] || "sparkle"} tone={st === "moved" ? "good" : undefined} t={m.code ? nm(m.code) : "Every store"} sub={short(m.kind)} tag={<><Badge tone={TONE[st]} size="md">{STATE[st]}</Badge><Badge size="md">{m.state === "fixed" ? "Fixed " + day(m.fixed_on || m.since) : "On it since " + day(m.since)}</Badge></>} v={$ ? k($.v) : st === "early" && r?.when ? day(r.when) : undefined} vsub={$ ? (r!.money === "sales" ? "more sales" : "less spent") : st === "early" && r?.when ? "first answer" : undefined}>
    <div className="rounded-xl bg-fu-track px-3.5 py-3 text-[15px] leading-snug text-fu-body">{say ? <p className="text-foreground">{say}.</p> : null}{other ? <p>{other}.</p> : null}{no ? <p>{no}.</p> : null}{st === "not" && r?.worse ? <p>It went the other way.</p> : null}{$ ? <p className="mt-1">About {money($.v)} {r!.money === "sales" ? "more in sales" : "less spent"} since{$.range ? ", somewhere from " + $.range : ""}.{m.kind === "hour" ? " Worked out, with an assumed staff cost." : ""}</p> : null}</div>
    {m.note ? <p className="mt-2.5 text-[15px] leading-snug text-fu-body [overflow-wrap:anywhere]">What changed: {m.note}</p> : null}{r && st !== "early" ? <Weeks r={r} /> : null}
    <p className="mt-2.5 text-[14px] leading-snug text-muted-foreground">{r?.to && st !== "early" ? "Read through " + day(r.to) + (r.next ? ", next on " + day(r.next) : "") + ". " : ""}Marked {stamp(m.at)}{m.name ? " by " + m.name : ""}.</p>
    <div className="mt-3 flex flex-wrap gap-2">{m.state === "on" ? <Button size="lg" style={TALL} loading={busy} onClick={async () => { setBusy(true); await fixed(m, today); setBusy(false); }}>It's fixed</Button> : null}<Button size="lg" variant="secondary" style={TALL} onClick={edit}>Change</Button><Button size="lg" variant="ghost" style={TALL} onClick={() => go("money", m.kind)}>See the finding</Button></div></Insight>;
}
/** The empty page: what it is for in one line, then things to take on with one tap */
function Start({ rows, today, more }: { rows: OpenRow[] | null; today: string; more: () => void }) {
  const [busy, setBusy] = React.useState("");
  return <Card title="What will you fix first?" sub={"Say you're on it. In about four weeks this page tells you if it worked"}>{rows ? <ul className="flex flex-col">{rows.map((r) => { const id = r[0] + r[1]; return <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-border py-3.5 first:border-t-0 first:pt-0"><span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name={ICON[r[0] as Kind] || "sparkle"} size={18} /></span><span className="min-w-0 flex-1 basis-[200px]"><b className="block text-[15px] font-medium leading-snug text-foreground">{r[1] ? nm(r[1]) : "Every store"}</b><span className="block text-[14px] leading-snug text-muted-foreground">{r[3]}. {k(r[2]!)} a year, answer in {waitFor(r[0])}</span></span>
      <Button size="lg" variant="secondary" style={TALL} className="max-sm:w-full" loading={busy === id} disabled={!!busy} aria-label={"We're on it: " + (r[1] ? nm(r[1]) : short(r[0]))} onClick={async () => { setBusy(id); await take(r[0], [r[1]], "on", today); setBusy(""); }}>We're on it</Button></li>; })}</ul> : <Wait h={200} />}
    <div className="mt-3 border-t border-border pt-4"><Button size="lg" variant="ghost" style={TALL} onClick={more}>Something else</Button></div></Card>;
}
const goneSay = (g: Gone) => (g.kind === "labor" ? money(g.v) + " a day over, now " + money(Math.max(0, g.now)) : "");
export function Results() {
  useS(); const q = useResults(), d = q.d, list = useAsk<IList>("dunkin_insights", d ? { p_what: "list" } : null).d, view = new Set(ids()), all = S.scope.type === "all", mine = (d?.marks || []).filter((m) => all || !m.code || view.has(m.code)), M = mine.filter((m) => !m.undone), back = mine.filter((m) => m.undone), openQ = useAsk<{ rows: OpenRow[] }>("dunkin_results", d && !M.length ? { p_what: "open" } : null).d, [open, panel] = useMark();
  const page = (kids: React.ReactNode, right?: React.ReactNode) => <Page title="Results" sub="Did it work?" info={ABOUT} right={right}>{kids}</Page>;
  if (!d) return page(q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={90} /><Wait h={320} /></>);
  const T = totals(M), next = nextRead(M, d.today), f = list ? found(list.rows) : null, t = d.test, gone = d.gone.filter((g) => all || view.has(g.code));
  return page(<>
    {M.length ? <Tiles n={4}><Tile l="Moved" v={T.moved} d={[T.cost ? k(T.cost.v) + " less spent" : "", T.sales ? k(T.sales.v) + " more sales" : ""].filter(Boolean).join(", ") || "none yet"} /><Tile l="Didn't move" v={T.not} d={T.not ? "try something else" : "none"} /><Tile l="Can't tell" v={T.unsure} d="small or noisy" /><Tile l="Too early" v={T.early} d={next ? "next answer " + day(next) : "not read yet"} /></Tiles> : <Start rows={openQ ? startWith(openQ.rows.filter((r) => all || !r[1] || view.has(r[1])), 3) : null} today={d.today} more={() => open({})} />}
    {ORDER.map((s: State) => { const L = M.filter((m) => stateOf(m) === s); return L.length ? <Card key={s} title={STATE[s]} sub={s === "moved" && T.cost && T.cost.lo !== T.cost.hi ? "Less spent: somewhere from " + k(T.cost.lo) + " to " + k(T.cost.hi) : undefined}><div>{L.map((m) => <Row key={m.id} m={m} today={d.today} edit={() => open({ mark: m })} />)}</div></Card> : null; })}
    {f ? <Card title="Found, not won" sub="Dollars a year. Some overlap, so never added together, and nobody has earned them yet" right={<See label="Find money: all findings" onClick={() => go("money")}>Findings</See>}><Tiles n={3}><Tile l={TAG.cost} v={k(f.cost)} /><Tile l={TAG.sales} v={k(f.sales)} /><Tile l={TAG.ask} v={k(f.ask)} /></Tiles></Card> : null}
    {t ? <Card className="py-1 sm:py-1.5"><div><Insight icon="calendar" t="Munchkin order test" sub={d.today < t.started ? "Runs " + day(t.started) + " to " + day(t.last) + " on paper. No order is changed" : d.today <= t.last ? "Running to " + day(t.last) + " on paper. No order is changed" : "The days are in"} v={day(t.read)} vsub={d.today < t.read ? "read once" : "ready to read"} onClick={() => go("donuts", "suggest")} /></div></Card> : null}
    {gone.length ? <Card className="py-1 sm:py-1.5 [&>div>div]:border-t-0"><Fold l="Went away by itself" n={gone.length}><p className="pb-1 text-[14px] leading-snug text-muted-foreground">Nobody said they were on these, so they're nobody's win.</p>{gone.map((g) => <Insight key={g.kind + g.code} icon={ICON[g.kind as Kind] || "sparkle"} t={nm(g.code)} sub={short(g.kind) + ", last listed " + day(g.to)} tag={goneSay(g) || undefined} onClick={() => go("store", g.code)} />)}</Fold></Card> : null}
    {back.length ? <Card className="py-1 sm:py-1.5 [&>div>div]:border-t-0"><Fold l="Taken back" n={back.length}>{back.map((m) => <Insight key={m.id} icon={ICON[m.kind as Kind] || "sparkle"} t={m.code ? nm(m.code) : "Every store"} sub={short(m.kind) + ", " + stamp(m.undone!)} onClick={() => open({ mark: m })} />)}</Fold></Card> : null}{panel}</>, M.length ? <Button size="lg" style={TALL} onClick={() => open({})}>Take on another</Button> : undefined);
}
