// The week as the sheet its manager already keeps: a row a person, a column a day, the shift typed as text, with paste from a spreadsheet.
// Whatever is typed here is what is saved, letter for letter. And the same sheet on paper: one landscape page.
import * as React from "react";
import { createPortal } from "react-dom";
import { Card } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { fmtD, md, type Store } from "@/dunkin/core";
import { DAY3, DAYS, blankRow, h1, said, sheetDate, weekOf, type Cell, type Row } from "@/dunkin/schedule";
import { Mark, coarse } from "./bits";
import { plainNote } from "./draft";
import { cellText, shiftsIn } from "./model";
import { saveWeek } from "./picture";
import type { Ctx } from "./ctx";

const who = (r: Row, i: number) => r.n.trim() || "Line " + (i + 1) + ", no name";
/** What one cell was read as, under the box it was typed in */
function Read({ c }: { c: Cell }) {
  if (c.kind === "empty") return null;
  if (c.kind === "off") return <span>Off</span>;
  return <>{c.shifts.map((x, i) => <span key={i} className="block">{said({ ...c, shifts: [x] })}</span>)}{c.long ? <span className="block font-medium text-foreground">Long shift, check it</span> : null}{c.kind === "bad" ? <span className="block font-medium text-foreground">Not read{c.shifts.length ? ": " + c.bad.join(", ") : c.why && c.why !== "Can't read this" ? ": " + c.why.toLowerCase() : ""}</span> : null}</>;
}
/** A box on the sheet. It grows taller instead of cutting off what is typed, so a second shift sits on a second line. The unseen copy behind it sets the height. Safari on an iPhone or iPad insets the text of a box by about 3px a side, so there the copy's sides are that much wider and it never wraps later than the box does.
 *  16px on a phone, so tapping a box doesn't zoom the page */
function Box({ v, on, wrap, className, ...p }: { v: string; on: (v: string) => void; wrap?: string } & Omit<React.ComponentProps<"textarea">, "value" | "onChange">) {
  return <span data-v={v + " "} className={cn("grid min-w-0 text-[16px] leading-5 [overflow-wrap:anywhere] sm:text-[14px] after:invisible after:col-start-1 after:row-start-1 after:whitespace-pre-wrap after:border after:border-transparent after:px-1.5 after:py-[7px] after:content-[attr(data-v)] supports-[-webkit-touch-callout:none]:after:px-[9px]", wrap)}>
    <textarea rows={1} value={v} onChange={(e) => on(e.target.value.replace(/[\r\n]+/g, " "))} className={cn("col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden rounded-sm border border-input bg-card px-1.5 py-[7px] text-foreground outline-none placeholder:text-fu-faint focus-visible:border-foreground", className)} {...p} /></span>;
}
export const HOW = ["Type each shift the way you write it: 6am-11am, 5am-2pm, 4:30am-11am, 12pm-7pm.", "A time with no am or pm takes it from the other time: 1-7pm is 1 PM to 7 PM, and 11-7pm is 11 AM to 7 PM.", "A shift that ends the next morning, like 7pm-5am, counts past midnight.", "Two shifts in one day: put a comma or a slash between them, like 6am-11am, 4pm-9pm. The box grows to show both.", "OFF, a dash or an empty box means not working.", "Under each box is what it was read as. A box that wasn't read is marked and left out of the hours until it is fixed. Nothing you type is changed or dropped.", "A shift changed in the Week or Day view is written back here as plain text, like 6am-2pm. A box you never touch stays exactly as you typed it.", "Hours run from start to end. Breaks are not taken out."];

