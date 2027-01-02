// The store's plan: the card at the top of a store's page, and the panel each thing to do opens. Reads dunkin_superstar(store), saves with dunkin_star_answer(), the one place an answer goes whether it comes from a page or, one day, a text.
// It took the place of "What we'd do here": the same moves in the same words, now under the area they belong to, with who was told and whether the number moved. Nothing here sends anything.
import * as React from "react";
import { Badge } from "@/components/ui/badge-clean";
import { TextArea } from "@/components/ui/text-area-clean";
import { toast } from "@/components/ui/toaster-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { Card, Drawer, Fold, See, copy } from "@/components/kit";
import { cn } from "@/lib/utils";
import { db, go, mdY, reread, useAsk } from "@/dunkin/core";
import { Oops, Wait } from "@/dunkin/parts";
import { nm } from "@/dunkin/money/parts";
import { Pick, Press } from "@/dunkin/todoparts";
import { REASONS } from "@/dunkin/todo";
import { FAIL, NAME, RULES, SAY, SURE, WHO, asText, head, md, moved, order, stand, worth, type Action, type Area, type Plan, type State } from "@/dunkin/superstar";

export const ICON: Record<Area, IconName> = { labor: "clock", sales: "chart-capsule", reviews: "star", ordering: "truck", waste: "chef-hat" };
const TONE: Record<State, "success" | "warning" | "danger" | "neutral"> = { ok: "success", one: "warning", work: "danger", cant: "neutral" };
export const StateBadge = ({ s }: { s: State }) => <Badge tone={TONE[s]} size="md">{SAY[s]}</Badge>;
/** Five small bars, filled for what is in shape. The count is always written beside it */
export const Five = ({ n, className }: { n: number; className?: string }) => <span aria-hidden="true" className={cn("inline-flex gap-[3px]", className)}>{[0, 1, 2, 3, 4].map((i) => <i key={i} className="h-3.5 w-2 rounded-[3px]" style={{ background: i < n ? "var(--fu-positive)" : "var(--fu-track)" }} />)}</span>;

