// The week as a calendar: people down, days across, each shift a card with its times and hours. Tap a box to add, tap a shift to change it,
// drag a shift to another day or person (hold Alt to copy). Arrow keys move around, Enter opens, Delete clears, Ctrl+C and Ctrl+V copy a day.
// The row of days stays in view while the page scrolls, and the names stay in view while the days scroll sideways on a phone.
import * as React from "react";
import { Tips } from "@/components/hover";
import { Card, Info } from "@/components/kit";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { hour, md, num } from "@/dunkin/core";
import { DAY3, DAYS, clock, h1, hoursOf, type Shift } from "@/dunkin/schedule";
import { Dot, HowGood, Mark, coarse, shiftLook, useSync } from "./bits";
import { isFixed, plainNote } from "./draft";
import { BEFORE_UNTIL, builtShort, dayNeeds, demandDay, onForecast, showBefore, lenWords, long, moveShift, notOnWeek, setCell, type At, type HourLine } from "./model";
import type { Ctx } from "./ctx";

const COLS = "grid grid-cols-[var(--nm)_repeat(7,minmax(var(--dc),1fr))] min-w-[calc(var(--nm)+7*var(--dc))]", SIZES = "[--dc:86px] [--nm:98px] sm:[--dc:84px] sm:[--nm:124px] xl:[--nm:168px]";
const people = (n: number) => n + (n === 1 ? " person" : " people");