export function SheetView({ c, at, paste }: { c: Ctx; /** the box to put the cursor in when the sheet opens */ at: [number, number] | null; paste: (text: string) => void }) {
  const { rows, ds } = c, W = c.W, box = React.useRef<HTMLDivElement>(null);
  const focus = (i: number, j: number) => setTimeout(() => { const el = box.current?.querySelector('[data-at="' + i + ":" + j + '"]') as HTMLTextAreaElement | null; el?.focus(); el?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, 0);
  React.useEffect(() => { if (at) focus(at[0], at[1]); }, [at && at[0], at && at[1]]);
  const edit = (i: number, j: number, v: string) => c.act(rows.map((r, x) => (x !== i ? r : j < 0 ? { ...r, n: v } : { ...r, c: r.c.map((t, y) => (y === j ? v : t)) })), "Typed on the sheet", "type:" + i + ":" + j, true);
  const add = () => { c.act(rows.concat([blankRow()]), "Added a line"); focus(rows.length, -1); };
  const keys = (e: React.KeyboardEvent, i: number, j: number) => { if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); if (i + 1 < rows.length) focus(i + 1, j); else if (e.key === "Enter") { c.act(rows.concat([blankRow()]), "Added a line"); focus(i + 1, j); } } else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); focus(i - 1, j); } };
  const th = "border-b border-border bg-fu-sunken px-1 py-2 text-[14px] font-medium text-muted-foreground", foot = "border-t border-border bg-fu-sunken px-1 py-2 text-center text-[14px] tabular-nums text-foreground";
  return <Card className="overflow-hidden p-0 sm:p-0" data-view="sheet" data-nosort>
    {rows.length ? <p className="border-b border-border px-4 py-2.5 text-[14px] leading-snug text-muted-foreground sm:px-5 lg:hidden">Swipe sideways for the rest of the week</p> : null}
    {rows.length ? <div ref={box} className="relative overflow-x-auto overscroll-x-contain" onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/[\t\n]/.test(t.trim())) { e.preventDefault(); paste(t); } }}>
      <table className="w-[1076px] table-fixed border-separate border-spacing-0 sm:w-full sm:min-w-[976px]">
        <colgroup><col className="w-[112px] sm:w-[13%]" />{ds.map((d) => <col key={d} className="w-[124px] sm:w-[11.1%]" />)}<col className="w-[56px] sm:w-[4.8%]" /><col className="w-[40px] sm:w-[44px]" /></colgroup>
        <thead><tr><th scope="col" className={cn(th, "sticky left-0 z-[2] pl-4 text-left sm:pl-5")}>Name</th>{ds.map((d, j) => <th key={d} scope="col" className={th}><span className="block text-foreground">{DAY3[j]}</span><span className="block text-[13px] font-normal">{md(d)}</span></th>)}<th scope="col" className={th}>Hours</th><td className={th} /></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="align-top">
          <td className="sticky left-0 z-[1] border-b border-border bg-card py-1.5 pl-2 pr-0.5 sm:pl-4 sm:pr-1"><Box data-at={i + ":-1"} aria-label={"Name, line " + (i + 1)} v={r.n} placeholder="Name" autoComplete="off" autoCapitalize="words" spellCheck={false} on={(v) => edit(i, -1, v)} onKeyDown={(e) => keys(e, i, -1)} wrap="font-medium" />{c.warns.row[i] ? <span className="mt-1 flex items-center gap-1 text-[12px] font-medium leading-tight text-foreground"><Mark w={c.warns.row[i]} size={13} />{Array.from(new Set(c.warns.row[i].map((x) => x.tag))).join(", ")}</span> : null}</td>
          {r.c.map((t, j) => { const q = W.cells[i][j]; return <td key={j} className="border-b border-border px-0.5 py-1.5"><Box data-at={i + ":" + j} aria-label={who(r, i) + ", " + DAYS[j]} aria-invalid={q.kind === "bad" || undefined} v={t} autoComplete="off" autoCapitalize="off" spellCheck={false} on={(v) => edit(i, j, v)} onKeyDown={(e) => keys(e, i, j)} className={cn("text-center", q.kind === "bad" && "border-dashed border-foreground", q.kind === "off" && "text-muted-foreground")} /><span className="mt-1 block min-h-[15px] text-center text-[12px] leading-tight text-muted-foreground"><Read c={q} /></span></td>; })}
          <td className="border-b border-border px-1 py-1.5 text-center text-[15px] font-medium tabular-nums leading-9 text-foreground">{W.people[i].hours ? h1(W.people[i].hours) : ""}</td>
          <td className="border-b border-border py-1.5 pr-2"><button type="button" aria-label={"Take " + who(r, i) + " off the sheet"} onClick={() => c.act(rows.filter((_, x) => x !== i), "Took " + (r.n.trim() || "one line") + " off this week")} className="flex size-9 items-center justify-center rounded-full text-fu-faint hover:bg-accent hover:text-foreground"><Icon name="x" size={16} /></button></td></tr>)}</tbody>
        <tfoot><tr><th scope="row" className={cn(foot, "sticky left-0 z-[1] pl-4 text-left font-medium sm:pl-5")}>People</th>{W.heads.map((v, j) => <td key={j} className={foot}>{v || ""}</td>)}<td className={foot} /><td className={foot} /></tr>
          <tr><th scope="row" className={cn(foot, "sticky left-0 z-[1] border-t-0 pl-4 text-left font-medium sm:pl-5")}>Hours</th>{W.written.map((v, j) => <td key={j} className={cn(foot, "border-t-0")}>{v ? h1(v) : ""}</td>)}<td className={cn(foot, "border-t-0 font-medium")}>{W.hours ? h1(W.hours) : ""}</td><td className={cn(foot, "border-t-0")} /></tr></tfoot>
      </table></div>
      : <div className="flex flex-col items-center gap-3 px-5 py-10 text-center"><p className="text-[15px] font-medium text-foreground">Nobody on this week yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">Paste the week from your spreadsheet, or add a line.</p></div>}
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border p-4 sm:px-5">
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={add}><Icon name="plus" />Add a line</Button><Button variant="outline" size="sm" onClick={() => paste("")}><Icon name="copy" />Paste a sheet</Button></div>
      <p className="text-[14px] text-muted-foreground">{W.unread ? W.unread + (W.unread === 1 ? " box wasn't read. It is left out of the hours until it is fixed." : " boxes weren't read. They are left out of the hours until they are fixed.") : "Type shifts the way you write them. What you type is what is saved."}</p>
    </div>
  </Card>;
}

