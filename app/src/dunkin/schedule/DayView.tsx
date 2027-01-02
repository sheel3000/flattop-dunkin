// One day as a timeline, from the store's first usual hour to its last, overnight included. A person a row, a shift a bar.
// With a mouse: drag a bar to move it, drag an end to stretch it, both landing on quarter hours. With a finger: tap the bar and use the sheet.
// With keys: Left and Right move a bar, Shift with them moves its end, Alt its start, Enter opens, Delete removes.
// Under the rows, in the same columns: the hour's usual transactions, people on, and people needed by the manager's own number.
import * as React from "react";
import { Columns, useWidth } from "@/components/charts";
import { Card, Fold, Info, Key, Tile, Tiles } from "@/components/kit";
import { BLUE } from "@/lib/palette";
import { Note } from "@/dunkin/parts";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { fmtD, md, money, num } from "@/dunkin/core";
import { DAY3, DAYS, clock, h1, hoursOf, type Shift } from "@/dunkin/schedule";
import { Dot, HowGood, Mark, NotSetUp, coarse, shiftLook, useSync } from "./bits";
import { isFixed, plainNote } from "./draft";
import { builtFrom, builtShort, dayNeeds, daySpan, demandDay, lenWords, long, nameKey, needLine, openHours, pullEnd, pullStart, removeShift, setShift, shiftsIn, showBefore, slide, snap, type At, type HourLine } from "./model";
import type { Ctx } from "./ctx";

/** "3% over", "right on it" */
const offBy = (came: number, exp: number) => { const g = exp > 0 ? Math.round((came / exp - 1) * 100) : 0; return g ? Math.abs(g) + "% " + (g > 0 ? "over" : "under") : "right on it"; };
const people = (n: number) => n + (n === 1 ? " person" : " people");
const ROW = 48;

