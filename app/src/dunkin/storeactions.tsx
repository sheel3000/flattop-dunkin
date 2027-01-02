// What we'd do at a store: the card at the top of its page, and the same reading wherever a store is listed (pages/ByStore.tsx). One read, dunkin_store_read(), worked out at 8:23 each morning by rules
// in the database: no language model, and nothing leaves. The words are in storeread.ts. "Add to my to-do" saves an ordinary task with dunkin_todo_save(), which only an owner can make.
import * as React from "react";
import { Button } from "@/components/ui/button-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster-clean";
import { Card, Fold, See, Tag, type Why } from "@/components/kit";
import { Against } from "@/components/look";
import { addD, db, go, md, mdY, reread, useAsk } from "@/dunkin/core";
import { nm } from "@/dunkin/money/parts";
import { Oops, Wait } from "@/dunkin/parts";
import { ROLE, type Todo } from "@/dunkin/todo";
import { task, words, type Act, type Ans, type Kind, type SRead } from "@/dunkin/storeread";

export const ICON: Record<Kind, IconName> = { hire: "user", spread: "clock", trim_ot: "clock", trim: "calendar", food: "chef-hat", copy: "star" };
const TALL = (innerWidth < 640 ? { "--h": "44px" } : {}) as React.CSSProperties;
export const ABOUT = (d: Ans): Why[] => ["Rules we wrote down before looking at which stores they pick. They put two or more signals together and rule out the dull reasons. What each move is worth comes from what happened here when stores did it, held against stores like them.", ["Days", "Staffing: the last 12 pay weeks with no holiday, " + md(d.weeks[0]) + " to " + mdY(d.weeks[1]) + ". Food cost: the last two whole quarters."], ["Hours", "Held against stores in the same state group with the same visits and hours open. Labor as a share of sales isn't used: it mostly says how busy a store is."], ["Dollars", "A year, estimates, and the low end first. Adding hours hasn't paid here, so no card says to."], ["Overtime", "Crunchtime sends overtime for Illinois only."], ["Who sees it", "Worked out inside our own database each morning. Nothing is sent to anyone, and nobody is named."]];

