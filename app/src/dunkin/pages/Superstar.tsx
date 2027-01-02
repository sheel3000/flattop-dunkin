// Superstar stores: how many are there, which are close, which are far, and what is left at each. Its parts: every store, who was told and what they said, and the messages a manager would get.
// #/superstar/<store> is that store's plan on one page, to print. Nothing on these screens sends anything.
import * as React from "react";
import { createPortal } from "react-dom";
import { Badge } from "@/components/ui/badge-clean";
import { NumberInput } from "@/components/ui/number-input-clean";
import { toast } from "@/components/ui/toaster-clean";
import { Icon } from "@/components/ui/icons";
import { BarRows, Columns } from "@/components/charts";
import { Card, Chips, Empty, Fold, Page, See, Seg, Tag, Tile, Tiles } from "@/components/kit";
import { H, S, go, ids, md, mdY, num, reread, useAsk, useS } from "@/dunkin/core";
import { Find, Oops, Ranked, Turn, Wait } from "@/dunkin/parts";
import { city, nm } from "@/dunkin/money/parts";
import { Press } from "@/dunkin/todoparts";
import { ActionPanel, ActionRow, Five, StateBadge, send, usePlan } from "@/dunkin/superstarparts";
import { AREAS, FAIL, NAME, RULES, SAY, head, ladder, left, list, load, order, worth, type Action, type Area, type Group, type Msg, type Msgs, type Settings } from "@/dunkin/superstar";

const TITLE = "Superstar", PER = 10;
/** The stores picked at the top hold here too */
function useGroup() {
  useS(); const q = useAsk<Group>("dunkin_superstar", {}), view = S.scope.type === "all" ? "" : ids().join();
  const d = React.useMemo(() => { if (!q.d?.stores || !view) return q.d; const V = new Set(view.split(",")), stores = Object.fromEntries(Object.entries(q.d.stores).filter(([c]) => V.has(c))), R = Object.values(stores), inV = (a: Action) => V.has(a.code); return { ...q.d, stores, five: R.filter((r) => r.ok === 5).length, star: R.filter((r) => r.star).length, asks: q.d.asks.filter(inV), told: q.d.told.filter(inV) }; }, [q.d, view]);
  return { ...q, d };
}
export function Superstar() {
  useS(); const sub = S.sub; if (H.by[sub]) return <OnePage code={sub} />;
  return sub === "track" ? <Track /> : sub === "messages" ? <Messages /> : <Every />;
}
const Loading = ({ q }: { q: { err: string; again: () => void } }) => <Page title={TITLE}>{q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={220} /><Wait h={520} /></>}</Page>;
const NotYet = () => <Page title={TITLE}><Card title="Worked out tomorrow morning" sub="It is made each day at 8:28 AM Central" /></Page>;

