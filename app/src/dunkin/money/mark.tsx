// "We're on it" and "It's fixed": one tap, saved at once, with Undo. A day, a note or a name are there for who wants them and never asked for.
// Saved with dunkin_finding_mark, the one write function of finding_marks (shared with To do): nothing is taken away, and every change is kept with who and when.
import * as React from "react";
import { Button } from "@/components/ui/button-clean";
import { Checkbox } from "@/components/ui/checkbox-clean";
import { DatePicker } from "@/components/ui/date-picker-clean";
import { EmptyState } from "@/components/ui/empty-state-clean";
import { Icon } from "@/components/ui/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton-clean";
import { TextArea } from "@/components/ui/text-area-clean";
import { TextField } from "@/components/ui/text-field-clean";
import { toast } from "@/components/ui/toaster-clean";
import { ToggleGroup } from "@/components/ui/toggle-group-clean";
import { Drawer, Fold } from "@/components/kit";
import { k } from "@/lib/format";
import { H, addD, db, fmtD, reread, useAsk } from "@/dunkin/core";
import { Oops } from "@/dunkin/parts";
import { city, nm, type Kind } from "@/dunkin/money/parts";
import { DAYS_TO, FAIL, byUse, SAID, type Mark, type OpenRow, type Res } from "@/dunkin/results";

export const SHORT: Record<string, string> = { visits: "Visits falling in the worst hours", broke: "Sales broke away", labor: "Labor over the usual", opened: "A new store nearby", hour: "The last hour doesn't pay", fees: "The donut kitchen's surcharges", bacon: "Too much bacon bought", prices: "Menu prices under the state", munchkins: "Two limited-time Munchkins at once", orders: "Donut orders don't follow the day", cash: "Deposits not keyed", use: "Bought but not rung up" };
export const short = (kind: string) => SHORT[kind] || kind.charAt(0).toUpperCase() + kind.slice(1);
export const day = (d: string) => fmtD(d.slice(0, 10), { month: "short", day: "numeric" }), stamp = (t: string) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
export const who = { get: () => { try { return localStorage.getItem("ft-name") || ""; } catch { return ""; } }, set: (t: string) => { try { localStorage.setItem("ft-name", t); } catch { /* only this time */ } } };
export const useResults = () => useAsk<Res>("dunkin_results", { p_what: "page" });
/** A full 44 px to press on a phone */
export const TALL = (innerWidth < 640 ? { "--h": "44px" } : {}) as React.CSSProperties;
const at = (d: string) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))), iso = (d: Date) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

async function send(p: Record<string, unknown>, id: number | null = null): Promise<{ err?: string; ids?: number[] }> {
  try {
    const name = who.get().trim(), { data, error } = await db.rpc("dunkin_finding_mark", { p: name ? { name, ...p } : p, p_id: id }), d = data as { saved?: boolean; why?: string; ids?: number[] } | null;
    if (error || !d) return { err: "It didn't save. Try again in a minute." };
    if (!d.saved) { if (d.why === "changed") reread("dunkin_results"); return { err: FAIL[d.why || ""] || FAIL.shape }; }
    return { ids: d.ids || [] };
  } catch { return { err: "It didn't save. Check your connection." }; }
}
const undo = (run: () => Promise<{ err?: string }[]>) => ({ label: "Undo", onClick: () => { run().then((L) => { const bad = L.find((x) => x.err); reread("dunkin_results"); if (bad) toast.error(bad.err!); else toast("Undone"); }); } });
/** Take stores on, or say they are fixed: saved at once, with Undo. True when it worked */
export async function take(kind: string, codes: string[], state: "on" | "fixed", today: string, more: { since?: string; note?: string } = {}): Promise<boolean> {
  const r = await send({ kind, codes, state, since: more.since || today, ...(more.note ? { note: more.note } : {}) }); if (r.err) { toast.error(r.err); return false; }
  reread("dunkin_results"); const n = codes.length, name = n > 1 ? n + " stores" : codes[0] ? nm(codes[0]) : "Every store";
  toast.success(SAID[state] + ": " + name, { description: "First answer about " + day(addD(more.since || today, DAYS_TO(kind))), action: undo(() => Promise.all(r.ids!.map((id) => send({ undone: true }, id)))) }); return true;
}
/** Change one that is on file. said: what the toast says */
export async function change(m: Mark, p: Record<string, unknown>, said: string): Promise<boolean> {
  const r = await send({ ...p, seen: m.updated }, m.id); if (r.err) { toast.error(r.err); return false; }
  reread("dunkin_results"); toast.success(said, { action: undo(async () => [await send("undone" in p ? { undone: !p.undone } : { state: m.state, since: m.since, fixed_on: m.fixed_on, note: m.note || "" }, m.id)]) }); return true;
}
export const fixed = (m: Mark, today: string) => change(m, { state: "fixed", fixed_on: today }, "Fixed: " + (m.code ? nm(m.code) : "every store"));

