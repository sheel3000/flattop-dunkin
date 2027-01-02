// The pieces of To do that more than one screen uses: a task in a list, the panel it opens, the card on Home, and the save with its Undo.
import * as React from "react";
import { Badge } from "@/components/ui/badge-clean";
import { Button, type ButtonProps } from "@/components/ui/button-clean";
import { Combobox } from "@/components/ui/combobox-clean";
import { DatePicker } from "@/components/ui/date-picker-clean";
import { TextArea } from "@/components/ui/text-area-clean";
import { TextField } from "@/components/ui/text-field-clean";
import { Toaster, toast } from "@/components/ui/toaster-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { Card, Drawer, Fold, See, copy } from "@/components/kit";
import { cn } from "@/lib/utils";
import { H, S, db, go, ids, reread, useAsk, useS } from "@/dunkin/core";
import { city, nm } from "@/dunkin/money/parts";
import { DAY, yesNo, FAIL, FOR, OPEN, REASONS, ROLE, add, asText, back, dow, dueWords, late, laters, listFor, open, overWords, where, worth, type As, type Role, type Task, type Todo } from "@/dunkin/todo";

/** The name somebody typed on Questions or Results, when they did: it goes next to what they change */
const who = () => { try { return (localStorage.getItem("ft-name") || "").trim(); } catch { return ""; } };
/** 44 px to press on a phone, the kit's own size on a laptop */
export const Press = ({ className, ...p }: ButtonProps) => <Button size="lg" className={cn("max-lg:[--h:44px]! max-lg:text-[15px]!", className)} {...p} />;
export const TodoToasts = () => <Toaster id="todo" position="bottom-center" className="max-lg:bottom-[calc(64px+env(safe-area-inset-bottom))]!" />;
const say = (t: string, undo?: () => void) => toast(t, { toaster: "todo", duration: 6000, action: undo ? { label: "Undo", onClick: undo } : undefined });
const sorry = (why?: string) => toast.error((why && FAIL[why]) || "That didn't save. Try again in a minute.", { toaster: "todo" });

// ---- what was just pressed shows at once; the read that follows takes over
let ahead: Record<string, Partial<Task>> = {}; /** the version of each task on screen */ const seen: Record<string, string> = {}; const hear = new Set<() => void>();
const put = (id: string, p: Partial<Task> | null) => { if (p) ahead = { ...ahead, [id]: p }; else { const { [id]: _, ...r } = ahead; ahead = r; } hear.forEach((f) => f()); };
export function useTodo() {
  const q = useAsk<Todo>("dunkin_todo", {}), m = React.useSyncExternalStore((f) => { hear.add(f); return () => { hear.delete(f); }; }, () => ahead);
  const view = S.scope.type === "all" ? "" : ids().join();
  // the stores picked at the top hold here too; what is about the whole group always shows
  const d = React.useMemo(() => { if (!q.d || !q.d.allowed || !Array.isArray(q.d.tasks)) return null; const V = view ? new Set(view.split(",")) : null, inV = (x: { codes: string[] }) => !V || !x.codes.length || x.codes.some((c) => V.has(c)); return { ...q.d, waiting: q.d.waiting.filter(inV), tasks: q.d.tasks.map((t) => ((seen[t.id] = t.updated), m[t.id] && m[t.id].updated === t.updated ? { ...t, ...m[t.id] } : t)).filter(inV) }; }, [q.d, m, view]);
  return { ...q, d };
}
async function send(fn: string, args: Record<string, unknown>): Promise<{ saved?: boolean; why?: string } | null> { try { const n = who(), { data, error } = await db.rpc(fn, n ? { ...args, p: { ...(args.p as object), name: n } } : args); return error ? null : (data as { saved?: boolean; why?: string }); } catch { return null; } }
/** A panel has its own buttons where the line at the bottom sits */
const hush = () => toast.dismiss();
const done = (r: { saved?: boolean; why?: string } | null) => { if (!r || !r.saved) { sorry(r?.why); reread("dunkin_todo"); return false; } reread("dunkin_todo"); return true; };
/** Change a task: the row changes, a line says so with Undo, then it is saved. What it was is put back when that fails */
export async function change(t: Task, p: { state?: Task["state"]; until?: string; reason?: string; role?: Role; due?: string; note?: string; seen_ok?: boolean }, words: string, undoable = true) {
  const { note, seen_ok, ...now } = p; put(t.id, { ...now, ...(seen_ok ? { seen: true } : {}), ...(p.state === "done" || p.state === "cant" ? { ended: new Date().toISOString() } : {}), updated: t.updated });
  const first = send("dunkin_todo_save", { p: { ...p, seen: t.updated }, p_id: t.id });
  // an Undo pressed before the save is back waits for it, so the two can't cross
  const undo = async () => { const u = p.state ? back(t) : p.role ? { role: t.role } : p.due && t.due ? { due: t.due } : { seen_ok: false }; put(t.id, { ...t, updated: seen[t.id] || t.updated }); const ok = await first; if (ok?.saved) done(await send("dunkin_todo_save", { p: u, p_id: t.id })); };
  say(words, undoable ? undo : undefined);
  const r = await first; if (!done(r)) put(t.id, null);
  return !!r?.saved;
}
export async function tick(d: Todo, key: string, code: string, on: boolean, label: string) { const go1 = (o: boolean) => send("dunkin_todo_week_save", { p: { tick: d.today, on: o, code }, p_key: key }); say(on ? label + ": done" : label + ": not done", async () => { done(await go1(!on)); }); done(await go1(on)); }
export async function saveWeek(p: Record<string, unknown>, key: string | null, words: string) { const r = await send("dunkin_todo_week_save", { p, p_key: key }); if (done(r)) { say(words); reread("dunkin_questions"); return true; } return false; }

