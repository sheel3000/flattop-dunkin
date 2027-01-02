// One store's week, built: the four views and their switch, labor always in view, what is worth a look, planned next to worked,
// and the drawers for a shift, a person, the roster and a pasted sheet. It schedules nobody and judges nothing: the numbers are the store's own,
// and each estimate says what it is built from. The only thing written is the store's week (and its roster), on Save.
import * as React from "react";
import { Card, Drawer, Info, Seg } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { cents, go, hrs, md, money, num, p1, set, useS, type Store } from "@/dunkin/core";
import { Note } from "@/dunkin/parts";
import { DAY3, DAYS, addDays, addUp, forSave, h1, hw, readCell, readPaste, sundayFor, weekOf, type Row } from "@/dunkin/schedule";
import { NotSetUp, RedoButton, Toast, UndoButton, roleColor } from "./bits";
import { DayView } from "./DayView";
import { demandDay, findPerson, laborOf, leastOf, onForecast, people as peopleOf, plannedWorked, rolesOf, shiftsIn, usualShifts, warnLines, warnings, type Labor } from "./model";
import { RosterDrawer } from "./Roster";
import { AddPeople, PersonSheet, ShiftSheet } from "./Sheets";
import { HOW, PrintOut, PrintView, SheetView } from "./SheetView";
import { actuals, demands, draftSet, have, pullActual, pullDemand, pullRoster, pullWeek, rosters, saveRoster, useWeek, weeks, wk, type Saved } from "./state";
import { WeekView } from "./WeekView";
import type { CellRead, Ctx, Part, Sel } from "./ctx";

