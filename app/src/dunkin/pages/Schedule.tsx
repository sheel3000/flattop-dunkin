// Schedule: one store's week the way its manager already keeps it (a row a person, a column a day, the shift typed as text),
// with who is on by hour next to the store's usual transactions and sales for that weekday. It does not schedule anybody and sets no targets.
// The one page that writes: a save is one store's week, through dunkin_schedule_save. Names stay in that table and in this browser; they are never logged or sent anywhere else.
import * as React from "react";
import { createPortal } from "react-dom";
import { Heat } from "@/components/charts";
import { Card, Drawer, Info, Page, Seg, Two } from "@/components/kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/icon-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { H, R, S, cents, db, fmtD, go, hour, md, money, num, scoped, set, useAsk, useS, where, type Store } from "@/dunkin/core";
import { None, Note, Shade, Stats, Wait, shade, tiny } from "@/dunkin/parts";
import { DAY3, DAYS, addDays, addUp, blankRow, forSave, h1, holiday, hw, readPaste, said, same, sheetDate, standOut, sunday, sundayFor, tidy, usual, weekOf, type Cell, type HourRow, type Row, type Stand, type Usual, type Week } from "@/dunkin/schedule";

// ---- what is saved, read once a visit and kept; a save puts its own answer in
type Saved = { rows: Row[]; saved: boolean; at: string | null };
type Listed = { week: string; people: number; updated_at: string }[];
let kept: Record<string, Saved | "wait" | "fail"> = {}, lists: Record<string, Listed | "wait" | "fail"> = {};
const tell = () => set({}), wk = (store: string, week: string) => store + "|" + week;
function pull(store: string, week: string) {
  const k = wk(store, week); if (kept[k]) return; kept[k] = "wait"; R.busy++; tell();
  db.rpc("dunkin_schedule_get", { p_store: store, p_week: week }).then(({ data, error }) => { kept[k] = error || !data || (data as any).allowed === false ? "fail" : { rows: tidy((data as any).rows), saved: !!(data as any).saved, at: (data as any).updated_at || null }; }, () => { kept[k] = "fail"; }).then(() => { R.busy--; tell(); });
}
function pullList(store: string) {
  if (lists[store]) return; lists[store] = "wait";
  db.rpc("dunkin_schedule_list", { p_store: store }).then(({ data, error }) => { lists[store] = error || !data || (data as any).allowed === false ? "fail" : (((data as any).weeks || []) as Listed); }, () => { lists[store] = "fail"; }).then(tell);
}
// a sheet being typed is kept on this device until it is saved, so a closed tab or a lost signal costs nothing. Signing out clears every one of them
const DRAFT = "ft-sched:", dk = (store: string, week: string) => DRAFT + store + ":" + week;
const draftGet = (store: string, week: string): Row[] | null => { try { const t = localStorage.getItem(dk(store, week)); return t ? tidy(JSON.parse(t)) : null; } catch { return null; } };
const draftSet = (store: string, week: string, rows: Row[] | null) => { try { if (rows) localStorage.setItem(dk(store, week), JSON.stringify(rows)); else localStorage.removeItem(dk(store, week)); } catch { /* only this visit */ } };
db.auth.onAuthStateChange((e) => { if (e !== "SIGNED_OUT") return; kept = {}; lists = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith(DRAFT)) localStorage.removeItem(k); } catch { /* nothing kept */ } });

