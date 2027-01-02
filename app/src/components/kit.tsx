// The few layout pieces every page shares, on Ingot's tokens and primitives.
import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { Icon, type IconName } from "@/components/ui/icons";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Spark } from "@/components/charts";
import { host } from "@/lib/host";
import { CheckCtx, PlaceCtx, Places, TabLine } from "@/components/places";
const go = (p: string, s?: string) => host.go(p, s), set = (x: any) => host.set(x);

/** What sits behind an "i": plain lines, or a pair of a small heading and its line. Empty ones are left out, so a line can be written as a condition */
export type Why = string | [string, string] | false | null | undefined;
/** The longest a line under a title should be. Anything more belongs behind the "i" */
export function Page({ title, sub, info, tags, right, tabs, children }: { title: React.ReactNode; /** one short line */ sub?: React.ReactNode; /** the rest of it, behind an "i" next to the title */ info?: Why[]; tags?: React.ReactNode; right?: React.ReactNode; tabs?: React.ReactNode; children: React.ReactNode }) {
  // in a group the page goes by the group's name, and its tabs are the group's
  const here = React.useContext(PlaceCtx), name = here && typeof title === "string" && here.was.includes(title) ? here.title : title, check = React.useContext(CheckCtx);
  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-4 pb-28 pt-5 sm:px-6 lg:pb-12 lg:pt-7">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[260px]"><div className="flex items-center gap-1"><h1 className="min-w-0 text-[30px] font-medium leading-tight tracking-[-0.03em] text-foreground sm:text-[30px]">{name}</h1>{info ? <Info t={typeof title === "string" ? title : "this page"} b={info} /> : null}</div>{sub ? <p className="mt-1 max-w-[125ch] text-pretty text-[15px] leading-snug text-muted-foreground">{sub}</p> : null}{tags || check ? <div className="mt-2 flex flex-wrap gap-1.5">{check}{tags}</div> : null}</div>
        {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
      </header>
      {tabs || (here ? <Places here={here} /> : null)}{children}
    </div>
  );
}
/** With p-0 (a table that runs edge to edge) the heading keeps the card's own padding by itself, so a title can never touch the edge. app/test/edges.ts measures it on every screen. */
/** A card: a short title, at most one short line under it, tags for what changes how a number is read, and the full story behind the "i" */
export function Card({ title, say, sub, tags, right, info, about, className, body, children, ...p }: Omit<React.ComponentProps<"section">, "title"> & { title?: React.ReactNode; /** the takeaway, worked out from the rows (components/takeaway.ts): it takes the big line and the title goes small above it. null keeps the plain title */ say?: string | null | false; /** one line, about 60 characters */ sub?: React.ReactNode; /** <Tag>, kept in sight */ tags?: React.ReactNode; right?: React.ReactNode; info?: Why[]; /** what the "i" is called when the title isn't plain words */ about?: string; body?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-fu-card sm:p-5", className)} {...p}>
      {title ? <CardHead title={title} say={say} sub={sub} tags={tags} right={right} info={info} about={about} className={/(^|\s)p-0(\s|$)/.test(className || "") ? "p-4 sm:px-5" : "mb-3"} /> : null}
      <div className={cn("flex min-h-0 flex-1 flex-col", body)}>{children}</div>
    </section>
  );
}
/** The top of a card on its own, for a card whose table runs edge to edge (Card with p-0): give it className="p-4 sm:px-5" */
export function CardHead({ title, say, sub, tags, right, info, about, className }: { title: React.ReactNode; say?: string | null | false; sub?: React.ReactNode; tags?: React.ReactNode; right?: React.ReactNode; info?: Why[]; about?: string; className?: string }) {
  return <div className={cn("flex flex-wrap items-start justify-between gap-x-3 gap-y-2", className)}>
    <div className="min-w-0 flex-1 basis-[min(55%,15rem)]"><h2 className={cn("text-wrap font-medium", say ? "text-[14px] leading-[1.35] text-muted-foreground" : "text-[17px] leading-[1.4] tracking-[-0.015em] text-foreground")}>{title}{info ? <span className="inline-flex align-middle"><Info t={about || (typeof title === "string" ? title : "this card")} b={info} className="-my-1.5 ml-0.5" /></span> : null}</h2>{say ? <p data-say className="mb-0.5 text-balance text-[18px] font-medium leading-[1.3] tracking-[-0.015em] text-foreground">{say}</p> : null}{sub || tags ? <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", tags && "mt-0.5")}>{sub ? <p className="text-[14px] leading-snug text-muted-foreground">{sub}</p> : null}{tags}</div> : null}</div>
    {right ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{right}</div> : null}
  </div>;
}
/** Two or three words that change how a number is read: "Partial month", "Oracle only", "Estimate". Gray: said, not judged */
export const Tag = ({ icon, children, className }: { icon?: IconName; children: React.ReactNode; className?: string }) => <span data-tag className={cn("inline-flex min-h-6 items-center gap-1.5 rounded-full bg-fu-track px-2.5 py-0.5 text-[13px] font-medium leading-tight text-fu-body", className)}>{icon ? <Icon name={icon} size={13} className="shrink-0 text-muted-foreground" /> : null}{children}</span>;
/** The quiet link in a card's corner: "See all", "By store" */
export const See = ({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; /** the full name for a screen reader when the words are short */ label?: string }) => <button type="button" aria-label={label} onClick={onClick} className="-my-1 -mr-2 inline-flex h-9 items-center gap-0.5 whitespace-nowrap rounded-full pl-3 pr-1.5 text-[14px] font-medium text-fu-body transition-colors hover:bg-accent hover:text-foreground">{children}<Icon name="chevron-right" size={16} className="text-fu-faint" /></button>;
/** A heading that sorts its column */
export type Sort<K extends string> = { k: K; d: 1 | -1 };
export function SortTh<K extends string>({ f, l, first = -1, by, on, c, left }: { f: K; l: string; first?: 1 | -1; by: Sort<K>; on: (s: Sort<K>) => void; c?: string; left?: boolean }) {
  const is = by.k === f, arrow = <Icon name="chevron-down" size={14} className={cn(!is && "opacity-0", is && by.d > 0 && "rotate-180")} />;
  return <th scope="col" aria-sort={is ? (by.d < 0 ? "descending" : "ascending") : undefined} className={cn("px-2 py-0 font-medium", left ? "text-left" : "text-right", c)}><button type="button" onClick={() => on({ k: f, d: is ? (-by.d as 1 | -1) : first })} className={cn("inline-flex h-11 items-center gap-0.5 whitespace-nowrap hover:text-foreground", is && "text-foreground")}>{left ? null : arrow}{l}{left ? arrow : null}</button></th>;
}
/** Explanations live behind this, not on the page */
export const Info = ({ t, b, className }: { t: string; b: Why[]; className?: string }) => <button type="button" aria-label={"About " + t} onClick={(e) => { e.stopPropagation(); set({ info: { t, b: b.filter(Boolean) } }); }} className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-fu-faint hover:bg-accent hover:text-foreground", className)}><Icon name="info" size={17} /></button>;
export const Seg = ({ o, v, on, className }: { o: string[]; v: string; on: (v: string) => void; className?: string }) => <div className={cn("no-bar max-w-full overflow-x-auto max-sm:[&_button]:px-2.5 max-[23.4rem]:[&_button]:px-2 max-[23.4rem]:[&_button]:text-[14px]", className)}><SegmentedControl options={o} value={v} onChange={on} /></div>;

export type Tab = { k: string; l: string; n?: number };
/** The parts of a page, in one row that scrolls sideways on a phone. Where the page sits in a group (nav.ts), the group's tabs are drawn instead and these only lend their counts */
export function SubTabs({ page, tabs, cur }: { page: string; tabs: Tab[]; cur: string }) {
  const here = React.useContext(PlaceCtx);
  return here ? <Places here={here} page={page} own={tabs} /> : <TabLine items={tabs.map((t) => ({ ...t, on: cur === t.k, run: () => go(page, t.k) }))} />;
}
/** One pill you can turn on: every filter and every wrapped choice uses this */
export const Chip = ({ on, n, onClick, children }: { on: boolean; n?: number; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[14px] font-medium transition-colors", on ? "border-foreground bg-foreground text-card" : "border-input bg-card text-fu-body hover:bg-accent")}>{children}{n == null ? null : <span className={cn("tabular-nums", on ? "opacity-70" : "text-muted-foreground")}>{n}</span>}</button>;
export const Chips = ({ o, v, on, label, n }: { o: string[]; v: string; on: (v: string) => void; label?: string; n?: (x: string) => number }) => <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{o.map((x) => <Chip key={x} on={v === x} n={n?.(x)} onClick={() => on(x)}>{x}</Chip>)}</div>;
/** One of many, with arrows either side */
export const Pager = ({ at, of, on, what }: { at: number; of: number; on: (step: 1 | -1) => void; what: string }) => { const B = ({ d }: { d: 1 | -1 }) => <button type="button" aria-label={(d < 0 ? "Previous " : "Next ") + what} disabled={of < 2} onClick={() => on(d)} className="flex h-11 w-9 items-center justify-center rounded-full text-fu-body hover:bg-accent disabled:opacity-40 sm:size-9"><Icon name="chevron-right" size={18} className={d < 0 ? "rotate-180" : ""} /></button>; return <span className="flex shrink-0 items-center">{B({ d: -1 })}<span className="min-w-[44px] text-center text-[14px] tabular-nums text-muted-foreground">{at + 1} of {of}</span>{B({ d: 1 })}</span>; };
/** Right-hand panel on a laptop, bottom sheet on a phone */
export function Drawer({ open, onClose, title, sub, children, foot, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}><D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-fu-scrim data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content aria-describedby={undefined} className={cn("fixed z-50 flex flex-col bg-popover text-fu-body shadow-fu-overlay outline-none data-[state=open]:animate-in data-[state=open]:duration-200", "inset-x-0 bottom-0 max-h-[90dvh] pb-[var(--nb)] sm:pb-0 rounded-t-[22px] data-[state=open]:slide-in-from-bottom-8 data-[state=open]:fade-in-0", "sm:bottom-[calc(12px+var(--nb))] sm:top-3 sm:left-auto sm:right-3 sm:max-h-none sm:rounded-xl sm:border sm:border-border sm:data-[state=open]:slide-in-from-right-8", wide ? "sm:w-[600px]" : "sm:w-[460px]")}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-4"><div className="min-w-0"><D.Title className="text-[21px] font-medium tracking-[-0.02em] text-foreground">{title}</D.Title>{sub ? <p className="text-[15px] text-muted-foreground">{sub}</p> : null}</div>
          <D.Close aria-label="Close" className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-accent"><Icon name="x" size={20} /></D.Close></div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">{children}</div>
        {foot ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{foot}</div> : null}
      </D.Content></D.Portal></D.Root>
  );
}
export const Stat = ({ l, v, d, bad, className }: { l: React.ReactNode; v: React.ReactNode; d?: React.ReactNode; bad?: boolean; className?: string }) => <div className={cn("min-w-0", className)}><p className="text-[14px] text-muted-foreground">{l}</p><p className={cn("text-[21px] font-medium leading-tight tracking-[-0.025em] tabular-nums", bad ? "text-fu-negative-text" : "text-foreground")}>{v}</p>{d ? <p className="text-[14px] text-muted-foreground">{d}</p> : null}</div>;
/** A number in its own small box: the value, its change, a few words, and a tiny line of how it has run. Red only when it needs a look. With onClick it is a button, ringed when it is the one picked */
export function Tile({ l, v, d, chg, trend, trendL, bad, on, onClick, className }: { l: React.ReactNode; v: React.ReactNode; /** a few words under it */ d?: React.ReactNode; /** <Move> or <Chg> */ chg?: React.ReactNode; /** the last days or months, oldest first */ trend?: (number | null)[]; /** what the tiny line covers, under it: "Last 14 days" */ trendL?: string; bad?: boolean; on?: boolean; onClick?: () => void; className?: string }) {
  const C: any = onClick ? "button" : "div", T = (trend || []).filter((x): x is number => x != null);
  return <C type={onClick ? "button" : undefined} aria-pressed={onClick ? !!on : undefined} onClick={onClick} className={cn("flex min-w-0 flex-col rounded-[12px] px-3 py-2.5 text-left", bad ? "bg-fu-negative-soft" : "bg-fu-track", onClick && "transition-colors hover:bg-fu-selected", on && "ring-2 ring-[var(--fu-blue)]", className)}>
    <span className="block text-[14px] leading-snug text-muted-foreground">{l}</span><span className={cn("block text-[21px] font-medium leading-tight tracking-[-0.025em] tabular-nums", bad ? "text-fu-negative-text" : "text-foreground")}>{v}</span>
    {d || chg ? <span className="mt-0.5 flex min-h-6 flex-wrap items-center gap-x-1.5 text-[14px] leading-snug text-muted-foreground [&_[data-chg]]:bg-transparent [&_[data-chg]]:px-0">{chg}{d}</span> : null}
    {T.length > 2 ? <span className="mt-auto block pt-1.5"><Spark fluid v={T} w={120} h={26} />{trendL ? <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{trendL}</span> : null}</span> : null}</C>;
}
/** Tiles side by side: two across on a phone, up to six on a laptop. A row is never left with one wide hole */
export const Tiles = ({ children, n, className }: { children: React.ReactNode; /** how many across on a laptop */ n?: 2 | 3 | 4 | 5 | 6; className?: string }) => { const c = n || Math.min(6, Math.max(2, React.Children.toArray(children).length)); return <div className={cn("grid grid-cols-2 gap-2", c === 3 ? "md:grid-cols-3" : c === 4 ? "md:grid-cols-4" : c === 5 ? "md:grid-cols-5" : c === 6 ? "md:grid-cols-3 xl:grid-cols-6" : "", React.Children.toArray(children).length % 2 && "max-md:[&>*:last-child]:col-span-2", className)}>{children}</div>; };
/** The one number a card is about, big, with its change beside it and a few words under it */
export const Big = ({ l, v, chg, d, className }: { l?: React.ReactNode; v: React.ReactNode; chg?: React.ReactNode; d?: React.ReactNode; className?: string }) => <div className={cn("min-w-0", className)}>{l ? <p className="text-[14px] text-muted-foreground">{l}</p> : null}<p className="flex flex-wrap items-baseline gap-x-2.5"><b className="text-[30px] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground">{v}</b>{chg}</p>{d ? <p className="text-[14px] leading-snug text-muted-foreground">{d}</p> : null}</div>;
/** One thing found: what, in a few words, its dollars, and a way in. With children it opens in place instead of leaving */
export function Insight({ icon, t, sub, v, vsub, tag, tone, onClick, children }: { icon?: IconName; t: React.ReactNode; sub?: React.ReactNode; /** the dollars */ v?: React.ReactNode; /** a word under the dollars: "a week" */ vsub?: React.ReactNode; tag?: React.ReactNode; tone?: "bad" | "good"; onClick?: () => void; children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false), folds = !!children, C: any = folds || onClick ? "button" : "div";
  return <div className="border-t border-border first:border-t-0"><C type={folds || onClick ? "button" : undefined} aria-expanded={folds ? open : undefined} onClick={folds ? () => setOpen(!open) : onClick} className={cn("-mx-2 flex w-[calc(100%+16px)] min-w-0 items-center gap-3 rounded-md px-2 py-3 text-left", (folds || onClick) && "transition-colors hover:bg-accent")}>
    {icon ? <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px]", tone === "bad" ? "bg-fu-negative-soft text-fu-negative-text" : tone === "good" ? "bg-fu-positive-soft text-fu-positive-text" : "bg-fu-track text-fu-body")}><Icon name={icon} size={18} /></span> : null}
    <span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{t}</b>{sub ? <span className="block text-[14px] leading-snug text-muted-foreground">{sub}</span> : null}{tag ? <span className="mt-1 flex flex-wrap gap-1.5">{typeof tag === "string" ? <Tag>{tag}</Tag> : tag}</span> : null}</span>
    {v != null ? <span className="shrink-0 text-right"><b className={cn("block text-[15px] font-medium tabular-nums", tone === "bad" ? "text-fu-negative-text" : "text-foreground")}>{v}</b>{vsub ? <span className="block text-[13px] text-muted-foreground">{vsub}</span> : null}</span> : null}
    {folds || onClick ? <Icon name={folds ? "chevron-down" : "chevron-right"} size={18} className={cn("-ml-1 shrink-0 text-fu-faint transition-transform", open && "rotate-180")} /> : null}</C>
    {folds && open ? <div className="pb-4">{children}</div> : null}</div>;
}
/** Something long that most people don't need, closed until it is asked for. What is inside is only drawn once open */
export function Fold({ l, n, start, children }: { l: string; /** how many are inside */ n?: number; start?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(!!start);
  return <div className="border-t border-border"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2 text-left text-[15px] font-medium text-fu-body hover:text-foreground"><span className="flex-1">{l}</span>{n == null ? null : <span className="text-[14px] font-normal tabular-nums text-muted-foreground">{n}</span>}<Icon name="chevron-down" size={18} className={cn("shrink-0 text-fu-faint transition-transform", open && "rotate-180")} /></button>{open ? <div className="pb-2 pt-1">{children}</div> : null}</div>;
}
/** A change, colored by whether it is good news */
export const Chg = ({ v, t, good = "up", className }: { v: number | null; t: string; good?: "up" | "down"; className?: string }) => (v == null ? <span className="text-[14px] text-muted-foreground">New store</span> : <span data-chg className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap text-[14px] font-medium tabular-nums", Math.abs(v) < 0.05 ? "text-fu-body" : v > 0 === (good === "up") ? "text-fu-positive-text" : "text-fu-negative-text", className)}><svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" className={v < 0 ? "rotate-180" : ""}><path d="M4 1.2 L7.2 6.4 H0.8 Z" fill="currentColor" /></svg>{t}</span>);
/** A status in a list. Only the ones that need somebody get a badge; the rest are plain words */
export const Status = ({ v, children }: { v?: string; children: React.ReactNode }) => (v === "destructive" || v === "warning" ? <Badge variant={v}>{children}</Badge> : <span className="text-[15px] font-normal text-muted-foreground">{children}</span>);
export const Key = ({ items }: { items: [string, string, ("line" | "dash" | "dots" | "box")?][] }) => <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground">{items.map(([c, l, kind]) => <span key={l} className="inline-flex items-center gap-1.5"><i className={kind === "line" ? "h-3.5 w-[3px] rounded-full" : kind === "dash" ? "w-4 border-t-2 border-dashed" : kind === "dots" ? "h-[2px] w-[19px]" : "size-2.5 rounded-[3px]"} style={kind === "dash" ? { borderColor: c } : kind === "dots" ? { background: "repeating-linear-gradient(90deg, " + c + " 0 5px, transparent 5px 7px)" } : { background: c }} />{l}</span>)}</div>;
/** What the colors and lines of a chart mean */
export const Legend = Key;
export function Row({ icon, title, sub, right, onClick, on, tone, children }: { icon?: IconName; title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; onClick?: () => void; on?: boolean; tone?: "bad" | "good"; children?: React.ReactNode }) {
  const C: any = onClick ? "button" : "div";
  return (
    <C type={onClick ? "button" : undefined} onClick={onClick} className={cn("flex w-full min-w-0 items-center gap-3 rounded-md px-2 py-2.5 text-left", onClick && "transition-colors hover:bg-accent", on && "bg-fu-selected")}>
      {icon ? <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-md", tone === "bad" ? "bg-fu-negative-soft text-fu-negative-text" : tone === "good" ? "bg-fu-positive-soft text-fu-positive-text" : "bg-secondary text-fu-body")}><Icon name={icon} size={20} /></span> : null}
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium text-foreground">{title}</span>{sub ? <span className="block text-[14px] text-muted-foreground">{sub}</span> : null}{children}</span>
      {right != null ? <span className="shrink-0 text-right text-[15px] font-medium tabular-nums text-foreground">{right}</span> : null}
      {onClick ? <Icon name="chevron-right" size={18} className="-ml-1 shrink-0 text-fu-faint" /> : null}
    </C>
  );
}
export const Empty = ({ icon = "check", t, s }: { icon?: IconName; t: string; s?: string }) => <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center"><span className="flex size-12 items-center justify-center rounded-full bg-fu-positive-soft text-fu-positive-text"><Icon name={icon} size={22} /></span><p className="text-[17px] font-medium text-foreground">{t}</p>{s ? <p className="text-[15px] text-muted-foreground">{s}</p> : null}</div>;
export function Slide({ l, v, on, min, max, step = 1, show }: { l: string; v: number; on: (v: number) => void; min: number; max: number; step?: number; show: string }) {
  return <label className="block"><span className="flex items-baseline justify-between gap-3"><span className="text-[15px] text-muted-foreground">{l}</span><b className="text-[17px] font-medium tabular-nums text-foreground">{show}</b></span><input type="range" className="fu" min={min} max={max} step={step} value={v} style={{ ["--p" as any]: ((v - min) / (max - min)) * 100 + "%" }} onChange={(e) => on(Number(e.target.value))} aria-valuetext={show} /></label>;
}
export const Two = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("grid gap-4 lg:grid-cols-2", className)}>{children}</div>;
export const Wide = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn("grid gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]", className)}>{children}</div>;
export function copy(t: string, done: () => void) { try { navigator.clipboard.writeText(t).then(done, done); } catch { done(); } }
