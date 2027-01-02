// Questions to ask: the tab on Find money, the card under a finding, the card on a store's page and the one line on Home. One panel opens from all of them, to read,
// answer, edit, mark asked, reopen or put away. Everything is read with dunkin_questions and saved with dunkin_question_save: nothing is ever taken away.
// Also here: what the numbers look like before anyone asks (dunkin_labor_signs), and what is left of a store's labor after the hours somebody told us belong elsewhere.
import * as React from "react";
import { Tips, shareOf } from "@/components/hover";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, Chip, Chips, Drawer, Fold, Insight, Seg, Tag, type Why } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { k } from "@/lib/format";
import { cn } from "@/lib/utils";
import { H, cents, db, go, money, p1, reload, reread, useAsk } from "@/dunkin/core";
import { Meter, None, Oops, Wait } from "@/dunkin/parts";
import { HOURS, KIND, LOOKS, STATES, evidence, lent, order, paidAnswer, plain, typedOnly, type HoursKind, type PaidPick, type Lent, type Q, type QList, type QState, type Sign } from "@/dunkin/questions";
import { city, nm } from "@/dunkin/money/parts";

const day = (t: string | null) => (t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : ""), full = (c: string) => nm(c) + (city(c) ? ", " + city(c) : ""), PALE = "color-mix(in srgb, " + BLUE + " 38%, transparent)";
/** Every question, once a visit. wait: hold the read until something else has answered */
export const useQuestions = (wait = false) => useAsk<QList>("dunkin_questions", wait ? null : { p_what: "list" });
const WHY: Record<string, string> = { question: "Type a question of 5 letters or more, 300 at most.", why: "That is too long. 400 letters at most.", who: "That is too long. 120 letters at most.", answer: "Type an answer first, 2,000 letters at most.", stores: "One of those stores isn't on file.", hours: "Hours can only be kept on a labor question about one store.", hours_kind: "Say whose hours they are.", changed: "Someone else just changed this question. Close it and open it again to see theirs.", gone: "That question isn't on file.", paid: "Say paid or not paid for each store." };
/** Saves, then reads the list and the count again. The words to show when it didn't work, or nothing */
async function save(p: Record<string, unknown>, q?: Q): Promise<string> {
  try {
    const { data, error } = await db.rpc("dunkin_question_save", { p: q ? { ...p, seen: q.updated } : p, p_id: q ? q.id : null }), d = data as { saved?: boolean; why?: string; most?: number } | null;
    if (error || !d) return "It didn't save. Try again in a minute.";
    if (!d.saved) { if (d.why === "changed") reread("dunkin_questions"); return d.why === "hours_over" ? "This store has only about " + d.most + " hours a week of labor." : WHY[d.why || ""] || "It didn't save. Check what you typed."; }
    // a change in what payroll said moves labor on every page, so everything is read again
    if (q?.clock && (p.paid !== undefined || (q.paid && (p.state !== undefined || p.away !== undefined)))) setTimeout(reload, 0); else reread("dunkin_questions");
    return "";
  } catch { return "It didn't save. Check your connection."; }
}
const myName = { get: () => { try { return localStorage.getItem("ft-name") || ""; } catch { return ""; } }, set: (t: string) => { try { localStorage.setItem("ft-name", t); } catch { /* only this time */ } } };