const VIEWS = ["Week", "Day", "Sheet", "Print"];
const today = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const span = (w: string) => md(w) + " to " + md(addDays(w, 6));
const stamp = (t: string | null) => { if (!t) return ""; const d = new Date(t); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
const people = (n: number) => n + (n === 1 ? " person" : " people");
const part = (g: unknown): Part => (g == null || g === "wait" ? "wait" : g === "none" ? "none" : g === "no" ? "no" : "ok");
/** What the labor numbers are, wherever a cost or a share is shown */
const CLOCK = "hourly labor, from clock-ins";

// ---- labor, always in view
function LaborBar({ c, L, boxRef }: { c: Ctx; L: Labor; boxRef: React.Ref<HTMLDivElement> }) {
  const U = onForecast(c.demand, c.ds) ? "expected" : "usual";
  const rate = L.rate, shifts = c.W.shifts, on = c.W.people.filter((p) => p.shifts).length, miss = c.demandPart === "none" ? "Not set up yet" : c.demandPart === "wait" ? "Loading" : "Not in yet";
  const about = [
    "Scheduled hours run from the start to the end of every shift on this week. Breaks are not taken out.",
    rate ? "Estimated labor cost is scheduled hours times " + cents(rate.hourly) + ", what an hour of " + CLOCK + " cost at this store from " + md(rate.from) + " to " + md(rate.to) + (rate.days ? " (" + rate.days + " days)" : "") + ". It is an estimate: overtime pay is not added, and whether clock-ins include salaried managers or payroll taxes isn't known, so it reads lower than a P&L would." : "Estimated labor cost needs what an hour of labor costs at this store, from clock-ins. That isn't on file yet.",
    L.share != null ? "Labor as a share of " + U + " sales is that estimate divided by " + money(L.sales) + ", the " + U + " sales of these seven " + (U === "usual" ? "weekdays" : "days") + " at this store. " + (L.usualShare != null && L.usual ? "The store's own usual is " + p1(L.usualShare) + " (" + CLOCK + ", " + md(L.usual.from) + " to " + md(L.usual.to) + ")." : "The store's own usual share isn't on file yet.") + " Shown side by side, not judged: no target is set." : "Labor as a share of usual sales needs the usual sales of all seven weekdays and the store's pay for an hour. One of them isn't on file yet.",
    L.over.length ? "Over 40 hours this week: " + L.over.map((x) => x.name + " " + h1(x.hours) + " (" + h1(x.over) + " over)").join(", ") + "." : "Nobody is scheduled over 40 hours this week.",
    "Over 40 counts this week's schedule only, Sunday to Saturday. Close to 40 starts at 36 hours.",
  ];
  // a number is big; words in its place ("Not in yet") are smaller on a phone so they are never cut off
  const cell = (l: string, ls: string, v: React.ReactNode, sub?: React.ReactNode) => <div className="min-w-0 px-2 max-sm:first:pl-0 max-sm:last:pr-0 sm:px-4"><p className="truncate text-[13px] leading-tight text-muted-foreground sm:text-[14px]"><span className="sm:hidden">{ls}</span><span className="max-sm:hidden">{l}</span></p><p className={cn("font-medium tabular-nums text-foreground sm:truncate sm:text-[21px] sm:leading-tight sm:tracking-[-0.02em]", typeof v === "string" && /^[A-Za-z]/.test(v) ? "text-[14px] leading-[1.15] max-sm:pt-0.5" : "truncate text-[17px] leading-tight tracking-[-0.02em]")}>{v}</p>{sub ? <p className="line-clamp-2 text-[13px] leading-tight text-muted-foreground max-sm:hidden">{sub}</p> : null}</div>;
  return <div ref={boxRef} className="no-print sticky top-0 z-20 -mx-4 bg-background px-4 py-2 sm:-mx-6 sm:px-6 lg:bg-fu-sunken" data-labor>
    <button type="button" aria-label="Labor for this week. Open what each number is built from" onClick={() => set({ info: { t: "Labor as you build", b: about } })} className="grid w-full grid-cols-[1fr_1.15fr_1fr_0.9fr] items-start divide-x divide-border rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-fu-card transition-colors hover:bg-fu-sunken sm:grid-cols-[0.9fr_1.1fr_1.2fr_1fr] sm:px-1 sm:py-3">
      {cell("Scheduled hours", "Hours", h1(L.hours), shifts ? people(on) + ", " + shifts + (shifts === 1 ? " shift" : " shifts") : "No shifts yet")}
      {cell("Hourly labor cost, estimate", "Cost, est.", L.cost != null ? money(L.cost) : miss, rate ? "at " + cents(rate.hourly) + " an hour, from clock-ins" : undefined)}
      {cell("Hourly labor, share of " + U + " sales", "Labor", L.share != null ? p1(L.share) : L.cost != null && c.demandPart === "ok" ? "Not in yet" : miss, L.usualShare != null ? "this store's usual is " + p1(L.usualShare) + ", from clock-ins" : L.share != null ? "from clock-ins" : undefined)}
      {cell("Over 40 hours", "Over 40", L.over.length ? <><span className="sm:hidden">{L.over.length}</span><span className="max-sm:hidden">{people(L.over.length)}</span></> : "None", L.over.length ? hw(L.overHours) + " over" + (L.near ? ", " + L.near + " close to 40" : "") : L.near ? L.near + " close to 40" : "nobody close")}
    </button></div>;
}

// ---- what is worth a second look
function Worth({ c }: { c: Ctx }) {
  const lines = warnLines(c.warns), [all, setAll] = React.useState(false), list = all ? lines : lines.slice(0, 8), unread = c.W.unread;
  if (!c.rows.length) return null;
  return <Card title="Worth a look" data-worth sub={lines.length || unread ? "Said and marked on the shifts. Nothing here stops a save" : undefined} info={["Over 40 hours: a person's scheduled hours this week pass 40. Close to 40 starts at 36.", "Short rest: under 10 hours between the end of one day's last shift and the start of the next day's first.", "Long shift: one shift over 10 hours.", "Outside usual hours: a shift that isn't inside the hours the roster has for that person on that day.", "Over maximum: the week passes the most hours the roster has for that person.", "Twice at once: the same person has two shifts that overlap.", "Lines with the same name count as one person. Hours run from start to end; breaks are not taken out.", "None of these stop a save. They are there so nothing slips by."]}>
    {unread ? <button type="button" onClick={() => c.toSheet()} className="mb-2 flex w-full items-center gap-3 rounded-md px-1 py-2 text-left text-[15px] hover:bg-accent"><span className="min-w-0 flex-1 text-fu-body"><b className="font-medium text-foreground">{unread === 1 ? "1 box wasn't read." : unread + " boxes weren't read."}</b> {unread === 1 ? "It is" : "They are"} kept as typed and left out of the hours. Fix {unread === 1 ? "it" : "them"} in the Sheet view.</span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button> : null}
    {lines.length ? <ul className="flex flex-col">{list.map((x, j) => <li key={j} className="border-b border-border last:border-b-0"><button type="button" onClick={() => (x.d != null && x.k != null ? c.edit({ i: x.i, d: x.d, k: x.k }) : c.person(x.i))} className="flex min-h-11 w-full items-center gap-3 rounded-md px-1 py-2 text-left hover:bg-accent"><span className="w-[118px] shrink-0 text-[14px] font-medium text-foreground max-sm:hidden">{x.tag}</span><span className="min-w-0 flex-1 text-[15px] leading-snug text-fu-body"><b className="font-medium text-foreground sm:hidden">{x.tag}. </b>{x.text}</span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button></li>)}</ul>
      : unread ? null : <p className="py-2 text-[15px] text-muted-foreground">Nothing to flag: nobody over or close to 40 hours, no short rests, no long shifts, nobody on twice at once.</p>}
    {lines.length > 8 ? <button type="button" onClick={() => setAll(!all)} className="mt-1 h-10 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + lines.length}</button> : null}
  </Card>;
}

// ---- planned next to worked, for days that are over
function Planned({ c, got }: { c: Ctx; got: ReturnType<typeof actuals.get> }) {
  const past = c.ds[0] < c.today; if (!past) return null;
  if (!have(got)) return got === "none" ? <Card title="Planned and worked"><NotSetUp what="Hours clocked and sales for days already worked aren't in the database yet." /></Card> : got === "no" ? null : <Card title="Planned and worked"><div role="status" aria-label="Loading" className="h-24 animate-pulse rounded-lg bg-fu-track-soft" /></Card>;
  const rows = plannedWorked(c.W, c.ds, c.demand, got), worked = rows.filter((r) => r.worked); if (!worked.length) return null;
  const anyF = worked.some((r) => r.forecast), sum = (f: (r: (typeof rows)[number]) => number | null) => (worked.every((r) => f(r) != null) ? worked.reduce((a, r) => a + (f(r) as number), 0) : null), anyPlan = c.W.hours > 0;
  const T = { planned: worked.reduce((a, r) => a + r.planned, 0), clocked: sum((r) => r.clocked), ot: sum((r) => r.overtime), cost: sum((r) => r.cost), net: sum((r) => r.net), checks: sum((r) => r.checks), uS: sum((r) => r.usualSales), uC: sum((r) => r.usualChecks) };
  const dash = <span className="text-fu-faint">-</span>, h = (v: number | null) => (v == null ? dash : hrs(v)), two = (a: React.ReactNode, b: React.ReactNode) => <><span className="block font-medium text-foreground">{a}</span><span className="block text-[13px] leading-tight text-muted-foreground">{b}</span></>;
  const th = "px-2 py-2 text-right font-medium", td = "px-2 py-2.5 text-right tabular-nums";
  return <Card title="Planned and worked" data-planned sub={"Days already worked, " + md(worked[0].day) + (worked.length > 1 ? " to " + md(worked[worked.length - 1].day) : "") + ". Store totals"} className="overflow-hidden" body="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5"
    info={["Scheduled is the hours on this week's schedule, by the day a shift starts.", "Clocked and overtime are the store's totals from clock-ins for that day. Hours by person aren't kept, so nothing here says whose they were.", "Transactions and sales are what the store rang up that day. Expected is that morning's forecast. Usual, on days with no forecast, is the average of the same weekdays on file before this week.", "Labor cost is " + CLOCK + ". Whether it includes salaried managers or payroll taxes isn't known.", "A dash means that part isn't on file for the day. Today is never counted: a day shows once it is over.", "Shown side by side, not judged."]}>
    <div className="max-sm:hidden"><table className="w-full text-[15px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-5 pr-2 text-left font-medium">Day</th><th scope="col" className={th}>Scheduled hours</th><th scope="col" className={th}>Clocked hours</th><th scope="col" className={th}>Overtime hours</th><th scope="col" className={th}>Transactions</th><th scope="col" className={cn(th, "pr-5")}>Sales</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.day} className="border-b border-border align-top text-foreground"><td className="py-2.5 pl-5 pr-2"><b className="font-medium">{DAY3[r.d]}</b> <span className="text-muted-foreground">{md(r.day)}</span></td>
        {r.worked ? <><td className={td}>{anyPlan || r.planned ? h1(r.planned) : dash}</td><td className={cn(td, "font-medium")}>{h(r.clocked)}</td><td className={td}>{h(r.overtime)}</td><td className={td}>{two(r.checks != null ? num(r.checks) : dash, r.usualChecks != null ? (r.forecast ? "expected " : "usual ") + num(r.usualChecks) : "usual not in")}</td><td className={cn(td, "pr-5")}>{two(r.net != null ? money(r.net) : dash, r.usualSales != null ? (r.forecast ? "expected " : "usual ") + money(r.usualSales) : "usual not in")}</td></>
          : <><td className={td}>{r.planned ? h1(r.planned) : dash}</td><td colSpan={4} className="px-2 py-2.5 pr-5 text-right text-[14px] text-muted-foreground">{r.day >= c.today ? "Not worked yet" : "Not in yet"}</td></>}</tr>)}</tbody>
      <tfoot><tr className="bg-fu-sunken align-top font-medium text-foreground"><td className="py-2.5 pl-5 pr-2">{worked.length === 7 ? "Week" : worked.length + (worked.length === 1 ? " day worked" : " days worked")}</td><td className={td}>{h1(T.planned)}</td><td className={td}>{h(T.clocked)}</td><td className={td}>{h(T.ot)}</td><td className={td}>{two(T.checks != null ? num(T.checks) : dash, T.uC != null ? (anyF ? "expected " : "usual ") + num(T.uC) : "")}</td><td className={cn(td, "pr-5")}>{two(T.net != null ? money(T.net) : dash, T.uS != null ? (anyF ? "expected " : "usual ") + money(T.uS) : "")}</td></tr></tfoot></table></div>
    <ul className="border-t border-border sm:hidden">{rows.map((r) => <li key={r.day} className="border-b border-border px-4 py-3 last:border-b-0"><p className="flex items-baseline justify-between gap-3 text-[15px]"><span><b className="font-medium text-foreground">{DAY3[r.d]}</b> <span className="text-muted-foreground">{md(r.day)}</span></span>{r.worked ? null : <span className="text-[14px] text-muted-foreground">{r.day >= c.today ? "Not worked yet" : "Not in yet"}</span>}</p>
      {r.worked ? <><div className="mt-1.5 grid grid-cols-3 gap-2 text-[15px] tabular-nums text-foreground">{[["Scheduled", anyPlan || r.planned ? h1(r.planned) : dash], ["Clocked", h(r.clocked)], ["Overtime", h(r.overtime)]].map(([l, v]) => <span key={l as string}><span className="block text-[13px] text-muted-foreground">{l}</span><b className="font-medium">{v}</b></span>)}</div>
        <p className="mt-1.5 text-[14px] leading-snug text-fu-body">{r.checks != null ? num(r.checks) + " transactions" : "Transactions not in"}{r.usualChecks != null ? (r.forecast ? ", expected " : ", usual ") + num(r.usualChecks) : ""}. {r.net != null ? money(r.net) + " in sales" : "Sales not in"}{r.usualSales != null ? (r.forecast ? ", expected " : ", usual ") + money(r.usualSales) : ""}.</p></> : r.planned ? <p className="mt-1 text-[14px] text-fu-body">{h1(r.planned)} hours scheduled.</p> : null}</li>)}
      <li className="bg-fu-sunken px-4 py-3 text-[15px] text-foreground"><b className="font-medium">{worked.length === 7 ? "Week" : worked.length + (worked.length === 1 ? " day worked" : " days worked")}:</b> <span className="tabular-nums">{h1(T.planned)} scheduled, {T.clocked != null ? hrs(T.clocked) : "-"} clocked, {T.ot != null ? hrs(T.ot) : "-"} overtime</span></li></ul>
    <p className="border-t border-border px-4 py-3 text-[14px] leading-snug text-muted-foreground sm:px-5">Overtime is a store total, not by person.{T.cost != null ? " These days cost " + money(T.cost) + " in " + CLOCK + "." : ""}</p>
  </Card>;
}

