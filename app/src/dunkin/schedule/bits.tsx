// The small pieces the calendar views share: a role's color, the look of a shift, the quiet mark for something worth a look,
// a plus-and-minus stepper, a switch, and the line at the bottom that offers Undo. Grays and blues and the chart palette only: nothing is judged by color.
import * as React from "react";
import { BLUE, GRAY, PINK, YELLOW } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icons";
import { Info } from "@/components/kit";
import { md, mdY } from "@/dunkin/core";
import { TEST, type Warn } from "./model";

// ---- roles. Color tells roles apart and nothing else; the role is always also written
const VIOLET = "#7c5cff";
const ROLE: Record<string, string> = { crew: BLUE, "shift lead": VIOLET, opener: YELLOW, closer: PINK, baker: GRAY };
const MORE = [VIOLET, PINK, YELLOW, GRAY, BLUE];
/** A role's color. Somebody with no role, or not in the roster, is the plain blue */
export const roleColor = (role: string | null | undefined, all: string[] = []) => { const r = (role || "").trim().toLowerCase(); if (!r) return BLUE; if (ROLE[r]) return ROLE[r]; const at = all.findIndex((x) => x.toLowerCase() === r); return MORE[Math.max(0, at - 5) % MORE.length]; };
/** The fill, edge and stripe of a shift in a role's color, on the card's own background so it works light and dark */
export const shiftLook = (c: string, strong = false): React.CSSProperties => ({ background: "color-mix(in srgb, " + c + " " + (strong ? 30 : 20) + "%, var(--card))", boxShadow: "inset 3px 0 0 " + c, borderColor: "color-mix(in srgb, " + c + " " + (strong ? 60 : 44) + "%, var(--card))" });
export const Dot = ({ c, className }: { c: string; className?: string }) => <i aria-hidden="true" className={cn("inline-block size-2.5 shrink-0 rounded-[3px]", className)} style={{ background: c }} />;

/** The quiet mark on a shift or a name: a small ringed exclamation in the text color. What it means is in its label and in the list under the calendar */
export const Mark = ({ w, size = 15, className }: { w: Warn[] | undefined; size?: number; className?: string }) => {
  if (!w || !w.length) return null; const t = Array.from(new Set(w.map((x) => x.tag))).join(", ");
  return <span role="img" aria-label={t} title={t} data-mark className={cn("inline-flex shrink-0 text-foreground", className)}><svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><path d="M8 4.75v3.75" /><path d="M8 11.1v.05" /></svg></span>;
};
/** A few words in a gray pill: a role, "Minor", "Over 40" */
export const Tag = ({ children, strong, className }: { children: React.ReactNode; strong?: boolean; className?: string }) => <span className={cn("inline-flex h-[22px] max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[13px] font-medium leading-none", strong ? "border-foreground bg-card text-foreground" : "border-border bg-secondary text-fu-body", className)}>{children}</span>;