function Every() {
  const q = useGroup(), d = q.d, [area, setArea] = React.useState<string>("All five"), [far, setFar] = React.useState(false), [at, setAt] = React.useState(0);
  if (!d) return <Loading q={q} />; if (d.none || !d.stores) return <NotYet />;
  const n = Object.keys(d.stores).length, A = AREAS.find((a) => NAME[a] === area) || null, L = list(d, A, far), R = Object.values(d.stores), by = [5, 4, 3, 2, 1, 0].map((k) => ({ k, n: R.filter((r) => r.ok === k).length })), cant = (a: Area) => R.filter((r) => r.areas[a][0] === "cant").length, W = d.weeks || [], all = S.scope.type === "all";
  const pick = (v: string) => { setArea(v); setAt(0); };
  return <Page title={TITLE} sub={"Labor, sales, reviews, ordering and waste, all in shape at once"} info={[...RULES(d.marks), ["Stores, not people", "Nobody who works for you is scored or ranked here."]]}>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Stores with all five in shape" say={num(d.five) + " of " + num(n) + " stores are there"} sub={"Superstar is four weeks in a row. " + (d.star ? num(d.star) + (d.star === 1 ? " store has" : " stores have") + " done it" : W.length < 4 ? "We began counting on " + md(d.marks.on) : "None yet")}>
        <BarRows rows={by.map((x) => ({ k: x.k === 5 ? "All five" : x.k === 0 ? "None" : x.k + " of 5", v: x.n, t: num(x.n), color: x.k === 5 ? "var(--fu-positive)" : undefined }))} />
        {all && W.length > 1 ? <div className="mt-3 border-t border-border pt-3"><p className="mb-1 text-[15px] font-medium text-foreground">All five in shape, by week</p><Columns name="Stores" height={150} fmt={num} data={W.map((w) => ({ l: md(w[0]), v: w[1], t: "Week of " + mdY(w[0]), f: w[1] + " of " + w[2] + " stores" }))} /></div> : null}</Card>
      <Card title="In shape, by area" sub={"Of " + num(n) + " stores. Tap one to see who isn't"}>
        <Ranked word="areas" max={n} rows={AREAS.map((a) => { const k = R.filter((r) => r.areas[a][0] === "ok").length; return { k: a, name: NAME[a], sub: cant(a) ? "Can't tell at " + cant(a) : undefined, v: k, t: num(k), run: () => { pick(NAME[a]); document.getElementById("star-list")?.scrollIntoView({ block: "start" }); } }; }).sort((x, y) => y.v - x.v)} /></Card></div>
    <Card id="star-list" title={A ? NAME[A] + " to fix" : far ? "Furthest from five" : "Closest to five"} sub={A ? "Needs work first, then the most dollars" : "Tap a store for its plan"} right={A ? undefined : <Seg o={["Closest", "Furthest"]} v={far ? "Furthest" : "Closest"} on={(v) => { setFar(v === "Furthest"); setAt(0); }} />}>
      <div className="mb-2"><Chips label="Area" o={["All five", ...AREAS.map((a) => NAME[a])]} v={area} on={pick} n={(x) => (x === "All five" ? n : R.filter((r) => ["one", "work"].includes(r.areas[AREAS.find((a) => NAME[a] === x)!][0])).length)} /></div>
      {L.length ? <ul data-stores>{L.slice(at * PER, (at + 1) * PER).map(([c, r]) => { const a = A || AREAS.find((z) => r.areas[z][0] === "work" && r.top?.[z]) || AREAS.find((z) => r.areas[z][0] === "one" && r.top?.[z]), t = a ? r.top?.[a] : null;
        return <li key={c} className="border-t border-border first:border-t-0"><button type="button" onClick={() => go("store", c)} className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-start gap-3 rounded-md px-2 py-2.5 text-left transition-colors hover:bg-accent"><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{nm(c)}</b><span className="block text-[13px] leading-snug text-muted-foreground">{city(c)}{A ? "" : ". " + (left(r) || "Nothing to fix")}</span>
          {A ? <span className="block text-[14px] leading-snug text-fu-body">{r.areas[A][1]}.</span> : null}{t ? <span className="mt-0.5 block text-[14px] leading-snug text-fu-body"><span className="text-muted-foreground">Start with: </span>{t[0]}</span> : null}</span>
          <span className="flex shrink-0 flex-col items-end gap-1 pt-0.5">{A ? <StateBadge s={r.areas[A][0]} /> : <><b className="text-[15px] font-medium tabular-nums leading-none text-foreground">{r.ok} of 5</b><Five n={r.ok} /></>}{r.star ? <Badge tone="success" size="md">Superstar</Badge> : null}</span></button></li>; })}</ul> : <Empty icon="check" t={"Nobody has " + (A ? NAME[A].toLowerCase() : "anything") + " to fix"} />}
      {L.length > PER ? <Turn className="pt-3" at={at} per={PER} n={L.length} on={setAt} /> : null}</Card>
  </Page>;
}