/** The manager's own number: how many transactions one person handles in an hour. Starts at the store's usual and is kept for the store */
export function PerControl({ c }: { c: Ctx }) {
  const u = c.demand?.usual, v = c.per, [t, setT] = React.useState<string | null>(null), b = "flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-card text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40";
  const put = (x: number) => { if (isFinite(x) && x >= 0.5 && x <= 1000) c.setPer(Math.round(x * 10) / 10); };
  return <div className="flex flex-wrap items-center gap-x-5 gap-y-3" data-per>
    <div className="min-w-0 flex-1 basis-[260px]"><p className="text-[15px] font-medium text-foreground">Transactions one person handles in an hour</p>
      <p className="text-[14px] leading-snug text-muted-foreground">{c.perOwn ? "Your number for this store. " : v ? "This starts where the week comes to the hours you usually work for these visits. Change it to your own. " : "Type your number to see people needed. "}{u && u.checks_per_labor_hour > 0 ? "Over every hour worked, quiet ones and cleaning included, it is " + h1(u.checks_per_labor_hour) + (u.from && u.to ? ", " + md(u.from) + " to " + md(u.to) : "") + ". " : ""}{c.perNote}</p></div>
    <div role="group" aria-label="Transactions one person handles in an hour" className="flex items-center gap-2">
      <button type="button" aria-label="One fewer" disabled={!v || v <= 1} onClick={() => put(Math.ceil(v!) - 1)} className={b}><Icon name="minus" size={18} /></button>
      <input inputMode="decimal" aria-label="Transactions one person handles in an hour" placeholder="Number" value={t ?? (v ? h1(v) : "")} onChange={(e) => setT(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} onBlur={() => { if (t != null && t.trim()) put(Number(t)); setT(null); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
        className="h-11 w-[84px] rounded-md border border-input bg-card text-center text-[19px] font-medium tabular-nums text-foreground outline-none placeholder:text-[15px] placeholder:font-normal placeholder:text-fu-faint focus-visible:border-foreground" />
      <button type="button" aria-label="One more" disabled={!v} onClick={() => put(Math.floor(v!) + 1)} className={b}><Icon name="plus" size={18} /></button></div>
  </div>;
}

/** The fewest people on: one unless the manager says otherwise, with its own number overnight at a store that never closes */
function LeastControl({ c, all }: { c: Ctx; all: boolean }) {
  const b = "flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-card text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40";
  const one = (k: "least_on" | "least_night", v: number, l: string, s: string) => <div className="flex flex-wrap items-center gap-x-5 gap-y-3" data-least={k}><div className="min-w-0 flex-1 basis-[260px]"><p className="text-[15px] font-medium text-foreground">{l}</p><p className="text-[14px] leading-snug text-muted-foreground">{s}</p></div>
    <div role="group" aria-label={l} className="flex items-center gap-2"><button type="button" aria-label="One fewer" disabled={v <= 1} onClick={() => c.setLeast(k, v - 1)} className={b}><Icon name="minus" size={18} /></button><span aria-live="polite" className="flex h-11 w-[84px] items-center justify-center rounded-md border border-input bg-card text-[19px] font-medium tabular-nums text-foreground">{v}</span><button type="button" aria-label="One more" disabled={v >= 20} onClick={() => c.setLeast(k, v + 1)} className={b}><Icon name="plus" size={18} /></button></div></div>;
  return <>{one("least_on", c.least.on, "Fewest people on while open", "Starts at one. Set two if nobody works alone.")}{all ? one("least_night", c.least.night, "Fewest people on overnight", "10 PM to 5 AM. This store is open then.") : null}</>;
}

/** The day's thin and heavy hours in words, what the expectation is built from, and the manager's number */
function DayNotes({ c, d, lines }: { c: Ctx; d: number; lines: HourLine[] }) {
  const dd = demandDay(c.demand, c.ds[d]), thin = lines.filter((x) => x.word === "thin"), heavy = lines.filter((x) => x.word === "heavy"), ly = c.demand ? c.demand.last_year.find((x) => x.weekday === d) : undefined;
  if (c.demandPart !== "ok") return <div className="border-t border-border px-4 py-4 sm:px-5">{c.demandPart === "wait" ? <div role="status" aria-label="Loading" className="h-16 animate-pulse rounded-xl bg-fu-track-soft" /> : c.demandPart === "no" ? <NotSetUp what="Your sign-in can't see this store's usual transactions." /> : <NotSetUp what="The store's usual transactions by hour aren't in the database yet, so people needed can't be shown. Shifts, hours and warnings all work without it." />}</div>;
  const has = !!dd && dd.hours.length > 0, list = (t: string, rows: HourLine[], none: string) => <div className="min-w-0"><h3 className="mb-1.5 text-[15px] font-medium text-foreground">{t}</h3>{rows.length ? <ul className="flex flex-col gap-1 text-[15px] leading-snug text-fu-body">{rows.map((x) => <li key={x.h} className="tabular-nums">{needLine(x)}</li>)}</ul> : <p className="text-[15px] text-muted-foreground">{none}</p>}</div>;
  const fc = dd?.basis === "forecast", old = fc && showBefore(c.today) ? dd!.before : undefined, came = dd?.came;
  // the hours that are a person short, as one or two stretches: "7 AM to 12 PM"
  const spans: [number, number][] = []; for (const x of thin) { const q = spans[spans.length - 1]; if (q && q[1] === x.h) q[1] = x.h + 1; else spans.push([x.h, x.h + 1]); }
  const at = (h: number) => clock((h % 24) * 60, true), seen = lines.filter((x) => (x.need || 0) > 0 || x.checks >= 1), lo = seen.length ? seen[0].h : 0, hi = seen.length ? seen[seen.length - 1].h : -1;
  return <div className="flex flex-col gap-4 border-t border-border px-4 py-4 sm:px-5" data-day-notes>
    {has && c.per && hi > lo ? <div data-on-needed><h3 className="text-[17px] font-medium leading-snug tracking-[-0.015em] text-foreground">{!spans.length ? "No hour is a whole person short" : spans.length <= 2 ? "Too few people " + spans.map(([a, z]) => at(a) + " to " + at(z)).join(" and ") : thin.length + " hours have too few people"}</h3>
      <div className="mb-1 mt-1.5"><Key items={[[BLUE, "People on"], ["var(--fu-ink)", "People needed", "dots"]]} /></div>
      <Columns height={190} latest={false} name="People on" markName="People needed" fmt={h1} data={lines.slice(lo, hi + 1).map((x) => ({ l: clock(x.h * 60), t: at(x.h) + " to " + at(x.h + 1), v: x.on, f: h1(x.on), mark: x.need || null, mf: x.need ? "about " + x.need : undefined }))} />
      <div className="mt-1"><Fold l="Short and over, hour by hour" n={thin.length + heavy.length} start={innerWidth >= 640}><div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{list("A person too few", thin, "No hour is a whole person short.")}{list("A person too many", heavy, "No hour is a whole person over.")}</div></Fold></div></div> : null}
    {!has ? <p className="text-[15px] text-fu-body"><b className="font-medium text-foreground">Not in yet.</b> A usual {DAYS[d]} at this store isn't on file, so there is nothing to hold the day against.</p> : <>
      <div><h3 className="mb-2 text-[15px] font-medium text-foreground">{fc ? "Expected " + DAYS[d] + ", " + md(c.ds[d]) : "A usual " + DAYS[d] + " here"}</h3><Tiles n={(2 + Number(!!ly) + Number(!!came)) as 2 | 3 | 4}><Tile l="Transactions" v={num(dd!.checks)} d={old ? num(old.checks) + " before" : undefined} /><Tile l="Sales" v={money(dd!.sales)} d={old ? money(old.sales) + " before" : undefined} />{came ? <Tile l="Came in" v={num(came.checks)} d={"transactions, " + offBy(came.checks, dd!.checks) + (old ? ". Before: " + offBy(came.checks, old.checks) : "")} /> : null}{ly ? <Tile l={"Same week last year, " + fmtD(ly.day, { weekday: "short", month: "short", day: "numeric" })} v={money(ly.sales)} d={[ly.checks != null ? num(ly.checks) + " transactions" : "", ly.holiday || ""].filter(Boolean).join(", ") || undefined} /> : null}</Tiles><p className="pt-2 text-[14px] leading-snug text-muted-foreground">{builtFrom(dd!, md)}</p>{fc ? <HowGood /> : null}</div>
      {dd?.open ? <p className="text-[15px] text-fu-body" data-open-hours>{dd.open.all ? "Open 24 hours, going by when it rings up." : "Rings up " + clock(dd.open.from * 60, true) + " to " + clock(dd.open.to * 60, true) + " on a usual " + DAYS[d] + "."}</p> : null}
      <PerControl c={c} />
      <LeastControl c={c} all={!!c.demand?.days.some((x) => x.open?.all)} />
      {c.per ? <Note about="short and over" more={["People needed is the hour's " + (fc ? "expected" : "usual") + " transactions divided by your number, to the nearest whole person. An open hour never goes under the fewest you set above." + (dd?.open ? " The store's hours are when it rings up on a usual " + DAYS[d] + ", not the posted hours." : ""), "Short is a whole person too few, over a whole person too many.", "It is said, not judged: you know the store."]}>Short is a person too few, over is a person too many</Note> : null}</>}
  </div>;
}

export function DayView({ c, d, setD }: { c: Ctx; d: number; setD: (d: number) => void }) {
  const { rows, cells, ds } = c, touch = coarse(), [head, body, sync, back] = useSync(), [wrap, Wd] = useWidth();
  const [vw, setVw] = React.useState(innerWidth); React.useEffect(() => { const f = () => setVw(innerWidth); addEventListener("resize", f); return () => removeEventListener("resize", f); }, []);
  const nm = vw >= 1280 ? 168 : vw >= 640 ? 124 : 104, dd = demandDay(c.demand, ds[d]);
  // last night's shifts that run into this morning: yesterday's column, or last Saturday's sheet on a Sunday
  const late = React.useMemo(() => rows.map((r, i) => { const src = d > 0 ? cells[i][d - 1].shifts : (() => { const k = nameKey(r.n), b = k ? c.before.find((x) => nameKey(x.n) === k) : undefined; return b ? shiftsIn(b.c[6] || "") : []; })(); return src.filter((x) => x.e > 1440).map((x) => x.e - 1440); }), [rows, cells, d, c.before]);
  const sp = React.useMemo(() => daySpan(dd, cells.flatMap((q) => q[d].shifts), Math.max(0, ...late.flat())), [dd, cells, d, late]), nH = (sp.to - sp.from) / 60, pph = Math.max(touch ? 46 : 32, Wd ? Math.floor((Wd - nm) / nH) : 0), X = (min: number) => ((min - sp.from) / 60) * pph, TW = nH * pph;
  const hours = Array.from({ length: nH }, (_, j) => sp.from / 60 + j), open = openHours(dd);
  const lines = React.useMemo(() => dayNeeds(dd, c.W.on[d], c.per, c.least), [dd, c.W, d, c.per, c.least]), next = React.useMemo(() => (d < 6 ? dayNeeds(demandDay(c.demand, ds[d + 1]), c.W.on[d + 1], c.per, c.least) : null), [c.demand, c.W, d, c.per, c.least, ds]);
  const line = (h: number): HourLine | null => (h < 24 ? lines[h] : next ? next[h - 24] : null), topTx = Math.max(1, ...hours.map((h) => line(h)?.checks || 0));
  // thin and heavy hours that sit next to each other are drawn as one stretch
  const runs: { at: number; n: number; word: "thin" | "heavy" }[] = []; hours.forEach((h, j) => { const wd = line(h)?.word || "", last = runs[runs.length - 1]; if (!wd) return; if (last && last.word === wd && last.at + last.n === j) last.n++; else runs.push({ at: j, n: 1, word: wd }); });
  // open on the part of the day with people in it, not on an empty stretch of night
  React.useEffect(() => { const el = body.current; if (!el || !Wd) return; const starts = cells.flatMap((q) => q[d].shifts.map((x) => x.s)), first = starts.length ? Math.min(...starts) : open ? open[0] * 60 : sp.from; el.scrollLeft = Math.max(0, X(first) - pph); sync(); }, [d, Wd > 0]);

  // ---- dragging with a mouse or a pen
  const [drag, setDrag] = React.useState<{ key: string; x: Shift } | null>(null), skip = React.useRef(false), want = React.useRef<string | null>(null);
  React.useEffect(() => { if (!want.current) return; const el = body.current?.querySelector('[data-bar="' + want.current + '"]') as HTMLElement | null; want.current = null; el?.focus(); });
  const said = (i: number, x: Shift) => c.name(i) + ", " + DAY3[d] + ": " + long(x);
  const start = (e: React.PointerEvent, at: At, mode: "move" | "s" | "e", x: Shift) => {
    if (e.pointerType === "touch" || e.button !== 0) return; e.stopPropagation(); const x0 = e.clientX, key = at.i + ":" + at.d + ":" + at.k; let moved = false, cur = x;
    const move = (ev: PointerEvent) => { const px = ev.clientX - x0; if (!moved && Math.abs(px) < 4) return; moved = true; const by = (px / pph) * 60; cur = mode === "move" ? slide(x, by) : mode === "s" ? pullStart(x, by) : pullEnd(x, by); setDrag({ key, x: cur }); const r = setShift(rows, at, cur); c.preview(r ? r.rows : null); };
    // the click that follows a drag is not a tap on the shift. After Escape the button is still down, so wait for it to come up
    const done = (keep: boolean) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("keydown", esc, true); setDrag(null); c.preview(null); if (!moved) return; skip.current = true; const free = () => setTimeout(() => { skip.current = false; }, 0); if (keep) free(); else addEventListener("pointerup", free, { once: true }); if (!keep || (cur.s === x.s && cur.e === x.e)) return; const r = setShift(rows, at, cur); if (r) { want.current = at.i + ":" + at.d + ":" + r.k; c.act(r.rows, said(at.i, cur)); } };
    const up = () => done(true), esc = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.stopPropagation(); done(false); } };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("keydown", esc, true);
  };
  const hop = (e: React.KeyboardEvent) => { e.preventDefault(); const all = Array.from(body.current?.querySelectorAll("[data-bar], [data-track][tabindex]") || []) as HTMLElement[], me = all.indexOf(e.currentTarget as HTMLElement); all[me + (e.key === "ArrowDown" ? 1 : -1)]?.focus(); };
  const keys = (e: React.KeyboardEvent, at: At, x: Shift) => {
    const step = e.key === "ArrowLeft" ? -15 : e.key === "ArrowRight" ? 15 : 0;
    if (step) { e.preventDefault(); const nx = e.shiftKey ? pullEnd(x, step) : e.altKey ? pullStart(x, step) : slide(x, step), r = setShift(rows, at, nx); if (r && (nx.s !== x.s || nx.e !== x.e)) { want.current = at.i + ":" + at.d + ":" + r.k; c.act(r.rows, said(at.i, nx), "nudge:" + at.i + ":" + at.d); } }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.edit(at); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); c.act(removeShift(rows, at), "Removed " + c.name(at.i) + "'s " + DAY3[d] + " shift"); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") hop(e);
  };
  const trackClick = (e: React.MouseEvent, i: number) => { if (skip.current) return; if (cells[i][d].kind === "bad") return c.toSheet(i, d); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); c.edit({ i, d, k: null, start: Math.max(0, Math.min(1440 - 60, snap(sp.from + ((e.clientX - r.left) / pph) * 60 - 30, 60))) }); };

  const on = cells.filter((q) => q[d].shifts.length).length, hol = dd?.holiday, grid = "repeating-linear-gradient(to right, var(--fu-line) 0 1px, transparent 1px " + pph + "px)";
  const side = "sticky left-0 z-[2] shrink-0 border-r border-border", stripCell = "flex shrink-0 items-center justify-center border-l border-border text-[13px] tabular-nums first:border-l-0";
  const closed = open ? [[sp.from, open[0] * 60], [(open[1] + 1) * 60, Math.min(sp.to, 1440)]].filter(([a, z]) => z > a) : [];
  const old = dd?.basis === "forecast" && showBefore(c.today), strip = (label: string, cell: (x: HourLine | null, h: number) => React.ReactNode, cls?: string, sub?: string, tall = 32) => <div className="flex">
    <div className={cn(side, "flex flex-col justify-center bg-fu-sunken px-2.5 py-1.5 text-[13px] font-medium leading-tight text-foreground sm:px-4", cls)} style={{ width: nm }}>{label}{sub ? <span className="font-normal text-muted-foreground">{sub}</span> : null}</div>
    <div className={cn("flex bg-card", cls)} style={{ width: TW }}>{hours.map((h) => <div key={h} className={stripCell} style={{ width: pph, minHeight: tall }}>{cell(line(h), h)}</div>)}</div></div>;

  return <Card className="overflow-clip p-0 sm:p-0" data-view="day">
    <div className="sticky top-[var(--lab,0px)] z-10 border-b border-border bg-card">
      <div role="tablist" aria-label="Day" className="grid grid-cols-7 gap-1 p-1.5 sm:gap-1.5 sm:p-2">{ds.map((day, j) => { const sel = j === d, h = c.W.written[j], hd = demandDay(c.demand, day)?.holiday;
        return <button key={day} type="button" role="tab" aria-selected={sel} aria-label={DAYS[j] + " " + md(day) + (hd ? ", " + hd : "") + ", " + h1(h) + " hours scheduled"} onClick={() => setD(j)} className={cn("flex min-w-0 flex-col items-center rounded-md px-0.5 py-1.5 leading-tight transition-colors", sel ? "bg-foreground text-card" : "text-fu-body hover:bg-accent")}>
          <span className="text-[13px] font-medium sm:text-[14px]">{DAY3[j]}<span className="max-sm:hidden"> {Number(day.slice(8))}</span></span><span className="text-[15px] font-medium tabular-nums sm:hidden">{Number(day.slice(8))}</span>
          <span className={cn("text-[13px] tabular-nums", sel ? "opacity-80" : "text-muted-foreground")}>{h ? h1(h) + "h" : "0h"}</span></button>; })}</div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-border px-4 py-2 sm:px-5"><h2 className="text-[15px] font-medium text-foreground">{DAYS[d]}, {md(ds[d])}{hol ? <span className="font-normal text-fu-body">. {hol}</span> : null}</h2><p className="text-[14px] tabular-nums text-muted-foreground">{on ? people(on) + ", " + h1(c.W.written[d]) + " hours" : "Nobody scheduled"}</p></div>
      <div ref={head} onScroll={back} className="no-bar overflow-x-scroll overflow-y-hidden overscroll-x-contain border-t border-border bg-fu-sunken"><div className="flex" style={{ width: nm + TW }}>
        <div className={cn(side, "bg-fu-sunken")} style={{ width: nm }} />
        <div className="relative h-7" style={{ width: TW }}>{hours.map((h) => <span key={h} className={cn("absolute top-0 flex h-7 items-center pl-1 text-[13px] tabular-nums text-muted-foreground", h === 24 && "font-medium text-foreground")} style={{ left: X(h * 60), width: pph }}>{clock(h * 60)}</span>)}</div></div></div>
    </div>
    <div ref={wrap}><div ref={body} onScroll={sync} className="overflow-x-auto overscroll-x-contain">
      <div className="select-none" style={{ width: nm + TW }}>
        {rows.length ? rows.map((r, i) => { const q = cells[i][d], col = c.color(i), rw = c.warns.row[i];
          return <div key={i} className="flex border-b border-border">
            <div className={cn(side, "bg-card")} style={{ width: nm }}><button type="button" onClick={() => c.person(i)} aria-label={c.name(i) + ". Open"} className="flex w-full flex-col justify-center px-2.5 text-left outline-offset-[-2px] hover:bg-accent sm:px-4" style={{ height: ROW }}>
              <span className={cn("w-full truncate text-[14px] font-medium leading-tight sm:text-[15px]", r.n.trim() ? "text-foreground" : "text-muted-foreground")}>{c.name(i)}</span>
              <span className="flex items-center gap-1.5 text-[13px] leading-tight text-muted-foreground"><Dot c={col} className="size-2" /><span className="tabular-nums">{h1(c.W.people[i].hours)} h</span><Mark w={rw} size={14} /></span></button></div>
            <div data-track={i} tabIndex={q.shifts.length ? undefined : 0} role="button" aria-label={q.kind === "bad" ? c.name(i) + ", " + DAYS[d] + ": not read, " + q.text + ". Fix it in the sheet" : "Add a shift for " + c.name(i) + " on " + DAYS[d]} onClick={(e) => trackClick(e, i)} onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (q.kind === "bad") c.toSheet(i, d); else c.edit({ i, d, k: null }); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") hop(e); }}
              className="group/track relative cursor-pointer outline-none hover:bg-fu-sunken focus-visible:shadow-[inset_0_0_0_2px_var(--fu-blue)]" style={{ width: TW, height: ROW, backgroundImage: grid }}>
              {closed.map(([a, z]) => <i key={a} aria-hidden="true" className="pointer-events-none absolute inset-y-0 bg-fu-track-soft opacity-70" style={{ left: X(a), width: X(z) - X(a) }} />)}
              {sp.to > 1440 ? <i aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-fu-axis" style={{ left: X(1440) }} /> : null}
              {late[i].map((z, k) => <button key={"l" + k} type="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); if (d > 0) setD(d - 1); }} title={"From " + (d > 0 ? DAYS[d - 1] : "last Saturday") + " night, until " + clock(z, true)} className="absolute top-[7px] flex h-[34px] items-center overflow-hidden rounded-[8px] border border-dashed border-fu-axis bg-card px-2 text-[13px] text-muted-foreground" style={{ left: X(Math.max(sp.from, 0)), width: Math.max(8, X(z) - X(Math.max(sp.from, 0))) }}><span className="truncate">from {d > 0 ? DAY3[d - 1] : "Sat"}</span></button>)}
              {q.kind === "bad" ? <span data-unread className="absolute left-2 top-[7px] flex h-[34px] max-w-[min(280px,calc(100%-16px))] items-center gap-2 rounded-[8px] border border-dashed border-foreground bg-card px-2.5 text-[13px]"><b className="shrink-0 font-medium text-foreground">Not read</b><span className="truncate text-muted-foreground">{q.text}</span></span> : null}
              {q.kind === "off" ? <span className="pointer-events-none sticky inline-flex h-full items-center pl-3 text-[13px] text-muted-foreground" style={{ left: nm }}>Off</span> : null}
              {q.shifts.map((x0, k) => { const key = i + ":" + d + ":" + k, x = drag && drag.key === key ? drag.x : x0, w = c.warns.shift[key], width = Math.max(10, X(x.e) - X(x.s)), live = drag?.key === key;
                return <div key={k} data-bar={key} role="button" tabIndex={0} aria-label={c.name(i) + ", " + long(x) + ", " + lenWords(x) + (w ? ". " + w.map((y) => y.tag).join(", ") : "") + ". Left and Right move it, Shift moves the end, Enter opens"} onPointerDown={(e) => start(e, { i, d, k }, "move", x0)} onClick={(e) => { e.stopPropagation(); if (!skip.current) c.edit({ i, d, k }); }} onKeyDown={(e) => keys(e, { i, d, k }, x0)}
                  className={cn("group/bar absolute top-[7px] flex h-[34px] items-center overflow-hidden rounded-[8px] border outline-offset-1 transition-shadow", !touch && "cursor-grab active:cursor-grabbing", live ? "z-[1] shadow-fu-overlay" : "hover:shadow-[0_0_0_1px_var(--fu-axis)]")} style={{ left: X(x.s), width, ...shiftLook(col, live) }}>
                  {!touch ? <span onPointerDown={(e) => start(e, { i, d, k }, "s", x0)} aria-hidden="true" className="absolute inset-y-0 left-0 z-[1] w-2.5 cursor-ew-resize" /> : null}
                  <span className="pointer-events-none flex min-w-0 flex-1 items-center gap-1.5 pl-2.5 pr-1.5 text-[13px] leading-none tabular-nums text-foreground"><b className="truncate font-medium">{width >= 58 ? clock(x.s) + "-" + clock(x.e) : ""}</b>{width >= 104 ? <span className="shrink-0 text-fu-body">{h1(hoursOf(x))} h</span> : null}{plainNote(x.note) && width >= 150 ? <span className="truncate text-fu-body">{plainNote(x.note)}</span> : null}{isFixed(x) && width >= 72 ? <Icon name="lock" size={13} className="shrink-0" /> : null}</span>
                  {w && width >= 30 ? <Mark w={w} size={14} className="pointer-events-none mr-1.5" /> : null}
                  {!touch ? <span onPointerDown={(e) => start(e, { i, d, k }, "e", x0)} aria-hidden="true" className="absolute inset-y-0 right-0 z-[1] flex w-2.5 cursor-ew-resize items-center justify-center"><i className="h-3.5 w-[3px] rounded-full bg-fu-axis opacity-0 group-hover/bar:opacity-100" /></span> : null}
                </div>; })}
            </div></div>; })
          : <div className="sticky left-0 flex flex-col items-center gap-2 px-5 py-10 text-center" style={{ width: Wd || undefined }}><p className="text-[15px] font-medium text-foreground">Nobody on this week yet</p><p className="max-w-[420px] text-[14px] leading-snug text-muted-foreground">Add people, then tap a row at the hour a shift starts.</p></div>}
        <div className="flex border-b border-border"><div className={cn(side, "bg-card p-1.5")} style={{ width: nm }}><button type="button" aria-label="Add person" onClick={c.addPeople} className="flex h-9 w-full items-center gap-1.5 rounded-md px-1 text-[14px] font-medium text-fu-body outline-offset-[-2px] hover:bg-accent hover:text-foreground sm:px-2.5"><Icon name="plus" size={16} className="shrink-0" /><span className="truncate">Add<span className="max-sm:hidden"> person</span></span></button></div><div style={{ width: TW }} /></div>
        <div data-strip>
          {c.demandPart === "ok" ? strip("Transactions", (x) => (x && x.checks >= 0.5 ? <span className="flex size-full items-center justify-center text-foreground" style={{ background: "color-mix(in srgb, var(--fu-blue) " + Math.round(6 + 44 * (x.checks / topTx)) + "%, var(--card))" }}>{num(x.checks)}</span> : null), "border-b border-border", dd?.basis === "forecast" ? "expected" : "usual" + (dd && dd.n_days ? ", " + builtShort(dd) : "")) : null}
          {c.demandPart === "ok" && old ? <div data-before>{strip("Before", (x) => (x && (x.before || 0) >= 0.5 ? <span className="text-muted-foreground">{num(x.before!)}</span> : null), "border-b border-border [&]:font-normal text-muted-foreground", undefined, 24)}</div> : null}
          {c.demandPart === "ok" && dd?.came ? <div data-came>{strip("Came", (x) => (x && (x.came || 0) >= 0.5 ? <span className="font-medium text-foreground">{num(x.came!)}</span> : null), "border-b border-border", "rung up")}</div> : null}
          {strip("On", (x) => (x ? <span className={x.on > 0 ? "font-medium text-foreground" : "text-fu-faint"}>{x.on > 0 ? h1(x.on) : x.checks >= 1 || x.need ? "0" : ""}</span> : null), "border-b border-border", "people")}
          {c.demandPart === "ok" ? <>
            {strip("Needed", (x) => (x && x.need ? <span className="text-foreground">{x.need}</span> : null), c.per ? "border-b border-border" : undefined, c.per ? "about" : "set your number")}
            {c.per ? <div className="flex"><div className={cn(side, "flex flex-col justify-center gap-0.5 bg-fu-sunken px-2.5 py-1.5 text-[13px] leading-tight text-fu-body sm:px-4")} style={{ width: nm }}><span className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 shrink-0 rounded-[3px] bg-foreground" />Short</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 shrink-0 rounded-[3px] border border-fu-axis" />Over</span></div>
              <div className="relative bg-card" style={{ width: TW, height: 40 }}>{runs.map((r) => <span key={r.at} data-word={r.word} className={cn("absolute top-2 flex h-6 items-center justify-center overflow-hidden rounded-[6px] text-[13px] leading-none", r.word === "thin" ? "bg-foreground font-medium text-card" : "border border-fu-axis text-fu-body")} style={{ left: r.at * pph + 2, width: r.n * pph - 4 }}>{r.n * pph - 4 >= 38 ? (r.word === "thin" ? "Short" : "Over") : ""}</span>)}</div></div> : null}
          </> : null}
        </div>
      </div>
    </div></div>
    <DayNotes c={c} d={d} lines={lines} />
    <div className="flex items-center gap-1 border-t border-border py-2 pl-4 pr-2 text-[14px] leading-snug text-muted-foreground sm:pl-5"><p className="min-w-0 flex-1">{touch ? "Tap a row to add a shift, a shift to change it. Swipe the hours sideways." : "Click a row to add a shift, drag one to move it."}{sp.to > 1440 ? " Past the line at 12a is the next morning." : ""}</p><Info t="the day view" b={[touch ? "Tap a row at the hour a shift starts to add one. Tap a shift to change its times, copy it or remove it." : "Drag a shift to move it, or drag an end to stretch it. Both land on quarter hours. Click a row to add a shift at that hour.", touch ? "" : ["Keys", "Left and Right move the shift in focus, Shift with them moves its end, Alt its start."], open ? "The shaded hours have no " + (dd?.basis === "forecast" ? "expected" : "usual") + " transactions." : ""]} /></div>
  </Card>;
}
