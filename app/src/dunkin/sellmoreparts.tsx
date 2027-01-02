// Selling more: the two cards under the plan on a store's page, and "Slipping or climbing" on Sales > Items > Add-ons. One read a store, dunkin_sellmore(), worked out at 8:22 each morning. The words are in sellmore.ts.
// It reads whole weeks and 28 days, never the one day picked at the top: one day of add-ons says nothing.
import * as React from "react";
import { GRAY, Trend } from "@/components/charts";
import { Card, Chips, Insight, Seg, Tag, type Why } from "@/components/kit";
import { Icon } from "@/components/ui/icons";
import { BLUE } from "@/lib/palette";
import { H, codesArg, count, md, num, set, useAsk } from "@/dunkin/core";
import { None, Oops, Turn, Wait } from "@/dunkin/parts";
import { AddTodo } from "@/dunkin/storeactions";
import { hours } from "@/dunkin/storeread";
import { CAUSE, TREND, inRow, label, lead, line, moveLine, n, task, taskOf, trendSay, worth, type Alert, type AllSell, type Sell, type Topic } from "@/dunkin/sellmore";

const SPAN = ["Weeks", "Months"], LIKE: Why = ["Stores like it", "The 12 stores nearest in visits, drive-thru stores only against drive-thru stores, as on Sales > Items > Add-ons. Add-ons are also made fair for the hours and the ways people order."];
const HALF: Why = ["The dollars", "A year, if half the gap closed. Half, because nobody has closed a whole one here. What is kept after the food itself, before labor and royalty. Estimated: nobody has tried it. The rows overlap, so don't add them up."];
const Steps = ({ L }: { L: string[] }) => <ol className="flex flex-col gap-2">{L.map((t, i) => <li key={t} className="flex gap-3 text-[15px] leading-snug text-foreground"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 pt-0.5">{t}</span></li>)}</ol>;
const Est = () => <Tag>Dollars: half the gap, estimated</Tag>;
const Lines = () => <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-2.5 w-5 rounded-full" style={{ background: BLUE }} />This store</span><span className="inline-flex items-center gap-1.5"><i aria-hidden="true" className="h-3.5 w-[3px] rounded-full bg-foreground" />Stores like it</span></p>;

/** This store week by week or month by month, stores like it, and the year before where it is on file. What isn't on file is a gap */
function Run({ t, span }: { t: Topic; span: string }) {
  const s = span === "Months" ? "m" : "w", R = inRow((s === "m" ? t.m : t.w) || [], s), f = (v: number) => n(t.k, v, t.like ?? t.rate), year = R.some((r) => r.year != null);
  if (R.filter((r) => r.v != null).length < 2) return <None icon="clock" t={"Only one " + (s === "m" ? "month" : "week") + " on file so far"} s={s === "m" ? "Try Weeks." : "The line starts with the second."} />;
  const hole = R.some((r) => r.v == null);
  return <><Trend named height={190} labels={R.map((r) => label(r.at, s))} titles={R.map((r) => (s === "m" ? label(r.at, s) + " " + r.at.slice(0, 4) : "Week of " + md(r.at)))} fmt={f} exact={(v) => (t.k === "items" ? v.toFixed(2) : v.toFixed(1))} series={[{ n: "This store", v: R.map((r) => r.v) }, ...(R.some((r) => r.like != null) ? [{ n: "Stores like it", v: R.map((r) => r.like), color: GRAY }] : []), ...(year ? [{ n: "A year ago", v: R.map((r) => r.year), color: "var(--fu-axis)", dash: true }] : [])]} />{hole ? <p className="mt-1 text-[14px] text-muted-foreground">Where the line breaks, that {s === "m" ? "month" : "week"} isn't on file.</p> : null}</>;
}
/** One thing to sell more of: how often, next to stores like it, and the dollars. A tap opens when, what to say and the steps */
function Rung({ code, t, made, chart, per100, top }: { code: string; t: Topic; made: string; /** draw its line inside */ chart?: boolean; per100?: [number, number | null] | null; top: number }) {
  const [open, setOpen] = React.useState(false), [span, setSpan] = React.useState(SPAN[0]), usd = worth(t), below = t.state === "below", c = below && t.cause ? CAUSE[t.cause] : null, move = t.trend === "better" || t.trend === "worse";
  return <div data-rung={t.k} className="border-t border-border first:border-t-0"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-mx-2 block w-[calc(100%+16px)] rounded-md px-2 py-3 text-left hover:bg-accent">
    <span className="flex items-start gap-3"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{t.name}</b></span>
      <span className="shrink-0 text-right">{usd ? <span className="block text-[14px] leading-snug text-muted-foreground"><b className="text-[15px] font-medium tabular-nums text-foreground">{usd}</b> a year</span> : <span className="block text-[14px] leading-snug text-muted-foreground">{t.state === "ahead" ? "Ahead" : t.state === "level" ? "About level" : t.k === "items" && below ? "Counted above" : below ? "Behind" : ""}</span>}</span>
      <Icon name="chevron-down" size={18} className={"-ml-1 mt-0.5 shrink-0 text-fu-faint transition-transform" + (open ? " rotate-180" : "")} /></span><span className="block text-[14px] leading-snug text-fu-body">{line(t)}</span>
    {t.like == null ? null : <span aria-hidden="true" className="relative mt-2 block h-2.5 rounded-full bg-fu-track-soft"><i data-b className="block h-full rounded-full" style={{ width: Math.min(100, (t.rate / top) * 100) + "%", background: BLUE }} /><i className="absolute -inset-y-[3px] w-[3px] rounded-full bg-foreground ring-2 ring-card" style={{ left: "calc(" + Math.min(100, (t.like / top) * 100) + "% - 1.5px)" }} /></span>}
    {c || move ? <span className="mt-2 flex flex-wrap gap-1.5">{move ? <Tag icon={t.trend === "better" ? "trending-up" : "trending-down"}>{TREND[t.trend]}</Tag> : null}{c ? <Tag>{c[0]}</Tag> : null}</span> : null}</button>
    {open ? <div className="flex flex-col gap-4 pb-4 pt-1">
      {below && t.from != null && t.hrate != null ? <p className="text-[15px] leading-snug text-fu-body">Furthest behind from <b className="font-medium text-foreground">{hours(t.from, t.from + 3)}</b>: {n(t.k, t.hrate, t.hlike)} {t.unit}, and {n(t.k, t.hlike!, t.hlike)} at stores like it.</p> : null}
      {below && t.say && t.cause !== "menu" ? <p className="rounded-[12px] bg-fu-track px-3 py-2.5 text-[15px] leading-snug text-foreground"><span className="block text-[14px] text-muted-foreground">Say at the window</span>“{t.say}”</p> : null}
      {c ? <p className="text-[15px] leading-snug text-fu-body">{c[1]}</p> : null}
      {t.k === "food" && per100 ? <p className="text-[14px] leading-snug text-muted-foreground">Counted another way, food sold for every 100 drinks, the app and delivery in: {Math.round(per100[0])} pieces{per100[1] != null ? ", and " + Math.round(per100[1]) + " at stores like it" : ""}.</p> : null}
      {chart ? <div><div className="mb-2 flex justify-start"><Seg o={SPAN} v={span} on={setSpan} /></div><p className="mb-2 text-[15px] leading-snug text-fu-body">{trendSay(t)}</p><Run t={t} span={span} /></div> : null}
      {below && t.steps?.length ? <Steps L={t.steps.filter((x) => t.cause === "menu" || !t.say || !x.includes(t.say))} /> : null}
      {below && t.steps?.length && t.cause !== "taste" && t.k !== "items" ? <div><AddTodo code={code} w={task(t)} made={made.slice(0, 10)} /></div> : null}
      {!below && !chart ? <p className="text-[15px] leading-snug text-fu-body">{t.state ? "Nothing to fix here." : "No drive-thru: too few stores alike to compare."}</p> : null}</div> : null}</div>;
}
const Alerts = ({ code, L, made }: { code: string; L: Alert[]; made: string }) => <div data-alerts className="mb-3 rounded-[12px] border border-border px-3">{L.map((a) => <Insight key={a.kind + a.topic + a.since} icon="alert" tone="bad" t={a.t} sub={a.says}><div className="flex flex-col gap-4 pt-1"><p className="text-[14px] text-muted-foreground">Check first</p><Steps L={a.checks} /><div><AddTodo code={code} w={taskOf(a)} made={made.slice(0, 10)} /></div></div></Insight>)}</div>;

/** Under the plan on a store's page: where it loses the most, the things to add, how it has run, and alerts only when something really moved */
export function StoreSellMore({ code }: { code: string }) {
  const q = useAsk<Sell>("dunkin_sellmore", { p_store: code }), d = q.d, [pick, setPick] = React.useState(""), [span, setSpan] = React.useState(SPAN[0]), [more, setMore] = React.useState(false);
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={420} />;
  if (d.none || !d.allowed || !d.ladder?.length) return null;
  const L = d.ladder, cur = L.find((t) => t.name === pick) || L[0], G = d.groups || [], top = (T: Topic) => (T.k === "items" ? Math.max(T.rate, T.like || 0) * 1.1 : Math.max(...L.filter((t) => t.k !== "items").flatMap((t) => [t.rate, t.like || 0])) * 1.1), gtop = (T: Topic) => Math.max(T.rate, T.like || 0) * 1.1, usd = G.find((t) => worth(t) && t.cause !== "near"), SHOW = 3, fresh = L.every((t) => t.trend === "too short");
  const dates = md(d.asks.from) + " to " + md(d.asks.to), at = d.items;
  return <>
    <Card data-sellmore={code} title="Selling more" say={lead(d)} sub={"Window and counter, " + dates} tags={L.some(worth) ? <Est /> : undefined} info={["How often a drink leaves with something else, next to stores like it.", LIKE, HALF, ["Alerts", "Only real ones. Two full weeks in a row, each more than 2.5 times the normal wobble under its own last weeks, after taking off what moved at every store. Or an item that stopped selling for two or three days while other stores kept selling it. Or something new that stores like it sell and this one never started."], ["How often it is wrong", "Run over the past five weeks at 46 stores, the two-week rule raised nothing. The stopped rule raised six in two months, and in all six the item was really gone."], ["Items a check", "It counts the food and the donuts above it, so it gets no dollars of its own."]]}>
      {d.alerts.length ? <Alerts code={code} L={d.alerts} made={d.made_at} /> : <p className="mb-3 flex items-start gap-2 text-[14px] leading-snug text-muted-foreground"><Icon name="check" size={16} className="mt-px shrink-0" />{fresh ? "No alerts: nothing stopped selling. Too new on file to say if anything slid." : "No alerts: nothing slid, and nothing stopped selling."}</p>}
      {L[0].like != null ? <Lines /> : <p className="text-[14px] text-muted-foreground">No drive-thru: too few stores alike to compare.</p>}
      <div>{L.map((t) => <Rung key={t.k} code={code} t={t} made={d.made_at} per100={d.per100} top={top(t)} />)}</div>
      <div className="mt-2 border-t border-border pt-4"><h3 className="text-[15px] font-medium text-foreground">How it has run</h3><p className="mb-3 mt-0.5 text-[15px] leading-snug text-fu-body">{trendSay(cur)}</p>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><Chips label="What to draw" o={L.map((t) => ({ food: "Food", donut: "Donut", cup: "Bigger cups", items: "Items" })[t.k] || t.name)} v={({ food: "Food", donut: "Donut", cup: "Bigger cups", items: "Items" } as Record<string, string>)[cur.k] || cur.name} on={(v) => setPick(L.find((t) => (({ food: "Food", donut: "Donut", cup: "Bigger cups", items: "Items" } as Record<string, string>)[t.k] || t.name) === v)!.name)} /><Seg o={SPAN} v={span} on={setSpan} /></div>
        <Run key={cur.k + span} t={cur} span={span} /></div></Card>
    {G.length ? <Card title="What to sell more of" say={usd ? usd.name + " " + (/s$/.test(usd.name) ? "have" : "has") + " the most to gain here" : L[0].like != null && !G.some(worth) ? "Its food and donuts sell as well as at stores like it, or better" : null} sub={"For every 100 visits, " + md(at.from) + " to " + md(at.to)} tags={G.some(worth) ? <Est /> : undefined} info={["The ten that bring this store the most, next to stores like it. Every way of ordering is in.", LIKE, HALF, ["Pieces", "A dozen donuts counts as 12, 25 Munchkins as 25."], ["Drinks", "They get no dollars: a guest who takes a latte leaves the hot coffee."], ["How sure", "What was rung up is measured. Why a store sells less is not on file: the tags say when the area or the menu is the likelier reason."]]}>
      {L[0].like != null ? <Lines /> : null}
      <div>{G.slice(0, more ? G.length : SHOW).map((t) => <Rung key={t.k} code={code} t={t} made={d.made_at} chart top={gtop(t)} />)}</div>
      {G.length > SHOW ? <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="min-h-11 w-full border-t border-border text-left text-[15px] font-medium text-fu-body hover:text-foreground">{more ? "Show fewer" : "Show " + (G.length - SHOW) + " more"}</button> : null}
      {d.missing.length ? <div className="border-t border-border"><Insight icon="info" t="Not sold here at all" sub={d.missing.map((x) => x[0]).join(", ") + ". At least 10 of the 12 stores like it sell " + (d.missing.length === 1 ? "it" : "them") + ". Is it on the menu?"} /></div> : null}
</Card> : null}
  </>;
}

/** On Sales > Items > Add-ons: the stores with a real move in the last month or an item that stopped, ten at a time */
export function SlipClimb() {
  const q = useAsk<AllSell>("dunkin_sellmore", {}), d = q.d, [pg, setPg] = React.useState(0), PER = 10; if (!d) return q.err ? null : <Wait h={160} />; if (d.none || !d.allowed) return null;
  const mine = codesArg(), on = (c: string) => !mine || mine.includes(c), nm = (c: string) => H.by[c]?.short || c, peek = (c: string) => { if (H.by[c]) set({ peek: c }); };
  const R = [...d.alerts.filter((a) => on(a[0])).map((a) => ({ k: a.slice(0, 4).join("|"), code: a[0], t: a[4], s: a[5], bad: true, out: a[1] !== "slide", v: "" })), ...d.moves.filter((m) => on(m[0])).map((m) => ({ k: m[0] + m[1], code: m[0], t: m[7] < 0 ? "Slipping" : "Climbing", s: moveLine(m), bad: m[7] < 0, out: false, v: (m[6] > 0 ? "+" : "−") + n(m[1], Math.abs(m[6]), m[1] === "items" ? 1 : m[6]) }))];
  const at = Math.min(pg, Math.max(0, Math.ceil(R.length / PER) - 1)), stores = (f: (r: (typeof R)[number]) => boolean) => new Set(R.filter(f).map((r) => r.code)).size, out = stores((r) => r.out), down = stores((r) => r.bad && !r.out), up = stores((r) => !r.bad), off = d.stores - d.judged;
  return <Card data-slip title="Slipping or climbing" say={R.length ? [down ? count(down, "store") + " slipping" : "", up ? count(up, "store") + " climbing" : "", out ? count(out, "store") + " with an item out" : ""].filter(Boolean).join(", ") : null} sub={"Full weeks to " + md(new Date(Date.parse(d.week + "T12:00:00Z") + 6 * 864e5).toISOString().slice(0, 10)) + ", items to " + md(d.items.to)} info={["Stores whose add-ons or biggest items really moved: the last four full weeks against the four before (three against three while there is less), after taking off what moved at every store.", ["Real", "More than 3.3 times the normal wobble. We look at " + num(d.tests) + " numbers, so about " + Math.max(1, Math.round(d.tests * 0.001)) + " would pass by luck alone."], ["Stopped selling", "An item that sold almost nothing for two or three days while other stores kept selling it."], off > 0 && ["Not in yet", count(off, "store") + " don't have six full weeks in a row on file. They join by themselves."]]}>
    {R.length ? <>{R.slice(at * PER, (at + 1) * PER).map((r) => <Insight key={r.k} icon={r.bad ? "alert" : "trending-up"} tone={r.bad ? "bad" : "good"} t={nm(r.code)} sub={r.t + ". " + r.s} v={r.v || undefined} onClick={() => peek(r.code)} />)}{R.length > PER ? <Turn className="pt-3" at={at} per={PER} n={R.length} on={setPg} /> : null}</> : <None icon="check" t="No store really moved in the last month" />}
    {off > 0 ? <p className="mt-2 border-t border-border pt-3 text-[14px] leading-snug text-muted-foreground">{num(d.judged)} of {num(d.stores)} stores have enough weeks on file to say.</p> : null}</Card>;
}