/** Save, and hear whether it worked. null when it never got there */
export async function send(fn: string, args: Record<string, unknown>): Promise<{ saved?: boolean; why?: string } | null> { try { const { data, error } = await db.rpc(fn, args); return error ? null : (data as { saved?: boolean; why?: string }); } catch { return null; } }
export async function answer(a: Action, p: Record<string, unknown>, words: string, undo?: Record<string, unknown>) {
  const r = await send("dunkin_star_answer", { p_action: a.id, p });
  reread("dunkin_superstar"); if (!r?.saved) { toast.error((r?.why && FAIL[r.why]) || "That didn't save. Try again in a minute."); return false; }
  toast.success(words, undo ? { action: { label: "Undo", onClick: () => { void answer(a, undo, "Put back"); } } } : undefined); return true;
}
const Say = ({ l, children }: { l: string; children: React.ReactNode }) => <div><dt className="text-[14px] text-muted-foreground">{l}</dt><dd className="text-[15px] leading-snug text-fu-body">{children}</dd></div>;
const when = (t: string) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
/** One thing to do: how, why, what the number did, and the three answers */
export function ActionPanel({ a, me, today, close }: { a: Action; /** owner, district, office, scheduler or manager */ me: string; today: string; close: () => void }) {
  const [mode, setMode] = React.useState<"" | "cant" | "ask" | "tell">(""), [text, setText] = React.useState(""), [other, setOther] = React.useState(false), [copied, setCopied] = React.useState(false), w = worth(a), s = stand(a, today), m = moved(a), up = me !== "manager";
  const act = (p: Record<string, unknown>, words: string, undo?: Record<string, unknown>) => { close(); void answer(a, p, words, undo); }, back = a.state === "on" ? { say: "on" } : { say: "back" };
  React.useEffect(() => { if (!up && !a.seen && !a.ended) void db.rpc("dunkin_star_answer", { p_action: a.id, p: { say: "seen" } }); }, [a.id]); // a manager opened it
  const foot = a.ended ? undefined : mode ? <Press variant="ghost" onClick={() => { setMode(""); setOther(false); }}>Back</Press>
    : a.question && up ? <Press className="max-sm:w-full" onClick={() => setMode("tell")}>Answer the question</Press>
    : a.state === "cant" && up ? <><Press variant="secondary" onClick={() => act({ say: "again" }, "Asked again")}>Ask again</Press><Press onClick={() => act({ say: "leave" }, "Left as it is")}>Leave it</Press></>
    : a.state === "done" || a.state === "cant" ? <Press variant="secondary" onClick={() => act({ say: "back" }, "Open again")}>Open it again</Press>
    : <div className="grid w-full grid-cols-3 gap-2"><Press variant="secondary" onClick={() => setMode("cant")}>Can't</Press><Press variant="secondary" disabled={a.state === "on"} onClick={() => act({ say: "on" }, "On it", { say: "back" })}>On it</Press><Press onClick={() => act({ say: "done" }, "Done. We look at the number in " + (a.area === "reviews" ? "three months" : "four weeks"), back)}>Done</Press></div>;
  const box = (say: "ask" | "tell", l: string, done: string) => <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act({ say, note: text.trim() }, done); }}>{say === "tell" ? <p className="text-[16px] leading-relaxed text-foreground">{a.question}</p> : null}<TextArea autoFocus inputClassName="outline-none" label={l} value={text} maxLength={600} minRows={3} onChange={(e) => setText(e.target.value)} /><Press type="submit" disabled={!text.trim()}>Save</Press></form>;
  return <Drawer open onClose={close} title={mode === "cant" ? "Why can't it be done?" : mode === "ask" ? "What do you need to know?" : mode === "tell" ? "Your answer" : a.title} sub={mode ? a.title : nm(a.code) + ", " + NAME[a.area].toLowerCase()} foot={foot}>
    {mode === "cant" ? <div className="flex flex-col gap-2">{REASONS.map((r) => <Pick key={r} run={() => act({ say: "cant", reason: r }, "Noted. It becomes a question, not a strike", back)}>{r}</Pick>)}{other ? <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act({ say: "cant", reason: text.trim() }, "Noted", back); }}><TextArea autoFocus inputClassName="outline-none" aria-label="Why" placeholder="In a few words" value={text} maxLength={300} minRows={2} onChange={(e) => setText(e.target.value)} /><Press type="submit" disabled={!text.trim()}>Save</Press></form> : <Pick run={() => setOther(true)}>Something else</Pick>}</div>
    : mode === "ask" ? box("ask", "Your question", "Saved. It waits for an answer, and nobody chases you") : mode === "tell" ? box("tell", "Answer", "Answered") : <>
      {s ? <div className="flex flex-wrap gap-1.5"><Badge tone={s.tone} size="md">{s.t}</Badge></div> : null}
      {a.state === "cant" && a.reason ? <p className="text-[16px] leading-relaxed text-foreground">{a.reason}</p> : null}{a.question ? <p className="text-[16px] leading-relaxed text-foreground">{a.question}</p> : null}
      {m ? <p className="text-[16px] leading-relaxed text-foreground">{m}</p> : null}
      {a.line ? <p className="text-[16px] leading-relaxed text-foreground">{a.line}.</p> : null}
      <ol className="flex flex-col gap-2.5">{a.how.map((t, i) => <li key={t} className="flex gap-3 text-[15px] leading-snug text-foreground"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 pt-0.5">{t}</span></li>)}</ol>
      {w || a.sure ? <div className="rounded-xl bg-fu-track px-4 py-3"><p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">{w ? <><b className="text-[22px] font-medium tracking-[-0.02em] tabular-nums text-foreground">{w[0]}</b><span className="text-[15px] text-fu-body">{w[1]}</span></> : <span className="text-[15px] text-fu-body">{a.kind === "apps" ? "Free, and five minutes" : "No dollars: nobody has shown what it is worth"}</span>}{a.sure ? <Badge className="ml-auto" size="md">{SURE[a.sure]}</Badge> : null}</p>{a.dollars ? <p className="mt-1 text-[14px] leading-snug text-fu-body">{a.dollars}</p> : null}</div> : null}
      <dl className="flex flex-col gap-3">{a.sure_why ? <Say l="Why we say so">{a.sure_why}</Say> : null}{a.dont ? <Say l="What we don't know">{a.dont}</Say> : null}<Say l="For">{WHO[a.role].replace(/^./, (c) => c.toUpperCase())}, by {md(a.due)}. {a.given ? "Told " + when(a.given) + "." : "Nobody has been told yet, and nothing is sent by itself."}</Say></dl>
      {a.ended ? null : <div className="flex flex-wrap gap-2">{up && a.state === "open" ? <Press variant="secondary" onClick={() => act({ say: "given" }, "Noted. The wait for an answer starts today")}>{a.given ? "I told them again" : "I told them"}</Press> : null}<Press variant="secondary" onClick={() => copy(asText(a, nm(a.code)), () => setCopied(true))}>{copied ? "Copied" : "Copy to send"}</Press>{a.question ? null : <Press variant="ghost" onClick={() => setMode("ask")}>{up ? "Write down a question" : "Ask a question"}</Press>}</div>}
      {a.log && a.log.length > 1 ? <Fold l="What has happened" n={a.log.length}><ul className="flex flex-col gap-2 text-[14px] leading-snug text-fu-body">{[...a.log].reverse().map(([at, by, what, note, via, num], i) => <li key={i}>{what}, {when(at)}{by === "Flattop" ? "" : ", by " + (by === "You" ? "you" : by.toLowerCase()) + (via && via !== "page" ? ", by " + via : "")}{num ? <span className="block text-muted-foreground">{num.replace(/^./, (c) => c.toUpperCase())}</span> : null}{note ? <span className="block text-muted-foreground [overflow-wrap:anywhere]">{note}</span> : null}</li>)}</ul></Fold> : null}</>}
  </Drawer>;
}
/** One thing to do in a list: what, its numbers, its dollars, and where it stands */
export function ActionRow({ a, today, show, store }: { a: Action; today: string; show: (a: Action) => void; store?: boolean }) {
  const w = worth(a), s = stand(a, today);
  return <li data-act={a.kind}><button type="button" onClick={() => show(a)} className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-start gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-accent"><span className="min-w-0 flex-1">{store ? <span className="block truncate text-[13px] text-muted-foreground">{nm(a.code)}</span> : null}<b className="block text-[15px] font-medium leading-snug text-foreground">{a.title}</b>{a.line ? <span className="block text-[14px] leading-snug text-muted-foreground">{a.line}</span> : null}{w || s ? <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">{s ? <Badge tone={s.tone} size="md">{s.t}</Badge> : null}{w ? <span className="text-[14px] tabular-nums text-fu-body"><b className="font-medium text-foreground">{w[0]}</b> {w[1]}</span> : null}</span> : null}</span><Icon name="chevron-right" size={18} className="mt-1 shrink-0 text-fu-faint" /></button></li>;
}
const FIRST = 2;
function AreaPart({ x, today, show }: { x: ReturnType<typeof order>[number]; today: string; show: (a: Action) => void }) {
  const [all, setAll] = React.useState(false), L = all ? [...x.acts, ...x.maybe] : x.acts.slice(0, FIRST), more = x.acts.length + x.maybe.length - Math.min(FIRST, x.acts.length), only = !x.acts.length;
  return <div role="group" data-area={x.k} aria-label={NAME[x.k]} className="border-t border-border py-3.5 first:border-t-0 first:pt-0 last:pb-0">
    <div className="flex items-center gap-2.5"><Icon name={ICON[x.k]} size={18} className="shrink-0 text-muted-foreground" /><h3 className="min-w-0 flex-1 text-[16px] font-medium text-foreground">{NAME[x.k]}</h3><StateBadge s={x.s} /></div>
    <p className="mt-1 text-[15px] leading-snug text-fu-body">{x.say}.</p>
    {L.length ? <ul className="mt-1.5 flex flex-col">{L.map((a) => <ActionRow key={a.id} a={a} today={today} show={show} />)}</ul> : null}
    {more > 0 ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 text-left text-[15px] font-medium text-fu-body underline decoration-fu-line-strong underline-offset-4 hover:text-foreground">{all ? "Show fewer" : only ? more + " worth checking" : more + " more"}</button> : null}</div>;
}
export const usePlan = (code: string) => useAsk<Plan>("dunkin_superstar", { p_store: code });
/** The top of a store's page */
export function StorePlan({ code }: { code: string }) {
  const q = usePlan(code), p = q.d, [id, setId] = React.useState<number | null>(null);
  if (!p) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={420} />;
  if (!p.allowed || p.none || p.why || !p.areas) return null;
  const a = id == null ? null : p.actions.find((x) => x.id === id), over = p.actions.filter((x) => x.ended), today = p.day;
  return <><Card data-plan={code} title={head(p)} about="the plan" tags={<Five n={p.ok} className="order-first" />} sub={p.ok === 5 ? "Four weeks in a row like this makes a superstar store" : "What to fix, worst first. Tap one for the steps"} right={<See onClick={() => go("superstar")} label="Every store's plan">Every store</See>}
    info={[...RULES(p.marks), ["Dollars", "A year, and estimates: what it would be worth, not money made. Add hours is never one of them: it lost money here on average."], ["Who sees it", "Worked out in our own database each morning, last " + mdY(p.day) + ". Nothing is sent to anyone, and nobody is named or scored."]]}>
    <div>{order(p).map((x) => <AreaPart key={x.k} x={x} today={today} show={(y) => setId(y.id)} />)}
      {over.length ? <Fold l="Finished" n={over.length}><ul className="flex flex-col">{over.map((x) => <ActionRow key={x.id} a={x} today={today} show={(y) => setId(y.id)} />)}</ul></Fold> : null}</div>
    <button type="button" onClick={() => go("superstar", code)} className="mt-3 flex min-h-11 w-full items-center justify-between border-t border-border pt-3 text-left text-[15px] font-medium text-fu-body hover:text-foreground">One page to print<Icon name="chevron-right" size={18} className="text-fu-faint" /></button></Card>
    {a ? <ActionPanel key={a.id} a={a} me={p.role} today={today} close={() => setId(null)} /> : null}</>;
}