// ---- a sheet pasted from a spreadsheet
const who = (r: Row, i: number) => r.n.trim() || "Line " + (i + 1) + ", no name";
function PasteIn({ text, close, week, has, use }: { text: string | null; close: () => void; week: string; has: boolean; use: (rows: Row[], mode: "replace" | "add", to: string | null) => void }) {
  const [t, setT] = React.useState(""), [mode, setMode] = React.useState("Replace this week"), [here, setHere] = React.useState(false);
  React.useEffect(() => { if (text != null) { setT(text); setMode("Replace this week"); setHere(false); } }, [text]);
  const p = React.useMemo(() => readPaste(t), [t]), W = React.useMemo(() => addUp(p.rows), [p]), to = p.sunday ? sundayFor(p.sunday, week) : null, other = to && to !== week ? to : null;
  const unread: string[] = []; p.rows.forEach((r, i) => W.cells[i].forEach((c, j) => { if (c.kind === "bad") unread.push(who(r, i) + ", " + DAY3[j] + ": " + r.c[j]); }));
  const go2 = other && !here ? other : null;
  return <Drawer wide open={text != null} onClose={close} title="Paste a sheet" sub="From Excel or Google Sheets" foot={<><Button variant="outline" onClick={close}>Cancel</Button><Button disabled={!p.rows.length} data-use-paste onClick={() => use(p.rows, !go2 && has && mode !== "Replace this week" ? "add" : "replace", go2)}>{go2 ? "Put it in the week of " + md(go2) : "Use this"}</Button></>}>
    <p className="text-[15px] leading-snug">In your spreadsheet, select the rows with the names and the seven days, copy, then paste here. The row with the days on top can come along or not. Sunday is the first day.</p>
    <textarea aria-label="The copied rows" value={t} onChange={(e) => setT(e.target.value)} wrap="off" spellCheck={false} autoFocus placeholder="Paste here" className="h-44 w-full shrink-0 resize-none rounded-md border border-input bg-card p-3 text-[16px] leading-relaxed sm:text-[14px] text-foreground outline-none placeholder:text-fu-faint focus-visible:border-foreground" />
    {t.trim() ? p.rows.length ? <>
      <div className="rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body"><p className="font-medium text-foreground">{people(p.rows.length)}, {W.shifts} {W.shifts === 1 ? "shift" : "shifts"} read, {hw(W.hours)}</p><p>{p.header ? "The row of days was found and used to place the columns." : "No row of days was found, so the first column is read as the name and the next seven as Sunday to Saturday."}</p></div>
      {unread.length ? <div className="text-[15px] leading-snug"><p className="font-medium text-foreground">{unread.length === 1 ? "1 box wasn't read" : unread.length + " boxes weren't read"}</p><p className="text-muted-foreground">They come in as typed and are marked, so you can fix them on the sheet.</p><ul className="mt-1.5 flex flex-col gap-1">{unread.slice(0, 8).map((x, i) => <li key={i} className="[overflow-wrap:anywhere]">{x}</li>)}{unread.length > 8 ? <li className="text-muted-foreground">and {unread.length - 8} more</li> : null}</ul></div> : null}
      {other ? <div className="flex flex-col gap-2 text-[15px] leading-snug"><p>The dates on this sheet start Sunday, {md(other)}. You are on the week of {md(week)}.</p><Seg o={["Week of " + md(other), "Week of " + md(week)]} v={here ? "Week of " + md(week) : "Week of " + md(other)} on={(v) => setHere(v === "Week of " + md(week))} /></div> : null}
      {has && !go2 ? <Seg o={["Replace this week", "Add to the bottom"]} v={mode} on={setMode} /> : null}
      <table className="w-full text-[14px]"><thead className="text-left text-muted-foreground"><tr><th className="py-1 font-medium">Name</th><th className="py-1 text-right font-medium">Days</th><th className="py-1 text-right font-medium">Hours</th></tr></thead><tbody>{p.rows.map((r, i) => <tr key={i} className="border-t border-border text-foreground"><td className="py-1.5 pr-2 [overflow-wrap:anywhere]">{who(r, i)}</td><td className="py-1.5 text-right tabular-nums">{W.people[i].days}</td><td className="py-1.5 text-right tabular-nums">{h1(W.people[i].hours)}</td></tr>)}</tbody></table>
    </> : <p className="text-[15px] font-medium text-foreground">No rows could be read from that. Copy the rows straight from the spreadsheet, names included.</p> : null}
  </Drawer>;
}

