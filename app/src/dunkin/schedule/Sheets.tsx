// The sheets that open from the bottom on a phone and from the side on a laptop: one shift (start and end steppers, that person's usual
// shifts, copy to other days, remove), one person's week, and adding people to the week. Every change goes through the week's own Undo.
import * as React from "react";
import { Drawer } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fmtD } from "@/dunkin/core";
import { DAY3, DAYS, blankRow, clock, h1, hoursOf, type Shift } from "@/dunkin/schedule";
import { Switch } from "@/components/ui/switch-clean";
import { Dot, Tag } from "./bits";
import { GiveJob } from "./DraftView";
import { SLOT, isFixed, keepShift } from "./draft";
import { addShift, copyToDays, demandDay, fit, lenWords, long, nameKey, notOnWeek, openHours, pullEnd, pullStart, removeShift, setCell, setOff, setShift, windowWords } from "./model";
import type { Ctx, Sel } from "./ctx";

const Nudge = ({ t, label, on, off }: { t: string; label: string; on: () => void; off?: boolean }) => <button type="button" aria-label={label} disabled={off} onClick={on} className="flex h-11 w-12 shrink-0 items-center justify-center rounded-full border border-input bg-card text-[14px] font-medium tabular-nums text-foreground transition-colors hover:bg-accent active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40">{t}</button>;
function TimeRow({ label, at, sub, step }: { label: string; at: number; sub?: string; step: (by: number) => void }) {
  return <div role="group" aria-label={label}><p className="mb-1.5 text-[14px] text-muted-foreground">{label}</p>
    <div className="flex items-center justify-between gap-1.5"><Nudge t="−1h" label={label + " one hour earlier"} on={() => step(-60)} /><Nudge t="−15m" label={label + " 15 minutes earlier"} on={() => step(-15)} />
      <output aria-live="polite" className="min-w-0 flex-1 text-center leading-tight"><b className="block text-[21px] font-medium tabular-nums tracking-[-0.02em] text-foreground">{clock(at, true)}</b>{sub ? <span className="block text-[13px] text-muted-foreground">{sub}</span> : null}</output>
      <Nudge t="+15m" label={label + " 15 minutes later"} on={() => step(15)} /><Nudge t="+1h" label={label + " one hour later"} on={() => step(60)} /></div></div>;
}
const Head = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 text-[15px] font-medium text-foreground">{children}</h3>;