// ---- a task in a list
export const ICONS: Record<string, IconName> = { clock: "clock", labor: "clock", overtime: "clock", food: "truck", dcp: "invoice", questions: "info", munchkins: "chef-hat", reviews: "star", schedule: "calendar", visits: "user" };
export const placeOf = (t: Pick<Task, "codes">) => where(t.codes, nm);
export function Due({ t, today }: { t: Task; today: string }) { const w = dueWords(t, today); return w ? <Badge tone={late(t, today) ? "danger" : "neutral"} size="md">{w}</Badge> : null; }
/** The round box to the left. Its press area is 44 px */
function Ring({ on, l, run }: { on: boolean; l: string; run: () => void }) { return <button type="button" aria-label={l} aria-pressed={on} onClick={run} className="group -my-1 -ml-2.5 flex size-11 shrink-0 items-center justify-center rounded-full"><span className={cn("flex size-6 items-center justify-center rounded-full border-2 transition-colors", on ? "border-foreground bg-foreground text-background" : "border-fu-line-strong bg-card text-transparent group-hover:border-foreground group-hover:text-foreground")}><Icon name="check" size={14} strokeWidth={2.5} /></span></button>; }
export function TaskRow({ t, today, show, mode = "do" }: { t: Task; today: string; show: (t: Task) => void; mode?: "do" | "see" }) {
  const w = worth(t), over = t.state === "done" || t.state === "closed" || t.state === "cant";
  return <li data-task={t.id} className="flex items-start gap-1 border-t border-border py-2.5 first:border-t-0">
    {mode === "do" && open(t) ? <Ring on={false} l={"Done: " + t.title + ", " + placeOf(t)} run={() => change(t, { state: "done" }, "Done")} /> : null}
    <button type="button" onClick={() => show(t)} className="-mx-1 flex min-h-11 min-w-0 flex-1 items-start gap-3 rounded-md px-1 text-left transition-colors hover:bg-accent">
      <span className="min-w-0 flex-1"><span className="block truncate text-[13px] text-muted-foreground">{placeOf(t)}{t.codes.length === 1 && city(t.codes[0]) ? ", " + city(t.codes[0]) : ""}</span><b className="block text-[15px] font-medium leading-snug text-foreground">{t.title}</b>
        {over ? <span className="block text-[14px] leading-snug text-muted-foreground">{overWords(t)}</span> : t.state === "later" && t.until ? <span className="block text-[14px] text-muted-foreground">Back {dueWords({ ...t, due: t.until, state: "new" }, today).replace(/^T/, "t")}</span> : null}</span>
      <span className="flex shrink-0 flex-col items-end gap-1 pt-0.5">{w ? <span className="text-right text-[15px] font-medium leading-none tabular-nums text-foreground">{w[0]}</span> : null}{over ? null : t.state === "doing" && !late(t, today) ? <Badge tone="info" size="md">On it</Badge> : t.state === "later" ? null : <Due t={t} today={today} />}</span></button></li>;
}

