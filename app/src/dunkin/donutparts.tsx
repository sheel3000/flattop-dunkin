// Small pieces the donut pages share: a row that opens something most people don't need, the same for whole cards, the arrows that step through days or stores, and rows in the order of a heading.
import * as React from "react";
import { Card, Info, Insight, type Sort, type Why } from "@/components/kit";
import { Icon, type IconName } from "@/components/ui/icons";
import type { By } from "@/dunkin/between";
import { fmtD, md } from "@/dunkin/core";
import { Tags } from "@/dunkin/parts2";
import { cn } from "@/lib/utils";

/** A card of rows, each one closed until it is asked for. What is inside a row is only drawn once it is open */
export const Tucked = ({ children }: { children: React.ReactNode }) => <Card className="overflow-hidden py-1 sm:py-1.5">{children}</Card>;
/** One row of it. table: what opens runs to the card's edges, as every other table does */
export const Tuck = ({ icon, t, sub, v, tags, info, table, children }: { icon?: IconName; t: string; sub?: string; /** how many, or the number that matters */ v?: React.ReactNode; /** what changes how the numbers inside are read */ tags?: React.ReactNode; info?: Why[]; table?: boolean; children: React.ReactNode }) => <Insight icon={icon} t={t} sub={sub} v={v}>
  {tags || info ? <div className="mb-3 flex flex-wrap items-center gap-1.5">{tags}{info ? <Info t={t} b={info} className="-my-1" /> : null}</div> : null}{table ? <div className="-mx-4 sm:-mx-5">{children}</div> : children}</Insight>;
/** The same row for whole cards: they open under it, never inside it */
export function Reveal({ icon, t, sub, start, children }: { icon: IconName; t: string; sub?: string; start?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(!!start); React.useEffect(() => { if (start) setOpen(true); }, [start]);
  return <><Card className="py-1 sm:py-1.5"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-mx-2 flex w-[calc(100%+16px)] min-w-0 items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-accent"><span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name={icon} size={18} /></span><span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{t}</b>{sub ? <span className="block text-[14px] leading-snug text-muted-foreground">{sub}</span> : null}</span><Icon name="chevron-down" size={18} className={cn("shrink-0 text-fu-faint transition-transform", open && "rotate-180")} /></button></Card>{open ? children : null}</>;
}
/** One step back or on, big enough for a thumb */
export const Arrow = ({ d, l, off, on }: { d: 1 | -1; /** what it goes to, for a screen reader */ l: string; off?: boolean; on: () => void }) => <button type="button" aria-label={l} disabled={off} onClick={on} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-card text-fu-body hover:bg-accent disabled:opacity-35"><Icon name="chevron-right" size={18} className={d < 0 ? "rotate-180" : ""} /></button>;
/** A stretch of bars by name: "Dec 25 to Dec 31", "Weeks of Nov 2 to Dec 28", "Mar 2026 to Dec 2026" */
export const stretchName = (by: By, a: string, z: string) => { const one = (d: string) => (by === "month" ? fmtD(d, { month: "short", year: "numeric" }) : md(d)); return (by === "week" ? a === z ? "Week of " : "Weeks of " : "") + one(a) + (a === z ? "" : " to " + one(z)); };
/** The days a grid shows, by name, between the arrows that move it. The last stretch is the latest */
export const Stretch = ({ at, of, t, what, on, className }: { at: number; of: number; /** "Dec 25 to Dec 31" */ t: string; /** "days", "months" */ what: string; on: (at: number) => void; className?: string }) => <div className={cn("flex items-center justify-between gap-3", className)}><span aria-live="polite" className="min-w-0 text-[15px] font-medium text-foreground">{t}</span>{of > 1 ? <span className="flex shrink-0 gap-2"><Arrow d={-1} l={"Earlier " + what} off={at < 1} on={() => on(at - 1)} /><Arrow d={1} l={"Later " + what} off={at >= of - 1} on={() => on(at + 1)} /></span> : null}</div>;
/** Rows in the order of the heading that was tapped. An unknown heading keeps the order they came in, and an empty value always goes last */
export function sorted<R, K extends string>(rows: R[], by: Sort<K>, at: Partial<Record<K, (r: R) => number | string | null | undefined>>): R[] {
  const f = at[by.k]; if (!f) return rows;
  return rows.slice().sort((a, b) => { const x = f(a), y = f(b); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * by.d; });
}