// ---- nobody on the week yet: the three ways in
function Start({ c, last, usual, paste, copyLast, startUsual }: { c: Ctx; last: Row[] | null; usual: Row[]; paste: () => void; copyLast: () => void; startUsual: () => void }) {
  const way = (icon: "copy" | "calendar" | "user", t: string, s: string, b: React.ReactNode) => <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-border p-4"><span className="flex size-10 items-center justify-center rounded-md bg-secondary text-fu-body"><Icon name={icon} size={20} /></span><div className="flex-1"><h3 className="text-[15px] font-medium text-foreground">{t}</h3><p className="mt-0.5 text-[14px] leading-snug text-muted-foreground">{s}</p></div><div className="flex flex-wrap gap-2">{b}</div></div>;
  return <Card data-start title={"Start the week of " + md(c.week)} sub="Nobody is on this week yet. Three ways to begin">
    <div className="grid gap-3 lg:grid-cols-3">
      {way("copy", "Paste your sheet", "Copy the rows from Excel or Google Sheets.", <Button size="sm" variant="outline" onClick={paste}>Paste a sheet</Button>)}
      {way("calendar", "Start from last week", last ? "Last week (" + span(addDays(c.week, -7)) + ") has " + people(last.length) + ". Copy it, then change it." : "Nothing is saved for last week yet." + (usual.length ? " Your usual week is." : ""), <><Button size="sm" variant="outline" disabled={!last} onClick={copyLast}>Copy last week</Button>{usual.length ? <Button size="sm" variant="outline" onClick={startUsual}>Start from the usual week</Button> : null}</>)}
      {way("user", "Add people", c.roster && c.roster.people.length ? "Pick from the " + people(c.roster.people.length) + " in the roster, or type a name." : "Type each name, then tap a day.", <Button size="sm" variant="outline" onClick={c.addPeople}>Add people</Button>)}
    </div>
    <p className="pt-4 text-[14px] leading-snug text-muted-foreground">Nothing is saved until you tap Save.</p>
  </Card>;
}