// ---- everything about one task, and everything that can be done with it
type Mode = "" | "cant" | "later" | "hand" | "note" | "ask";
const L2 = ({ children }: { children: React.ReactNode }) => <p className="text-[14px] text-muted-foreground">{children}</p>;
/** One choice in a short list: the whole line is pressed */
export const Pick = ({ children, on, run, sub }: { children: React.ReactNode; on?: boolean; run: () => void; sub?: string }) => <button type="button" aria-pressed={on} onClick={run} className={cn("flex min-h-12 w-full items-center justify-between gap-3 rounded-lg border px-3.5 text-left text-[15px] font-medium text-foreground transition-colors hover:bg-accent", on ? "border-foreground" : "border-border")}><span>{children}</span>{sub ? <span className="text-[14px] font-normal text-muted-foreground">{sub}</span> : on ? <Icon name="check" size={17} /> : null}</button>;
export function TaskPanel({ t, d, start = "", close }: { t: Task; d: Todo; start?: Mode; close: () => void }) {
  const [mode, setMode] = React.useState<Mode>(start), [text, setText] = React.useState(""), [other, setOther] = React.useState(false), [copied, setCopied] = React.useState(false), w = worth(t), act = (p: Parameters<typeof change>[1], words: string) => { close(); void change(t, p, words); }, today = d.today;
  const day = (x: string) => DAY[dow(x) - 1] + ", " + new Date(x + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  if (mode === "ask" && t.asks) return <Answers t={t} close={close} />;
  const foot = mode ? <Press variant="ghost" onClick={() => setMode("")}>Back</Press> : open(t) ? <div className="grid w-full grid-cols-3 gap-2"><Press variant="secondary" onClick={() => setMode("cant")}>Can't</Press><Press variant="secondary" onClick={() => setMode("later")}>Not now</Press><Press onClick={() => act({ state: "done" }, "Done")}>Done</Press></div>
    : t.state === "cant" && !t.seen && d.me.owner ? <><Press variant="secondary" onClick={() => act({ state: "new" }, "Back on the list")}>Ask again</Press><Press onClick={() => act({ seen_ok: true }, "Left as it is")}>Leave it</Press></> : <Press variant="secondary" onClick={() => act({ state: "new" }, "Back on the list")}>Put it back on the list</Press>;
  return <Drawer open onClose={close} title={mode === "cant" ? "Why can't it be done?" : mode === "later" ? "When should it come back?" : mode === "hand" ? "Who should do it?" : t.title} sub={mode ? t.title : placeOf(t)} foot={foot}>
    {mode === "cant" ? <div className="flex flex-col gap-2">{REASONS.map((r) => <Pick key={r} run={() => act({ state: "cant", reason: r }, "Noted: " + r.toLowerCase())}>{r}</Pick>)}{other ? <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act({ state: "cant", reason: text.trim() }, "Noted"); }}><TextArea autoFocus inputClassName="outline-none" aria-label="Why" placeholder="In a few words" value={text} maxLength={300} minRows={2} onChange={(e) => setText(e.target.value)} /><Press type="submit" disabled={!text.trim()}>Save</Press></form> : <Pick run={() => setOther(true)}>Something else</Pick>}</div>
    : mode === "later" ? <div className="flex flex-col gap-2">{laters(today).map((x) => <Pick key={x.l} sub={x.l === "Tomorrow" || x.l === "Monday" ? undefined : day(x.d)} run={() => act({ state: "later", until: x.d }, "Comes back " + day(x.d))}>{x.l}</Pick>)}<DatePicker label="Another day" size="lg" value={null} min={new Date(add(today, 1) + "T12:00:00")} max={new Date(add(today, 180) + "T12:00:00")} today={new Date(today + "T12:00:00")} onChange={(x) => { const s = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); act({ state: "later", until: s }, "Comes back " + day(s)); }} /></div>
    : mode === "hand" ? <div className="flex flex-col gap-2">{(Object.keys(ROLE) as Role[]).map((r) => <Pick key={r} on={t.role === r} sub={t.role === r ? undefined : r !== "owner" && !d.here[r] ? "Not in the app yet" : undefined} run={() => (t.role === r ? setMode("") : act({ role: r }, "Now for " + FOR[r]))}>{ROLE[r]}</Pick>)}<p className="text-[14px] leading-snug text-muted-foreground">Nobody gets a message. Until they're in the app it stays on your list: use Copy to send it yourself.</p></div>
    : mode === "note" ? <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { close(); void change(t, { note: text.trim() }, "Note saved", false); } }}><TextArea autoFocus inputClassName="outline-none" label="Note" value={text} maxLength={400} minRows={3} onChange={(e) => setText(e.target.value)} /><Press type="submit" disabled={!text.trim()}>Save the note</Press></form>
    : <>
      {t.state !== "new" || late(t, today) ? <div className="flex flex-wrap gap-1.5">{t.state === "doing" ? <Badge tone="info" size="md">On it</Badge> : t.state === "new" ? null : <Badge tone={t.state === "cant" ? "warning" : "neutral"} size="md">{t.state === "later" ? "Not now" : overWords(t)}</Badge>}{late(t, today) ? <Due t={t} today={today} /> : null}</div> : null}
      {t.why ? <p className="text-[16px] leading-relaxed text-foreground">{t.why}</p> : null}
      {t.asks?.length ? <ol className="flex flex-col gap-2">{t.asks.map((a, i) => <li key={a.id} className="flex gap-2.5 text-[15px] leading-snug text-foreground"><span className="w-4 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>{a.q}</li>)}</ol> : null}
      {w ? <div className="rounded-xl bg-fu-track px-4 py-3"><p className="flex items-baseline gap-2"><b className="text-[22px] font-medium tracking-[-0.02em] tabular-nums text-foreground">{w[0]}</b><span className="text-[15px] text-fu-body">{w[1]}</span><Badge className="ml-auto" size="md">{(t.sure || "").replace(/^./, (c) => c.toUpperCase())}</Badge></p>{t.sure_why ? <p className="mt-1 text-[14px] leading-snug text-fu-body">{t.sure_why}</p> : null}</div> : null}
      <div className="flex flex-wrap gap-2">{t.link && t.rule ? <Press variant="secondary" onClick={() => { if (t.asks?.length) { setMode("ask"); return; } close(); location.hash = t.link!; }}>{OPEN[t.rule] || "Open it"}</Press> : null}{t.state === "new" ? <Press variant="secondary" onClick={() => act({ state: "doing" }, "You're on it")}>I'm on it</Press> : null}<Press variant="secondary" onClick={() => copy(asText(t, nm), () => setCopied(true))}>{copied ? "Copied" : "Copy"}</Press></div>
      <div className="flex flex-col"><L2>{open(t) && t.due ? "Due " + day(t.due) + ". " : ""}For {t.role === "owner" ? (d.me.owner ? "you" : "the owner") : FOR[t.role]}{t.alone && d.me.owner && open(t) ? ". Nobody with that job is in the app yet, so it comes to you" : ""}.</L2><div className="-ml-2.5 mt-1 flex flex-wrap">{open(t) ? <Press variant="ghost" onClick={() => setMode("hand")}>Hand it on</Press> : null}<Press variant="ghost" onClick={() => setMode("note")}>Add a note</Press>{t.codes.length === 1 ? <Press variant="ghost" onClick={() => { close(); go("store", t.codes[0]); }}>Open the store</Press> : null}</div></div>
      {t.codes.length > 2 ? <Fold l="The stores" n={t.codes.length}><ul className="flex flex-col gap-1 text-[15px] text-fu-body">{t.codes.map((c) => <li key={c}>{nm(c)}<span className="text-muted-foreground">{city(c) ? ", " + city(c) : ""}</span></li>)}</ul></Fold> : null}
      {t.log?.length ? <Fold l="What has happened" n={t.log.length}><ul className="flex flex-col gap-2 text-[14px] leading-snug text-fu-body">{[...t.log].reverse().map(([at, by, what, note], i) => <li key={i}>{what}, {new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" })}, by {by === "You" ? "you" : by}{note ? <span className="block text-muted-foreground [overflow-wrap:anywhere]">{note}</span> : null}</li>)}</ul></Fold> : null}
    </>}
  </Drawer>;
}
/** The three questions, answered where they are asked: a tap where Yes or No does, a few words where it doesn't. Saved like any answer on Questions */
function Answers({ t, close }: { t: Task; close: () => void }) {
  const [v, setV] = React.useState<Record<number, string>>({}), [busy, setBusy] = React.useState(false), asks = t.asks || [], n = asks.filter((a) => (v[a.id] || "").trim()).length;
  const save = async () => { setBusy(true); let ok = 0; for (const a of asks) { const x = (v[a.id] || "").trim(); if (x) { const r = await send("dunkin_question_save", { p: { state: "answered", answer: x }, p_id: a.id }); if (r?.saved) ok++; } } setBusy(false); reread("dunkin_questions"); close(); if (ok < n) sorry(); else if (ok === asks.length) void change(t, { state: "done" }, "Thank you. All answered", false); else { say("Saved. " + (asks.length - ok) + " to go"); reread("dunkin_todo"); } };
  return <Drawer open onClose={close} title={t.title} sub="Skip what you don't know" foot={<Press className="max-sm:w-full" loading={busy} disabled={!n} onClick={save}>{n < 2 ? "Save" : "Save " + n + " answers"}</Press>}>{asks.map((a) => { const x = v[a.id] || "", put1 = (s: string) => setV({ ...v, [a.id]: s }), quick = yesNo(a.q); return <div key={a.id} className="flex flex-col gap-2"><p className="text-[16px] font-medium leading-snug text-foreground">{a.q}</p>{quick ? <div className="grid grid-cols-2 gap-2">{["Yes", "No"].map((o) => <Press key={o} variant={x === o || x.startsWith(o + ".") ? "primary" : "secondary"} aria-pressed={x === o} onClick={() => put1(o)}>{o}</Press>)}</div> : <TextArea aria-label={a.q} inputClassName="outline-none" placeholder="In a few words" minRows={1} maxLength={2000} value={x} onChange={(e) => put1(e.target.value)} />}</div>; })}</Drawer>;
}
/** [open a task, maybe straight at "Can't" or "Not now", and the panel itself] */
export function useTask(d: Todo | null): [(t: Task, m?: Mode) => void, React.ReactNode] {
  const [o, setO] = React.useState<{ id: string; m: Mode; n: number } | null>(null), t = o && d ? d.tasks.find((x) => x.id === o.id) : null;
  return [(x, m = "") => { hush(); setO({ id: x.id, m, n: Date.now() }); }, t && d ? <TaskPanel key={o!.n} t={t} d={d} start={o!.m} close={() => setO(null)} /> : null];
}
/** A task of the owner's own: what, where, who, by when */
export function AddTask({ d, close }: { d: Todo; close: () => void }) {
  const [title, setTitle] = React.useState(""), [codes, setCodes] = React.useState<string[]>([]), [role, setRole] = React.useState<Role>("owner"), days = [{ l: "Today", d: d.today }, { l: "Tomorrow", d: add(d.today, 1) }, { l: "In a week", d: add(d.today, 7) }], [due, setDue] = React.useState(days[2].d), [busy, setBusy] = React.useState(false);
  const save = async () => { setBusy(true); const r = await send("dunkin_todo_save", { p: { title, codes, role, due }, p_id: null }); setBusy(false); if (done(r)) { say("Added"); close(); } };
  return <Drawer open onClose={close} title="Add a to-do" foot={<Press className="max-sm:w-full" loading={busy} disabled={title.trim().length < 3} onClick={save}>Add it</Press>}>
    <TextField autoFocus inputClassName="outline-none" label="What to do" size="lg" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
    <Combobox label="Store" multiple value={codes} onChange={setCodes} placeholder="All stores" options={H.stores.map((s) => ({ value: s.code, label: s.short, hint: s.city || undefined, keywords: s.code + " " + s.no }))} />
    <div className="flex flex-col gap-2"><L2>By</L2><div className="grid grid-cols-3 gap-2">{days.map((x) => <Press key={x.l} variant={due === x.d ? "primary" : "secondary"} aria-pressed={due === x.d} onClick={() => setDue(x.d)}>{x.l}</Press>)}</div></div>
    <div className="flex flex-col gap-2"><L2>For</L2><div className="grid grid-cols-2 gap-2">{(Object.keys(ROLE) as Role[]).map((r) => <Press key={r} variant={role === r ? "primary" : "secondary"} aria-pressed={role === r} onClick={() => setRole(r)}>{r === "owner" ? "Me" : ROLE[r]}</Press>)}</div></div>
  </Drawer>;
}
/** On Home: the first three that need you. Nothing at all until the list has been made once */
export function HomeTodo() {
  useS(); const { d } = useTodo(), [show, panel] = useTask(d); if (!d || !d.run) return null;
  const as: As = { role: d.me.job, store: d.me.stores?.[0] }, L = listFor(d, as).needs; if (!L.length) return <TodoToasts />;
  return <><Card title={L.length === 1 ? "One thing needs you" : L.length + " things need you"} right={<See onClick={() => go("todo")}>My list</See>}><ul className="-my-2">{L.slice(0, 3).map((t) => <TaskRow key={t.id} t={t} today={d.today} show={show} />)}</ul></Card>{panel}<TodoToasts /></>;
}
