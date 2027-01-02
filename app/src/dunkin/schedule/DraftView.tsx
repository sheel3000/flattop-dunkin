// Draft the week: the one button, what the draft did in two or three lines, and the few choices behind it.
// An empty week is one card: the seven days with the people each hour needs, and the button. After it, the same card says how the week stands,
// worked out again on every change, whoever made it. The drafting itself is plain code in draft.ts; nothing here sends anything anywhere.
import * as React from "react";
import { Tips } from "@/components/hover";
import { Card, Drawer, Fold, Info } from "@/components/kit";
import { Button as Plain } from "@/components/ui/button";
import { Button } from "@/components/ui/button-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/number-input-clean";
import { Switch } from "@/components/ui/switch-clean";
import { cn } from "@/lib/utils";
import { hour, md, num } from "@/dunkin/core";
import { Meter } from "@/dunkin/parts";
import { DAY3, DAYS, h1, hw, type Row } from "@/dunkin/schedule";
import { gapWhen, gapWords, whyGap, type Ask, type Cover, type Grid, type Mode, type Rules } from "./draft";
import { dayNeeds, demandDay, nameKey, notOnWeek, onForecast } from "./model";
import type { Ctx } from "./ctx";

const people = (n: number) => n + (n === 1 ? " person" : " people");
/** What last week came to, for the line beside the draft: as scheduled when it is on file, else what was clocked */
export type LastWeek = { hours: number; what: "scheduled" | "clocked"; /** set when it is the last finished week and not the one just before */ week?: string } | null;
/** Everything the draft needs to be asked and said, put together once by the planner */
export type Drafting = { ask: Ask; grid: Grid; cover: Cover; rules: Rules; setRules: (r: Partial<Rules>) => void; rulesNote: string; run: (m: Mode) => void; busy: boolean; last: LastWeek; lastRows: boolean; schoolOut: boolean; setSchoolOut: (v: boolean) => void; /** the week is over: there is nothing left to draft */ over: boolean; /** hours with one person on while the store is open */ solo: number };

/** Why the number of people needed is what it is, said frankly */
export const NEED: [string, string][] = [
  ["People needed", "Each hour's expected visits, divided by how many visits one person handles in an hour, and never under your smallest crew. The number starts where the week comes to the hours this store has worked lately for that many visits. Change it on the Day view."],
  ["What it isn't", "It is not a study of the work. It doesn't know about deliveries, cleaning, baking or training, or who is quick and who is new. If the store has been running thin, the need is thin too. Your word wins."],
];

/** One day's people needed, hour by hour */
function NeedBars({ g, d, top, t }: { g: Grid; d: number; top: number; t: string }) {
  const H = Array.from({ length: 24 }, (_, h) => Math.max(...[0, 1, 2, 3].map((q) => g.need[d * 96 + h * 4 + q])));
  return <Tips as="span" mode="x" className="relative grid h-14 w-full items-end gap-px sm:h-20" style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }} get={(k) => { const h = Number(k); return H[h] ? { t: t + ", " + hour(h) + " to " + hour((h + 1) % 24), rows: [{ k: "People needed", v: String(H[h]), c: "color-mix(in srgb, var(--fu-blue) 55%, var(--card))" }] } : null; }}>{H.map((v, h) => <i key={h} data-i={h} className="min-w-0 rounded-[1.5px]" style={{ height: v ? Math.max(3, Math.round((v / top) * 100)) + "%" : 0, background: "color-mix(in srgb, var(--fu-blue) 55%, var(--card))" }} />)}</Tips>;
}