/** A day's usual transactions hour by hour, as small bars. An hour a whole person short is drawn in the text color, an hour a whole person over as an outline */
function MiniNeed({ lines, lo, hi, top, t, word, old }: { /** the day */ t: string; lines: HourLine[]; lo: number; hi: number; top: number; word: string; /** the old line, thin and gray over the bars */ old: boolean }) {
  const L = lines.slice(lo, hi + 1), line = old && L.some((x) => x.before != null);
  return <Tips as="span" mode="x" className="relative grid h-[22px] items-end gap-px" style={{ gridTemplateColumns: "repeat(" + L.length + ", minmax(0, 1fr))" }} get={(k) => { const x = lines[Number(k)]; return x ? { t: t + ", " + hour(x.h) + " to " + hour((x.h + 1) % 24), rows: [{ k: word, v: num(x.checks), c: "color-mix(in srgb, var(--fu-blue) 55%, var(--card))" }, ...(line && x.before != null ? [{ k: "Before", v: num(x.before), c: "var(--fu-axis)", as: "line" as const }] : []), { k: "People on", v: h1(x.on) }, ...(x.need == null ? [] : [{ k: "People needed", v: h1(x.need) }])], s: [x.came != null && num(x.came) + " came", x.word === "thin" ? "A whole person short" : x.word === "heavy" ? "A whole person over" : null], open: "Open the day" } : null; }}>{L.map((x) => <i key={x.h} data-i={x.h} data-b className={cn("min-w-0 rounded-[1.5px]", x.word === "thin" ? "bg-foreground" : x.word === "heavy" ? "border border-fu-axis" : "")} style={{ height: Math.max(2, Math.round((x.checks / top) * 22)), background: x.word ? undefined : "color-mix(in srgb, var(--fu-blue) 55%, var(--card))" }} />)}
    {line ? <svg data-before aria-hidden="true" viewBox={"0 0 " + L.length + " 22"} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible"><polyline fill="none" stroke="var(--fu-axis)" strokeWidth="1.25" vectorEffect="non-scaling-stroke" points={L.map((x, j) => j + 0.5 + "," + (22 - Math.max(1, ((x.before || 0) / top) * 22))).join(" ")} /></svg> : null}</Tips>;
}

export function WeekView({ c }: { c: Ctx }) {
  const { rows, cells, ds } = c, touch = coarse(), [head, body, sync, back] = useSync();
  const [at, setAt] = React.useState<[number, number]>([0, 0]), clip = React.useRef<Shift[] | null>(null), grid = React.useRef<HTMLDivElement>(null);
  const focus = (i: number, d: number) => { const ni = Math.max(0, Math.min(rows.length - 1, i)), nd = Math.max(0, Math.min(6, d)); setAt([ni, nd]); (grid.current?.querySelector('[data-cell="' + ni + ":" + nd + '"]') as HTMLElement | null)?.focus(); };
  const label = (i: number, d: number) => { const q = cells[i][d]; return c.name(i) + ", " + DAYS[d] + ": " + (q.kind === "bad" ? "not read, " + q.text : q.shifts.length ? q.shifts.map((x) => long(x) + ", " + lenWords(x)).join(" and ") : q.kind === "off" ? "off" : "no shift"); };
  const keys = (e: React.KeyboardEvent, i: number, d: number) => {
    if (e.target !== e.currentTarget) return; const q = cells[i][d], mod = e.ctrlKey || e.metaKey, k = e.key;
    if (k === "ArrowRight") { e.preventDefault(); focus(i, d + 1); } else if (k === "ArrowLeft") { e.preventDefault(); focus(i, d - 1); } else if (k === "ArrowDown") { e.preventDefault(); focus(i + 1, d); } else if (k === "ArrowUp") { e.preventDefault(); focus(i - 1, d); }
    else if (k === "Enter" || k === " ") { e.preventDefault(); if (q.kind === "bad") c.toSheet(i, d); else c.edit({ i, d, k: q.shifts.length ? 0 : null }); }
    else if ((k === "Delete" || k === "Backspace") && q.kind !== "bad" && q.kind !== "empty") { e.preventDefault(); c.act(setCell(rows, i, d, []), "Cleared " + c.name(i) + ", " + DAY3[d]); }
    else if (mod && (k === "c" || k === "x") && q.kind === "work") { e.preventDefault(); clip.current = q.shifts.map((x) => ({ ...x })); if (k === "x") c.act(setCell(rows, i, d, []), "Cut " + c.name(i) + ", " + DAY3[d]); }
    else if (mod && k === "v" && clip.current && q.kind !== "bad") { e.preventDefault(); c.act(setCell(rows, i, d, clip.current), "Pasted onto " + c.name(i) + ", " + DAY3[d]); }
  };

  // ---- dragging a shift, or a person from the roster, with a mouse or a pen. A finger taps instead
  type Drag = { from: At | null; person: string | null; x0: number; y0: number; on: boolean; label: string };
  const drag = React.useRef<Drag | null>(null), skip = React.useRef(false), [ghost, setGhost] = React.useState<{ x: number; y: number; label: string; over: string; copy: boolean; from: string } | null>(null);
  const cellAt = (x: number, y: number) => { const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest("[data-cell]") as HTMLElement | null, m = el ? /^(\d+):(\d+)$/.exec(el.dataset.cell || "") : null; return m ? { i: Number(m[1]), d: Number(m[2]) } : null; };
  const begin = (e: React.PointerEvent, from: At | null, person: string | null, text: string) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    drag.current = { from, person, x0: e.clientX, y0: e.clientY, on: false, label: text };
    const move = (ev: PointerEvent) => { const g = drag.current; if (!g) return; if (!g.on && Math.hypot(ev.clientX - g.x0, ev.clientY - g.y0) < 6) return; g.on = true; const t = cellAt(ev.clientX, ev.clientY), copy = ev.altKey || ev.ctrlKey || ev.metaKey, good = !!t && cells[t.i][t.d].kind !== "bad" && (g.person != null || copy || !(t.i === g.from!.i && t.d === g.from!.d)); setGhost({ x: ev.clientX, y: ev.clientY, label: g.label, over: good ? t!.i + ":" + t!.d : "", copy: copy && !g.person, from: g.from ? g.from.i + ":" + g.from.d + ":" + g.from.k : "" }); };
    const end = (ev: PointerEvent | null) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("keydown", esc, true); const g = drag.current; drag.current = null; setGhost(null); if (!g || !g.on) return;
      // the click that follows a drag is not a tap. After Escape the button is still down, so wait for it to come up
      skip.current = true; const free = () => setTimeout(() => { skip.current = false; }, 0); if (ev) free(); else addEventListener("pointerup", free, { once: true }); const t = ev ? cellAt(ev.clientX, ev.clientY) : null; if (!t) return;
      if (g.person != null) { c.act(rows.concat([{ n: g.person, c: ["", "", "", "", "", "", ""] }]), "Added " + g.person + " to this week"); c.edit({ i: rows.length, d: t.d, k: null }); return; }
      const copy = ev!.altKey || ev!.ctrlKey || ev!.metaKey, r = moveShift(rows, g.from!, t, copy); if (!r || r.rows === rows) return;
      c.act(r.rows, (copy ? "Copied " : "Moved ") + c.name(g.from!.i) + "'s " + DAY3[g.from!.d] + " shift to " + (t.i !== g.from!.i ? c.name(t.i) + ", " : "") + DAY3[t.d]); setAt([t.i, t.d]);
    };
    const up = (ev: PointerEvent) => end(ev), esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.stopPropagation(); end(null); } };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("keydown", esc, true);
  };
  const click = (f: () => void) => () => { if (!skip.current) f(); };

  // ---- the usual transactions under each day
  const D = c.demand, needs = React.useMemo(() => ds.map((day, d) => dayNeeds(demandDay(D, day), c.W.on[d], c.per, c.least)), [D, c.W, c.per, c.least, ds]), anyNeed = !!D && needs.some((l) => l.some((x) => x.checks >= 1));
  const open = needs.flat().filter((x) => x.checks >= 1 || !!x.need), lo = open.length ? Math.min(...open.map((x) => x.h)) : 0, hi = open.length ? Math.max(...open.map((x) => x.h)) : 23, old = showBefore(c.today), fc = onForecast(D, ds), top = Math.max(1, ...open.map((x) => Math.max(x.checks, (old && x.before) || 0)));
  const bench = c.roster ? notOnWeek(rows, c.roster.people) : [], usedRoles = Array.from(new Set(rows.map((_, i) => c.member(i)?.role || "").filter(Boolean)));
  const foot = "border-t border-border bg-fu-sunken px-1.5 py-2 text-center text-[13px] leading-tight text-muted-foreground", side = "sticky left-0 z-[2] border-r border-border";

  return <Card className={cn("overflow-clip p-0 sm:p-0", SIZES)} data-view="week" data-nosort>
    <div className="flex items-start gap-3 border-b border-border px-4 pb-2.5 pt-3 text-[14px] leading-snug text-muted-foreground sm:px-5"><div className="flex min-w-0 flex-1 flex-col gap-1.5">
      {usedRoles.length || c.warns.list.length ? <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-fu-body">{usedRoles.map((r) => <span key={r} className="inline-flex items-center gap-1.5"><Dot c={c.color(rows.findIndex((_, i) => c.member(i)?.role === r))} />{r}</span>)}{c.warns.list.length ? <span className="inline-flex items-center gap-1.5"><Mark w={c.warns.list.slice(0, 1)} size={14} />Worth a look, listed below</span> : null}</p> : null}
      <p>{touch ? "Tap a box to add a shift, a shift to change it." : "Click a box to add a shift, drag one to move it."}<span className="sm:hidden"> Swipe sideways for the rest of the week.</span></p></div>
      <Info t="the week view" className="-mr-2 -mt-1.5" b={touch ? ["Tap a box to add a shift. Tap a shift to change, copy or remove it. Tap a day to see it hour by hour."] : ["Click a box to add a shift. Drag a shift to another day or person, and hold Alt to copy it.", ["Keys", "Arrow keys move, Enter opens, Delete clears, Ctrl+C and Ctrl+V copy a day, Ctrl+Z undoes."]]} /></div>
    <div ref={head} onScroll={back} className="no-bar sticky top-[var(--lab,0px)] z-10 overflow-x-scroll overflow-y-hidden overscroll-x-contain border-b border-border bg-fu-sunken">
      <div className={COLS}>
        <div className={cn(side, "flex items-end bg-fu-sunken px-3 pb-2 pt-2.5 text-[13px] text-muted-foreground sm:px-4")}>{people(rows.length)}</div>
        {ds.map((day, d) => { const hol = demandDay(D, day)?.holiday, now = day === c.today; return <button key={day} type="button" onClick={() => c.toDay(d)} aria-label={DAYS[d] + " " + md(day) + (hol ? ", " + hol : "") + (now ? ", today" : "") + ". Open the day"} className={cn("group flex min-w-0 flex-col items-center px-1 pb-2 pt-2.5 text-[14px] leading-tight outline-offset-[-2px] hover:bg-accent", d > 0 && "border-l border-border")}>
          <span className={cn("font-medium text-foreground", now && "underline decoration-2 underline-offset-4")}>{DAY3[d]}</span>
          <span className="block text-[13px] tabular-nums text-muted-foreground">{md(day)}{now ? ", today" : ""}</span>{hol ? <span className="block max-w-full truncate text-[13px] text-fu-body">{hol}</span> : null}</button>; })}
      </div>
    </div>
    <div ref={body} onScroll={sync} className="overflow-x-auto overscroll-x-contain">
      <div ref={grid} role="grid" aria-label={"Week of " + md(c.week)} className={cn(COLS, "select-none")}>
        {rows.map((r, i) => { const p = c.W.people[i], m = c.member(i), col = c.color(i), rw = c.warns.row[i];
          return <div key={i} role="row" className="contents">
            <div role="rowheader" className={cn(side, "border-b bg-card")}>
              <button type="button" onClick={() => c.person(i)} aria-label={c.name(i) + ", " + h1(p.hours) + " hours this week" + (rw ? ". " + rw.map((x) => x.tag).join(", ") : "") + ". Open"} className="flex h-full min-h-[52px] w-full flex-col justify-center px-2.5 py-1.5 text-left outline-offset-[-2px] hover:bg-accent sm:px-4">
                <span className={cn("line-clamp-2 text-[14px] font-medium leading-tight [overflow-wrap:anywhere] sm:text-[15px]", r.n.trim() ? "text-foreground" : "text-muted-foreground")}>{c.name(i)}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[13px] leading-tight text-muted-foreground"><Dot c={col} className="size-2" /><span className={cn("whitespace-nowrap tabular-nums", rw?.some((x) => x.kind === "over40" || x.kind === "max") && "font-medium text-foreground")}>{h1(p.hours)} h</span><Mark w={rw} size={14} />{m?.minor ? <span className="max-xl:hidden">Minor</span> : null}</span>
              </button>
            </div>
            {r.c.map((_, d) => { const q = cells[i][d], on = at[0] === i && at[1] === d, over = ghost?.over === i + ":" + d;
              return <div key={d} role="gridcell" tabIndex={on ? 0 : -1} data-cell={i + ":" + d} aria-label={label(i, d)} onFocus={() => setAt([i, d])} onKeyDown={(e) => keys(e, i, d)} onClick={click(() => { setAt([i, d]); if (q.kind === "bad") c.toSheet(i, d); else c.edit({ i, d, k: null }); })}
                className={cn("group/cell relative flex min-h-[52px] cursor-pointer flex-col gap-1 border-b border-border p-[3px] outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--fu-blue)]", d > 0 && "border-l", over ? "bg-fu-blue-soft shadow-[inset_0_0_0_2px_var(--fu-blue)]" : "hover:bg-fu-sunken")}>
                {q.kind === "bad" ? <span data-unread className="flex min-h-[44px] flex-col justify-center rounded-[8px] border border-dashed border-foreground px-2 py-1 text-left"><span className="text-[13px] font-medium leading-tight text-foreground">Not read</span><span className="truncate text-[13px] leading-tight text-muted-foreground">{q.text}</span></span>
                  : q.shifts.map((x, k) => { const key = i + ":" + d + ":" + k, w = c.warns.shift[key];
                    return <button key={k} type="button" tabIndex={-1} data-shift={key} aria-label={long(x) + ", " + lenWords(x) + (isFixed(x) ? ", kept" : "") + (w ? ". " + w.map((y) => y.tag).join(", ") : "")} onPointerDown={(e) => begin(e, { i, d, k }, null, clock(x.s) + "-" + clock(x.e))} onClick={(e) => { e.stopPropagation(); click(() => { setAt([i, d]); c.edit({ i, d, k }); })(); }}
                      className={cn("flex min-h-[44px] w-full flex-col justify-center rounded-[8px] border py-1 pl-2 pr-1 text-left sm:pl-2.5 sm:pr-1.5 transition-[box-shadow,opacity] hover:shadow-[0_0_0_1px_var(--fu-axis)]", !touch && "cursor-grab active:cursor-grabbing", ghost?.from === key && !ghost.copy && "opacity-40")} style={shiftLook(col)}>
                      <span className="text-[13px] font-semibold leading-[17px] tracking-[-0.01em] tabular-nums text-foreground sm:text-[14px]">{clock(x.s)}-<wbr />{clock(x.e)}</span>
                      <span className="flex w-full items-center justify-between gap-1 text-[13px] leading-4 text-fu-body"><span className="min-w-0 truncate tabular-nums">{h1(hoursOf(x))} h{plainNote(x.note) ? " " + plainNote(x.note) : ""}</span><span className="flex shrink-0 items-center gap-0.5">{isFixed(x) ? <span role="img" aria-label="Kept when drafting again" data-kept className="text-foreground"><Icon name="lock" size={13} /></span> : null}<Mark w={w} size={14} /></span></span>
                    </button>; })}
                {q.kind === "off" ? <span className="flex min-h-[44px] items-center justify-center text-[13px] text-muted-foreground">Off</span> : null}
                {q.kind === "empty" ? <span aria-hidden="true" className={cn("flex min-h-[44px] items-center justify-center text-fu-faint", touch ? "opacity-50" : "opacity-0 group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100")}><Icon name="plus" size={16} /></span> : null}
              </div>; })}
          </div>; })}
        <div className="contents">
          <div className={cn(side, "border-b bg-card p-1.5")}><button type="button" aria-label="Add person" onClick={c.addPeople} className="flex h-10 w-full items-center gap-1.5 rounded-md px-1.5 text-[14px] font-medium text-fu-body outline-offset-[-2px] hover:bg-accent hover:text-foreground sm:px-2.5"><Icon name="plus" size={16} className="shrink-0" /><span className="truncate">Add<span className="max-sm:hidden"> person</span></span></button></div>
          <div className="col-span-7 border-b border-border" />
        </div>
        <div className="contents">
          <div className={cn(side, foot, "px-3 text-left font-medium text-foreground sm:px-4")}>Scheduled</div>
          {c.W.written.map((v, d) => <div key={d} className={cn(foot, d > 0 && "border-l")}>{v ? <><b className="block text-[14px] font-medium tabular-nums text-foreground">{h1(v)} h</b>{people(c.W.heads[d])}</> : <span className="block py-2">None</span>}</div>)}
        </div>
        <div className="contents" data-demand-row>
          <div className={cn(side, foot, "border-t-0 px-3 text-left font-medium text-foreground sm:px-4")}>{fc ? "Expected" : "Usual"} transactions</div>
          {c.demandPart !== "ok" ? <div className={cn(foot, "col-span-7 border-t-0 text-left text-[14px]")}><span className="sticky left-[calc(var(--nm)+8px)] inline-block px-1.5">{c.demandPart === "wait" ? "Loading" : c.demandPart === "no" ? "Your sign-in can't see this store's usual transactions." : "Not set up yet. The store's usual transactions by hour aren't in the database yet."}</span></div>
            : needs.map((lines, d) => { const dd = demandDay(D, ds[d]), has = !!dd && dd.hours.length > 0, thin = lines.filter((x) => x.word === "thin").length, heavy = lines.filter((x) => x.word === "heavy").length;
              return <button key={d} type="button" onClick={() => c.toDay(d)} aria-label={DAYS[d] + ": " + (has ? num(dd!.checks) + (dd!.basis === "forecast" ? " expected" : " usual") + " transactions" + (old && dd!.before ? ", " + num(dd!.before.checks) + " before" : "") + (dd!.came ? ", " + num(dd!.came.checks) + " came" : "") + (thin ? ", " + thin + (thin === 1 ? " hour" : " hours") + " a person short" : "") + (heavy ? ", " + heavy + (heavy === 1 ? " hour" : " hours") + " a person over" : "") : "usual transactions not in yet") + ". Open the day"} className={cn(foot, "flex flex-col items-stretch gap-1 border-t-0 outline-offset-[-2px] hover:bg-accent", d > 0 && "border-l")}>
                {has ? <><b className="block text-[14px] font-medium tabular-nums text-foreground">{num(dd!.checks)}</b>{anyNeed ? <MiniNeed t={DAYS[d] + ", " + md(ds[d])} lines={lines} lo={lo} hi={hi} top={top} old={old} word={(dd!.basis === "forecast" ? "Expected" : "Usual") + " transactions"} /> : null}{thin ? <span className="block font-medium text-foreground">{thin} h short</span> : null}{heavy ? <span className="block">{heavy} h over</span> : null}{dd!.came ? <span data-came-day className="block font-medium text-foreground">{num(dd!.came.checks)} came</span> : null}{dd!.basis === "forecast" ? null : <span className="block">{builtShort(dd)}</span>}</> : <span className="block py-2">Not in yet</span>}</button>; })}
        </div>
      </div>
    </div>
    <div className="flex flex-col gap-2 px-4 py-3 text-[14px] empty:hidden leading-snug text-muted-foreground sm:px-5">
      {bench.length ? <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-fu-body">In the roster, not on this week:</span>{bench.slice(0, 24).map((p) => <button key={p.id} type="button" data-bench onPointerDown={(e) => begin(e, null, p.name, p.name)} onClick={click(() => c.act(rows.concat([{ n: p.name, c: ["", "", "", "", "", "", ""] }]), "Added " + p.name + " to this week"))} className={cn("flex h-9 max-w-full items-center gap-1.5 rounded-full border border-input bg-card px-3 text-[14px] font-medium text-foreground hover:bg-accent", !touch && "cursor-grab")}><Icon name="plus" size={14} className="shrink-0 text-muted-foreground" /><span className="truncate">{p.name}</span></button>)}{bench.length > 24 ? <span>and {bench.length - 24} more in the roster</span> : null}</div> : null}
      {anyNeed && c.per ? <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>The small bars are {fc ? "expected" : "usual"} transactions by hour, {lo === 0 && hi === 23 ? "all 24 hours" : clock(lo * 60, true) + " to " + clock((hi + 1) * 60, true)}.</span><span className="inline-flex items-center gap-1.5"><i className="h-3 w-1.5 rounded-[1.5px] bg-foreground" />Short: a person too few</span><span className="inline-flex items-center gap-1.5"><i className="h-3 w-1.5 rounded-[1.5px] border border-fu-axis" />Over: a person too many</span>{old && fc ? <span className="inline-flex items-center gap-1.5"><i className="w-4 border-t border-fu-axis" />The old way: the average of past weekdays. Here until {md(BEFORE_UNTIL)}</span> : null}</p> : null}
      {fc ? <HowGood /> : null}
    </div>
    {ghost ? <div aria-hidden="true" className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-[8px] border border-border bg-card px-2.5 py-1.5 text-[14px] font-medium tabular-nums text-foreground shadow-fu-overlay" style={{ left: ghost.x, top: ghost.y }}>{ghost.copy ? "Copy " : ""}{ghost.label}</div> : null}
  </Card>;
}