const Day = ({ l, v, on, min, max }: { l: string; v: string; on: (v: string) => void; min?: string; max: string }) => <DatePicker label={l} size="lg" value={at(v)} today={at(max)} max={at(max)} min={at(min || addD(max, -180))} onChange={(d) => on(iso(d))} />;
export type Want = { kind?: string; codes?: string[]; mark?: Mark };
/** Which stores, then one of two buttons. The day is today unless somebody opens "Another day, or a note" */
function NewPanel({ want, close }: { want: Want; close: () => void }) {
  const q = useAsk<{ rows: OpenRow[] }>("dunkin_results", { p_what: "open" }), today = useResults().d?.today || H.LATEST, rows = q.d?.rows || [], kinds = byUse(Array.from(new Set(rows.map((r) => r[0])))), [kind, setKind] = React.useState(want.kind || ""), K = kind || kinds[0] || "", mine = rows.filter((r) => r[0] === K), solo = mine.length === 1;
  const [codes, setCodes] = React.useState<string[]>(want.codes || []), picked = solo ? [mine[0][1]] : codes, [since, setSince] = React.useState(today), [note, setNote] = React.useState(""), [name, setName] = React.useState(who.get), [busy, setBusy] = React.useState(""), [all, setAll] = React.useState(false), L = all || mine.length < 9 ? mine : mine.slice(0, 7);
  const run = async (s: "on" | "fixed") => { setBusy(s); who.set(name.trim()); const ok = await take(K, picked, s, today, { since, note: note.trim() }); setBusy(""); if (ok) close(); }, flip = (c: string) => setCodes(codes.includes(c) ? codes.filter((x) => x !== c) : codes.concat(c));
  return <Drawer open onClose={close} title={want.kind ? short(K) : "What are you working on?"} sub={picked.length && !solo ? picked.length + (picked.length === 1 ? " store picked" : " stores picked") : solo ? undefined : "Pick the stores"} foot={<><Button size="lg" variant="secondary" style={TALL} disabled={!picked.length || !!busy} loading={busy === "fixed"} onClick={() => run("fixed")}>It's fixed already</Button><Button size="lg" style={TALL} disabled={!picked.length || !!busy} loading={busy === "on"} onClick={() => run("on")}>We're on it</Button></>}>
    {!q.d ? (q.err ? <Oops t={q.err} again={q.again} /> : <div className="flex flex-col gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={52} />)}</div>) : !mine.length && want.kind || !rows.length ? <EmptyState bare icon={<Icon name="check" size={18} />} title="All of these are taken on" text="See them on Results" /> : <>
      {want.kind ? null : <Select value={K} onValueChange={(x) => { setKind(x); setCodes([]); setAll(false); }}><SelectTrigger aria-label="Which finding" className="h-11 w-full shrink-0 text-[16px]"><SelectValue /></SelectTrigger><SelectContent className="max-h-[60vh]">{kinds.map((x) => <SelectItem key={x} value={x}>{short(x)}</SelectItem>)}</SelectContent></Select>}
      {solo ? <p className="text-[15px] leading-snug text-fu-body">{mine[0][1] ? nm(mine[0][1]) + ". " : ""}{mine[0][3]}</p> : <div className="flex flex-col gap-2" role="group" aria-label="Stores">{mine.length > 1 ? <Checkbox label={"All " + mine.length + " stores"} checked={codes.length === mine.length} indeterminate={codes.length > 0 && codes.length < mine.length} onChange={() => setCodes(codes.length === mine.length ? [] : mine.map((r) => r[1]))} className="py-1.5" /> : null}
        {L.map((r) => <Checkbox key={r[1]} variant="card" label={nm(r[1])} description={[city(r[1]), r[2] != null ? k(r[2]) + " a year, found" : ""].filter(Boolean).join(". ")} checked={codes.includes(r[1])} onChange={() => flip(r[1])} />)}{L.length < mine.length ? <Button variant="ghost" size="lg" style={TALL} onClick={() => setAll(true)}>{"Show all " + mine.length}</Button> : null}</div>}
      <Fold l="Another day, or a note"><div className="flex flex-col gap-4 pt-1">{Day({ l: "Started", v: since, on: setSince, max: today })}<TextArea label="What changed" optional value={note} maxLength={400} minRows={2} onChange={(e) => setNote(e.target.value)} /><TextField label="Your name" optional size="lg" value={name} maxLength={60} autoComplete="off" onChange={(e) => setName(e.target.value)} /></div></Fold></>}
  </Drawer>;
}
/** One that is on file: where it stands, its days, its note, or take it back */
function EditPanel({ m, close }: { m: Mark; close: () => void }) {
  const today = useResults().d?.today || H.LATEST, [state, setState] = React.useState<"on" | "fixed">(m.state), [since, setSince] = React.useState(m.since), [done, setDone] = React.useState(m.fixed_on || today), [note, setNote] = React.useState(m.note || ""), [busy, setBusy] = React.useState(false);
  const run = async (p: Record<string, unknown>, said: string) => { setBusy(true); const ok = await change(m, p, said); setBusy(false); if (ok) close(); };
  return <Drawer open onClose={close} title={m.code ? nm(m.code) : "Every store"} sub={short(m.kind)} foot={m.undone ? <Button size="lg" style={TALL} loading={busy} onClick={() => run({ undone: false }, "Brought back")}>Bring it back</Button> : <><Button size="lg" variant="ghost" style={TALL} disabled={busy} className="mr-auto" onClick={() => run({ undone: true }, "Taken back")}>Take it back</Button><Button size="lg" style={TALL} loading={busy} onClick={() => run({ state, since, note, ...(state === "fixed" ? { fixed_on: done } : {}) }, "Saved")}>Save</Button></>}>
    {m.undone ? <p className="text-[15px] text-fu-body">Taken back {stamp(m.undone)}.</p> : <><ToggleGroup type="single" variant="tray" size="lg" aria-label="Where it stands" value={state} onChange={(v) => { if (v) setState(v); }} items={[{ value: "on", label: SAID.on }, { value: "fixed", label: SAID.fixed }]} />
      {Day({ l: "Started", v: since, on: setSince, max: today })}{state === "fixed" ? Day({ l: "Fixed", v: done, on: setDone, min: since, max: today }) : null}<TextArea label="What changed" optional value={note} maxLength={400} minRows={2} onChange={(e) => setNote(e.target.value)} /></>}
    {m.log?.length ? <Fold l="What has changed" n={m.log.length}><ul className="flex flex-col gap-1.5 text-[14px] leading-snug text-fu-body">{m.log.map(([t, what, by, said], i) => <li key={i}>{what}, {stamp(t)}{by ? ", by " + by : ""}{said ? <span className="block text-muted-foreground [overflow-wrap:anywhere]">{said}</span> : null}</li>)}</ul></Fold> : null}</Drawer>;
}
/** Opens the panel: [open, the panel itself] */
export function useMark(): [(w: Want) => void, React.ReactNode] { const [w, setW] = React.useState<Want | null>(null), n = React.useRef(0), close = () => setW(null); return [(x) => { n.current++; setW(x); }, w ? (w.mark ? <EditPanel key={n.current} m={w.mark} close={close} /> : <NewPanel key={n.current} want={w} close={close} />) : null]; }
/** On a finding's own screen: says how many stores are taken on already, and takes more */
export function MarkButton({ kind }: { kind: Kind }) {
  const [open, panel] = useMark(), d = useResults().d, n = (d?.marks || []).filter((x) => x.kind === kind && !x.undone).length;
  return <><Button size="lg" style={TALL} onClick={() => open({ kind })}>{n ? "We're on it (" + n + ")" : "We're on it"}</Button>{panel}</>;
}