/** An empty week: what it needs, one button, and the other ways in small under it */
export function Hero({ c, D, options, paste, startUsual }: { c: Ctx; D: Drafting; options: () => void; paste: () => void; startUsual?: () => void }) {
  const g = D.grid, top = Math.max(1, ...g.need), day = (d: number) => { let s = 0; for (let q = d * 96; q < (d + 1) * 96; q++) s += g.need[q]; return s / 4; }, n = c.roster?.people.filter((p) => nameKey(p.name)).length || 0, wait = c.demandPart === "wait" || c.rosterPart === "wait", named = new Set((c.rows.some((r) => nameKey(r.n)) ? c.rows : c.before).map((r) => nameKey(r.n)).filter(Boolean)).size, fc = onForecast(c.demand, c.ds);
  const way = (t: string, on: () => void, key: string) => <button type="button" data-way={key} onClick={on} className="h-11 rounded-full px-3 text-[15px] font-medium text-fu-body hover:bg-accent hover:text-foreground">{t}</button>;
  return <Card data-hero className="overflow-hidden">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-[21px] font-medium leading-tight tracking-[-0.02em] text-foreground">{D.over ? "This week is over" : wait ? "Your week" : g.from === "guess" ? "Your week is empty" : "This week needs about " + num(g.hours) + " hours"}</h2>
      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">{D.over ? "There is nothing left to draft. Pick another week at the top." : wait ? "Loading what it needs" : g.from === "guess" ? "No sales by hour on file for this store yet, so a draft keeps " + people(c.least.on) + " on from 5 AM to 9 PM." : g.from === "hours" ? "Opening hours are on file. Visits per person aren't, so a draft keeps the smallest crew on." : "From " + (fc ? "the visits expected" : "a usual week's visits") + " each hour."}</p></div>
      <Info t="what the week needs" b={NEED} className="-mr-1.5 -mt-1" /></div>
    <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-3">{c.ds.map((ds, d) => <button key={ds} type="button" onClick={() => c.toDay(d)} aria-label={DAYS[d] + ", " + md(ds) + (wait ? "" : ": about " + h1(day(d)) + " hours needed") + ". Open the day"} className="flex min-w-0 flex-col items-center gap-1 rounded-lg pb-1.5 pt-1 text-[14px] leading-tight hover:bg-accent">
      {wait ? <span className="h-14 w-full animate-pulse rounded-md bg-fu-track-soft sm:h-20" /> : <NeedBars g={g} d={d} top={top} t={DAYS[d] + ", " + md(ds)} />}
      <b className={cn("font-medium text-foreground", ds === c.today && "underline decoration-2 underline-offset-4")}>{DAY3[d]}</b><span className="tabular-nums text-muted-foreground">{wait ? "-" : Math.round(day(d)) + " h"}</span>{demandDay(c.demand, ds)?.holiday ? <span className="max-w-full truncate text-[13px] text-fu-body">Holiday</span> : null}</button>)}</div>
    {D.over ? null : <>
      <div className="mt-5 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center"><span className="max-sm:hidden"><Button size="lg" data-draft className="!h-12 !px-7 !text-[16px]" loading={D.busy} disabled={wait} onClick={() => D.run("week")}>Draft the week</Button></span>
        <p className="min-w-0 flex-1 text-[15px] leading-snug text-fu-body">{n ? "For the " + people(n) + " on your list. " : named ? "For the " + people(named) + " on " + (c.rows.some((r) => nameKey(r.n)) ? "this sheet. " : "last week's sheet. ") : "As jobs to hand out, like Opener 1. "}<button type="button" data-open-people onClick={() => c.openRoster()} className="font-medium text-foreground underline underline-offset-4">{n ? "Your people" : "Add your people"}</button></p></div>
      <div className="-mx-3 mt-3 flex flex-wrap items-center border-t border-border px-0 pt-2 sm:mx-0 sm:-mb-2">{D.lastRows ? way("Start from last week", () => D.run("last"), "last") : null}{startUsual ? way("Start from the usual week", startUsual, "usual") : null}{way("Paste a sheet", paste, "paste")}{way("Build it by hand", c.addPeople, "hand")}{way("Draft settings", options, "settings")}</div></>}
  </Card>;
}

