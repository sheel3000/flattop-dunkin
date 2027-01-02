// The one button in the top bar that says which days the page shows: a day, a week, a month or any range. A bottom sheet on a phone, a small panel on a laptop.
// Only what is on file can be picked, and only the kinds the page can show: the rest are grayed out with a few words, so no page ever shows a number for the wrong days.
import * as React from "react";
import { Drawer, Info, Seg } from "@/components/kit";
import { Icon } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils";
import { H, S, canNow, fmtD, gapLine, md, mdY, setPeriod, setSlow, slowNow, stepPeriod, stepTo, useS, wd, type Kind, type Period } from "@/dunkin/core";
import { addDays, addMonths, holding, label, lastIn, monthEnd, monthStart, only, quick, sameP, view, weekStart } from "@/dunkin/period";
import { LENGTHS } from "@/dunkin/slow";

const KINDS: [Kind, string][] = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["range", "Range"]], MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
/** On a phone the arrows and the label are one pill */
const slim = "max-lg:h-11 max-lg:w-9 max-[23.4rem]:w-7 max-lg:rounded-full max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none";
const cell = "flex h-11 items-center justify-center rounded-md text-[15px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10";

/** A month of days. One tap for a day or a week, two for a range */
function Days({ kind, v, pick }: { kind: Kind; v: Period; pick: (p: Period) => void }) {
  const at = v.to > H.LATEST ? H.LATEST : v.to, [m, setM] = React.useState(monthStart(at)), [a, setA] = React.useState(""), can = React.useMemo(() => new Set(H.all), [H.all]), f = (d: string, o: Intl.DateTimeFormatOptions) => fmtD(d, o);
  // a month with nothing to pick is stepped over
  const back = H.all.filter((d) => d < m).pop(), on = H.all.find((d) => d > monthEnd(m)), lead = (new Date(m + "T12:00:00Z").getUTCDay() + 6) % 7, n = Number(monthEnd(m).slice(8)), days = Array.from({ length: n }, (_, i) => addDays(m, i));
  const ok = (d: string) => (kind === "week" ? !!lastIn(holding("week", d), H.all) : can.has(d)), sel: [string, string] = kind === "range" && a ? [a, a] : v.k === kind ? [v.from, v.to] : ["", ""], edge = (d: string) => d === sel[0] || d === sel[1];
  const tap = (d: string) => { if (kind !== "range") return pick(holding(kind, d)); if (!a) return setA(d); pick({ k: "range", from: a < d ? a : d, to: a < d ? d : a }); };
  return <div>
    <div className="mb-1 flex items-center justify-between"><IconButton icon="chevron-right" label="Previous month" className="[&_svg]:rotate-180 max-lg:size-11" disabled={!back} onClick={() => back && setM(monthStart(back))} /><b className="text-[15px] font-medium text-foreground">{f(m, { month: "long", year: "numeric" })}</b><IconButton icon="chevron-right" label="Next month" className="max-lg:size-11" disabled={!on} onClick={() => on && setM(monthStart(on))} /></div>
    {kind === "range" ? <p role="status" className="pb-1 text-center text-[14px] text-muted-foreground">{a ? mdY(a) + " to ... Tap the last day" : "Tap the first day, then the last"}</p> : null}
    <div className="grid grid-cols-7 gap-y-0.5 text-center">{["M", "T", "W", "T", "F", "S", "S"].map((x, i) => <span key={i} className="pb-1 text-[13px] text-fu-axis">{x}</span>)}{Array.from({ length: lead }, (_, i) => <span key={"b" + i} />)}
      {days.map((d) => { const is = d >= sel[0] && d <= sel[1], end = is && (edge(d) || kind === "day"), yes = ok(d); return <button key={d} type="button" disabled={!yes} data-day={d} aria-label={kind === "week" ? "The week of " + f(weekStart(d), { weekday: "long", month: "long", day: "numeric" }) + ", " + wd(d, "long") + " the " + Number(d.slice(8)) : f(d, { weekday: "long", month: "long", day: "numeric" })} aria-pressed={is} onClick={() => tap(d)} className={cn(cell, end ? "bg-foreground font-medium text-card" : is ? "rounded-none bg-fu-selected text-foreground" : yes ? "text-foreground hover:bg-accent" : "text-fu-faint opacity-50")}>{Number(d.slice(8))}</button>; })}</div>
  </div>;
}
/** Twelve months of one year */
function Months({ v, pick }: { v: Period; pick: (p: Period) => void }) {
  const years = Array.from(new Set(H.all.map((d) => d.slice(0, 4)))), [y, setY] = React.useState((v.to > H.LATEST ? H.LATEST : v.to).slice(0, 4)), i = years.indexOf(y);
  return <div><div className="mb-2 flex items-center justify-between"><IconButton icon="chevron-right" label="Previous year" className="[&_svg]:rotate-180 max-lg:size-11" disabled={i <= 0} onClick={() => setY(years[i - 1])} /><b className="text-[15px] font-medium tabular-nums text-foreground">{y}</b><IconButton icon="chevron-right" label="Next year" className="max-lg:size-11" disabled={i < 0 || i >= years.length - 1} onClick={() => setY(years[i + 1])} /></div>
    <div className="grid grid-cols-3 gap-1.5">{MONTHS.map((mm) => { const p = holding("month", y + "-" + mm + "-01"), yes = !!lastIn(p, H.all), is = sameP(v, p), part = yes ? view(p, H.all).partial : null; return <button key={mm} type="button" disabled={!yes} data-month={y + "-" + mm} aria-pressed={is} aria-label={fmtD(p.from, { month: "long", year: "numeric" }) + (part ? ", " + part : "")} onClick={() => pick(p)} className={cn("flex h-12 flex-col items-center justify-center rounded-md text-[15px] leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring", is ? "bg-foreground font-medium text-card" : yes ? "text-foreground hover:bg-accent" : "text-fu-faint opacity-50")}>{fmtD(p.from, { month: "short" })}{part ? <span className={cn("text-[13px] tabular-nums", is ? "" : "text-muted-foreground")}>{part}</span> : null}</button>; })}</div></div>;
}
function Panel({ v, can, close }: { v: Period; can: Kind[]; close: () => void }) {
  const [kind, setKind] = React.useState<Kind>(v.k), says = only(can), gap = gapLine(), full = v.k === "month" || v.k === "week" ? holding(v.k, v.from) : v, pick = (p: Period) => { setPeriod(p); close(); };
  const Q = quick(H.LATEST, H.FROM, today()).filter((x) => can.includes(x.p.k) && lastIn(x.p, H.all));
  return <div className="flex flex-col gap-3">
    <div role="group" aria-label="Show by" className="grid grid-cols-4 rounded-sm bg-secondary p-0.5">{KINDS.map(([k, l]) => { const on = kind === k, yes = can.includes(k); return <button key={k} type="button" aria-pressed={on} disabled={!yes} onClick={() => setKind(k)} className={cn("h-10 rounded-[6px] text-[15px] font-medium max-lg:h-11", on ? "border border-border bg-card text-foreground shadow-fu-card" : yes ? "text-muted-foreground hover:text-fu-body" : "text-fu-faint opacity-50")}>{l}</button>; })}</div>
    {says ? <p data-only className="-mt-1 text-[14px] text-muted-foreground">{says} on this page</p> : null}
    {Q.length > 1 || (Q[0] && !sameP(Q[0].p, full)) ? <div role="group" aria-label="Quick picks" className="flex flex-wrap gap-1.5">{Q.map((x) => <button key={x.l} type="button" aria-pressed={sameP(x.p, full)} onClick={() => pick(x.p)} className={cn("h-11 whitespace-nowrap rounded-full border px-3 text-[14px] lg:h-9", sameP(x.p, full) ? "border-foreground bg-foreground text-card" : "border-input text-foreground hover:bg-accent")}>{x.l}</button>)}</div> : null}
    <div className="border-t border-border pt-3">{kind === "month" ? <Months v={full} pick={pick} /> : <Days key={kind} kind={kind} v={full} pick={pick} />}</div>
    {gap && kind !== "month" ? <p data-gap className="text-[13px] leading-snug text-muted-foreground">{gap}</p> : null}
    <p className="text-[13px] text-muted-foreground">On file from {md(H.FROM)}, {H.FROM.slice(0, 4)} to {md(H.LATEST)}, {H.LATEST.slice(0, 4)}</p>
  </div>;
}
export function PeriodPick() {
  useS(); const [open, setOpen] = React.useState(false), box = React.useRef<HTMLDivElement>(null), can = canNow() || ["day"] as Kind[], phone = typeof innerWidth === "number" && innerWidth < 1024;
  React.useEffect(() => { if (!open || phone) return; const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; document.addEventListener("pointerdown", out); document.addEventListener("keydown", esc); return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); }; }, [open, phone]);
  if (!H.LATEST) return null;
  const v = view(S.per, H.all, can), word = v.k === "range" ? "dates" : v.k, panel = <Panel v={v} can={can} close={() => setOpen(false)} />;
  return <div ref={box} data-period={v.k} className="relative flex items-center gap-1 max-lg:gap-0 max-lg:rounded-full max-lg:border max-lg:border-input max-lg:bg-card"><IconButton icon="chevron-right" label={"Previous " + word} className={cn("[&_svg]:rotate-180", slim)} disabled={!stepTo(v, -1)} onClick={() => stepPeriod(v, -1)} />
    <button type="button" aria-label={"Pick the days, " + v.label + " is showing"} aria-expanded={open} onClick={() => setOpen(!open)} className={cn("flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-input bg-card pl-3 pr-3.5 text-[15px] font-medium leading-none tabular-nums text-foreground hover:bg-accent max-lg:h-11 max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:px-0.5", v.short.length > 18 && "max-lg:text-[13px]", open && "lg:bg-accent")}><Icon name="calendar" size={17} className="text-muted-foreground max-lg:hidden" /><span className="max-lg:hidden">{v.label}</span><span className="lg:hidden">{v.short.length > 18 ? /* a stretch over New Year: two short lines, so the stores beside it stay readable */ <><span className="block">{v.short.split(" to ")[0]} to</span><span className="mt-0.5 block">{v.short.split(" to ")[1]}</span></> : v.short}</span></button>
    <IconButton icon="chevron-right" label={"Next " + word} className={slim} disabled={!stepTo(v, 1)} onClick={() => stepPeriod(v, 1)} />
    {phone ? <Drawer open={open} onClose={() => setOpen(false)} title="Which days">{panel}</Drawer> : open ? <div role="dialog" aria-label="Which days" className="absolute left-0 top-[calc(100%+8px)] z-40 w-[348px] rounded-xl border border-border bg-popover p-4 shadow-fu-overlay animate-in fade-in-0 zoom-in-95 duration-150">{panel}</div> : null}</div>;
}
/** One quiet line under the top bar when the page shows something near what was picked, not the pick itself */
/** On a screen whose numbers need weeks, with one day picked: how far back it looks, and why */
export function SlowPick() { useS(); const s = slowNow(); if (!s) return null; const O: [number, string][] = (s.day ? [[1, "1 day"] as [number, string]] : []).concat(LENGTHS), at = O.find((x) => x[0] === s.n) || O[0];
  return <div data-slow className="no-print flex items-center gap-x-3 border-b border-border bg-card px-4 py-1.5 sm:px-6"><Seg className="max-sm:[&_button]:px-2 max-[23.4rem]:[&_button]:px-1" o={O.map((x) => x[1])} v={at[1]} on={(x) => setSlow(O.find((q) => q[1] === x)![0])} /><Info t="how far back this looks" b={[s.why + ".", "With one day picked at the top, this page looks back from it. Pick a week, a month or your own dates and it shows exactly those."]} className="-ml-1 max-[23.4rem]:hidden sm:hidden" /><p className="text-[14px] leading-snug text-muted-foreground max-sm:hidden">{s.why}</p></div>; }
export function Instead() { useS(); const v = H.LATEST ? view(S.per, H.all, canNow() || ["day"]) : null; return v?.instead ? <p role="status" data-instead className="no-print border-b border-border bg-fu-track px-4 py-2 text-[14px] leading-snug text-fu-body sm:px-6">{v.instead}</p> : null; }