export function Planner({ store, week, got, before: before0 }: { store: Store; week: string; got: Saved | null; before: Row[] | null }) {
  useS(); const code = store.code, ds = React.useMemo(() => weekOf(week), [week]), now = today(), before = before0 || [], w = useWeek(code, week, got);
  const [view, setView0] = React.useState(() => { try { const v = localStorage.getItem("ft-sched-view") || ""; return VIEWS.includes(v) && v !== "Print" ? v : "Week"; } catch { return "Week"; } }), setView = (v: string) => { setView0(v); try { localStorage.setItem("ft-sched-view", v); } catch { /* only this visit */ } };
  const [day, setDay] = React.useState(() => Math.max(0, ds.indexOf(now))), [sel, setSel] = React.useState<Sel | null>(null), [personAt, setPersonAt] = React.useState<number | null>(null), [adding, setAdding] = React.useState(false), [rosterOpen, setRosterOpen] = React.useState(false);
  const [paste, setPaste] = React.useState<string | null>(null), [ask, setAsk] = React.useState<"" | "clear" | "copy" | "usual">(""), [sheetAt, setSheetAt] = React.useState<[number, number] | null>(null), [preview, setPreview] = React.useState<Row[] | null>(null);
  React.useEffect(() => { pullDemand(code, week); pullActual(code, week); pullRoster(code); });
  const dG = demands.get(wk(code, week)), aG = actuals.get(wk(code, week)), rG = rosters.get(code), demand = have(dG) ? dG : null, roster = have(rG) ? rG : null;

  // the manager's own number: the roster's, or the one just typed, or the store's usual until he sets one
  const [perLocal, setPerLocal] = React.useState<number | null>(null), [perNote, setPerNote] = React.useState(""), perTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const usualPer = demand && demand.usual && demand.usual.checks_per_labor_hour > 0 ? Math.round(demand.usual.checks_per_labor_hour * 10) / 10 : null, own = perLocal ?? (roster ? roster.settings.checks_per_person_hour : null), per = own ?? usualPer;
  const setPer = (v: number) => { setPerLocal(v); if (perTimer.current) clearTimeout(perTimer.current); if (!roster) { setPerNote(part(rG) === "wait" ? "" : "Kept for this visit only: the roster isn't set up, so it can't be saved yet."); return; } setPerNote("Saving"); perTimer.current = setTimeout(async () => { const r = rosters.get(code); if (!have(r)) return; const why = await saveRoster(code, r.people, { ...r.settings, checks_per_person_hour: v }); setPerNote(why ? "Not saved: " + why : "Saved for this store."); }, 700); };
  // the fewest people he wants on, kept with the roster the same way
  const [leastLocal, setLeastLocal] = React.useState<{ least_on?: number; least_night?: number }>({}), leastTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null), least = React.useMemo(() => leastOf({ checks_per_person_hour: null, ...(roster?.settings || {}), ...leastLocal }), [roster, leastLocal]);
  const setLeast = (k: "least_on" | "least_night", v: number) => { const next = { ...leastLocal, [k]: v }; setLeastLocal(next); if (leastTimer.current) clearTimeout(leastTimer.current); if (!roster) { setPerNote("Kept for this visit only: the roster isn't set up, so it can't be saved yet."); return; } setPerNote("Saving"); leastTimer.current = setTimeout(async () => { const r = rosters.get(code); if (!have(r)) return; const why = await saveRoster(code, r.people, { ...r.settings, ...next }); setPerNote(why ? "Not saved: " + why : "Saved for this store."); }, 700); };
  React.useEffect(() => () => { if (perTimer.current) clearTimeout(perTimer.current); if (leastTimer.current) clearTimeout(leastTimer.current); }, []);

  const rows = w.rows, live = preview || rows, W = React.useMemo(() => addUp(live, before), [live, before]), ppl = roster ? roster.people : [], roles = React.useMemo(() => rolesOf(roster), [roster]);
  const cells = React.useMemo<CellRead[][]>(() => rows.map((r) => r.c.map((t) => { const k = readCell(t).kind; return { kind: k, shifts: k === "work" ? shiftsIn(t) : [], text: t }; })), [rows]);
  const warns = React.useMemo(() => warnings(live, W, ppl, before), [live, W, ppl, before]), whoAll = React.useMemo(() => peopleOf(live, W), [live, W]), L = React.useMemo(() => laborOf(W, warns, demand, ds), [W, warns, demand, ds]);
  const usualWeek = roster?.settings.usual_week || [], last = before.length ? before : null;
  const c: Ctx = {
    store, code, week, ds, today: now, rows, cells, W, warns, who: whoAll, labor: L, before, roster, rosterPart: part(rG), roles, demand, demandPart: part(dG), per, perOwn: own != null, setPer, perNote, least, setLeast,
    act: w.act, preview: setPreview, edit: (s) => { setPersonAt(null); setSel(s); }, person: setPersonAt, toDay: (d) => { setDay(d); setView("Day"); document.getElementById("main")?.scrollTo({ top: 0 }); }, toSheet: (i, d) => { setSel(null); setSheetAt(i != null ? [i, d ?? -1] : null); setView("Sheet"); }, addPeople: () => setAdding(true), openRoster: () => setRosterOpen(true),
    name: (i) => (rows[i] && rows[i].n.trim()) || "Line " + (i + 1), member: (i) => (rows[i] ? findPerson(ppl, rows[i].n) : null), color: (i) => roleColor(rows[i] ? findPerson(ppl, rows[i].n)?.role : "", roles),
    usual: (i, d) => (rows[i] ? usualShifts(rows[i].n, d, [rows, before, usualWeek]) : []),
  };

  // Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y) anywhere on the page, except inside a box being typed in, which has its own
  React.useEffect(() => { const f = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase(), el = e.target as HTMLElement | null; if (k !== "z" && k !== "y") return; if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return; e.preventDefault(); if (k === "y" || e.shiftKey) w.redo(); else w.undo(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [w.undo, w.redo]);
  // focus rings on this page are the app's blue, in the drawers too: the brand orange reads as a warning here, and nothing on this page is one
  React.useEffect(() => { const el = document.documentElement, was = el.style.getPropertyValue("--ring"); el.style.setProperty("--ring", "var(--fu-blue)"); return () => { if (was) el.style.setProperty("--ring", was); else el.style.removeProperty("--ring"); }; }, []);
  // the height of the labor bar, so the row of days can stay in view right under it
  const root = React.useRef<HTMLDivElement>(null), bar = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => { const el = bar.current, f = () => { if (el && root.current) root.current.style.setProperty("--lab", el.offsetHeight + "px"); }; f(); if (!el) return; const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []);

  const any = rows.length > 0, copyLast = () => { if (!last) return; if (rows.some((r) => r.n.trim() || r.c.some((x) => x.trim()))) setAsk("copy"); else w.act(last.map((r) => ({ n: r.n, c: r.c.slice() })), "Copied last week"); };
  const startUsual = () => { if (!usualWeek.length) return; if (rows.some((r) => r.n.trim() || r.c.some((x) => x.trim()))) setAsk("usual"); else w.act(usualWeek.map((r) => ({ n: r.n, c: r.c.slice() })), "Started from the usual week"); };
  const [usualSaid, setUsualSaid] = React.useState(""), saveUsual = async () => { if (!roster) return; setUsualSaid("Saving the usual week"); const why = await saveRoster(code, roster.people, { ...roster.settings, usual_week: forSave(rows) }); setUsualSaid(why || "Saved this week as the usual week."); setTimeout(() => setUsualSaid(""), 6000); };
  const status = !w.canSave ? "" : w.busy ? "Saving" : w.dirty ? "Changes not saved" : w.isSaved ? "Saved" + (stamp(w.at) ? " " + stamp(w.at) : "") : "Nothing saved for this week yet";
  const hols = ds.map((d, j) => { const x = demandDay(demand, d); return x && x.holiday ? DAYS[j] + " " + md(d) + " is " + x.holiday : ""; }).filter(Boolean);

  return <div ref={root} className="flex flex-col gap-4" data-planner>
    <div className="no-print flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex items-center gap-1"><Seg o={VIEWS} v={view} on={setView} /><Info t="How the schedule works" b={["Week shows everybody across the seven days. Day shows one day hour by hour, with the store's expected transactions under it. Sheet is the same week as text, the way you type it. Print is one landscape page.", "All four are the same week. A change in one shows in the others.", ...HOW.slice(0, 5), "Every change can be undone, one step at a time, until you leave the page. Nothing is saved until you tap Save.", "This page doesn't schedule anybody and nothing on it is judged: there are no targets."]} /></div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span role="status" className="text-[14px] text-muted-foreground max-sm:order-last max-sm:w-full">{usualSaid || status}</span>
        <UndoButton on={w.undo} off={!w.canUndo} /><RedoButton on={w.redo} off={!w.canRedo} />
        <Button variant="outline" size="sm" className="h-10" onClick={() => setRosterOpen(true)} data-roster><Icon name="user" className="max-sm:hidden" />Roster</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="h-10" data-more>More<Icon name="chevron-down" /></Button></DropdownMenuTrigger><DropdownMenuContent className="min-w-[240px]">
          <DropdownMenuItem disabled={!last} onSelect={copyLast}><Icon name="calendar" />Copy last week</DropdownMenuItem>
          <DropdownMenuItem disabled={!usualWeek.length} onSelect={startUsual}><Icon name="calendar-check" />Start from the usual week</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTimeout(() => setPaste(""), 0)}><Icon name="copy" />Paste a sheet</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setAdding(true)}><Icon name="plus" />Add people</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!roster || !forSave(rows).length} onSelect={saveUsual}><Icon name="star" />Save as the usual week</DropdownMenuItem>
          <DropdownMenuItem disabled={!any} onSelect={() => setTimeout(() => setAsk("clear"), 0)}><Icon name="trash" />Clear the week</DropdownMenuItem>
          {w.dirty && w.canSave ? <DropdownMenuItem onSelect={() => w.act(w.base, "Went back to the saved week")}><Icon name="arrow-left" />Discard changes</DropdownMenuItem> : null}
        </DropdownMenuContent></DropdownMenu>
        <Button size="sm" className="h-10 px-5" disabled={!w.canSave || w.busy || !w.dirty} onClick={() => w.save()} data-save>Save</Button>
      </div>
    </div>
    <p data-who-saves className="no-print -mt-2 text-[13px] leading-snug text-muted-foreground sm:text-right">Anyone with access can save a store's week.</p>
    <LaborBar c={c} L={L} boxRef={bar} />
    {!w.canSave ? <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 text-[15px] text-fu-body">The saved week couldn't be loaded, so saving is off for now. What you build is kept on this device.<Button variant="outline" size="sm" onClick={() => { weeks.drop(wk(code, week)); pullWeek(code, week); }}>Try again</Button></p> : null}
    {w.err ? <p role="alert" className="rounded-xl border border-border bg-card px-4 py-3 text-[15px] font-medium text-foreground">{w.err}</p> : null}
    {w.clash ? <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 text-[15px] text-fu-body"><span className="font-medium text-foreground">This week was saved from somewhere else{stamp(w.clash.at) ? ", " + stamp(w.clash.at) : ""}. Yours isn't saved yet.</span><Button variant="outline" size="sm" onClick={w.loadClash}>Load that one</Button><Button variant="outline" size="sm" onClick={() => w.save(true)}>Save mine over it</Button></div> : null}
    {hols.length && view !== "Print" ? <Note>{hols.join(", ")}. {demand && ds.some((d) => { const x = demandDay(demand, d); return x && x.holiday && x.basis === "forecast"; }) ? "The forecast counts it, from what it did last year." : demand && ds.some((d) => { const x = demandDay(demand, d); return x && x.holiday && x.basis !== "same_holiday" && x.n_days > 0; }) ? "Its usual is built from ordinary weekdays. Holidays usually run differently." : "A usual weekday may not fit."}</Note> : null}
    {view === "Print" ? <PrintView c={c} /> : view === "Sheet" ? <SheetView c={c} at={sheetAt} paste={(t) => setPaste(t)} /> : !any ? <Start c={c} last={last} usual={usualWeek} paste={() => setPaste("")} copyLast={copyLast} startUsual={startUsual} /> : view === "Day" ? <DayView c={c} d={day} setD={setDay} /> : <WeekView c={c} />}
    {view !== "Print" ? <><Worth c={c} /><Planned c={c} got={aG} />
      <Note about="names and targets" more={["Names stay in your own database and in this browser. They are never sent anywhere else.", "This page doesn't schedule anybody and nothing on it is judged: there are no targets."]}>Names stay in your own database</Note></> : null}
    <ShiftSheet c={c} sel={sel} setSel={setSel} /><PersonSheet c={c} at={personAt} close={() => setPersonAt(null)} /><AddPeople c={c} open={adding} close={() => setAdding(false)} /><RosterDrawer c={c} open={rosterOpen} close={() => setRosterOpen(false)} />
    <PasteIn text={paste} close={() => setPaste(null)} week={week} has={any} use={(r, mode, to) => { setPaste(null); if (to && to !== week) { draftSet(code, to, r); go("schedule", code + "_" + to); } else w.act(mode === "add" ? rows.concat(r) : r, mode === "add" ? "Added " + people(r.length) + " from the pasted sheet" : "Pasted " + people(r.length)); }} />
    <Dialog open={!!ask} onOpenChange={(o) => { if (!o) setAsk(""); }}><DialogContent>{ask === "copy" || ask === "usual" ? <><DialogHeader><DialogTitle>{ask === "copy" ? "Replace this week with last week's?" : "Replace this week with the usual week?"}</DialogTitle><DialogDescription>{ask === "copy" ? "Last week's schedule (" + span(addDays(week, -7)) + ", " + people(last ? last.length : 0) + ")" : "The usual week (" + people(usualWeek.length) + ")"} takes the place of what is here. You can undo it, and nothing is saved until you tap Save.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setAsk("")}>Cancel</Button><Button onClick={() => { const src = ask === "copy" ? last : usualWeek, t = ask === "copy" ? "Copied last week" : "Started from the usual week"; setAsk(""); if (src && src.length) w.act(src.map((r) => ({ n: r.n, c: r.c.slice() })), t); }}>Replace</Button></DialogFooter></>
      : <><DialogHeader><DialogTitle>Clear this week?</DialogTitle><DialogDescription>You can undo it. Nothing is saved until you tap Save, and other weeks are never touched.</DialogDescription></DialogHeader><DialogFooter className="flex-col sm:flex-col sm:items-stretch"><Button onClick={() => { setAsk(""); w.act(rows.map((r) => ({ n: r.n, c: r.c.map(() => "") })), "Cleared the shifts"); }}>Clear the shifts, keep the names</Button><Button variant="outline" onClick={() => { setAsk(""); w.act([], "Cleared the week"); }}>Clear everything</Button><Button variant="ghost" onClick={() => setAsk("")}>Cancel</Button></DialogFooter></>}</DialogContent></Dialog>
    <PrintOut c={c} /><Toast said={w.said} undo={w.undo} redo={w.redo} hush={w.hush} />
  </div>;
}