/** One shift: change it, copy it, remove it. Or a new one for that person and day */
export function ShiftSheet({ c, sel, setSel }: { c: Ctx; sel: Sel | null; setSel: (s: Sel | null) => void }) {
  const open = !!sel && !!c.rows[sel.i], i = sel ? sel.i : 0, d = sel ? sel.d : 0, k = sel ? sel.k : null, q = open ? c.cells[i][d] : null, cur = q && k != null ? q.shifts[k] : undefined, adding = open && k == null;
  const usual = React.useMemo(() => (open ? c.usual(i, d) : []), [open, i, d, c.rows]);
  const first = (): Shift => { const u = usual[0], len = u ? u.e - u.s : 480; if (sel && sel.start != null) return fit({ s: sel.start, e: sel.start + len }); if (u) return { ...u }; const o = openHours(demandDay(c.demand, c.ds[d])); return fit({ s: (o ? o[0] : 6) * 60, e: (o ? o[0] : 6) * 60 + 480 }); };
  const [draft, setDraft] = React.useState<Shift>({ s: 360, e: 840 }), [days, setDays] = React.useState<number[]>([]);
  React.useEffect(() => { if (open) { setDays([]); if (k == null) setDraft(first()); } }, [open, i, d, k == null]);
  // the shift went away under the sheet (an Undo, or another change): close it
  React.useEffect(() => { if (open && k != null && !cur) setSel(null); }, [open, k, cur]);
  if (!open || !q || (k != null && !cur)) return <Drawer open={false} onClose={() => setSel(null)} title="">{null}</Drawer>;
  const x = cur || draft, who = c.name(i), m = c.member(i), key = i + ":" + d + ":" + k, warns = k != null ? c.warns.shift[key] || [] : [], others = q.shifts.map((y, j) => ({ y, j })).filter((o) => o.j !== k);
  const change = (nx: Shift) => { if (nx.s === x.s && nx.e === x.e) return; if (k == null) return setDraft(nx); const r = setShift(c.rows, { i, d, k }, nx); if (r) { c.act(r.rows, who + ", " + DAY3[d] + ": " + long(nx), "edit:" + i + ":" + d); setSel({ i, d, k: r.k }); } };
  const add = (nx: Shift, stay = false) => { const r = addShift(c.rows, i, d, nx); if (r) { c.act(r.rows, "Added " + who + ", " + DAY3[d] + ": " + long(nx)); setSel(stay ? { i, d, k: r.k } : null); } };
  const has = (day: number) => c.cells[i][day].shifts.some((y) => y.s === x.s && y.e === x.e), bad = (day: number) => c.cells[i][day].kind === "bad";
  return <Drawer open onClose={() => setSel(null)} title={who} sub={<>{fmtD(c.ds[d], { weekday: "long", month: "short", day: "numeric" })}{m?.role ? ", " + m.role : ""}{adding ? ". New shift" : ""}</>}
    foot={adding ? <><Button variant="ghost" className="mr-auto px-3" onClick={() => { c.act(setOff(c.rows, i, d), who + ", " + DAY3[d] + ": off"); setSel(null); }}>Mark day off</Button><Button variant="outline" onClick={() => setSel(null)}>Cancel</Button><Button data-add onClick={() => add(draft)}>Add shift</Button></>
      : <><Button variant="outline" className="mr-auto" data-remove onClick={() => { c.act(removeShift(c.rows, { i, d, k: k! }), "Removed " + who + "'s " + DAY3[d] + " shift"); setSel(null); }}><Icon name="trash" />Remove</Button><Button onClick={() => setSel(null)}>Done</Button></>}>
    {usual.length ? <section data-presets><Head>{adding ? "Quick picks" : "Change to"}</Head><div className="flex flex-wrap gap-2">{usual.map((u) => { const on = !adding && u.s === x.s && u.e === x.e; return <button key={u.s + "-" + u.e} type="button" aria-pressed={adding ? undefined : on} aria-label={long(u) + ", " + lenWords(u)} onClick={() => (adding ? add(u) : change(u))} className={cn("flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-medium tabular-nums transition-colors", on ? "border-foreground bg-foreground text-card" : "border-input bg-card text-foreground hover:bg-accent")}>{clock(u.s)}-{clock(u.e)}<span className={cn("font-normal", on ? "opacity-75" : "text-muted-foreground")}>{h1(hoursOf(u))} h</span></button>; })}</div>
      <p className="mt-1.5 text-[14px] text-muted-foreground">{who}'s own shifts first, then the store's most common.</p></section> : null}
    <section className="flex flex-col gap-4 rounded-xl border border-border p-4" data-times>
      <TimeRow label="Starts" at={x.s} step={(by) => change(pullStart(x, by))} />
      <TimeRow label="Ends" at={x.e} sub={x.e > 1440 ? "the next morning" : undefined} step={(by) => change(pullEnd(x, by))} />
      <p className="border-t border-border pt-3 text-center text-[15px] text-fu-body" aria-live="polite"><b className="font-medium tabular-nums text-foreground">{lenWords(x)}</b>, start to end. Breaks are not taken out.</p>
    </section>
    {cur ? <div data-keep className="rounded-xl border border-border px-4 py-3"><Switch placement="end" label="Keep this shift" description="A new draft works around it." checked={isFixed(cur)} onChange={(e) => c.act(keepShift(c.rows, { i, d, k: k! }, e.target.checked), (e.target.checked ? "Keeping " : "Let go of ") + who + "'s " + DAY3[d] + " shift")} /></div> : null}
    {warns.length ? <section data-shift-warns><Head>Worth a look</Head><ul className="flex flex-col gap-1.5 text-[15px] leading-snug text-fu-body">{Array.from(new Set(warns.map((w) => w.text))).map((t) => <li key={t}>{t}</li>)}</ul></section> : null}
    {!adding ? <section data-copy><Head>Copy to other days</Head>
      <div className="grid grid-cols-7 gap-1.5">{DAY3.map((n, day) => { const on = days.includes(day), off = day === d || bad(day) || has(day); return <button key={day} type="button" aria-pressed={on} aria-label={DAYS[day] + (day === d ? ", this day" : bad(day) ? ", not read, fix it in the sheet" : has(day) ? ", already has this shift" : "")} disabled={off} onClick={() => setDays(on ? days.filter((v) => v !== day) : days.concat([day]))} className={cn("flex h-11 flex-col items-center justify-center rounded-md border text-[14px] font-medium leading-none transition-colors", day === d || has(day) ? "border-transparent bg-fu-track text-muted-foreground" : on ? "border-foreground bg-foreground text-card" : "border-input bg-card text-foreground hover:bg-accent", bad(day) && "opacity-40")}>{n}{day === d || has(day) ? <Icon name="check" size={12} className="mt-0.5" /> : null}</button>; })}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" disabled={!days.length} data-copy-go onClick={() => { const r = copyToDays(c.rows, { i, d, k: k! }, days); if (r.went.length) c.act(r.rows, "Copied " + who + "'s " + DAY3[d] + " shift to " + r.went.map((v) => DAY3[v]).join(", ")); setDays([]); }}><Icon name="copy" />{days.length ? "Copy to " + days.length + (days.length === 1 ? " day" : " days") : "Pick days"}</Button>
        <button type="button" className="h-9 px-1 text-[14px] font-medium text-fu-body underline underline-offset-4 hover:text-foreground" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6].filter((v) => v !== d && !bad(v) && !has(v)))}>Every other day</button></div></section> : null}
    {!adding ? <section><Head>{others.length ? "Also on " + DAYS[d] : "Two shifts in one day"}</Head><div className="flex flex-wrap gap-2">{others.map((o) => <button key={o.j} type="button" onClick={() => setSel({ i, d, k: o.j })} className="flex h-10 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-[15px] font-medium tabular-nums text-foreground hover:bg-accent">{clock(o.y.s)}-{clock(o.y.e)}<span className="font-normal text-muted-foreground">{h1(hoursOf(o.y))} h</span></button>)}
      <button type="button" onClick={() => setSel({ i, d, k: null })} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-input px-3.5 text-[15px] font-medium text-fu-body hover:bg-accent hover:text-foreground"><Icon name="plus" size={16} />Add another shift</button></div></section> : null}
  </Drawer>;
}
/** One person's week: rename the line, see each day, take them off the week */
export function PersonSheet({ c, at, close }: { c: Ctx; at: number | null; close: () => void }) {
  const open = at != null && !!c.rows[at], i = at ?? 0;
  if (!open) return <Drawer open={false} onClose={close} title="">{null}</Drawer>;
  const r = c.rows[i], p = c.W.people[i], m = c.member(i), who = c.name(i), notes = Array.from(new Set((c.warns.row[i] || []).concat(...[0, 1, 2, 3, 4, 5, 6].flatMap((d) => c.cells[i][d].shifts.map((_, k) => c.warns.shift[i + ":" + d + ":" + k] || []))).map((w) => w.text)));
  return <Drawer open onClose={close} title={who} sub={<span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="inline-flex items-center gap-1.5"><Dot c={c.color(i)} />{m?.role || (m ? "No role" : SLOT.test(r.n.trim()) ? "A job to hand out" : "Not on your list")}</span><span className="tabular-nums">{h1(p.hours)} hours, {p.days} {p.days === 1 ? "day" : "days"}</span>{m?.minor ? <Tag>Minor</Tag> : null}</span>}
    foot={<><Button variant="outline" className="mr-auto" data-take-off onClick={() => { c.act(c.rows.filter((_, j) => j !== i), "Took " + who + " off this week"); close(); }}><Icon name="trash" />Take off this week</Button><Button onClick={close}>Done</Button></>}>
    {SLOT.test(r.n.trim()) ? <GiveJob c={c} i={i} done={close} /> : null}
    <label className="block"><span className="mb-1.5 block text-[14px] text-muted-foreground">Name on the schedule</span><Input value={r.n} placeholder="Name" autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={79} onChange={(e) => c.act(c.rows.map((y, j) => (j === i ? { ...y, n: e.target.value.replace(/[\r\n]+/g, " ") } : y)), "Renamed a line", "name:" + i, true)} className="h-11 text-[16px] focus-visible:border-foreground focus-visible:shadow-none" /></label>
    <section><Head>This week</Head><ul className="flex flex-col">{[0, 1, 2, 3, 4, 5, 6].map((d) => { const q = c.cells[i][d]; return <li key={d} className="border-b border-border last:border-b-0"><button type="button" onClick={() => { close(); if (q.kind === "bad") c.toSheet(i, d); else c.edit({ i, d, k: q.shifts.length ? 0 : null }); }} className="flex min-h-11 w-full items-center gap-3 rounded-md px-1 py-1.5 text-left text-[15px] hover:bg-accent">
      <span className="w-[92px] shrink-0 text-muted-foreground">{DAY3[d]} {fmtD(c.ds[d], { month: "short", day: "numeric" })}</span>
      <span className="min-w-0 flex-1 tabular-nums text-foreground">{q.kind === "bad" ? <span>Not read: <span className="text-muted-foreground">{q.text}</span></span> : q.shifts.length ? q.shifts.map((x) => long(x)).join(" and ") : <span className="text-muted-foreground">{q.kind === "off" ? "Off" : "No shift"}</span>}</span>
      <span className="shrink-0 tabular-nums text-muted-foreground">{q.shifts.length ? h1(q.shifts.reduce((a, x) => a + hoursOf(x), 0)) + " h" : ""}</span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button></li>; })}</ul></section>
    {notes.length ? <section><Head>Worth a look</Head><ul className="flex flex-col gap-1.5 text-[15px] leading-snug text-fu-body">{notes.map((t) => <li key={t}>{t}</li>)}</ul></section> : null}
    {m ? <section><Head>On your list</Head><p className="text-[15px] leading-snug text-fu-body">{[m.role || "No role", m.max_hours != null ? "up to " + h1(m.max_hours) + " hours a week" : "no maximum hours set", m.minor ? "a minor" : ""].filter(Boolean).join(", ")}.{m.avail.some(Boolean) ? " Usual hours: " + m.avail.map((w, d) => (w ? DAY3[d] + " " + (windowWords(w) === "Off" ? "off" : windowWords(w)) : "")).filter(Boolean).join(", ") + "." : ""}{m.note ? " " + m.note : ""}</p></section> : null}
    <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!p.shifts && !c.cells[i].some((q) => q.kind === "off")} onClick={() => { let out = c.rows; for (let d = 0; d < 7; d++) out = setCell(out, i, d, []) || out; c.act(out, "Cleared " + who + "'s shifts"); }}>Clear their shifts</Button>
      {c.rosterPart === "ok" && !SLOT.test(r.n.trim()) ? <Button variant="outline" size="sm" onClick={() => { close(); c.openRoster(); }}><Icon name="user" />{m ? "Open your people" : "Add to your people"}</Button> : null}</div>
  </Drawer>;
}