// ---- the panel
const box = "w-full min-w-0 rounded-sm border border-input bg-card px-2.5 text-[16px] text-foreground outline-none placeholder:text-fu-faint focus-visible:border-foreground";
const Field = ({ l, children }: { l: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-[14px] text-muted-foreground">{l}</span>{children}</label>;
const Text = ({ v, on, rows = 3, max, hint }: { v: string; on: (t: string) => void; rows?: number; max: number; hint?: string }) => <textarea rows={rows} value={v} maxLength={max} placeholder={hint} onChange={(e) => on(e.target.value)} className={cn(box, "resize-y py-2 leading-snug")} />;
const Line = ({ v, on, max, hint, num }: { v: string; on: (t: string) => void; max: number; hint?: string; num?: boolean }) => <Input value={v} maxLength={max} placeholder={hint} inputMode={num ? "decimal" : undefined} autoComplete="off" onChange={(e) => on(num ? e.target.value.replace(/[^\d.]/g, "") : e.target.value)} className="h-11 text-[16px] focus-visible:border-foreground focus-visible:shadow-none" />;
const Said = ({ l, children }: { l: string; children: React.ReactNode }) => <div><p className="text-[14px] text-muted-foreground">{l}</p><div className="text-[15px] leading-snug text-foreground [overflow-wrap:anywhere]">{children}</div></div>;
const Bad = ({ t }: { t: string }) => (t ? <p role="alert" className="rounded-lg bg-fu-negative-soft px-3 py-2 text-[14px] leading-snug text-fu-negative-text">{t}</p> : null);

/** Which stores a question is about: none picked means all of them */
function Stores({ v, on }: { v: string[]; on: (v: string[]) => void }) {
  const [t, setT] = React.useState(""), w = t.trim().toLowerCase(), hit = w ? H.stores.filter((s) => !v.includes(s.code) && (s.short + " " + (s.city || "") + " " + s.code).toLowerCase().includes(w)).slice(0, 5) : [];
  return <div><Field l="Stores"><Line v={t} on={setT} max={60} hint={v.length ? "Add another store" : "All stores, or type a street or city"} /></Field>
    {hit.length ? <ul className="mt-1 rounded-md border border-border">{hit.map((s) => <li key={s.code} className="border-b border-border last:border-b-0"><button type="button" onClick={() => { on(v.concat(s.code)); setT(""); }} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-[15px] hover:bg-accent"><span className="font-medium text-foreground">{s.short}</span><span className="text-[14px] text-muted-foreground">{s.city}</span></button></li>)}</ul> : w ? <p className="mt-1 text-[14px] text-muted-foreground">No store like that on file</p> : null}
    {v.length ? <div className="mt-2 flex flex-wrap gap-1.5">{v.map((c) => <button key={c} type="button" aria-label={"Take off " + nm(c)} onClick={() => on(v.filter((x) => x !== c))} className="flex h-9 items-center gap-1.5 rounded-full border border-input bg-card pl-3 pr-2 text-[14px] text-fu-body hover:bg-accent">{nm(c)}<Icon name="x" size={14} className="text-fu-faint" /></button>)}</div> : null}</div>;
}
type Want = { q?: Q; /** what a new one starts with */ start?: { kind?: string; stores?: string[] }; mode?: "edit" | "answer" };
/** One question: read it, answer it, edit it. With no question it is a new one */
function Panel({ want, d, close }: { want: Want; d: QList; close: () => void }) {
  const q = want.q ? d.rows.find((x) => x.id === want.q!.id) || want.q : undefined, [mode, setMode] = React.useState<"read" | "edit" | "answer">(want.mode || (q ? "read" : "edit")), [busy, setBusy] = React.useState(false), [err, setErr] = React.useState(""), [name, setName] = React.useState(myName.get);
  const [f, setF] = React.useState({ question: q?.question || "", why: q?.why || "", who: q?.who || "", kind: q?.kind || want.start?.kind || "other", stores: q?.stores || want.start?.stores || [] }), [pick, setPick] = React.useState<Record<string, PaidPick>>(() => Object.fromEntries((q?.stores || []).map((c) => [c, q?.paid?.[c] === "paid" ? "Paid" : q?.paid?.[c] === "not_paid" ? "Not paid" : "Don't know"]))), [a, setA] = React.useState({ answer: q?.clock ? typedOnly(q.answer || "") : q?.answer || "", hours: q?.hours ? String(q.hours) : "", kind: (q?.hours_kind || "manager") as HoursKind });
  const run = async (p: Record<string, unknown>, then?: () => void) => { setBusy(true); setErr(""); const n = name.trim(); myName.set(n); const t = await save(n ? { ...p, name: n } : p, q); setBusy(false); if (t) setErr(t); else (then || close)(); };
  const canHours = !!q && q.kind === "labor" && q.stores.length === 1, hrs = parseFloat(a.hours), one = q?.stores.length === 1 ? q.stores[0] : "", others = q ? d.rows.filter((x) => x.id !== q.id) : [], see = canHours && hrs > 0 ? lent(one, others.concat({ ...q!, state: "answered", away: false, hours: hrs, hours_kind: a.kind }), d.labor[one]) : null;
  const Name = <Field l="Your name, shown next to it"><Line v={name} on={setName} max={60} hint="Optional" /></Field>;
  if (mode === "edit") return <Drawer open wide onClose={close} title={q ? "Edit the question" : "Ask a question"} foot={<><Button variant="outline" onClick={q ? () => { setMode("read"); setErr(""); } : close}>Cancel</Button><Button disabled={busy || f.question.trim().length < 5} onClick={() => run({ question: f.question, why: f.why, who: f.who, kind: f.kind, stores: f.stores }, q ? () => setMode("read") : undefined)}>{busy ? "Saving" : "Save"}</Button></>}>
    <Field l="The question, in one plain sentence"><Text v={f.question} on={(question) => setF({ ...f, question })} max={300} /></Field>
    <Stores v={f.stores} on={(stores) => setF({ ...f, stores })} />
    <div><p className="mb-1.5 text-[14px] text-muted-foreground">What it is about</p><Select value={f.kind} onValueChange={(kind) => setF({ ...f, kind })}><SelectTrigger aria-label="What it is about" className="h-11 w-full text-[16px]"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(KIND).map(([c, l]) => <SelectItem key={c} value={c}>{l}</SelectItem>)}</SelectContent></Select></div>
    <Field l="Why it matters"><Text v={f.why} on={(why) => setF({ ...f, why })} max={400} rows={2} hint="Optional" /></Field>
    <Field l="Who could answer"><Line v={f.who} on={(who) => setF({ ...f, who })} max={120} hint="Optional" /></Field>{Name}<Bad t={err} /></Drawer>;
  if (!q) return null;
  const Head = <div><p className="text-[14px] text-muted-foreground">{KIND[q.kind]}</p><p className="text-[17px] font-medium leading-snug text-foreground">{q.question}</p></div>;
  if (mode === "answer") return <Drawer open wide onClose={close} title="The answer" sub={q.stores.length === 1 ? full(one) : undefined} foot={<><Button variant="outline" onClick={() => { setMode("read"); setErr(""); }}>Cancel</Button><Button disabled={busy || (!a.answer.trim() && !(canHours && hrs > 0) && !(q.clock && Object.values(pick).some((v) => v !== "Don't know")))} onClick={() => run({ state: "answered", ...(q.clock ? paidAnswer(a.answer, pick, nm) : { answer: a.answer }), ...(canHours ? (hrs > 0 ? { hours: hrs, hours_kind: a.kind } : { hours: null }) : {}) }, () => setMode("read"))}>{busy ? "Saving" : "Save the answer"}</Button></>}>
    {Head}{q.clock ? <div className="flex flex-col gap-3 rounded-xl bg-fu-track p-3.5">{q.stores.map((c) => <div key={c} role="group" aria-label={"Are these hours paid at " + nm(c)}><p className="mb-1.5 text-[14px] text-muted-foreground">{nm(c)}</p><Seg o={["Don't know", "Paid", "Not paid"]} v={pick[c]} on={(v) => setPick({ ...pick, [c]: v as PaidPick })} /></div>)}<p className="text-[14px] leading-snug text-fu-body">Paid: the cost goes back into that store's labor on every page. Not paid: it stays out, and the tag says confirmed.</p></div> : null}<Field l="What they said"><Text v={a.answer} on={(answer) => setA({ ...a, answer })} max={2000} rows={4} /></Field>
    {canHours ? <div className="flex flex-col gap-3 rounded-xl bg-fu-track p-3.5"><Field l="Hours a week that belong to other stores"><Line num v={a.hours} on={(hours) => setA({ ...a, hours })} max={5} hint="Leave empty if none" /></Field>
      {hrs > 0 ? <><Chips label="Whose hours" o={Object.values(HOURS)} v={HOURS[a.kind]} on={(t) => setA({ ...a, kind: (Object.keys(HOURS) as HoursKind[]).find((x) => HOURS[x] === t)! })} />{see ? <p role="status" className="text-[14px] leading-snug text-fu-body">At this store's average of {cents(see.pay)} an hour, that is {money(see.day)} a day.{see.over != null ? (see.all ? " It covers all of the " + money(see.over) + " over usual." : " " + money(see.left) + " of the " + money(see.over) + " over usual would be left.") : ""}</p> : null}</> : null}</div> : null}{Name}<Bad t={err} /></Drawer>;
  return <Drawer open wide onClose={close} title={q.stores.length === 1 ? nm(one) : q.stores.length ? q.stores.length + " stores" : "All stores"} sub={q.stores.length === 1 ? city(one) : undefined} foot={q.away ? <Button disabled={busy} onClick={() => run({ away: false })}>Bring it back</Button> : <>
      <Button variant="ghost" className="mr-auto px-3" disabled={busy} onClick={() => run({ away: true })}>Put away</Button>{q.state === "open" ? <Button variant="outline" disabled={busy} onClick={() => run({ state: "asked" })}>Mark asked</Button> : <Button variant="outline" disabled={busy} onClick={() => run({ state: "open" }, () => undefined)}>Reopen</Button>}<Button disabled={busy} onClick={() => setMode("answer")}>{q.state === "answered" ? "Change it" : "Answer"}</Button></>}>
    {Head}<div className="flex flex-wrap items-center gap-1.5"><StateTag q={q} />{q.asked && q.state === "asked" ? <span className="text-[14px] text-muted-foreground">since {day(q.asked)}</span> : null}{q.away ? <Tag>Put away</Tag> : null}</div>
    {q.answer || q.hours ? <div className="rounded-xl bg-fu-track px-3.5 py-3"><p className="text-[14px] text-muted-foreground">{q.state === "answered" ? "The answer" : "The answer before it was reopened"}</p>{q.answer ? <p className="whitespace-pre-line text-[15px] leading-snug text-foreground [overflow-wrap:anywhere]">{q.answer}</p> : null}{q.hours ? <p className="mt-1 text-[15px] leading-snug text-foreground">{q.hours} hours a week belong to other stores. {HOURS[q.hours_kind!]}.</p> : null}<p className="mt-1 text-[14px] text-muted-foreground">Typed by {q.by}, {day(q.answered)}</p></div> : null}
    {q.number ? <Said l="On file right now">{q.number}</Said> : null}{q.clock ? <Button size={SM} variant="outline" className="self-start" onClick={() => { close(); go("money", "labor"); }}>See what was taken out</Button> : null}{q.why ? <Said l="Why it matters">{q.why}</Said> : null}{q.who ? <Said l="Who could answer">{q.who}</Said> : null}
    {q.stores.length > 1 ? <Said l="Stores"><span className="mt-1 flex flex-wrap gap-1.5">{q.stores.map((c) => <button key={c} type="button" onClick={() => go("store", c)} className="h-9 rounded-full border border-input bg-card px-3 text-[14px] text-fu-body hover:bg-accent">{nm(c)}</button>)}</span></Said> : null}
    <div className="flex flex-wrap gap-2"><Button size={SM} variant="outline" onClick={() => setMode("edit")}>Edit the question</Button>{one ? <Button size={SM} variant="outline" onClick={() => go("store", one)}>Open store</Button> : null}</div>
    <Bad t={err} /><Fold l="What has changed" n={q.log.length}><ul className="flex flex-col gap-1.5 text-[14px] leading-snug text-fu-body">{q.log.map(([at, by, what, had], i) => <li key={i}>{what}, {day(at)}, by {by}{had ? <span className="block text-muted-foreground [overflow-wrap:anywhere]">It said: {had}</span> : null}</li>)}</ul></Fold></Drawer>;
}
const StateTag = ({ q }: { q: Q }) => <Tag icon={q.state === "answered" ? "check" : q.state === "asked" ? "clock" : undefined}>{STATES[q.state]}</Tag>;
/** Opens the panel from any of the lists */
export function usePanel(d: QList | null): [(w: Want) => void, React.ReactNode] { const [w, setW] = React.useState<Want | null>(null), n = React.useRef(0); return [(x) => { n.current++; setW(x); }, w && d ? <Panel key={n.current} want={w} d={d} close={() => setW(null)} /> : null]; }

// ---- rows: a question once, and under it each store it was asked about
const short = (q: Q) => (q.usd ? k(q.usd) + " a year" + (q.kind === "labor" ? " over usual" : q.kind === "broke" ? " of sales" : "") : q.number || "");
function Ask({ qs, open, here, money: usd }: { qs: Q[]; open: (q: Q) => void; /** say its dollars beside the store, as a question asked at several stores does */ money?: boolean; /** on a store's own page the store isn't named again */ here?: boolean }) {
  const [all, setAll] = React.useState(false), q0 = qs[0], solo = qs.length === 1, L = all || qs.length < 6 ? qs : qs.slice(0, 4);
  const row = (q: Q, t: React.ReactNode, s: React.ReactNode, strong: boolean) => <button key={q.id} type="button" data-question={q.id} onClick={() => open(q)} className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-accent"><span className="min-w-0 flex-1"><span className={cn("block text-[15px] leading-snug text-foreground [overflow-wrap:anywhere]", strong && "font-medium")}>{t}</span>{s ? <span className="block text-[14px] leading-snug text-muted-foreground [overflow-wrap:anywhere]">{s}</span> : null}{q.state === "answered" && q.answer ? <span className="mt-1 line-clamp-3 block text-[14px] leading-snug text-fu-body">{q.answer}</span> : null}{q.state === "open" ? null : <span className="mt-1.5 block"><StateTag q={q} /></span>}</span><Icon name="chevron-right" size={18} className="-ml-1 shrink-0 text-fu-faint" /></button>;
  const place = (q: Q) => (here ? "" : q.stores.length === 1 ? nm(q.stores[0]) : q.stores.length ? q.stores.length + " stores" : "");
  if (solo) return <div className="border-t border-border py-1 first:border-t-0 first:pt-0">{row(q0, q0.question, usd ? [place(q0), short(q0)].filter(Boolean).join(", ") : (q0.stores.length > 1 && q0.number) || [place(q0), q0.number].filter(Boolean).join(". "), true)}</div>;
  return <div className="border-t border-border py-2 first:border-t-0 first:pt-0"><p className="pb-1 text-[15px] font-medium leading-snug text-foreground">{q0.question}</p>{L.map((q) => row(q, place(q) || "All stores", short(q), false))}{L.length < qs.length ? <button type="button" onClick={() => setAll(true)} className="h-11 text-[15px] font-medium text-muted-foreground hover:text-foreground">Show all {qs.length} stores</button> : null}</div>;
}
/** The same words asked at several stores are one question here */
const groups = (L: Q[]) => { const m = new Map<string, Q[]>(); for (const q of L.slice().sort(order)) { const t = q.kind + "|" + q.question; m.set(t, (m.get(t) || []).concat(q)); } return [...m.values()]; };
const ABOUT: Why[] = ["Things the numbers can't say by themselves. The number beside a question is read from what is on file each time you open the page.", "Anyone with access can add one, answer it or change it, and every change is kept with who and when. Nothing is taken away: a question can be put away and brought back."];

/** The tab on Find money */
export function QuestionsTab() {
  const r = useQuestions(), d = r.d, [s, setS] = React.useState("Open"), [said, setSaid] = React.useState(""), [text, setText] = React.useState(""), [open, panel] = usePanel(d);
  if (!d) return r.err ? <Oops t={r.err} again={r.again} /> : <><Wait h={60} /><Wait h={420} /></>;
  const of = (x: string) => d.rows.filter((q) => (x === "Put away" ? q.away : !q.away && STATES[q.state] === x)), show = of(s), kinds = Object.keys(KIND).filter((c) => show.some((q) => q.kind === c)), cards = kinds.map((c) => ({ c, L: show.filter((q) => q.kind === c) })), half = show.length / 2, left: typeof cards = [], right: typeof cards = [];
  let n = 0; for (const c of cards) { (n < half ? left : right).push(c); n += c.L.length; }
  const copyAll = () => { const t = plain(d.rows, (c) => full(c) + " (" + c + ")", new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })), ok = () => { setSaid("Copied"); setText(""); setTimeout(() => setSaid(""), 2500); }, no = () => setText(t); try { navigator.clipboard.writeText(t).then(ok, no); } catch { no(); } };
  /* a topic is one line until it is tapped, so every topic fits on one screen. The first is open, and all of them are when there are only a few questions */ const few = show.length < 9, first5 = s === "Open" && !few ? show.filter((q) => q.usd).sort((a, b) => b.usd! - a.usd!).slice(0, 5) : [], col = (L: typeof cards) => <Card className="py-1 sm:py-2"><div className="[&>*:first-child]:border-t-0">{L.map(({ c, L: Q0 }) => <div key={s + c} data-topic={c} className="border-t border-border [&>div]:border-t-0"><Fold l={KIND[c]} n={Q0.length} start={few}>{groups(Q0).map((g) => <Ask key={g[0].id} qs={g} open={(q) => open({ q })} />)}</Fold></div>)}</div></Card>;
  return <><div className="flex flex-wrap items-center justify-between gap-3"><div role="group" aria-label="Which questions" className="flex flex-wrap gap-1.5">{["Open", "Asked", "Answered", "Put away"].map((x) => <Chip key={x} on={s === x} n={of(x).length} onClick={() => setS(x)}>{x}</Chip>)}</div>
      <div className="flex flex-wrap gap-2"><Button size={SM} variant="outline" disabled={!of("Open").length} onClick={copyAll}>{said || "Copy the open questions"}</Button><Button size={SM} onClick={() => open({})}>Ask a question</Button></div></div>
    {text ? <Card title="Copy this" sub="Copying was blocked here, so select it by hand"><textarea readOnly rows={12} value={text} aria-label="The open questions as text" onFocus={(e) => e.target.select()} className={cn(box, "py-2 leading-snug")} /></Card> : null}
    {first5.length > 2 ? <Card title="Ask these first" sub="The most dollars behind them">{first5.map((q) => <Ask key={q.id} qs={[q]} open={(x) => open({ q: x })} money />)}</Card> : null}
    {show.length ? <div className={cn("grid items-start gap-4", right.length && "lg:grid-cols-2")}>{col(left)}{right.length ? col(right) : null}</div> : <Card><None t={s === "Open" ? "Nothing open right now" : s === "Put away" ? "Nothing put away" : "None " + s.toLowerCase() + " yet"} icon="check" /></Card>}{panel}</>;
}
export const QUESTIONS_ABOUT = ABOUT;

/** Under a finding: its questions, or what the page said before when there are none */
export function FindingQuestions({ kind, children }: { kind: string; children: React.ReactNode }) {
  const r = useQuestions(), d = r.d, [open, panel] = usePanel(d), [all, setAll] = React.useState(false), L = d ? d.rows.filter((q) => q.kind === kind && !q.away) : [], G = groups(L), list = all || G.length < 5 ? G : G.slice(0, 3);
  if (!d) return r.err ? <>{children}</> : <Wait h={200} />;
  if (!L.length) return <>{children}</>;
  return <Card title="Questions to ask" info={ABOUT} right={<Button size={SM} variant="outline" onClick={() => open({ start: { kind } })}>Ask another</Button>}>{list.map((g) => <Ask key={g[0].id} qs={g} open={(q) => open({ q })} />)}{list.length < G.length ? <button type="button" onClick={() => setAll(true)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">Show all {G.length} questions</button> : null}{panel}</Card>;
}

/** A small button is a thumb tall on a phone */
const SM = innerWidth < 640 ? ("default" as const) : ("sm" as const);
// ---- what the numbers look like before anyone asks
const WD = ["M", "T", "W", "T", "F", "S", "S"], DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
function SignBody({ s }: { s: Sign }) {
  const d = s.by_day && s.by_day.length === 7 && s.hours - s.usual_hours > 2 ? s.by_day : null, top = d ? Math.max(1, ...d) : 1;
  return <div className="rounded-xl bg-fu-track px-3.5 py-3"><p className="text-[15px] leading-snug text-foreground">{LOOKS[s.looks][1]}</p>
    {d ? <div className="mt-3"><Tips as="span" mode="x" tabIndex={0} role="group" aria-label={"Extra hours by weekday, Monday first: " + d.join(", ")} get={(k) => { const v = d[Number(k)], all = d.reduce((t, x) => t + Math.max(0, x), 0); return v == null ? null : { t: DAYS[Number(k)], rows: [{ k: "Extra hours", v: (v < 0 ? "\u2212" : "") + (Math.round(Math.abs(v) * 10) / 10).toLocaleString("en-US") + " h", c: v > 0 ? BLUE : "var(--fu-axis)" }, ...(v > 0 ? [{ k: "Share of the week", v: shareOf(v, all) }] : [])] }; }} className="flex h-12 items-end gap-1.5">{d.map((v, i) => <i key={i} data-i={i} data-b className="flex-1 rounded-[3px]" style={{ height: Math.max(3, (Math.max(0, v) / top) * 100) + "%", background: v > 0 ? BLUE : "var(--fu-axis)" }} />)}</Tips><span className="mt-1 flex gap-1.5 text-center text-[13px] text-muted-foreground">{WD.map((w, i) => <span key={i} className="flex-1">{w}</span>)}</span><p className="text-[13px] text-muted-foreground">Extra hours by weekday</p></div> : null}
    <dl className="mt-3 grid gap-x-6 gap-y-2 text-[14px] leading-snug sm:grid-cols-2">{evidence(s).map(([l, v]) => <div key={l}><dt className="text-muted-foreground">{l}</dt><dd className="tabular-nums text-foreground">{v}</dd></div>)}</dl></div>;
}
const SIGNS: Why[] = ["Read from each store's daily totals: hours, labor dollars, overtime and how many people were on. No person's hours or name is read.", ["Signs, not facts", "Each line says what a pattern looks like and shows what it rests on. The store has the answer."], ["Usual", "What stores in the same group with the same visits use, over the same days as the finding. Weekdays are held against the same weekday."], ["Pay an hour", "Before the extra half for overtime, so a store with a lot of overtime isn't taken for one with managers on the clock."], ["By time of day", "Not used: labor by the hour is on file for one day only."]];
/** Every store over on labor, once: its dollars, its extra hours, and what its own totals look like. A tap opens what the sign rests on.
 *  Until the signs are in, or when they don't load, the rows stand without them */
export function LaborStores({ rows, sub }: { rows: { code: string; usd: number; pct: string; told: string }[]; sub: string }) {
  const r = useAsk<{ stores: Sign[]; from: string; to: string }>("dunkin_labor_signs", {}), L = r.d?.stores || [], of = new Map(L.map((s) => [s.code, s])), [all, setAll] = React.useState(false), top = Math.max(1, ...rows.map((x) => x.usd));
  const tally = Object.entries(L.reduce<Record<string, number>>((t, s) => ({ ...t, [s.looks]: (t[s.looks] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0], clear = tally && L.length > 2 && tally[1] * 2 > L.length;
  if (!r.d && !r.err) return <Wait h={260} />;
  return <Card title="The stores" say={clear ? tally[1] + " of " + L.length + " look like " + LOOKS[tally[0] as Sign["looks"]][0] : null} sub={sub} tags={L.length ? <Tag>Signs, not facts</Tag> : undefined} info={SIGNS}><div>{(all ? rows : rows.slice(0, 5)).map((x) => { const s = of.get(x.code), more = s ? s.hours - s.usual_hours : 0; return <Insight key={x.code} t={nm(x.code)} v={k(x.usd)} vsub="a year"
      sub={<><span className="block">{s ? (more >= 0.5 ? "+" + more.toFixed(0) + " hours a day" : "Same hours as usual") + ", " + x.pct + " of sales" : [city(x.code), x.pct + " of sales"].filter(Boolean).join(", ")}</span>{s ? <span className="block">Looks like {LOOKS[s.looks][0]}</span> : null}{x.told ? <span className="block">{x.told}</span> : null}<span aria-hidden="true" className="mt-2 block h-2 rounded-full bg-fu-track-soft"><i data-b className="block h-full rounded-full" style={{ width: (x.usd / top) * 100 + "%", background: BLUE }} /></span></>}>
      {s ? <SignBody s={s} /> : null}<Button size={SM} variant="outline" className="mt-3" onClick={() => go("store", x.code)}>Open store</Button></Insight>; })}</div>{rows.length > 5 ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length + " stores"}</button> : null}</Card>;
}

// ---- after the hours that belong elsewhere are out
const TOLD: Why[] = [["How it is worked out", "The hours a week somebody typed, over 7 days, times this store's own average pay an hour. That is taken off labor as a step of its own."], "The labor on file never changes, here or on any other page.", "If the answer is reopened or put away, this goes away too."];
function Steps({ x }: { x: Lent }) {
  return <div className="flex flex-col gap-3"><Meter l="Labor on file, a day" t={money(x.cost)} v={x.cost} max={x.cost} color="var(--fu-axis)" /><Meter l="Belongs to other stores" t={"−" + money(x.day)} v={x.day} max={x.cost} color={PALE} /><Meter l="What is left" t={money(x.after)} v={x.after} max={x.cost} />
    <p className="text-[15px] leading-snug text-foreground">{x.over != null ? (x.all ? "It covers all of the " + money(x.over) + " a day over usual." : money(x.left) + " of the " + money(x.over) + " a day over usual is still not explained.") : x.pct != null && x.pctAfter != null ? "Labor goes from " + p1(x.pct) + " to " + p1(x.pctAfter) + " of sales." : ""}</p>
    <p className="text-[14px] leading-snug text-muted-foreground">{x.hours} hours a week, {x.kinds.map((c) => HOURS[c].toLowerCase()).join(" and ")}. Typed by {x.by}, {day(x.when)}.</p></div>;
}
/** The stores on the labor list that somebody has explained, in full or in part. Nothing at all until an answer carries hours */
export function LaborTold() {
  const d = useQuestions().d, L = d ? [...new Set(d.rows.filter((q) => q.kind === "labor" && q.hours).map((q) => q.stores[0]))].map((c) => ({ c, x: lent(c, d.rows, d.labor[c]) })).filter((r): r is { c: string; x: Lent } => !!r.x) : [];
  if (!L.length) return null;
  return <Card title="After what we were told" sub="Hours that belong to other stores, taken out" tags={<Tag>What someone told us</Tag>} info={TOLD}><div className="flex flex-col gap-6">{L.map(({ c, x }) => <div key={c}><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-[15px] font-medium text-foreground">{nm(c)}</b>{x.over != null ? <Tag>{x.all ? "Explained" : "Explained in part"}</Tag> : null}</div><Steps x={x} /></div>)}</div></Card>;
}
/** "Explained in part" beside a store in the finding's list */
export function useTold(): (code: string) => string { const d = useQuestions().d; return (c) => { const x = d ? lent(c, d.rows, d.labor[c]) : null; return x && x.over != null ? (x.all ? "Explained by what we were told" : "Explained in part, " + k(x.left! * 365) + " left") : ""; }; }

/** One store's questions and answers, and its labor after what we were told. For the store page. Waits for the store's insights, so one read follows another */
export function StoreQuestions({ code }: { code: string }) {
  const i = useAsk<{ rows: { kind: string }[] }>("dunkin_store_insights", { p_store: code }), r = useQuestions(!i.d && !i.err), d = r.d, [open, panel] = usePanel(d), over = !!i.d?.rows.some((x) => x.kind === "labor"), sg = useAsk<{ stores: Sign[] }>("dunkin_labor_signs", over && d ? {} : null);
  if (!d) return r.err ? null : <Wait h={120} />;
  const L = d.rows.filter((q) => q.stores.includes(code) && !q.away), x = lent(code, d.rows, d.labor[code]), s = sg.d?.stores.find((z) => z.code === code), n = L.filter((q) => q.state !== "answered").length;
  return <Card title="Questions to ask" sub={L.length ? (n ? n + (n === 1 ? " waiting for an answer" : " waiting for an answer") : "All answered") : "None for this store yet"} info={ABOUT} right={<Button size={SM} variant="outline" onClick={() => open({ start: { stores: [code] } })}>Ask a question</Button>}>
    {L.length ? groups(L).map((g) => <Ask key={g[0].id} qs={g} open={(q) => open({ q })} here />) : null}
    {s ? <div className="border-t border-border"><Insight icon="info" t={"Its labor looks like " + LOOKS[s.looks][0]} sub="A sign from its daily totals, not a fact"><SignBody s={s} /></Insight></div> : null}
    {x ? <div className="border-t border-border pt-4"><div className="mb-3 flex flex-wrap items-center gap-2"><b className="text-[15px] font-medium text-foreground">Labor after what we were told</b><Tag>{x.over == null ? "What someone told us" : x.all ? "Explained" : "Explained in part"}</Tag></div><Steps x={x} /></div> : null}{panel}</Card>;
}
/** One quiet line for Home. wait: until the page's own cards have read theirs */
export function HomeQuestions({ wait }: { wait: boolean }) {
  const i = useAsk("dunkin_insights", wait ? null : { p_what: "list" }), d = useAsk<{ open: number; asked: number }>("dunkin_questions", i.d || i.err ? { p_what: "count" } : null).d;
  if (!d || !(d.open + d.asked)) return null;
  return <button type="button" onClick={() => go("money", "questions")} className="flex min-h-11 items-center gap-2 self-start rounded-md px-1 text-left text-[15px] text-muted-foreground hover:text-foreground"><Icon name="info" size={17} className="shrink-0 text-fu-faint" /><span>{d.open ? d.open + (d.open === 1 ? " question" : " questions") + " to ask" : ""}{d.open && d.asked ? ", " : ""}{d.asked ? d.asked + " waiting for an answer" : ""}</span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button>;
}
export type { QState };