// ---- who was told, and what they said
function Track() {
  const q = useGroup(), d = q.d, [id, setId] = React.useState<number | null>(null); if (!d) return <Loading q={q} />; if (d.none || !d.stores) return <NotYet />;
  const c = d.count, all = [...d.asks, ...d.told], a = id == null ? null : all.find((x) => x.id === id), wait = d.told.filter((x) => x.state === "open" && !x.question), on = d.told.filter((x) => x.state === "on" || x.state === "done"), show = (x: Action) => setId(x.id);
  const List = ({ L }: { L: Action[] }) => { const [at, setAt] = React.useState(0); return <><ul className="-my-1 [&>li]:border-t [&>li]:border-border [&>li:first-child]:border-t-0">{L.slice(at * PER, (at + 1) * PER).map((x) => <ActionRow key={x.id} a={x} today={d.day} show={show} store />)}</ul>{L.length > PER ? <Turn className="pt-3" at={at} per={PER} n={L.length} word="things" on={setAt} /> : null}</>; };
  return <Page title={TITLE} sub="Who was told, what they said, and whether the number moved">
    <Card title="So far"><Tiles n={4}><Tile l="Told" v={num(c.given)} d={"of " + num(c.open) + " to fix"} /><Tile l="On it or done" v={num(c.on + c.done)} d="said so" /><Tile l="It moved" v={num(c.moved)} d="the number says so" /><Tile l="Said done, hasn't moved" v={num(c.still)} d="weeks later" /></Tiles></Card>
    <Card title={d.asks.length ? (d.asks.length === 1 ? "One question for you" : d.asks.length + " questions for you") : "Questions for you"} sub={d.asks.length ? "Somebody can't, or asks. Nobody is chased while it waits" : undefined}>{d.asks.length ? <List L={d.asks} /> : <p className="text-[15px] leading-snug text-fu-body">None. When a manager says "can't" or asks something, it comes here.</p>}</Card>
    {wait.length ? <Card title="No answer yet" sub="Longest wait first"><List L={wait} /></Card> : null}
    {on.length ? <Card title="On it, or said done" sub="The number is looked at four weeks after, reviews after three months"><List L={on} /></Card> : null}
    {d.told.length ? null : <Card title="Nobody has been told yet" right={<See onClick={() => go("superstar")}>Every store</See>}><p className="text-[15px] leading-snug text-fu-body">Open a store, tap a thing to do, and copy it to whoever should do it. Then press "I told them". From that day we keep track of the answer, and four weeks after "done" we look at the number ourselves. Reviews take three months.</p></Card>}
    {a ? <ActionPanel key={a.id} a={a} me={d.role} today={d.day} close={() => setId(null)} /> : null}</Page>;
}

