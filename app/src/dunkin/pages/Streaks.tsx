// Stores > Streaks: the group's weeks and months against a year ago, the stores slipping, the ones that turned, the runs that ended, and every store.
import * as React from "react";
import { Tips } from "@/components/hover";
import { Big, Card, CardHead, Chips, Fold, Insight, Seg, Tag, Tile, Tiles } from "@/components/kit";
import { fmtD, go, money, num, useS, where, H } from "@/dunkin/core";
import { None, Oops, SortTable, Wait, type TC } from "@/dunkin/parts";
import { Better, Settling } from "@/dunkin/visits";
import { GroupStrip, RunRow, groupIn, inView, nameFor, rules, runSay, stores, useStreaks, usdOf } from "@/dunkin/streakparts";
import { Opens } from "@/dunkin/storeparts";
import { justEnded, long, milestone, onceUp, peaks, plus, records, slipping, turned, units, when, why, type Per, type Run, type SRow, type Streaks as D } from "@/dunkin/streaks";

const span = (r: Run, per: Per) => (r.from === r.to ? when(r.from, per) : when(r.from, per) + " to " + when(r.to, per));
/** The same stores together: where the run stands, and the best and the worst of the year */
function Together({ d }: { d: D }) {
  const [v, setV] = React.useState("Weeks"), per: Per = v === "Weeks" ? "week" : "month", G = groupIn(d), wk = per === "week", C = wk ? G.weeks : G.months, at = wk ? d.weeks : d.months, last = C[C.length - 1], run = (wk ? G.week : G.month)?.cur, up = (wk ? G.week : G.month)?.up, P = peaks(C, wk ? G.ws : G.ms, at), mark = wk ? d.marks?.[d.week] : null, say = milestone(wk ? G.ws : G.ms, at, per);
  return <Card title="Same stores together" sub={last ? (wk ? "Week of " + when(d.week) : when(d.month, "month")) + ", " + stores(last[3]) : undefined} tags={<>{mark ? <Tag icon="calendar">{mark[0]} week</Tag> : null}<Better /></>} info={rules(d)} right={<Seg o={["Weeks", "Months"]} v={v} on={setV} />}>
    {last ? <div className="grid grid-cols-2 gap-4 sm:max-w-[560px]"><Big l="On a year ago" v={plus(last[0])} d={"checks " + plus(last[1]) + ", average check " + plus(last[2])} /><Big l="Stores up" v={last[4] + " of " + last[3]} d={last[6] + " down, " + last[5] + " flat"} /></div> : <None t="No year ago yet" />}
    {run ? <p className="mt-3 text-[15px] leading-snug text-fu-body"><b className="font-medium text-foreground">{long(run, per)}</b>, {usdOf(run)} against a year ago. {why(run)}.{say ? " " + say + "." : ""}</p> : null}
    <div className="mt-4"><GroupStrip key={per} d={d} G={G} per={per} /></div>
    {P ? <div className="mt-3"><Fold l={"Best and worst " + per + "s"}><Tiles n={4}><Tile l="Longest run up" v={up ? units(up.n, per) : "None"} d={up ? span(up, per) : null} /><Tile l="Most stores up" v={P.wide.c[4] + " of " + P.wide.c[3]} d={when(P.wide.d, per)} /><Tile l={"Best " + per} v={plus(P.best.c[0])} d={when(P.best.d, per)} /><Tile l={"Worst " + per} v={plus(P.worst.c[0])} d={when(P.worst.d, per)} /></Tiles></Fold></div> : null}
    {wk && d.now && G.now ? <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[15px] text-fu-body"><span><b className="font-medium text-foreground">This week so far: {plus(G.now.comp)}</b>, {G.now.up} of {G.now.stores} stores up in {units(d.now.days, "day")}</span>{d.now.holiday ? <Tag icon="calendar">{d.now.holiday} tilts it</Tag> : null}</p> : null}
  </Card>;
}
/** A list that starts short */
function Some<T>({ L, n, children }: { L: T[]; n: number; children: (x: T[]) => React.ReactNode }) {
  const [all, setAll] = React.useState(false);
  return <>{children(all ? L : L.slice(0, n))}{L.length > n ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + L.length}</button> : null}</>;
}
function Slipping({ d, L }: { d: D; L: SRow[] }) {
  const R = slipping(L), m = Math.max(1, ...R.map((r) => r.week!.cur!.n)), lost = R.reduce((t, r) => t + r.week!.cur!.usd / r.week!.cur!.n, 0), o = d.odds?.find((x) => x[0] === 4 && x[1] === -1);
  return <Card title={R.length ? stores(R.length) + " slipping" : "No store is slipping"} sub={R.length ? "Down 4 or more weeks in a row" : undefined} info={["Longest first. The dollars are what the store sold under a year ago, added up over the whole run.", !!o && ["Do they turn by themselves?", "Not often. A store down 4 weeks or more was down again the next week " + Math.round((100 * o[3]) / o[2]) + "% of the time over the past year."], ["A new store nearby", "Said when a store of yours opened close by and Find money measured a drop after it, or when it is too early to measure."], ...rules(d)]}>
    {R.length ? <><p className="mb-1 text-[15px] leading-snug text-fu-body"><b className="font-medium text-foreground">{money(Math.abs(lost))} a week</b> under a year ago, all together</p><Some L={R} n={innerWidth < 640 ? 5 : 8}>{(X) => <Tips get={runSay(R)} className="grid items-start gap-x-10 md:grid-cols-2">{X.map((r) => <RunRow key={r.code} r={r} max={m} near />)}</Tips>}</Some></> : <None icon="check" t="No store is down 4 weeks in a row" />}</Card>;
}
const Small = ({ r, sub, v, vsub }: { r: SRow; sub: string; v: string; vsub?: string }) => <Insight t={nameFor(r.code)} sub={sub} v={v} vsub={vsub} onClick={() => go("store", r.code)} />;
/** What changed hands last week: runs that ended, and stores that turned up */
function Turns({ d, L }: { d: D; L: SRow[] }) {
  const up = turned(L).concat(onceUp(L)), end = justEnded(L, d.week), mark = d.marks?.[d.week], tag = mark ? <Tag icon="calendar">{mark[0]} week</Tag> : undefined;
  return <div className="grid gap-4 md:grid-cols-2">
    <Card title="Turned up" sub="After 4 or more weeks down" info={["Stores up against a year ago now, in their first six weeks, that were down four weeks or more before it.", "One week up can be luck. Two or more says more."]}>{up.length ? <Some L={up} n={3}>{(X) => <div>{X.map((r) => { const c = r.week!.cur!, p = r.week!.prev!; return <Small key={r.code} r={r} sub={"After " + units(p.n, "week") + " down. " + why(c)} v={units(c.n, "week") + " up"} vsub={plus(c.comp)} />; })}</div>}</Some> : <None t="No store has turned up" />}</Card>
    <Card title="Runs that just ended" sub={"4 or more weeks up, down the week of " + when(d.week)} tags={tag} info={["Stores that were up four weeks or more and sold less than a year ago in the last whole week.", mark ? mark[0] + " was in this week in both years" + (mark[1] ? ", on another weekday. Next week says whether it was the holiday." : ".") : ""]}>{end.length ? <Some L={end} n={3}>{(X) => <div>{X.map((r) => <Small key={r.code} r={r} sub={"Was up " + units(r.week!.prev!.n, "week") + ". " + why(r.week!.cur!)} v={plus(r.week!.cur!.comp)} vsub="last week" />)}</div>}</Some> : <None icon="check" t="No run ended last week" />}</Card>
  </div>;
}
const sg = (r: Run | null | undefined) => (r ? r.s * r.n : null), side = (v: number) => Math.abs(v) + (v > 0 ? " up" : " down");
const COLS: TC<SRow>[] = [
  { k: "wk", l: "Weeks in a row", s: "Weeks", get: (r) => sg(r.week?.cur), fmt: side, phone: true, bar: true },
  { k: "usd", l: "Against a year ago", s: "Worth", get: (r) => r.week?.cur?.usd ?? null, fmt: (_, r) => usdOf(r.week!.cur!), phone: true },
  { k: "comp", l: "Sales", get: (r) => r.week?.cur?.comp ?? null, fmt: (v) => plus(v) },
  { k: "ck", l: "Checks", get: (r) => r.week?.cur?.checks ?? null, fmt: (v) => plus(v) },
  { k: "avg", l: "Average check", get: (r) => r.week?.cur?.avg ?? null, fmt: (v) => plus(v) },
  { k: "mo", l: "Months in a row", get: (r) => sg(r.month?.cur), fmt: side },
  { k: "up", l: "Longest up", get: (r) => r.week?.up?.n ?? null, fmt: (v) => num(v) },
  { k: "dn", l: "Longest down", get: (r) => r.week?.down?.n ?? null, fmt: (v) => num(v) },
];
function Every({ d, L }: { d: D; L: SRow[] }) {
  const [f, setF] = React.useState("All"), of = (x: string) => (x === "All" ? L : L.filter((r) => r.week?.cur?.s === (x === "Up" ? 1 : -1))), R = of(f);
  return <Card className="overflow-hidden p-0 sm:p-0"><div className="flex flex-col gap-3 p-4 sm:px-5"><CardHead title="Every store" sub="The run it is on now" info={["Everything beside the weeks is for the run the store is on now. Longest is the longest in the weeks shown above.", "Tap a heading to sort, a store to open it.", ...rules(d)]} /><Chips label="Which way" o={["All", "Up", "Down"]} v={f} on={setF} n={(x) => of(x).length} /></div>
    <SortTable key={f} rows={R} cols={COLS} id={(r) => r.code} name={(r) => nameFor(r.code)} sub={(r) => (H.by[r.code] ? where(H.by[r.code]) : "")} nameL="Store" first="wk" up={f !== "Up"} show={innerWidth < 640 ? 10 : 15} word="stores" onPick={(r) => go("store", r.code)} /></Card>;
}
function Rest({ d, L }: { d: D; L: SRow[] }) {
  const best = records(L, d.weeks), wait = d.waiting.some((w) => H.by[w.code] && (groupIn(d).key === "all" || w.state === groupIn(d).key));
  if (!best.length && !wait) return null;
  return <div className={best.length && wait ? "grid gap-4 md:grid-cols-2" : ""}>
    {best.length ? <Card title="Best sales week on file" sub="Set in the last 4 weeks" info={["The biggest whole week of sales a store has had since January 2025. Dollars, not a change on a year ago.", "Only stores with a year or more behind them."]}><Some L={best} n={5}>{(X) => <div>{X.map((r) => <Small key={r.code} r={r} sub={"Week of " + when(r.top![0])} v={money(r.top![1])} />)}</div>}</Some></Card> : null}
    {wait ? <Settling /> : null}
  </div>;
}
export function StreaksTab() {
  useS(); const q = useStreaks("all"), d = q.d, [on, setOn] = React.useState<Record<string, boolean>>({});
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={380} /><Wait h={420} /></>;
  if (d.none) return <Card><None icon="calendar" t="No year ago yet" s="Streaks need a year of sales on file before the day picked." /></Card>;
  const L = inView(d);
  return <><Slipping d={d} L={L} /><Turns d={d} L={L} /><Together d={d} /><Opens icon="store" t="Every store" sub="The run each one is on now" v={num(L.length)} vsub="stores with a year ago" on={!!on.all} set={(x) => setOn({ ...on, all: x })}><Every d={d} L={L} /></Opens>{records(L, d.weeks).length || d.waiting.length ? <Opens icon="star" t="Best weeks and newest stores" sub="Best sales week on file, and stores still settling" v={null} on={!!on.rest} set={(x) => setOn({ ...on, rest: x })}><Rest d={d} L={L} /></Opens> : null}</>;
}