// ---- the sheet on paper, laid out like the spreadsheet it came from
const PRINT = "@media print { #root { display: none !important; } html, body { height: auto !important; background: #fff !important; } @page { size: landscape; margin: 10mm; } }";
/** What goes on the wall: the times as typed, without the word that keeps a shift in place when drafting */
const onPaper = (t: string) => { const L = shiftsIn(t); return /fixed/i.test(t) && L.length ? cellText(L.map((x) => { const n = plainNote(x.note); return n ? { s: x.s, e: x.e, note: n } : { s: x.s, e: x.e }; })) : t.trim(); };
type Line = { n: string; c: string[]; h: number };
export const printLines = (c: Ctx): Line[] => c.rows.map((r, i) => ({ n: r.n.trim(), c: r.c.map(onPaper), h: c.W.people[i].hours })).filter((r) => r.n || r.c.some(Boolean));
function Paper({ store, week, lines }: { store: Store; week: string; lines: Line[] }) {
  // more people than a page holds at full size: smaller type and tighter rows, so it stays one page
  const tight = lines.length > 26, mid = lines.length > 19, fs = tight ? 9.5 : mid ? 11 : 12, pad = tight ? "2px 4px" : mid ? "3px 5px" : "5px 6px";
  const td: React.CSSProperties = { border: "1px solid #000", padding: pad, textAlign: "center", verticalAlign: "middle" };
  return <div style={{ color: "#000", background: "#fff", fontSize: fs, fontFamily: "var(--fu-font)" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}><b style={{ fontSize: 17 }}>{store.short}{store.no ? ", #" + store.no : ""}</b><span style={{ fontSize: 13 }}>Week of {fmtD(week, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span></div>
    <table data-nosort style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
      <thead><tr><th style={{ ...td, width: "15%", textAlign: "left" }}>Name</th>{weekOf(week).map((d, j) => <th key={d} style={td}>{DAYS[j]}<br />{sheetDate(d)}</th>)}<th style={{ ...td, width: "6%" }}>Hours</th></tr></thead>
      <tbody>{lines.map((r, i) => <tr key={i} style={{ breakInside: "avoid" }}><td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{r.n}</td>{r.c.map((t, j) => <td key={j} style={td}>{t}</td>)}<td style={td}>{r.h ? h1(r.h) : ""}</td></tr>)}</tbody>
    </table></div>;
}
/** What the printer gets, whichever view is on screen */
export function PrintOut({ c }: { c: Ctx }) {
  return createPortal(<div className="hidden print:block" data-print="schedule"><style>{PRINT}</style><Paper store={c.store} week={c.week} lines={printLines(c)} /></div>, document.body);
}
/** The page as it will print, shrunk to fit the screen */
export function PrintView({ c }: { c: Ctx }) {
  const outer = React.useRef<HTMLDivElement>(null), inner = React.useRef<HTMLDivElement>(null), [box, setBox] = React.useState({ w: 0, h: 0 }), lines = printLines(c), PAGE = 1000, [said, setSaid] = React.useState(""), [busy, setBusy] = React.useState(false), save = async (k: "picture" | "pdf") => { setBusy(true); setSaid(""); setSaid(await saveWeek(k, c.store.short + (c.store.no ? ", #" + c.store.no : ""), c.week, "Week of " + fmtD(c.week, { weekday: "long", month: "long", day: "numeric", year: "numeric" }), lines, coarse())); setBusy(false); };
  React.useLayoutEffect(() => { const f = () => { if (outer.current && inner.current) setBox({ w: outer.current.clientWidth, h: inner.current.offsetHeight }); }; f(); const o = new ResizeObserver(f); if (outer.current) o.observe(outer.current); if (inner.current) o.observe(inner.current); return () => o.disconnect(); }, [lines.length]);
  const k = box.w ? Math.min(1, box.w / PAGE) : 1;
  return <Card data-view="print" title="For the back room" sub="One page, laid out like your sheet" right={<span className="flex flex-wrap gap-2 sm:justify-end"><Button size="sm" variant="outline" className="h-10 max-sm:h-11" data-save-picture disabled={!lines.length || busy} onClick={() => save("picture")}>Save a picture</Button><Button size="sm" variant="outline" className="h-10 max-sm:h-11" data-save-pdf disabled={!lines.length || busy} onClick={() => save("pdf")}>Save a PDF</Button><Button size="sm" className="h-10 px-5 max-sm:h-11" disabled={!lines.length} onClick={() => window.print()}>Print</Button></span>}>
    {said ? <p role="alert" className="pb-3 text-[15px] font-medium text-foreground">{said}</p> : null}
    {lines.length ? <><div ref={outer} className="overflow-hidden rounded-lg border border-border bg-white shadow-fu-card" style={{ height: box.h ? Math.ceil(box.h * k) : undefined }}><div ref={inner} style={{ width: PAGE, padding: 28, transform: "scale(" + k + ")", transformOrigin: "top left", background: "#fff" }}><Paper store={c.store} week={c.week} lines={lines} /></div></div>
      <p className="pt-3 text-[14px] leading-snug text-muted-foreground">Nothing is sent from here. The picture and the PDF stay with you. {lines.length > 26 ? "With this many people the type is smaller so it stays on one page." : ""}</p></>
      : <p className="py-8 text-center text-[15px] text-muted-foreground">Nothing to print yet: nobody is on this week.</p>}
  </Card>;
}