/** Add people to the week: type a name, or pick from the roster or from last week */
export function AddPeople({ c, open, close }: { c: Ctx; open: boolean; close: () => void }) {
  const [n, setN] = React.useState(""), box = React.useRef<HTMLInputElement>(null); React.useEffect(() => { if (open) setN(""); }, [open]);
  const on = new Set(c.rows.map((r) => nameKey(r.n))), bench = c.roster ? notOnWeek(c.rows, c.roster.people) : [], benchKeys = new Set(bench.map((p) => nameKey(p.name)));
  const last = Array.from(new Map(c.before.filter((r) => nameKey(r.n) && !on.has(nameKey(r.n)) && !benchKeys.has(nameKey(r.n))).map((r) => [nameKey(r.n), r.n.trim()])).values());
  const put = (names: string[], t: string) => { if (names.length) c.act(c.rows.concat(names.map((x) => ({ ...blankRow(), n: x }))), t); };
  const typed = () => { const t = n.trim().replace(/\s+/g, " "); if (!t) return; put([t], "Added " + t + " to this week"); setN(""); box.current?.focus(); };
  const pick = (name: string, sub?: string) => <li key={name} className="border-b border-border last:border-b-0"><button type="button" onClick={() => put([name], "Added " + name + " to this week")} className="flex min-h-12 w-full items-center gap-3 rounded-md px-1 py-1.5 text-left hover:bg-accent"><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-foreground [overflow-wrap:anywhere]">{name}</span>{sub ? <span className="block text-[14px] text-muted-foreground">{sub}</span> : null}</span><span className="flex h-9 shrink-0 items-center gap-1 rounded-full border border-input px-3 text-[14px] font-medium text-foreground"><Icon name="plus" size={14} />Add</span></button></li>;
  return <Drawer open={open} onClose={close} title="Add people" sub="To this week's schedule" foot={<Button onClick={close}>Done</Button>}>
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); typed(); }}><label className="min-w-0 flex-1"><span className="mb-1.5 block text-[14px] text-muted-foreground">A name</span><Input ref={box} value={n} onChange={(e) => setN(e.target.value)} placeholder="Type a name" autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={79} className="h-11 text-[16px] focus-visible:border-foreground focus-visible:shadow-none" /></label><Button type="submit" disabled={!n.trim()} data-add-name>Add</Button></form>
    {on.has(nameKey(n)) && n.trim() ? <p className="-mt-2 text-[14px] text-muted-foreground">That name is already on this week. Adding it again makes a second line for the same person.</p> : null}
    {bench.length ? <section><div className="mb-1 flex items-center justify-between gap-3"><Head>From the roster</Head>{bench.length > 1 ? <button type="button" className="h-9 text-[14px] font-medium text-fu-body underline underline-offset-4 hover:text-foreground" onClick={() => put(bench.map((p) => p.name), "Added " + bench.length + " people from the roster")}>Add all {bench.length}</button> : null}</div><ul className="flex flex-col">{bench.map((p) => pick(p.name, [p.role, p.max_hours != null ? "up to " + h1(p.max_hours) + " h" : "", p.minor ? "minor" : ""].filter(Boolean).join(", ")))}</ul></section> : null}
    {last.length ? <section><div className="mb-1 flex items-center justify-between gap-3"><Head>On last week's schedule</Head>{last.length > 1 ? <button type="button" className="h-9 text-[14px] font-medium text-fu-body underline underline-offset-4 hover:text-foreground" onClick={() => put(last, "Added " + last.length + " people from last week")}>Add all {last.length}</button> : null}</div><ul className="flex flex-col">{last.map((x) => pick(x))}</ul></section> : null}
    {!bench.length && !last.length ? <p className="text-[15px] leading-snug text-muted-foreground">{c.rosterPart === "ok" ? (c.roster && c.roster.people.length ? "Everybody in the roster is already on this week." : "The roster is empty. People you add here can be put in the roster from its own panel.") : "Type each name and tap Add. They stay on this store's schedule."}</p> : null}
  </Drawer>;
}
