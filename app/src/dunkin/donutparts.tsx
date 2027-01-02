// Three small pieces the donut pages share: a row that opens something most people don't need, the same for whole cards, and store names that wrap in a grid of boxes.
import * as React from "react";
import { Card, Info, Insight, type Sort, type Why } from "@/components/kit";
import { Icon, type IconName } from "@/components/ui/icons";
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
/** Around a Heat with stores down the side: long names take two lines instead of being cut */
export const Names = ({ children }: { children: React.ReactNode }) => <div className="[&_.truncate]:line-clamp-2 [&_.truncate]:whitespace-normal [&_.truncate]:text-[13px] [&_.truncate]:leading-tight">{children}</div>;
/** A box tall enough for a thumb on a phone */
export const boxH = () => (innerWidth >= 640 ? 32 : 44);
/** Rows in the order of the heading that was tapped. An unknown heading keeps the order they came in, and an empty value always goes last */
export function sorted<R, K extends string>(rows: R[], by: Sort<K>, at: Partial<Record<K, (r: R) => number | string | null | undefined>>): R[] {
  const f = at[by.k]; if (!f) return rows;
  return rows.slice().sort((a, b) => { const x = f(a), y = f(b); return x == null ? (y == null ? 0 : 1) : y == null ? -1 : (typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y)) * by.d; });
}
