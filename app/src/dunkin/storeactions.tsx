// What we'd do here: the card at the top of a store's page. One read, dunkin_store_read(), worked out at 8:23 each morning by rules in the database: no language model, and nothing leaves. The words are in
// storeread.ts, the page with every store in pages/ByStore.tsx. "Add to the to-do list" saves an ordinary task with dunkin_todo_save(), which only an owner can make.
import * as React from "react";
import { Button } from "@/components/ui/button-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster-clean";
import { Card, Insight, See, Tag, type Why as Info } from "@/components/kit";
import { addD, db, go, md, mdY, reread, useAsk } from "@/dunkin/core";
import { Oops, Wait } from "@/dunkin/parts";
import { ROLE, type Todo } from "@/dunkin/todo";
import { SURE, line, looked, people, task, title, words, worth, type Act, type Ans, type Kind } from "@/dunkin/storeread";

export const ICON: Record<Kind, IconName> = { order: "truck", ask: "chat", trim: "calendar", spread: "clock" };
const FIRST = 3, TALL = (innerWidth < 640 ? { "--h": "44px" } : {}) as React.CSSProperties;
export const ABOUT = (d: Ans): Info[] => ["Plain moves from what Find money, Add-ons and the labor study already found. The most dollars first, by the middle of each range.", ["Dollars", "A year, and estimates: what it would be worth, not money made. They start at the low end."],
  ["How sure", "Measured: what was bought and rung up is on file, over in two stretches. Estimated: a guess is part of it. Worth checking: luck or a missing button could explain it, so check first."],
  ["Days", "Food and drink: " + md(d.food.from) + " to " + mdY(d.food.to) + ". Add-ons: " + md(d.asks.from) + " to " + mdY(d.asks.to) + ". Labor: " + md(d.labor.from) + " to " + mdY(d.labor.to) + "."],
  ["What we never say", "Add hours to grow sales. Stores here did that " + (d.past.hours_added?.n || "many") + " times, and on average it lost money."], ["Who sees it", "Worked out in our own database each morning. Nothing is sent to anyone, and nobody is named."]];