const today = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
const span = (w: string) => md(w) + " to " + md(addDays(w, 6));
const stamp = (t: string | null) => { if (!t) return ""; const d = new Date(t); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ", " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
const people = (n: number) => n + (n === 1 ? " person" : " people");
const days = (n: number) => n + (n === 1 ? " day" : " days");
const onWord = (v: number) => (v <= 0 ? "no one on" : h1(v) + " on");
const tx = (n: number) => num(n) + (Math.round(n) === 1 ? " transaction" : " transactions");
const who = (r: Row, i: number) => r.n.trim() || "Line " + (i + 1) + ", no name";

// ---- the sheet
const SAVE_WHY: Record<string, string> = { store: "This store isn't on file, so the sheet wasn't saved.", week: "The week has to start on a Sunday, so the sheet wasn't saved.", rows: "This sheet couldn't be saved as it is. It may be too long." };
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
const HOW = ["Type each shift the way you write it: 6am-11am, 5am-2pm, 4:30am-11am, 12pm-7pm.", "A time with no am or pm takes it from the other time: 1-7pm is 1 PM to 7 PM, and 11-7pm is 11 AM to 7 PM.", "A shift that ends the next morning, like 7pm-5am, counts past midnight.", "Two shifts in one day: put a comma or a slash between them, like 6am-11am, 4pm-9pm. The box grows to show both.", "OFF, a dash or an empty box means not working.", "Under each box is what it was read as. A box that wasn't read is marked and left out of the hours until it is fixed. Nothing you type is changed or dropped.", "Hours run from start to end. Breaks are not taken out."];

function Sheet({ store, week, got, before }: { store: Store; week: string; got: Saved | null; before: Row[] | null }) {
  const code = store.code, ds = weekOf(week), draft0 = React.useMemo(() => draftGet(code, week), [code, week]);
  const [base, setBase] = React.useState<Row[]>(got ? got.rows : []), [rows, setRows0] = React.useState<Row[]>(draft0 && !(got && same(forSave(draft0), forSave(got.rows))) ? draft0 : got ? got.rows : []);
  const [at, setAt] = React.useState<string | null>(got ? got.at : null), [isSaved, setIsSaved] = React.useState(!!got?.saved), [undo, setUndo] = React.useState<{ rows: Row[]; t: string } | null>(null);
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState(""), [clash, setClash] = React.useState<Saved | null>(null), [paste, setPaste] = React.useState<string | null>(null), [ask, setAsk] = React.useState<"" | "clear" | "copy">("");
  const box = React.useRef<HTMLDivElement>(null), dirty = !same(forSave(rows), forSave(base));
  React.useEffect(() => { draftSet(code, week, dirty ? rows : null); }, [rows, dirty, code, week]);
  const setRows = (r: Row[]) => { setRows0(r); setErr(""); };
  const bulk = (r: Row[], t: string) => { setUndo({ rows, t }); setRows(r); };
  const edit = (i: number, j: number, v: string) => setRows(rows.map((r, x) => (x !== i ? r : j < 0 ? { ...r, n: v } : { ...r, c: r.c.map((t, y) => (y === j ? v : t)) })));
  const focus = (i: number, j: number) => setTimeout(() => (box.current?.querySelector('[data-at="' + i + ":" + j + '"]') as HTMLTextAreaElement | null)?.focus(), 0);
  const add = () => { setRows(rows.concat([blankRow()])); focus(rows.length, -1); };
  const keys = (e: React.KeyboardEvent, i: number, j: number) => { if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); if (i + 1 < rows.length) focus(i + 1, j); else if (e.key === "Enter") { setRows(rows.concat([blankRow()])); focus(i + 1, j); } } else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); focus(i - 1, j); } };
  async function save(over = false) {
    if (busy || !got) return; setBusy(true); setErr(""); setClash(null); const out = forSave(rows);
    try {
      // look first: if this week was saved from somewhere else since it was opened here, ask before writing over it
      if (!over) { const now = await db.rpc("dunkin_schedule_get", { p_store: code, p_week: week }), n = now.data as any; if (!now.error && n && n.allowed !== false && (n.updated_at || null) !== at) { setClash({ rows: tidy(n.rows), saved: !!n.saved, at: n.updated_at || null }); setBusy(false); return; } }
      const { data, error } = await db.rpc("dunkin_schedule_save", { p_store: code, p_week: week, p_rows: out }), d = data as any;
      if (error || !d) setErr("Couldn't save. Your changes are kept on this device. Try again in a minute.");
      else if (d.allowed === false) setErr("Your sign-in can't save schedules yet. Your changes are kept on this device.");
      else if (!d.saved) setErr(SAVE_WHY[d.why] || "Couldn't save. Your changes are kept on this device.");
      else { kept[wk(code, week)] = { rows: out, saved: true, at: d.updated_at || null }; delete lists[code]; setBase(out); setAt(d.updated_at || null); setIsSaved(true); setUndo(null); draftSet(code, week, null); tell(); }
    } catch { setErr("Couldn't save. Check your connection. Your changes are kept on this device."); }
    setBusy(false);
  }
  const W = React.useMemo(() => addUp(rows, before || []), [rows, before]), any = rows.length > 0, last = before && before.length ? before : null;
  const status = !got ? "" : busy ? "Saving" : dirty ? "Changes not saved" : isSaved ? "Saved" + (stamp(at) ? " " + stamp(at) : "") : "Nothing saved for this week yet";
  const th = "border-b border-border bg-fu-sunken px-1 py-2 text-[14px] font-medium text-muted-foreground", foot = "border-t border-border bg-fu-sunken px-1 py-2 text-center text-[14px] tabular-nums text-foreground";
  return <>
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 sm:px-5">
        <div className="min-w-0"><h2 className="flex items-center gap-1 text-[17px] font-medium tracking-[-0.015em] text-foreground">Week of {md(week)}<Info t="How to type a shift" b={HOW} /></h2><p className="text-[14px] text-muted-foreground">{any ? people(rows.length) + ", " + hw(W.hours) + " on the sheet" : "Nobody on this week yet"}{W.unread ? ". " + W.unread + (W.unread === 1 ? " box wasn't read" : " boxes weren't read") : ""}</p></div>
        <div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" onClick={() => setPaste("")}><Icon name="copy" />Paste a sheet</Button><Button variant="outline" size="sm" disabled={!last} title={last ? undefined : "Nothing is saved for the week before"} onClick={() => (rows.some((r) => r.n.trim() || r.c.some((x) => x.trim())) ? setAsk("copy") : bulk(last!.map((r) => ({ n: r.n, c: r.c.slice() })), "Copied last week."))}>Copy last week</Button><Button variant="outline" size="sm" disabled={!any} onClick={() => setAsk("clear")}>Clear week</Button><Button variant="outline" size="sm" disabled={!any} onClick={() => window.print()}>Print</Button></div>
      </div>
      {!got ? <div className="border-t border-border px-4 py-3 sm:px-5"><p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[15px] text-fu-body">The saved sheet for this week couldn't be loaded, so saving is off for now. What you type is kept on this device.<Button variant="outline" size="sm" onClick={() => { delete kept[wk(code, week)]; pull(code, week); }}>Try again</Button></p></div> : null}
      {undo ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-fu-track px-4 py-2 text-[15px] text-fu-body sm:px-5"><span>{undo.t} Nothing is saved until you tap Save.</span><button type="button" className="h-9 font-medium text-foreground underline underline-offset-4" onClick={() => { setRows(undo.rows); setUndo(null); }}>Undo</button></div> : null}
      {any ? <div ref={box} className="relative overflow-x-auto border-t border-border" onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/[\t\n]/.test(t.trim())) { e.preventDefault(); setPaste(t); } }}>
        <table className="w-[1076px] table-fixed border-separate border-spacing-0 sm:w-full sm:min-w-[976px]">
          <colgroup><col className="w-[112px] sm:w-[13%]" />{ds.map((d) => <col key={d} className="w-[124px] sm:w-[11.1%]" />)}<col className="w-[56px] sm:w-[4.8%]" /><col className="w-[40px] sm:w-[44px]" /></colgroup>
          <thead><tr><th scope="col" className={cn(th, "sticky left-0 z-[2] pl-4 text-left sm:pl-5")}>Name</th>{ds.map((d, j) => <th key={d} scope="col" className={th}><span className="block text-foreground">{DAY3[j]}</span><span className="block text-[13px] font-normal">{md(d)}</span></th>)}<th scope="col" className={th}>Hours</th><td className={th} /></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="align-top">
            <td className="sticky left-0 z-[1] border-b border-border bg-card py-1.5 pl-2 pr-0.5 sm:pl-4 sm:pr-1"><Box data-at={i + ":-1"} aria-label={"Name, line " + (i + 1)} v={r.n} placeholder="Name" autoComplete="off" autoCapitalize="words" spellCheck={false} on={(v) => edit(i, -1, v)} onKeyDown={(e) => keys(e, i, -1)} wrap="font-medium" />{W.people[i].over40 ? <span className="mt-1 block text-[12px] font-medium leading-tight text-foreground">Over 40 hours</span> : null}</td>
            {r.c.map((t, j) => { const c = W.cells[i][j]; return <td key={j} className="border-b border-border px-0.5 py-1.5"><Box data-at={i + ":" + j} aria-label={who(r, i) + ", " + DAYS[j]} aria-invalid={c.kind === "bad" || undefined} v={t} autoComplete="off" autoCapitalize="off" spellCheck={false} on={(v) => edit(i, j, v)} onKeyDown={(e) => keys(e, i, j)} className={cn("text-center", c.kind === "bad" && "border-dashed border-foreground", c.kind === "off" && "text-muted-foreground")} /><span className="mt-1 block min-h-[15px] text-center text-[12px] leading-tight text-muted-foreground"><Read c={c} /></span></td>; })}
            <td className="border-b border-border px-1 py-1.5 text-center text-[15px] font-medium tabular-nums leading-9 text-foreground">{W.people[i].hours ? h1(W.people[i].hours) : ""}</td>
            <td className="border-b border-border py-1.5 pr-2"><button type="button" aria-label={"Take " + who(r, i) + " off the sheet"} onClick={() => bulk(rows.filter((_, x) => x !== i), "Took one line off.")} className="flex size-9 items-center justify-center rounded-full text-fu-faint hover:bg-accent hover:text-foreground"><Icon name="x" size={16} /></button></td></tr>)}</tbody>
          <tfoot><tr><th scope="row" className={cn(foot, "sticky left-0 z-[1] pl-4 text-left font-medium sm:pl-5")}>People</th>{W.heads.map((v, j) => <td key={j} className={foot}>{v || ""}</td>)}<td className={foot} /><td className={foot} /></tr>
            <tr><th scope="row" className={cn(foot, "sticky left-0 z-[1] border-t-0 pl-4 text-left font-medium sm:pl-5")}>Hours</th>{W.written.map((v, j) => <td key={j} className={cn(foot, "border-t-0")}>{v ? h1(v) : ""}</td>)}<td className={cn(foot, "border-t-0 font-medium")}>{W.hours ? h1(W.hours) : ""}</td><td className={cn(foot, "border-t-0")} /></tr></tfoot>
        </table></div>
        : <div className="flex flex-col items-center gap-3 border-t border-border px-5 py-10 text-center"><p className="text-[15px] font-medium text-foreground">Nobody on this week yet</p><p className="max-w-[460px] text-[14px] leading-snug text-muted-foreground">Paste the week from your spreadsheet, copy last week, or add people one at a time. Type shifts the way you already write them.</p></div>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border p-4 sm:px-5">
        <Button variant="outline" size="sm" onClick={add}><Icon name="plus" />Add a person</Button>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><span role="status" className="text-[14px] text-muted-foreground">{status}</span>{dirty && got ? <button type="button" className="h-9 text-[14px] font-medium text-fu-body underline underline-offset-4 hover:text-foreground" onClick={() => bulk(base, "Went back to the saved sheet.")}>Discard changes</button> : null}<Button size="sm" className="px-5" disabled={!got || busy || !dirty} onClick={() => save()}>Save</Button></div>
      </div>
      <p className="px-4 pb-3 text-right text-[13px] leading-snug text-muted-foreground max-sm:text-left sm:px-5">Anyone with access can save a store's week.</p>
      {err ? <p role="alert" className="border-t border-border px-4 py-3 text-[15px] font-medium text-foreground sm:px-5">{err}</p> : null}
      {clash ? <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-4 py-3 text-[15px] text-fu-body sm:px-5"><span className="font-medium text-foreground">This week was saved from somewhere else{stamp(clash.at) ? ", " + stamp(clash.at) : ""}. Yours isn't saved yet.</span><Button variant="outline" size="sm" onClick={() => { kept[wk(code, week)] = clash; setUndo({ rows, t: "Loaded the sheet that was saved." }); setBase(clash.rows); setRows0(clash.rows); setAt(clash.at); setIsSaved(clash.saved); setClash(null); }}>Load that one</Button><Button variant="outline" size="sm" onClick={() => save(true)}>Save mine over it</Button></div> : null}
    </Card>
    <Numbers store={store} week={week} rows={rows} W={W} />
    <Note>Names stay in your own database and in this browser. They are never sent anywhere else. This page doesn't schedule anybody and nothing on it is judged: there are no targets.</Note>
    <PasteIn text={paste} close={() => setPaste(null)} week={week} has={any} use={(r, mode, to) => { setPaste(null); if (to && to !== week) { draftSet(code, to, r); go("schedule", code + "_" + to); } else bulk(mode === "add" ? rows.concat(r) : r, mode === "add" ? "Added " + people(r.length) + " from the pasted sheet." : "Pasted " + people(r.length) + "."); }} />
    <Dialog open={!!ask} onOpenChange={(o) => { if (!o) setAsk(""); }}><DialogContent>{ask === "copy" ? <><DialogHeader><DialogTitle>Replace this week with last week's?</DialogTitle><DialogDescription>Last week's sheet ({span(addDays(week, -7))}, {people(last ? last.length : 0)}) takes the place of what is here. Nothing is saved until you tap Save.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setAsk("")}>Cancel</Button><Button onClick={() => { setAsk(""); if (last) bulk(last.map((r) => ({ n: r.n, c: r.c.slice() })), "Copied last week."); }}>Replace</Button></DialogFooter></>
      : <><DialogHeader><DialogTitle>Clear this week?</DialogTitle><DialogDescription>Nothing is saved until you tap Save, and other weeks are never touched.</DialogDescription></DialogHeader><DialogFooter className="flex-col sm:flex-col sm:items-stretch"><Button onClick={() => { setAsk(""); bulk(rows.map((r) => ({ n: r.n, c: r.c.map(() => "") })), "Cleared the shifts."); }}>Clear the shifts, keep the names</Button><Button variant="outline" onClick={() => { setAsk(""); bulk([], "Cleared the week."); }}>Clear everything</Button><Button variant="ghost" onClick={() => setAsk("")}>Cancel</Button></DialogFooter></>}</DialogContent></Dialog>
    <PrintOut store={store} week={week} lines={rows.map((r, i) => ({ n: r.n.trim(), c: r.c.map((x) => x.trim()), h: W.people[i].hours })).filter((r) => r.n || r.c.some(Boolean))} />
  </>;
}