const Curve = ({ flip }: { flip?: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}><path d="M8.25 5.75 L4.25 9.75 L8.25 13.75" /><path d="M4.25 9.75 H14.25 A5.25 5.25 0 0 1 14.25 20.25 H11" /></svg>;
const round = "flex size-10 shrink-0 items-center justify-center rounded-full border border-input bg-card text-fu-body transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40";
export const UndoButton = ({ on, off }: { on: () => void; off: boolean }) => <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={off} onClick={on} className={round}><Curve /></button>;
export const RedoButton = ({ on, off }: { on: () => void; off: boolean }) => <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={off} onClick={on} className={round}><Curve flip /></button>;

/** Minus, the value, plus. Big enough for a thumb */
export function Stepper({ label, value, down, up, downOff, upOff, wide }: { label: string; value: React.ReactNode; down: () => void; up: () => void; downOff?: boolean; upOff?: boolean; wide?: boolean }) {
  const b = "flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-card text-foreground transition-colors hover:bg-accent active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40";
  return <div role="group" aria-label={label} className="flex items-center gap-2"><button type="button" aria-label={label + ", earlier or less"} disabled={downOff} onClick={down} className={b}><Icon name="minus" size={18} /></button>
    <output aria-live="polite" className={cn("text-center text-[19px] font-medium tabular-nums tracking-[-0.02em] text-foreground", wide ? "min-w-[116px]" : "min-w-[92px]")}>{value}</output>
    <button type="button" aria-label={label + ", later or more"} disabled={upOff} onClick={up} className={b}><Icon name="plus" size={18} /></button></div>;
}
export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200", on ? "bg-foreground" : "bg-fu-line-strong")}><i className={cn("block size-[22px] rounded-full bg-card shadow-fu-card transition-transform duration-200", on ? "translate-x-[23px]" : "translate-x-[3px]")} /></button>;

/** What was just done, with Undo beside it. Sits over the page for a few seconds, above the phone's tab bar */
export function Toast({ said, undo, redo, hush, lift }: { said: { t: string; n: number; can: "undo" | "redo" | "" } | null; undo: () => void; redo: () => void; hush: () => void; /** the main button sits under it on a phone */ lift?: boolean }) {
  React.useEffect(() => { if (!said) return; const id = setTimeout(hush, 7000); return () => clearTimeout(id); }, [said?.n]);
  if (!said) return null;
  return <div className={cn("no-print pointer-events-none fixed inset-x-0 z-40", lift ? "bottom-[calc(126px+env(safe-area-inset-bottom)+var(--nb))] sm:bottom-[calc(64px+env(safe-area-inset-bottom)+var(--nb))]" : "bottom-[calc(64px+env(safe-area-inset-bottom)+var(--nb))]", " flex justify-center px-3 lg:bottom-6 lg:left-[232px]")}>
    <div role="status" data-toast className="pointer-events-auto flex max-w-full select-none items-center gap-1 rounded-full bg-foreground py-1 pl-4 pr-1 text-[15px] text-card shadow-fu-overlay animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
      <span className="min-w-0 truncate py-1.5">{said.t}</span>
      {said.can ? <button type="button" onClick={said.can === "undo" ? undo : redo} className="h-9 shrink-0 rounded-full px-3 font-medium underline underline-offset-4 hover:bg-[color-mix(in_srgb,var(--card)_16%,transparent)]">{said.can === "undo" ? "Undo" : "Redo"}</button> : null}
      <button type="button" aria-label="Dismiss" onClick={hush} className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-[color-mix(in_srgb,var(--card)_16%,transparent)]"><Icon name="x" size={16} /></button></div></div>;
}
/** A part of the page whose numbers aren't in the database yet. Said once, plainly; everything around it keeps working */
export const NotSetUp = ({ what, className }: { what: string; className?: string }) => <p className={cn("rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body", className)}><b className="font-medium text-foreground">Not set up yet.</b> {what}</p>;
/** True on a screen that is touched, where a tap opens the editor and dragging is not the main way */
export const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export function useWide(min = 640) { const [w, setW] = React.useState(() => innerWidth >= min); React.useEffect(() => { const f = () => setW(innerWidth >= min); addEventListener("resize", f); return () => removeEventListener("resize", f); }, [min]); return w; }
/** Two strips that scroll sideways as one: the row of days or hours on top, which stays in view, and the rows under it */
export function useSync(): [React.RefObject<HTMLDivElement | null>, React.RefObject<HTMLDivElement | null>, () => void, /** the top strip was swiped */ () => void] {
  const head = React.useRef<HTMLDivElement>(null), body = React.useRef<HTMLDivElement>(null);
  const same = (from: typeof head, to: typeof head) => () => { if (from.current && to.current && Math.abs(to.current.scrollLeft - from.current.scrollLeft) > 1) to.current.scrollLeft = from.current.scrollLeft; };
  return [head, body, same(body, head), same(head, body)];
}
/** One line under the expected transactions: how the forecast did in the test, next to what this page planned on before */
export const HowGood = () => <p data-how-good className="flex items-center gap-1 pt-1 text-[14px] leading-snug text-muted-foreground"><span className="min-w-0">The expected number misses by {TEST.day.toFixed(1)}% on an average day. The old way missed by {TEST.dayBefore.toFixed(1)}%.</span><Info t="how good the forecast is" className="-my-1.5" b={[["The test", "Every store and day from " + md(TEST.from) + " to " + mdY(TEST.to) + ", worked out from only what was on file the Sunday each week started. The average miss, over or under."], ["Holidays and Christmas weeks", TEST.holiday.toFixed(1) + "%, before " + TEST.holidayBefore.toFixed(1) + "%."], ["By the hour", TEST.hour.toFixed(1) + "%, before " + TEST.hourBefore.toFixed(1) + "%. An hour holds about 20 transactions, so most of that is luck."], ["Snow", "Few snow days were in the test. Trust your own eyes before a storm."], ["Past 14 days", "A day further out than that has no forecast yet and shows the average of past weekdays, as before."]]} /></p>;