async function save(p: Record<string, unknown>, id: string | null = null): Promise<{ saved?: boolean; why?: string; id?: string } | null> { try { const { data, error } = await db.rpc("dunkin_todo_save", { p, p_id: id }); return error ? null : (data as { saved?: boolean; why?: string; id?: string }); } catch { return null; } }
/** Puts the move on the to-do list, once, with Undo. Drawn only when the move is open, so the list is asked for then */
const AddTask = ({ code, a, d }: { code: string; a: Act; d: Ans }) => <AddTodo code={code} w={task(a, d)} made={d.made_at.slice(0, 10)} />;
/** The button itself, for a page with its own words: the task, and the day it was worked out */
export function AddTodo({ code, w, made, by }: { /** one store or several */ code: string | string[]; w: { title: string; role: "owner" | "manager" | "scheduler"; why: string }; made: string; /** the day it is due; a week from today without one */ by?: string }) {
  const codes = typeof code === "string" ? [code] : code;
  const q = useAsk<Todo>("dunkin_todo", {}), [busy, setBusy] = React.useState(false), on = (q.d?.tasks || []).some((t) => t.title === w.title && t.codes.length === codes.length && codes.every((c) => t.codes.includes(c)) && ["new", "doing", "later"].includes(t.state));
  if (on) return <See onClick={() => go("todo")} label={"Open the to-do list: " + w.title}>On the to-do list</See>;
  if (q.d && !q.d.me?.owner) return null; // only an owner can make a task
  const add = async () => {
    setBusy(true); const now = q.d?.today || made, due = by && by >= now ? by : addD(now, 7), r = await save({ ...w, codes, due }); setBusy(false);
    if (!r?.saved || !r.id) { toast.error(r?.why === "owner" ? "Only an owner can add a task." : "It didn't save. Try again in a minute."); return; }
    reread("dunkin_todo"); const id = r.id; toast.success("On the to-do list", { description: ROLE[w.role] + ", by " + md(due), action: { label: "Undo", onClick: () => { save({ state: "cant", reason: "Added by mistake" }, id).then((u) => { reread("dunkin_todo"); if (u?.saved) toast("Taken off"); else toast.error("It didn't save. Try again in a minute."); }); } } });
  };
  return <Button size="lg" style={TALL} variant="secondary" loading={busy} disabled={busy || !q.d} onClick={add}>Add to the to-do list</Button>;
}
const Say = ({ l, children }: { l: string; children: React.ReactNode }) => <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[132px_minmax(0,1fr)]"><dt className="text-[14px] leading-snug text-muted-foreground sm:pt-px">{l}</dt><dd className="text-[15px] leading-snug text-fu-body">{children}</dd></div>;
/** One move: what to do, its numbers and its dollars. A tap opens the steps, what we can't see from here, and the button */
export function Move({ code, a, d }: { code: string; a: Act; d: Ans }) {
  const w = words(a, d), [v, vs] = worth(a);
  return <div data-move={a.kind} className="border-t border-border first:border-t-0"><Insight icon={ICON[a.kind]} t={title(a)} sub={line(a)} tag={SURE[a.sure]} v={v} vsub={vs}>
    <div className="flex flex-col gap-4 pt-1">
      <ol className="flex flex-col gap-2">{w.steps.map((t, i) => <li key={t} className="flex gap-3 text-[15px] leading-snug text-foreground"><span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-fu-track text-[13px] font-medium tabular-nums text-fu-body">{i + 1}</span><span className="min-w-0 pt-0.5">{t}</span></li>)}</ol>
      <dl className="flex flex-col gap-2.5"><Say l="What we don't know">{w.dont}</Say><Say l="The dollars">{w.dollars}</Say><Say l={SURE[a.sure]}>{w.sure}</Say></dl>
      <div><AddTask code={code} a={a} d={d} /></div></div></Insight></div>;
}
export const Quiet = ({ icon, t, s }: { icon: IconName; t: string; s: string }) => <div className="flex items-start gap-3 border-t border-border py-3 first:border-t-0"><span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name={icon} size={18} /></span><div className="min-w-0"><p className="text-[15px] font-medium leading-snug text-foreground">{t}</p><p className="text-[14px] leading-snug text-muted-foreground">{s}</p></div></div>;
/** The top of a store's page */
export function StoreDo({ code }: { code: string }) {
  const q = useAsk<Ans>("dunkin_store_read", { p_store: code }), d = q.d, s0 = d?.stores?.[code], [all, setAll] = React.useState(false);
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={260} />;
  if (d.none || !d.allowed || !s0) return null;
  // a move worth under $200 a year isn't worth a manager's morning. When that is all a store has, it still shows
  const big = s0.acts.filter((a) => (a.usd_high ?? a.usd) >= 200), s = { ...s0, acts: big.length ? big : s0.acts };
  const p = people(s, d), L = all ? s.acts : s.acts.slice(0, FIRST), more = s.acts.length - FIRST;
  return <Card title="What we'd do here" sub={s.acts.length ? "Most dollars first. Tap one for the steps" : undefined} right={<See onClick={() => go("bystore")} label="What we'd do at every store">Every store</See>} info={ABOUT(d)} data-do={code}><div>
    {s.acts.length ? L.map((a) => <Move key={a.kind + (a.name || "")} code={code} a={a} d={d} />) : <Quiet icon="check" t="Nothing clear to change" s={looked(s)} />}
    {more > 0 ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-11 w-full border-t border-border text-left text-[15px] font-medium text-fu-body hover:text-foreground">{all ? "Show fewer" : "Show " + more + " more"}</button> : null}
    {p ? <Quiet icon={p.wait ? "info" : "user"} t={p.t} s={p.s} /> : null}</div></Card>;
}