async function save(p: Record<string, unknown>, id: string | null = null): Promise<{ saved?: boolean; why?: string; id?: string } | null> { try { const { data, error } = await db.rpc("dunkin_todo_save", { p, p_id: id }); return error ? null : (data as { saved?: boolean; why?: string; id?: string }); } catch { return null; } }
/** Puts the reading on the to-do list, once, with Undo. ok: wait with the read until the page's own numbers are in */
function AddTask({ code, a, s, d, ok }: { code: string; a: Act; s: SRead; d: Ans; ok: boolean }) {
  const q = useAsk<Todo>("dunkin_todo", ok ? {} : null), w = words(a, s, d), [busy, setBusy] = React.useState(false), on = (q.d?.tasks || []).some((t) => t.title === w.title && t.codes.length === 1 && t.codes[0] === code && ["new", "doing", "later"].includes(t.state));
  if (on) return <See onClick={() => go("todo")} label={"Open the to-do list: " + w.title}>On the to-do list</See>;
  if (q.d && !q.d.me?.owner) return null; // only an owner can make a task
  const add = async () => {
    setBusy(true); const today = q.d?.today || d.upto, r = await save({ ...task(w), codes: [code], due: addD(today, w.due) }); setBusy(false);
    if (!r?.saved || !r.id) { toast.error(r?.why === "owner" ? "Only an owner can add a task." : "It didn't save. Try again in a minute."); return; }
    reread("dunkin_todo"); const id = r.id; toast.success("On the to-do list", { description: ROLE[w.role] + ", by " + md(addD(today, w.due)), action: { label: "Undo", onClick: () => { save({ state: "cant", reason: "Added by mistake" }, id).then((u) => { reread("dunkin_todo"); if (u?.saved) toast("Taken off"); else toast.error("It didn't save. Try again in a minute."); }); } } });
  };
  return <Button size="lg" style={TALL} variant="secondary" loading={busy} disabled={busy || !q.d} onClick={add}>Add to the to-do list</Button>;
}
const Line = ({ l, children }: { l: string; children: React.ReactNode }) => <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[104px_minmax(0,1fr)]"><dt className="text-[14px] leading-snug text-muted-foreground sm:pt-px">{l}</dt><dd className="text-[15px] leading-snug text-fu-body">{children}</dd></div>;
const List = ({ t }: { t: string[] }) => <ul className="flex flex-col gap-1.5">{t.map((x) => <li key={x} className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-muted-foreground" /><span>{x}</span></li>)}</ul>;

/** One reading. Standing up: what to do, three numbers, why, and the button. The rest opens */
export function Reading({ code, a, s, d, ok = true }: { code: string; a: Act; s: SRead; d: Ans; ok?: boolean }) {
  const w = words(a, s, d), bars = a.kind !== "food" && a.kind !== "copy" && s.usual ? [{ k: "h", name: "Hours a week", v: s.hours, t: s.hours.toLocaleString("en-US"), was: s.usual, wt: s.usual.toLocaleString("en-US") }] : a.kind === "food" && s.food && s.food_usual ? [{ k: "f", name: "Food cost", v: s.food, t: s.food.toFixed(1) + "%", was: s.food_usual, wt: s.food_usual.toFixed(1) + "%" }] : null;
  return <article data-reading={a.kind} className="border-t border-border pt-4 first:border-t-0 first:pt-0">
    <div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name={ICON[a.kind]} size={18} /></span>
      <div className="min-w-0 flex-1"><h3 className="text-[18px] font-medium leading-snug tracking-[-0.01em] text-foreground">{w.title}</h3><div className="mt-1 flex flex-wrap items-center gap-1.5"><Tag icon={a.sure === "do" ? "check" : "info"}>{w.sure}</Tag>{w.worth ? <span className="text-[15px] text-fu-body"><b className="font-medium tabular-nums text-foreground">{w.worth}</b> a year{a.kind === "food" ? " at stake" : ""}</span> : null}</div></div></div>
    <dl className="mt-4 grid grid-cols-3 gap-3">{w.see.map(([l, v, t]) => <div key={l} className="min-w-0"><dt className="text-[13px] leading-snug text-muted-foreground">{l}</dt><dd className="mt-0.5 text-[18px] font-medium leading-tight tracking-[-0.02em] tabular-nums text-foreground sm:text-[21px]">{v}</dd>{t ? <dd className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{t}</dd> : null}</div>)}</dl>
    <dl className="mt-4 flex flex-col gap-2.5"><Line l="Likely why">{w.why}</Line><Line l="This week"><span className="font-medium text-foreground">{w.act}</span></Line></dl>
    <div className="mt-3 flex flex-wrap items-center gap-2"><AddTask code={code} a={a} s={s} d={d} ok={ok} /><span className="text-[14px] text-muted-foreground">{w.who === "You" ? "Yours" : w.who}, by {md(addD(d.made_at.slice(0, 10), w.due))}</span></div>
    <div className="mt-3"><Fold l="How we know, and what would prove it"><dl className="flex flex-col gap-3.5 pb-1">
      {bars ? <Against un="Stores like it" rows={bars} /> : null}
      <Line l="Ask first">{w.ask}</Line><Line l="Who">{w.who}</Line>{w.worthS ? <Line l="The dollars">{w.worthS}</Line> : null}<Line l="Proof">{w.proof}</Line><Line l="On past weeks">{w.past}</Line><Line l="Ruled out"><List t={w.out} /></Line></dl></Fold></div>
  </article>;
}
/** The top of a store's page. settled: the page's own first numbers are in, so the to-do list can be asked for */
export function StoreDo({ code, settled = true }: { code: string; settled?: boolean }) {
  const q = useAsk<Ans>("dunkin_store_read", { p_store: code }), d = q.d, s = d?.stores?.[code];
  if (!d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={190} />;
  if (d.none || !d.allowed) return null;
  const all = <See onClick={() => go("bystore")} label="What every store needs">Every store</See>;
  if (!s || s.broke) return <Card title="What we'd do here" right={all} sub={s ? "Visits fell by more than a third, so we don't read its staffing. Find out what happened first." : "Too few weeks on file to say"} />;
  if (!s.cards.length) return <Card title="What we'd do here" right={all} info={ABOUT(d)}><div className="flex items-start gap-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name="check" size={18} /></span><div className="min-w-0"><p className="text-[18px] font-medium leading-snug text-foreground">Nothing stands out</p><p className="mt-0.5 text-[15px] leading-snug text-fu-body">{quiet(s)}</p></div></div></Card>;
  return <Card title="What we'd do here" right={all} info={ABOUT(d)} data-do={code}><div className="flex flex-col gap-5">{s.cards.slice(0, 3).map((a) => <Reading key={a.kind} code={code} a={a} s={s} d={d} ok={settled} />)}</div></Card>;
}
/** What was looked at where nothing is off: two numbers, never a grade */
export const quiet = (s: SRead) => (s.usual ? s.hours.toLocaleString("en-US") + " hours a week, where stores like it use " + s.usual.toLocaleString("en-US") + ". " : "Open 24 hours, so its hours aren't held against other stores. ") + (s.g === "IL" ? "Overtime " + Math.round(s.ot) + " hours a week." : "No overtime on file for this state.");
export { nm };