// ---- a sheet pasted from a spreadsheet
function PasteIn({ text, close, week, has, use }: { text: string | null; close: () => void; week: string; has: boolean; use: (rows: Row[], mode: "replace" | "add", to: string | null) => void }) {
  const [t, setT] = React.useState(""), [mode, setMode] = React.useState("Replace this week"), [here, setHere] = React.useState(false);
  React.useEffect(() => { if (text != null) { setT(text); setMode("Replace this week"); setHere(false); } }, [text]);
  const p = React.useMemo(() => readPaste(t), [t]), W = React.useMemo(() => addUp(p.rows), [p]), to = p.sunday ? sundayFor(p.sunday, week) : null, other = to && to !== week ? to : null;
  const unread: string[] = []; p.rows.forEach((r, i) => W.cells[i].forEach((c, j) => { if (c.kind === "bad") unread.push(who(r, i) + ", " + DAY3[j] + ": " + r.c[j]); }));
  const go2 = other && !here ? other : null;
  return <Drawer wide open={text != null} onClose={close} title="Paste a sheet" sub="From Excel or Google Sheets" foot={<><Button variant="outline" onClick={close}>Cancel</Button><Button disabled={!p.rows.length} onClick={() => use(p.rows, !go2 && has && mode !== "Replace this week" ? "add" : "replace", go2)}>{go2 ? "Put it in the week of " + md(go2) : "Use this"}</Button></>}>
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

// ---- the sheet on paper, laid out like the spreadsheet it came from
const PRINT = "@media print { #root { display: none !important; } html, body { height: auto !important; background: #fff !important; } @page { size: landscape; margin: 10mm; } }";
function PrintOut({ store, week, lines }: { store: Store; week: string; lines: { n: string; c: string[]; h: number }[] }) {
  const td: React.CSSProperties = { border: "1px solid #000", padding: "5px 6px", textAlign: "center", verticalAlign: "middle" };
  return createPortal(<div className="hidden print:block" data-print="schedule" style={{ color: "#000", background: "#fff", fontSize: 12 }}>
    <style>{PRINT}</style>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}><b style={{ fontSize: 17 }}>{store.short}{store.no ? ", #" + store.no : ""}</b><span style={{ fontSize: 13 }}>Week of {fmtD(week, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span></div>
    <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
      <thead><tr><th style={{ ...td, width: "15%", textAlign: "left" }}>Name</th>{weekOf(week).map((d, j) => <th key={d} style={td}>{DAYS[j]}<br />{sheetDate(d)}</th>)}<th style={{ ...td, width: "6%" }}>Hours</th></tr></thead>
      <tbody>{lines.map((r, i) => <tr key={i} style={{ breakInside: "avoid" }}><td style={{ ...td, textAlign: "left", fontWeight: 600 }}>{r.n}</td>{r.c.map((t, j) => <td key={j} style={td}>{t}</td>)}<td style={td}>{r.h ? h1(r.h) : ""}</td></tr>)}</tbody>
    </table></div>, document.body);
}

// ---- the numbers beside the sheet
type HR = { rows?: HourRow[] };
const MEASURES = ["Transactions", "Sales", "Per person on"];
/** "Each weekday is averaged from 1 day on file", or each weekday's own count when they differ, and any holiday in the mix */
function fromWords(u: (Usual | null)[]): string {
  const have = u.map((x, i) => ({ x, i })).filter((q) => q.x) as { x: Usual; i: number }[]; if (!have.length) return "";
  const all = have.flatMap((q) => q.x.days).sort(), n = have.map((q) => q.x.days.length), even = n.every((v) => v === n[0]) && have.length === 7;
  const hol = have.flatMap((q) => q.x.days.filter((d) => holiday(d)).map((d) => DAYS[q.i] + " is " + holiday(d) + " (" + md(d) + "), the only " + DAYS[q.i] + " on file, so it won't look like a usual one")), left = have.flatMap((q) => q.x.left);
  const when = all[0] === all[all.length - 1] ? md(all[0]) : md(all[0]) + " to " + md(all[all.length - 1]);
  return (even ? "Each weekday is averaged from " + days(n[0]) + " on file, " + when : "Averaged from the same weekdays on file, " + when + ": " + u.map((x, i) => DAY3[i] + " " + (x ? days(x.days.length) : "none")).join(", ")) + "." + (hol.length ? " " + hol.join(". ") + "." : "") + (left.length ? " Left out as holidays: " + left.map((d) => md(d)).join(", ") + "." : "");
}
const standLine = (s: Stand) => DAYS[s.d] + " " + hour(s.h) + (s.h2 != null ? " to " + hour((s.h2 + 1) % 24) : "") + ": " + onWord(s.on) + ", about " + tx(s.tx) + (s.each != null && s.on !== 1 ? ", about " + num(s.each) + " each" : "");
function StandList({ t, rows, none }: { t: string; rows: Stand[]; none: string }) {
  const [all, setAll] = React.useState(false), list = all ? rows : rows.slice(0, 6);
  return <div className="min-w-0"><h3 className="mb-1.5 text-[15px] font-medium text-foreground">{t}</h3>{rows.length ? <ul className="flex flex-col gap-1.5 text-[15px] leading-snug text-fu-body">{list.map((s) => <li key={s.d + ":" + s.h}>{standLine(s)}</li>)}</ul> : <p className="text-[15px] text-muted-foreground">{none}</p>}{rows.length > 6 ? <button type="button" onClick={() => setAll(!all)} className="mt-1 h-9 text-[14px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length}</button> : null}</div>;
}
function Numbers({ store, week, rows, W }: { store: Store; week: string; rows: Row[]; W: Week }) {
  useS(); const code = store.code, ds = weekOf(week), on = Object.keys(H.checks).sort(), last = on[on.length - 1] || "";
  // up to the latest eight weeks with sales by hour on file, asked for in two reads of four weeks
  const q1 = useAsk<HR>("dunkin_hours", last ? { p_from: addDays(last, -27), p_to: last, p_code: code } : null), q2 = useAsk<HR>("dunkin_hours", last && on[0] <= addDays(last, -28) ? { p_from: addDays(last, -55), p_to: addDays(last, -28), p_code: code } : null);
  const wait = !!last && ((!q1.d && !q1.err) || (on[0] <= addDays(last, -28) && !q2.d && !q2.err)), u = React.useMemo(() => usual(((q1.d && q1.d.rows) || []).concat((q2.d && q2.d.rows) || [])), [q1.d, q2.d]), anyU = u.some(Boolean), allU = u.every(Boolean);
  const [m, setM] = React.useState(MEASURES[0]), [pick, setPick] = React.useState<[number, number] | null>(null), wide = innerWidth >= 640;
  const worked = W.worked.reduce((a, b) => a + b, 0), txW = u.reduce((a, x) => a + (x ? x.txDay : 0), 0), amtW = u.reduce((a, x) => a + (x ? x.amtDay : 0), 0), anyShift = W.shifts > 0 || W.carried > 0, holN = u.filter((x) => x && x.days.some((d) => holiday(d))).length;
  const live = (h: number) => W.on.some((d) => d[h] > 0) || u.some((x) => x && (x.tx[h] > 0 || x.amt[h] > 0)); let a = 0, z = 23; while (a < 23 && !live(a)) a++; while (z > a && !live(z)) z--;
  const hs = live(a) ? Array.from({ length: z - a + 1 }, (_, i) => a + i) : [], cols = ds.map((d, j) => DAY3[j] + " " + Number(d.slice(8))), hiOn = Math.max(1, ...W.on.flat());
  const val = (c: number, h: number): number | null => { const x = u[c]; if (!x) return null; return m === "Transactions" ? x.tx[h] : m === "Sales" ? x.amt[h] : W.on[c][h] >= 0.5 ? x.tx[h] / W.on[c][h] : null; };
  const hiV = Math.max(1, ...hs.flatMap((h) => ds.map((_, c) => val(c, h) || 0)));
  const words = (c: number, h: number) => { const x = u[c], p = W.on[c][h]; return DAYS[c] + ", " + hour(h) + " to " + hour((h + 1) % 24) + ": " + onWord(p) + ". " + (x ? "A usual " + DAYS[c] + " has about " + tx(x.tx[h]) + " and " + money(x.amt[h]) + " in sales in this hour" + (p >= 0.5 ? ", about " + num(x.tx[h] / p) + " for each person on." : ".") : "Sales by hour aren't on file for a " + DAYS[c] + " yet."); };
  const tap = (r: number, c: number) => { if (r < hs.length) setPick(pick && pick[0] === r && pick[1] === c ? null : [r, c]); };
  const so = React.useMemo(() => standOut(W.on, u), [W, u]), hol = ds.map((d) => holiday(d)), named = rows.map((r, i) => ({ r, i, p: W.people[i] })).filter((x) => x.r.n.trim() || x.p.shifts || x.p.unread);
  const INFO = ["People on is read from the sheet: how many people are on in each hour. A half hour counts as half a person, so 4:30am-11am is half in the 4 AM hour.", "A shift across midnight counts in the day it is worked: 7pm-5am is 5 hours that evening and 5 hours the next morning. The sheet's own Hours row keeps all 10 in the column they are written in.", "A usual day is this store's transactions and sales in each hour, averaged over the same weekdays on file, at most the latest eight. Christmas Eve, Christmas Day, New Year's Day, July 4 and Thanksgiving are left out when an ordinary day is there to use.", "Transactions are checks rung at the register. Sales are net sales. Both are read from Crunchtime.", "Per person on is the usual transactions in an hour divided by the people on in it. It is a comparison, not a target: nothing is judged."];
  return <>
    <Stats items={[["Hours on the sheet", h1(W.hours), W.shifts ? people(W.people.filter((p) => p.shifts).length) + ", " + W.shifts + (W.shifts === 1 ? " shift" : " shifts") : "No shifts yet"], ["Usual sales, these 7 days", wait ? "Loading" : allU ? money(amtW) : "Not in", wait ? undefined : allU ? "from the same weekdays on file" + (holN ? ", " + holN + " of them a holiday" : "") : anyU ? "only " + u.filter(Boolean).length + " of 7 weekdays on file" : "sales by hour not on file"], ["Usual transactions", wait ? "Loading" : allU ? num(txW) : "Not in", allU && !wait ? "a week like this one" : undefined], ["Sales per scheduled hour", wait ? "Loading" : allU && worked > 0 ? cents(amtW / worked) : allU ? "No shifts yet" : "Not in", wait ? undefined : allU && worked > 0 ? num(txW / worked) + " transactions an hour" : allU ? "shows once shifts are on the sheet" : undefined]]} />
    <Card title="Hour by hour" info={INFO} sub={anyShift ? "Who is on, next to a usual " + (pick ? DAYS[pick[1]] : "day") + " at this store" : "A usual day at this store. Who is on shows beside it once shifts are on the sheet"} right={<><span className="max-sm:hidden"><Seg o={MEASURES} v={m} on={setM} /></span><span className="sm:hidden"><Select value={m} onValueChange={setM}><SelectTrigger aria-label="What the second grid shows"><SelectValue /></SelectTrigger><SelectContent align="end">{MEASURES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></span></>}>
      {wait && !hs.length ? <div className="h-[420px] animate-pulse rounded-lg bg-fu-track-soft" /> : !hs.length ? <None t={last ? "Nothing to show yet: no shifts on the sheet, and sales by hour aren't on file for this store." : "No shifts on the sheet yet, and sales by hour aren't on file yet."} /> : <>
        <div className={cn("grid gap-x-8 gap-y-6", anyShift && "lg:grid-cols-2")}>
          {!anyShift ? null : <div className="min-w-0"><h3 className="mb-2 h-6 truncate text-[15px] font-medium text-foreground">People on</h3>
            <Heat top h={wide ? 30 : 28} head={64} sel={pick} onPick={tap} rows={hs.map((h) => ({ k: String(h), l: hour(h) })).concat([{ k: "t", l: "Hours" }])} cols={cols}
              cell={(r, c) => { if (r === hs.length) return { t: 0, plain: true, s: W.worked[c] ? h1(W.worked[c]) : "", tip: hw(W.worked[c]) + " worked inside " + DAYS[c] }; const v = W.on[c][hs[r]]; return { t: v > 0 ? shade(v, 0, hiOn) : 0, s: v > 0 ? h1(v) : "", tip: words(c, hs[r]) }; }} /></div>}
          <div className="min-w-0"><h3 className="mb-2 h-6 truncate text-[15px] font-medium text-foreground">{m === "Per person on" ? "Usual transactions for each person on" : "Usual " + m.toLowerCase() + ", same weekday"}</h3>
            {wait ? <div className="h-[420px] animate-pulse rounded-lg bg-fu-track-soft" /> : !anyU ? <None t={q1.err || q2.err || "Sales by hour aren't on file for this store yet."} /> : <Heat top h={wide ? 30 : 28} head={64} sel={pick} onPick={tap} rows={hs.map((h) => ({ k: String(h), l: hour(h) })).concat([{ k: "t", l: m === "Per person on" ? "Per hour" : "All day" }])} cols={cols}
              cell={(r, c) => { const x = u[c]; if (!x) return { t: 0, plain: true, dim: true, s: "-", tip: "Not on file" };
                if (r === hs.length) { const v = m === "Transactions" ? x.txDay : m === "Sales" ? x.amtDay : W.worked[c] > 0 ? x.txDay / W.worked[c] : null; return { t: 0, plain: true, s: v == null ? "" : m === "Sales" ? tiny(v) : num(v), tip: m === "Per person on" ? "Usual transactions for each scheduled hour, " + DAYS[c] : "A usual " + DAYS[c] + ": " + num(x.txDay) + " transactions, " + money(x.amtDay) }; }
                const v = val(c, hs[r]); return v == null ? { t: 0, dim: true, s: x.tx[hs[r]] >= 1 ? "-" : "", tip: words(c, hs[r]) } : { t: v > 0 ? shade(v, 0, hiV) : 0, s: v > 0 ? (m === "Sales" ? tiny(v) : num(v)) : "", tip: words(c, hs[r]) }; }} />}</div>
        </div>
        <p role="status" className="mt-4 rounded-xl bg-fu-track px-4 py-3 text-[15px] leading-snug text-fu-body">{pick && pick[0] < hs.length ? words(pick[1], hs[pick[0]]) : "Tap an hour to read it in words."}</p>
        <div className="flex flex-col gap-1.5 pt-3 text-[14px] leading-snug text-muted-foreground"><p className="flex flex-wrap items-center gap-x-3 gap-y-1"><Shade lo="Fewer" hi="More" /><span>{m === "Sales" ? "Sales are net sales in dollars (K is thousands)." : m === "Per person on" ? "A dash is an hour with transactions and nobody on." : "Transactions are checks rung at the register."}</span></p>
          {anyU ? <p>{fromWords(u)}</p> : null}
          {W.overnight ? <p>A shift across midnight counts in the day it is worked, so the Hours row here can differ from the sheet's.{W.carried ? " Sunday morning includes " + hw(W.carried) + " from last Saturday night's sheet." : ""}{W.out ? " " + hw(W.out) + " of this Saturday night fall on next Sunday." : ""}</p> : null}
          {hol.some(Boolean) ? <p>{hol.map((x, j) => (x ? DAY3[j] + " " + md(ds[j]) + " is " + x : "")).filter(Boolean).join(", ")}: a usual day may not fit.</p> : null}</div></>}
    </Card>
    {anyShift ? <Card title="Transactions for each person on" sub="Each hour's usual transactions divided by the people on. Held against this store's own week, not a target. Said, not judged">
      {wait ? <div className="h-[120px] animate-pulse rounded-lg bg-fu-track-soft" /> : !anyU ? <None t="Transactions by hour aren't on file for this store yet." /> : so.typical == null || so.hours < 6 ? <None t="Add more shifts to compare the hours with each other." /> : <>
        <p className="mb-4 text-[15px] leading-snug text-fu-body">Across this week the store's usual is about <b className="font-medium text-foreground">{tx(so.typical)} an hour for each person on</b>. Far more is twice that or more. Far fewer is half of it or less with two or more people on.</p>
        <div className="grid gap-x-8 gap-y-5 lg:grid-cols-3"><StandList t="Far more for each person on" rows={so.high} none="No hour is at twice the usual." /><StandList t="Far fewer for each person on" rows={so.low} none="No hour with two or more on is at half the usual." /><StandList t="Transactions and no one on" rows={so.none} none="Every hour with transactions has someone on." /></div></>}
    </Card> : null}
    <Two>
      <Card title="Each person's week" sub="Hours, days worked, and shifts close together" className="overflow-hidden" body="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5">{named.length ? <table className="w-full text-[15px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground"><tr><th scope="col" className="py-2 pl-4 pr-2 text-left font-medium sm:pl-5">Name</th><th scope="col" className="px-2 py-2 text-right font-medium">Days</th><th scope="col" className="py-2 pl-2 pr-4 text-right font-medium sm:pr-5">Hours</th></tr></thead>
        <tbody>{named.map(({ r, i, p }) => <tr key={i} className="border-b border-border align-top text-foreground last:border-b-0"><td className="py-2.5 pl-4 pr-2 sm:pl-5"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="font-medium [overflow-wrap:anywhere]">{who(r, i)}</b>{p.over40 ? <Badge>Over 40 hours</Badge> : null}</span>{p.notes.map((t) => <span key={t} className="mt-0.5 block text-[14px] leading-snug text-fu-body">{t}</span>)}{p.unread ? <span className="mt-0.5 block text-[14px] leading-snug text-muted-foreground">{p.unread === 1 ? "1 box not read, left out of the hours" : p.unread + " boxes not read, left out of the hours"}</span> : null}</td><td className="px-2 py-2.5 text-right tabular-nums">{p.days || ""}</td><td className="py-2.5 pl-2 pr-4 text-right font-medium tabular-nums sm:pr-5">{p.shifts ? h1(p.hours) : ""}</td></tr>)}</tbody>
        <tfoot><tr className="border-t border-border bg-fu-sunken font-medium text-foreground"><td className="py-2.5 pl-4 pr-2 sm:pl-5">{people(named.length)}</td><td /><td className="py-2.5 pl-2 pr-4 text-right tabular-nums sm:pr-5">{h1(W.hours)}</td></tr></tfoot></table> : <div className="px-4 pb-4 sm:px-5 sm:pb-5"><None t="Nobody on the sheet yet." /></div>}
        {named.length ? <p className="border-t border-border px-4 py-3 text-[14px] leading-snug text-muted-foreground sm:px-5">Over 40 hours is the sheet's own total for the week, start to end, breaks not taken out. A note shows when under 10 hours sit between one day's last shift and the next day's first.</p> : null}</Card>
      <Card title="Day totals" sub="Hours scheduled next to that weekday's usual sales and transactions" className="overflow-hidden" body="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5"><table className="w-full text-[15px] max-[23.4rem]:text-[13px]"><thead className="border-y border-border bg-fu-sunken text-[14px] text-muted-foreground max-[23.4rem]:text-[13px]"><tr><th scope="col" className="py-2 pl-4 pr-1 text-left font-medium sm:pl-5">Day</th><th scope="col" className="px-1 py-2 text-right font-medium">Hours</th><th scope="col" className="px-1 py-2 text-right font-medium max-sm:hidden lg:max-xl:hidden">People</th><th scope="col" className="px-1 py-2 text-right font-medium">Transactions</th><th scope="col" className="py-2 pl-1 pr-4 text-right font-medium sm:px-1 lg:max-xl:pr-5">Sales</th><th scope="col" className="py-2 pl-1 pr-5 text-right font-medium max-sm:hidden lg:max-xl:hidden">Sales per hour</th></tr></thead>
        <tbody>{ds.map((d, j) => { const x = u[j], hrs = W.worked[j]; return <tr key={d} className="border-b border-border align-top text-foreground"><td className="py-2.5 pl-4 pr-1 sm:pl-5"><b className="block font-medium">{DAY3[j]} <span className="whitespace-nowrap">{md(d)}</span></b><span className="block text-[13px] leading-tight text-muted-foreground">{wait ? "" : x ? "from " + days(x.days.length) + (x.days.some((q) => holiday(q)) ? ", a holiday" : "") : "not on file"}{hol[j] ? ". " + hol[j] : ""}</span></td><td className="px-1 py-2.5 text-right font-medium tabular-nums">{hrs ? h1(hrs) : "-"}</td><td className="px-1 py-2.5 text-right tabular-nums max-sm:hidden lg:max-xl:hidden">{W.heads[j] || "-"}</td><td className="px-1 py-2.5 text-right tabular-nums">{x ? num(x.txDay) : "-"}</td><td className="py-2.5 pl-1 pr-4 text-right tabular-nums sm:px-1 lg:max-xl:pr-5">{x ? money(x.amtDay) : "-"}{x && hrs > 0 ? <span className="block whitespace-nowrap text-[13px] leading-tight text-muted-foreground sm:hidden lg:max-xl:block">{cents(x.amtDay / hrs)} an hour</span> : null}</td><td className="py-2.5 pl-1 pr-5 text-right tabular-nums max-sm:hidden lg:max-xl:hidden">{x && hrs > 0 ? cents(x.amtDay / hrs) : "-"}</td></tr>; })}</tbody>
        <tfoot><tr className="bg-fu-sunken align-top font-medium text-foreground"><td className="py-2.5 pl-4 pr-1 sm:pl-5">Week</td><td className="px-1 py-2.5 text-right tabular-nums">{worked ? h1(worked) : "-"}</td><td className="max-sm:hidden lg:max-xl:hidden" /><td className="px-1 py-2.5 text-right tabular-nums">{allU ? num(txW) : "-"}</td><td className="py-2.5 pl-1 pr-4 text-right tabular-nums sm:px-1 lg:max-xl:pr-5">{allU ? money(amtW) : "-"}{allU && worked > 0 ? <span className="block whitespace-nowrap text-[13px] font-normal leading-tight text-muted-foreground sm:hidden lg:max-xl:block">{cents(amtW / worked)} an hour</span> : null}</td><td className="py-2.5 pl-1 pr-5 text-right tabular-nums max-sm:hidden lg:max-xl:hidden">{allU && worked > 0 ? cents(amtW / worked) : "-"}</td></tr></tfoot></table>
        <p className="border-t border-border px-4 py-3 text-[14px] leading-snug text-muted-foreground sm:px-5">Hours are the hours worked inside each day. Transactions and sales are that weekday's usual at this store, not a forecast. Sales per hour<span className="sm:hidden lg:max-xl:inline"> (the smaller number under Sales)</span> is usual sales for each scheduled hour. A dash means it isn't on file or nobody is scheduled.</p></Card>
    </Two>
  </>;
}

// ---- the page: pick a store and a week
export function Schedule() {
  useS(); const L = scoped().slice().sort((a, b) => a.short.localeCompare(b.short)), m = /^(.*?)(?:_(\d{4}-\d{2}-\d{2}))?$/.exec(S.sub || "") || [], now = sunday(today());
  let kept0 = ""; try { kept0 = localStorage.getItem("ft-sched-store") || ""; } catch { /* starts at the first store */ }
  const code = H.by[m[1] || ""] ? m[1] : H.by[kept0] && (L.some((s) => s.code === kept0) || !L.length) ? kept0 : L[0]?.code || "", store = H.by[code], week = m[2] && !isNaN(new Date(m[2] + "T12:00:00Z").getTime()) ? sunday(m[2]) : now;
  React.useEffect(() => { if (code) { pull(code, week); pull(code, addDays(week, -7)); pullList(code); try { localStorage.setItem("ft-sched-store", code); } catch { /* only this visit */ } } });
  const cur = kept[wk(code, week)], prev = kept[wk(code, addDays(week, -7))], list = lists[code], weeks = Array.isArray(list) ? list : null, to = (c: string, w: string) => go("schedule", c + "_" + w);
  // last week's sheet as saved, or as it sits unsaved on this device when nothing is saved
  const before = React.useMemo(() => (prev && typeof prev === "object" && prev.rows.length ? prev.rows : code ? draftGet(code, addDays(week, -7)) : null), [prev, code, week]);
  if (!store) return <Page title="Schedule"><Card><None t="No stores are on file yet." /></Card></Page>;
  const opts = Array.from(new Set([week, now, addDays(now, 7)].concat((weeks || []).map((x) => x.week)))).sort().reverse(), label = (w: string) => span(w) + (w === now ? ", this week" : w === addDays(now, 7) ? ", next week" : "") + ((weeks || []).some((x) => x.week === w) ? ", saved" : "");
  const stores = L.some((s) => s.code === code) ? L : [store].concat(L);
  return <Page title="Schedule" sub={store.short + ", " + where(store) + ". Sunday " + md(week) + " to Saturday " + md(addDays(week, 6)) + ". Your own sheet, with who is on next to the transactions and sales you already look at"}
    right={<><Select value={code} onValueChange={(v) => to(v, week)}><SelectTrigger aria-label="Store" className="min-w-0 max-w-full sm:max-w-[260px] [&>span]:block [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{stores.map((s) => <SelectItem key={s.code} value={s.code}>{s.short}{s.city ? ", " + s.city : ""}</SelectItem>)}</SelectContent></Select>
      <span className="flex min-w-0 items-center gap-1"><IconButton icon="chevron-right" label="The week before" className="shrink-0 [&_svg]:rotate-180" onClick={() => to(code, addDays(week, -7))} /><Select value={week} onValueChange={(v) => to(code, v)}><SelectTrigger aria-label="Week" className="min-w-0 [&>span]:block [&>span]:truncate"><SelectValue /></SelectTrigger><SelectContent align="end" className="max-h-[60vh]">{opts.map((w) => <SelectItem key={w} value={w}>{label(w)}</SelectItem>)}</SelectContent></Select><IconButton icon="chevron-right" label="The week after" className="shrink-0" onClick={() => to(code, addDays(week, 7))} /></span></>}>
    {!cur || cur === "wait" || prev === "wait" || !prev ? <><Wait h={320} /><Wait h={62} /></> : <Sheet key={wk(code, week)} store={store} week={week} got={cur === "fail" ? null : cur} before={before} />}
  </Page>;
}