// ---- what each manager would get
const KIND: Record<Msg["kind"], string> = { daily: "Only when something broke", weekly: "Monday", monthly: "First Monday of the month", reminder: "Reminder", escalation: "Goes up" };
const at = (m: Msg) => new Date(m.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: m.tz }) + (m.tz === "America/Chicago" ? " Central" : " Eastern");
const TO: Record<string, string> = { manager: "Store manager", scheduler: "Whoever makes the schedule", district: "District person", owner: "You" };
function Messages() {
  const q = useGroup(), mq = useAsk<Msgs>("dunkin_star_messages", {}), [f, setF] = React.useState(""), [pg, setPg] = React.useState(0), m = mq.d, d = q.d; if (!m || !d) return <Loading q={m ? q : mq} />; if (d.none || !m.rows) return <NotYet />;
  const V = S.scope.type === "all" ? null : new Set(ids()), rows = m.rows.filter((r) => !V || (r.code && V.has(r.code))), w = load({ ...m, rows }), t = f.trim().toLowerCase(), L = rows.filter((r) => !t || (r.code ? nm(r.code) + " " + city(r.code) + " " + r.code : TO[r.to]).toLowerCase().includes(t)), long = Math.max(0, ...rows.map((r) => r.body.length)), s = d.settings;
  return <Page title={TITLE} sub={"What would go out on Monday, " + md(m.monday)}>
    <Card title="Nothing is sent" tags={<Tag icon="info">Sending is off</Tag>} sub="These are only shown. Who gets them, and when to start, is yours to decide">
      <Tiles n={3}><Tile l="Messages that Monday" v={num(w.n)} d={num(w.managers) + " to store managers"} /><Tile l="Most one person gets" v={num(w.most)} d={"never over " + s.week_cap + " a week"} /><Tile l="Broke yesterday" v={num(m.daily.length)} d={m.daily.length ? "one line each" : "so nothing to say"} /></Tiles></Card>
    <Card title="Word for word" sub={"One for each store with something to do. The longest has " + long + " characters"}>
      <div className="mb-3"><Find v={f} on={(v) => { setF(v); setPg(0); }} t="Find a store" /></div>
      {L.length ? <ul className="flex flex-col gap-4">{L.slice(pg * 5, pg * 5 + 5).map((r) => <li key={(r.code || "") + r.to + r.kind} data-msg={r.kind}><p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px] text-muted-foreground"><span><b className="font-medium text-foreground">{TO[r.to]}</b>{r.code ? ", " + nm(r.code) : ", all stores"}</span><span>{KIND[r.kind]}, {at(r)}</span></p><p className="mt-1.5 max-w-[460px] whitespace-pre-line rounded-[18px] rounded-tl-[6px] bg-fu-track px-4 py-3 text-[15px] leading-snug text-foreground [overflow-wrap:anywhere]">{r.body}</p></li>)}</ul> : <Empty icon="check" t="Nothing for that store" s="When there is nothing to fix, nothing is said." />}
      {L.length > 5 ? <Turn className="pt-3" at={pg} per={5} n={L.length} word="messages" on={setPg} /> : null}</Card>
    <Steps s={s} owner={d.role === "owner"} monday={m.monday} />
    <Card title="When something is said"><dl className="flex flex-col gap-3">{([["Every day", "Only when something broke yesterday that can be fixed today: sales far under a usual day, or overtime already past the usual week. Most days, nothing."], ["Monday", "The one to three things worth most at that store. At 9:45 in the morning on the store's own clock, after the rush."], ["First Monday of the month", "In place of the weekly one: the five areas, what got better, what slipped, what is next. It begins once there is a month to look back on."], ["Never", "Between " + clock(s.quiet_from) + " and " + clock(s.quiet_to) + " at the store. And never more than " + s.week_cap + " in a week, unless a store's sales fell far under a usual day."]] as [string, string][]).map(([l, x]) => <div key={l}><dt className="text-[15px] font-medium text-foreground">{l}</dt><dd className="text-[15px] leading-snug text-fu-body">{x}</dd></div>)}</dl></Card>
  </Page>;
}
const clock = (t: string) => { const h = Number(t.slice(0, 2)), mi = t.slice(3, 5); return (h % 12 || 12) + (mi === "00" ? "" : ":" + mi) + (h < 12 ? " AM" : " PM"); };
/** If nobody answers: three steps, each a number of days the owner can change */
function Steps({ s, owner, monday }: { s: Settings; owner: boolean; monday: string }) {
  const [v, setV] = React.useState([s.remind_days, s.up_days, s.owner_days]), [busy, setBusy] = React.useState(false), K = ["remind_days", "up_days", "owner_days"] as const, diff = K.some((k, i) => v[i] !== s[k]), good = v[0] < v[1] && v[1] < v[2], show = good ? { ...s, remind_days: v[0], up_days: v[1], owner_days: v[2] } : s, L = ladder(monday + "T15:45:00Z", show);
  const save = async () => { setBusy(true); const r = await send("dunkin_star_settings_save", { p: { remind_days: v[0], up_days: v[1], owner_days: v[2] } }); setBusy(false); if (r?.saved) { toast.success("Saved"); reread("dunkin_superstar"); } else toast.error((r?.why && FAIL[r.why]) || "That didn't save. Try again in a minute."); };
  return <Card title="If nobody answers" sub={"For something told on Monday, " + md(monday)}><ol className="flex flex-col">{L.map((x, i) => <li key={x.who} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 first:border-t-0 first:pt-0"><span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-fu-track text-[14px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{x.who}</b><span className="block text-[14px] leading-snug text-muted-foreground">{x.what} after {v[i]} {v[i] === 1 ? "day" : "days"}, {x.on}</span></span>{owner ? <span className="shrink-0 max-sm:w-full max-sm:pl-10 sm:w-[170px]"><NumberInput style={{ minWidth: 48 }} aria-label={"Days before: " + x.who} size="lg" min={i + 1} max={[30, 60, 90][i]} value={v[i]} onValueChange={(n) => setV(v.map((o, k) => (k === i ? n ?? o : o)))} /></span> : null}</li>)}</ol>
    {diff ? <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">{good ? <Press loading={busy} onClick={save}>Save</Press> : <p className="text-[15px] text-fu-negative-text">Each step has to come after the one before it.</p>}<Press variant="ghost" onClick={() => setV([s.remind_days, s.up_days, s.owner_days])}>Put it back</Press></div> : null}
    <p className="mt-1 border-t border-border pt-3 text-[15px] leading-snug text-fu-body">"Can't" with a reason never goes up. It becomes a question for you. Said done and the number hasn't moved after four weeks, three months for reviews: it goes back to the same person with the number, and these steps begin again.</p></Card>;
}

// ---- one store on one sheet of paper. On screen it is a card; what the printer gets is its own sheet outside the page's frame, because the frame scrolls and paper doesn't
const SHEET = "@media print { #root { display: none !important; } html, body { height: auto !important; overflow: visible !important; background: #fff !important; } .plan-sheet { display: block !important; } @page { margin: 0.45in; } }";
function OnePage({ code }: { code: string }) {
  const q = usePlan(code), p = q.d; if (!p) return <Page title={nm(code)}>{q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={600} />}</Page>; if (!p.areas) return <Page title={nm(code)}><Card><Empty icon="info" t="No plan for this store yet" /></Card></Page>;
  const O = order(p), /* more to do, smaller print: always one page */ n = O.reduce((k, x) => k + Math.min(2, x.acts.length), 0), by = md(O.flatMap((x) => x.acts)[0]?.due || p.day), sub = [city(code), head(p), mdY(p.day)].filter(Boolean).join(". ");
  const body = (s: { h: string; b: string; l: string }) => <>{O.map((x) => <div key={x.k} className="break-inside-avoid border-t border-border py-2.5 first:border-t-0 first:pt-0"><div className="flex items-center gap-3"><h2 className={"flex-1 font-medium text-foreground " + s.h}>{NAME[x.k]}</h2><span className={"font-medium text-fu-body " + s.b}>{x.s === "ok" ? <Icon name="check" size={15} className="mr-1 inline align-[-2px]" /> : null}{SAY[x.s]}</span></div><p className={"leading-snug text-fu-body " + s.b}>{x.say}.</p>
    {x.acts.slice(0, 2).map((a) => { const w = worth(a); return <div key={a.id} className="mt-2 flex gap-3"><i aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded-[4px] border-2 border-fu-line-strong" /><div className="min-w-0"><p className={"font-medium leading-snug text-foreground " + s.b}>{a.title}{w ? <span className="font-normal text-fu-body">. {w[0]} {w[1]}</span> : null}</p>{a.line ? <p className={"leading-snug text-fu-body " + s.l}>{a.line}.</p> : null}<ol className={"ml-4 list-decimal leading-snug text-fu-body " + s.l}>{a.how.map((t) => <li key={t}>{t}</li>)}</ol></div></div>; })}</div>)}
    <p className={"mt-1 border-t border-border pt-2.5 leading-snug text-muted-foreground " + s.l}>Dollars are estimates for a year, not money made. Do these by {by}. Can't do one? Say why, and it becomes a question.</p></>;
  return <Page title={nm(code)} sub={sub} right={<span className="flex gap-2"><Press variant="secondary" onClick={() => go("store", code)}>Open the store</Press><Press onClick={() => window.print()}>Print</Press></span>}>
    <Card data-onepage>{body({ h: "text-[17px]", b: "text-[15px]", l: "text-[14px]" })}</Card>
    {createPortal(<div data-theme="light" className="plan-sheet hidden" aria-hidden="true" style={{ zoom: n > 8 ? 0.78 : n > 7 ? 0.84 : n > 6 ? 0.91 : 1 }}><style>{SHEET}</style><h1 className="text-[18px] font-medium text-foreground">{nm(code)}</h1><p className="mb-2 text-[12px] text-fu-body">{sub}</p>{body({ h: "text-[14px]", b: "text-[12px]", l: "text-[11px]" })}</div>, document.body)}</Page>;
}