/** Stretches worth a look on their own: under the smallest crew, or two hours of somebody missing and up */
const bigOf = (k: Cover) => k.gaps.filter((g) => g.bare || ((g.e - g.s) / 60) * g.by >= 2);
/** One person on while the store is open, and the one tap that asks for two */
const Solo = ({ c, D, className }: { c: Ctx; D: Drafting; className?: string }) => (c.least.on === 1 && D.solo >= 1 && !D.over ? <p data-solo className={cn("flex flex-wrap items-center gap-x-3 rounded-xl bg-fu-track px-4 py-1 text-[15px] leading-snug text-fu-body", className)}><span className="min-w-0 flex-1 basis-[220px] py-1.5">One person is alone for {hw(D.solo)} this week while the store is open.</span><button type="button" data-two onClick={() => c.setLeast("least_on", 2)} className="h-11 shrink-0 font-medium text-foreground underline underline-offset-4">Always want two?</button></p> : null);

/** Is the week covered: one sentence, one bar, and the seven days with the hours that are a person short. Live. Right after a draft the sentence is what the draft did.
 *  The gaps themselves are under the calendar (Gaps), so the shifts are never far down */
export function Stands({ c, D, drafted, options }: { c: Ctx; D: Drafting; /** said once, when the week on screen is the draft as it came out */ drafted: string; options: () => void }) {
  const k = D.cover, L = c.labor, known = D.grid.from === "visits", big1 = bigOf(k), jobs = c.rows.filter((r) => /^(opener|mid|closer|night|open shift) \d+$/i.test(r.n.trim())).length;
  const diff = D.last ? L.hours - D.last.hours : 0, pct = k.pct == null ? null : Math.floor(k.pct);
  // the hours of each day with a whole person too few: the same count as under the calendar
  const thin = React.useMemo(() => c.ds.map((day, d) => dayNeeds(demandDay(c.demand, day), c.W.on[d], c.per, c.least).filter((x) => x.word === "thin").length), [c.demand, c.W, c.per, c.least, c.ds]), most = Math.max(...thin), has = known && c.demandPart === "ok" && !!c.per;
  return <Card data-stands title={drafted || (k.bare ? "Some hours have too few people" : big1.length ? (big1.length === 1 ? "One gap to look at" : big1.length + " gaps to look at") : pct != null && pct >= 95 ? "The week is covered" : "How the week stands")} sub={known && pct != null && pct < 90 && L.hours >= D.grid.hours ? "Enough hours in all, but not at the busy times" : undefined}
    info={[...NEED, ["Covered", "Every quarter hour's people needed, added up, and how much of that has someone on it. Extra people at a quiet time don't make up for a short rush."], ["Last week", "As scheduled when last week was built here, otherwise the hours clocked."], "Breaks are not taken out. Nobody is moved after a draft unless you move them."]}
    right={D.over ? null : <span className="flex items-center gap-1"><Button variant="secondary" size="md" className="!h-11 !px-4 !text-[15px]" data-draft-again loading={D.busy} onClick={() => D.run("week")}>Draft again</Button><button type="button" aria-label="Draft settings" data-draft-settings onClick={options} className="-mr-2 flex size-11 items-center justify-center rounded-full text-fu-body hover:bg-accent hover:text-foreground"><Icon name="sliders" size={18} /></button></span>}>
    <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-2">{known && pct != null ? <Meter l="Hours needed that are covered" t={pct + "%"} v={pct} max={100} /> : null}
        <p data-say="hours" className="text-[15px] leading-snug text-fu-body"><b className="font-medium tabular-nums text-foreground">{hw(L.hours)}</b>{known ? <> for about {num(D.grid.hours)} needed.</> : ", with the smallest crew as the only guide."}{D.last ? " That is " + (Math.abs(diff) >= 1 ? h1(Math.abs(diff)) + (diff > 0 ? " more than " : " fewer than ") : "about the same as ") + (D.last.week ? "the week of " + md(D.last.week) : "last week") + " (" + h1(D.last.hours) + " " + D.last.what + ")." : ""}{k.gaps.length ? "" : " No hour is short."}</p></div>
      {has ? <div data-short-days className="min-w-0"><p className="mb-1.5 text-[14px] leading-snug text-muted-foreground">{most ? "Hours each day that are a person short" : "No day has an hour a whole person short"}</p>
        {most ? <div className="grid grid-cols-7 gap-1">{c.ds.map((day, d) => <button key={day} type="button" onClick={() => c.toDay(d)} aria-label={DAYS[d] + ", " + md(day) + ": " + (thin[d] ? thin[d] + (thin[d] === 1 ? " hour" : " hours") + " a person short" : "covered") + ". Open the day"} className="flex min-h-[52px] min-w-0 flex-col items-center justify-center rounded-[8px] leading-tight transition-shadow hover:shadow-[0_0_0_1px_var(--fu-axis)]" style={{ background: thin[d] ? "color-mix(in srgb, var(--fu-blue) " + Math.round(14 + 40 * (thin[d] / most)) + "%, var(--card))" : "var(--fu-track-soft)" }}>
          <span className="text-[13px] text-fu-body">{DAY3[d]}</span>{thin[d] ? <b className="text-[16px] font-medium tabular-nums text-foreground">{thin[d]}</b> : <Icon name="check" size={16} className="my-0.5 text-muted-foreground" />}</button>)}</div> : null}</div> : null}
    </div>
    {jobs && !c.roster?.people.length ? <p data-jobs className="mt-3 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">These are jobs, not people yet. Tap a job's name to give it to someone. <button type="button" onClick={() => c.openRoster()} className="font-medium text-foreground underline underline-offset-4">Add your people once</button> and the next draft uses them.</p> : null}
    {k.gaps.length ? null : <Solo c={c} D={D} className="mt-3" />}
  </Card>;
}

/** Where the week is short, worst first, and the two ways to fill it. Under the calendar */
export function Gaps({ c, D, drafted }: { c: Ctx; D: Drafting; drafted: string }) {
  // why a stretch is short takes a look at everybody, so only the ones on screen are asked
  const [all, setAll] = React.useState(false), k = D.cover, big1 = bigOf(k), gaps = all ? k.gaps.slice(0, 40) : big1.slice(0, 3), why = React.useMemo(() => gaps.map((g) => whyGap(g, { ...D.ask, rows: c.rows })), [c.rows, D.ask, all]), big = k.gaps.reduce((t, g) => t + ((g.e - g.s) / 60) * g.by, 0);
  if (!k.gaps.length) return null;
  const way = (t: string, on: () => void, key: Record<string, boolean>) => <button type="button" {...key} onClick={on} className="h-11 rounded-full border border-input bg-card px-4 text-[15px] font-medium text-foreground transition-colors hover:bg-accent">{t}</button>;
  return <Card data-gap-card title="Where it is short" say={k.bare ? hw(k.bare) + " with fewer on than your smallest crew" : big1.length ? "Short by " + hw(big) + " in all" : null} sub={k.bare || big1.length ? "Worst first. Tap one to open its day" : "Only short stretches are left, " + hw(big) + " in all. A whole shift there would be too many people"}>
    {gaps.length ? <ul className="-mt-1 flex flex-col" data-gaps>{gaps.map((g, i) => <li key={g.d + ":" + g.s} className="border-t border-border first:border-t-0"><button type="button" onClick={() => c.toDay(g.d)} className="-mx-2 flex min-h-11 w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2.5 text-left text-[15px] leading-snug text-fu-body hover:bg-accent"><span className="min-w-0 flex-1">{(() => { const t = gapWords(g, why[i]), at = gapWhen(g).length, cut = t.indexOf(". ") + 1; return <><span className="block text-foreground"><b className="font-medium">{t.slice(0, at)}</b>{cut ? t.slice(at, cut - 1) : t.slice(at)}</span>{cut ? <span className="block text-[14px] text-muted-foreground">{t.slice(cut + 1)}</span> : null}</>; })()}</span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button></li>)}</ul> : null}
    {k.gaps.length > gaps.length || all ? <button type="button" onClick={() => setAll(!all)} className="h-11 self-start text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : big1.length ? "All " + k.gaps.length + " short stretches" : "See them"}</button> : null}
    <div className="flex flex-wrap items-center gap-2 pt-2 empty:hidden">
      {k.short >= 2 && !D.over && !drafted ? way("Fill only the gaps", () => D.run("gaps"), { "data-fill": true }) : null}
      {big1.length && !D.over && c.rows.some((r) => nameKey(r.n)) ? way("Add open shifts to hand out", () => D.run("open"), { "data-open-shifts": true }) : null}
    </div>
    <Solo c={c} D={D} className="mt-3" />
  </Card>;
}

/** The choices behind the button: three ways to draft, and the store's own rules, which are kept */
export function DraftSheet({ c, D, open, close }: { c: Ctx; D: Drafting; open: boolean; close: () => void }) {
  const go = (m: Mode) => { close(); D.run(m); }, R = D.rules, minors = c.roster?.people.some((p) => p.minor), night = !!c.demand?.days.some((x) => x.open?.all) || D.grid.open[0] === 1 && D.grid.open[95] === 1;
  const way = (icon: IconName, t: string, s: string, m: Mode, off = false) => <button type="button" data-mode={m} disabled={off || D.busy} onClick={() => go(m)} className="flex min-h-[64px] w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left hover:bg-accent disabled:pointer-events-none disabled:opacity-45"><span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-fu-body"><Icon name={icon} size={18} /></span><span className="min-w-0 flex-1"><b className="block text-[16px] font-medium text-foreground">{t}</b><span className="block text-[14px] leading-snug text-muted-foreground">{s}</span></span><Icon name="chevron-right" size={16} className="shrink-0 text-fu-faint" /></button>;
  const set = (l: string, hint: string, v: number, min: number, max: number, step: number, unit: string, on: (n: number) => void, key: string) => <div data-rule={key} className="flex items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0"><span className="min-w-0"><b className="block text-[15px] font-medium text-foreground">{l}</b><span className="block text-[14px] leading-snug text-muted-foreground">{hint}</span></span><NumberInput aria-label={l} size="lg" className="w-[132px] shrink-0" value={v} min={min} max={max} step={step} unit={unit} onValueChange={(n) => { if (n != null) on(n); }} /></div>;
  return <Drawer wide open={open} onClose={close} title="Draft settings" sub={c.store.short} foot={<><span role="status" className="mr-auto self-center text-[14px] text-muted-foreground">{D.rulesNote}</span><Plain onClick={close}>Done</Plain></>}>
    {D.over ? null : <section className="flex flex-col gap-2">{way("sparkle", "Draft the whole week", "Replaces everything except shifts you marked to keep and days marked off.", "week")}{way("calendar", "Start from last week", D.lastRows ? "Last week's shifts where they still fit, then the holes filled." : "Nothing is saved for last week yet.", "last", !D.lastRows)}{way("plus", "Fill only the gaps", c.W.shifts ? "Nothing that is there moves." : "The week is empty, so this is the same as a whole week.", "gaps", !c.W.shifts)}</section>}
    <section><h3 className="mb-1 text-[15px] font-medium text-foreground">This store's rules</h3>
      {set("Fewest people on", "In every hour the store is open", c.least.on, 1, 8, 1, "", (n) => c.setLeast("least_on", n), "least")}
      {night ? set("Fewest overnight", "10 PM to 5 AM", c.least.night, 1, 8, 1, "", (n) => c.setLeast("least_night", n), "night") : null}
      {set("Shortest shift", "Nobody comes in for less", R.short, 2, 10, 0.5, "h", (n) => D.setRules({ short: n, long: Math.max(n, R.long) }), "short")}
      {set("Longest shift", "Start to end", R.long, 3, 12, 0.5, "h", (n) => D.setRules({ long: n, short: Math.min(n, R.short) }), "long")}
      {set("Days a week", "The most for one person", R.days, 1, 6, 1, "", (n) => D.setRules({ days: n }), "days")}
      {set("Rest between days", "From one day's end to the next day's start", R.rest, 8, 14, 0.5, "h", (n) => D.setRules({ rest: n }), "rest")}
      {set("In before opening", "To set up", R.early, 0, 120, 15, "min", (n) => D.setRules({ early: n }), "early")}
      {set("After closing", "To clean up", R.late, 0, 120, 15, "min", (n) => D.setRules({ late: n }), "late")}
      <div className="flex flex-col gap-4 pt-4"><Switch placement="end" label="Over 40 hours is fine" description="For anyone. Or allow it for one person under Your people." checked={R.over40} onChange={(e) => D.setRules({ over40: e.target.checked })} />
        {minors ? <Switch placement="end" label="School is out this week" description="Changes the legal hours for anyone under 18." checked={D.schoolOut} onChange={(e) => D.setSchoolOut(e.target.checked)} /> : null}</div></section>
    <Fold l="How a draft is made"><div className="flex flex-col gap-2 text-[15px] leading-snug text-fu-body"><p>It adds the shift that helps most, over and over, among shifts each person is allowed to work. Then it takes some out and puts them back better, several hundred times. It runs in this browser in about a second. No names leave it.</p><p>It never puts anyone on a day off, outside their hours, twice in a day, past their most hours, or back without rest. It never leaves a minor without an adult. Where that leaves a hole, it says so.</p><p>Start times and shift lengths come from your saved weeks once there are 15 shifts on file.</p></div></Fold>
  </Drawer>;
}

/** A job line with nobody's name on it: tap who gets it */
export function GiveJob({ c, i, done }: { c: Ctx; i: number; done: () => void }) {
  const bench = (c.roster ? notOnWeek(c.rows, c.roster.people) : []).map((p) => p.name.trim()), on = new Set(c.rows.map((r) => nameKey(r.n))), last = c.before.map((r) => r.n.trim()).filter((n) => nameKey(n) && !on.has(nameKey(n)) && !bench.some((b) => nameKey(b) === nameKey(n)) && !/\d$/.test(n)), all = bench.concat(last);
  return <section data-give><h3 className="mb-2 text-[15px] font-medium text-foreground">Give this job to</h3>{all.length ? <div className="flex flex-wrap gap-2">{all.map((n) => <button key={n} type="button" onClick={() => { c.act(c.rows.map((r, j) => (j === i ? { ...r, n } : r)), "Gave " + c.name(i) + " to " + n); done(); }} className="h-11 max-w-full truncate rounded-full border border-input bg-card px-4 text-[15px] font-medium text-foreground hover:bg-accent">{n}</button>)}</div> : <p className="text-[15px] leading-snug text-muted-foreground">{c.roster?.people.length ? "Everybody on your list is already on this week." : "Type a name below, or add your people once and pick from them here."}</p>}</section>;
}
export const draftWords = (r: { added: number; by: string; rows: Row[]; people: number }, m: Mode) => (!r.added ? "Nothing to add" : m === "gaps" ? "Added " + r.added + (r.added === 1 ? " shift" : " shifts") + " in the gaps" : m === "open" ? "Added " + r.added + " open " + (r.added === 1 ? "shift" : "shifts") : (m === "last" ? "Started from last week, " : "Drafted ") + r.added + " shifts for " + (r.by === "jobs" ? r.people + " jobs" : people(r.people)));
