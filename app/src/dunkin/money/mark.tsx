// Take a finding on, say it is fixed, change the day or the note, or take it back. Saved with dunkin_finding_mark: nothing is ever taken away, and every change is kept with who and when.
// <MarkButton kind="labor" /> goes on a finding's own screen; the Results page opens the same panel.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, Fold, Seg, Tag } from "@/components/kit";
import { cn } from "@/lib/utils";
import { k } from "@/lib/format";
import { H, db, fmtD, reread, useAsk } from "@/dunkin/core";
import { None, Oops } from "@/dunkin/parts";
import { city, nm, type Kind } from "@/dunkin/money/parts";
import { FAIL, SAID, waitFor, type Mark, type OpenRow, type Res } from "@/dunkin/results";

export const SHORT: Record<string, string> = { visits: "Visits falling in the worst hours", broke: "Sales broke away", labor: "Labor over the usual", opened: "A new store nearby", hour: "The last hour doesn't pay", fees: "The donut kitchen's surcharges", bacon: "Too much bacon bought", prices: "Menu prices under the state", munchkins: "Two limited-time Munchkins at once", orders: "Donut orders don't follow the day", cash: "Deposits not keyed", use: "Bought but not rung up" };
export const short = (kind: string) => SHORT[kind] || kind.charAt(0).toUpperCase() + kind.slice(1);
export const day = (d: string) => fmtD(d.slice(0, 10), { month: "short", day: "numeric" }), stamp = (t: string) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
export const who = { get: () => { try { return localStorage.getItem("ft-name") || ""; } catch { return ""; } }, set: (t: string) => { try { localStorage.setItem("ft-name", t); } catch { /* only this time */ } } };
export const useResults = () => useAsk<Res>("dunkin_results", { p_what: "page" });
const Field = ({ l, children }: { l: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-[14px] text-muted-foreground">{l}</span>{children}</label>;
const Bad = ({ t }: { t: string }) => (t ? <p role="alert" className="rounded-lg bg-fu-negative-soft px-3 py-2 text-[14px] leading-snug text-fu-negative-text">{t}</p> : null);
const line = "h-11 text-[16px] focus-visible:border-foreground focus-visible:shadow-none";

/** Saves, then reads the page and the list again. The words to show when it didn't work, or nothing */
async function save(p: Record<string, unknown>, m?: Mark): Promise<string> {
  try {
    const { data, error } = await db.rpc("dunkin_finding_mark", { p: m ? { ...p, seen: m.updated } : p, p_id: m ? m.id : null }), d = data as { saved?: boolean; why?: string } | null;
    if (error || !d) return "It didn't save. Try again in a minute.";
    if (!d.saved) { if (d.why === "changed") reread("dunkin_results"); return FAIL[d.why || ""] || FAIL.shape; }
    reread("dunkin_results"); return "";
  } catch { return "It didn't save. Check your connection."; }
}
/** The stores of a finding, to tick */
function Ticks({ rows, v, on }: { rows: OpenRow[]; v: string[]; on: (v: string[]) => void }) {
  const [all, setAll] = React.useState(rows.length <= 8), L = all ? rows : rows.slice(0, 7), every = v.length === rows.length;
  const box = (key: string, is: boolean, go: () => void, children: React.ReactNode) => <button key={key} type="button" role="checkbox" aria-checked={is} onClick={go} className="flex min-h-12 w-full items-center gap-3 border-b border-border py-2 text-left last:border-b-0"><span className={cn("flex size-5 shrink-0 items-center justify-center rounded-[6px] border", is ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card")}>{is ? <Icon name="check" size={14} /> : null}</span>{children}</button>;
  return <div role="group" aria-label="Stores"><p className="mb-0.5 text-[14px] text-muted-foreground">{v.length ? v.length + (v.length === 1 ? " store" : " stores") + " picked" : "Which stores"}</p>
    {rows.length > 1 ? box("all", every, () => on(every ? [] : rows.map((r) => r[1])), <span className="text-[15px] font-medium text-foreground">All {rows.length}</span>) : null}
    {L.map((r) => { const is = v.includes(r[1]); return box(r[1], is, () => on(is ? v.filter((c) => c !== r[1]) : v.concat(r[1])), <><span className="min-w-0 flex-1"><span className="block text-[15px] font-medium leading-tight text-foreground">{nm(r[1])}</span><span className="block text-[13px] text-muted-foreground">{city(r[1])}</span></span>{r[2] != null ? <span className="shrink-0 text-[14px] tabular-nums text-fu-body">{k(r[2])} a year</span> : null}</>); })}
    {all ? null : <button type="button" onClick={() => setAll(true)} className="h-11 text-[14px] font-medium text-muted-foreground hover:text-foreground">Show all {rows.length} stores</button>}</div>;
}
export type Want = { kind?: string; codes?: string[]; mark?: Mark };
export function MarkPanel({ want, close }: { want: Want; close: () => void }) {
  const m = want.mark, q = useAsk<{ rows: OpenRow[] }>("dunkin_results", m ? null : { p_what: "open" }), pg = useResults().d, rows = q.d?.rows || [], kinds = Array.from(new Set(rows.map((r) => r[0]))).filter((x) => x);
  const today = pg?.today || H.LATEST, [kind, setKind] = React.useState(want.kind || ""), K = kind || kinds[0] || "", mine = rows.filter((r) => r[0] === K), solo = mine.length === 1, [codes, setCodes] = React.useState<string[]>(want.codes || []), picked = solo ? [mine[0][1]] : codes;
  const [state, setState] = React.useState<string>(m ? SAID[m.state] : SAID.on), [since, setSince] = React.useState(m?.since || today), [fixed, setFixed] = React.useState(m?.fixed_on || today), [note, setNote] = React.useState(m?.note || ""), [name, setName] = React.useState(who.get), [busy, setBusy] = React.useState(false), [err, setErr] = React.useState("");
  const run = async (p: Record<string, unknown>) => { setBusy(true); setErr(""); const n = name.trim(); who.set(n); const t = await save(n ? { ...p, name: n } : p, m); setBusy(false); if (t) setErr(t); else close(); }, isFixed = state === SAID.fixed;
  const Day = ({ l, v, on, min }: { l: string; v: string; on: (v: string) => void; min?: string }) => <Field l={l}><Input type="date" value={v} max={today} min={min} onChange={(e) => on(e.target.value)} className={line} /></Field>;
  const go = () => run(m ? { state: isFixed ? "fixed" : "on", since, note, ...(isFixed ? { fixed_on: fixed } : {}) } : { kind: K, codes: picked, state: isFixed ? "fixed" : "on", since: isFixed ? fixed : since, note });
  return <Drawer open wide onClose={close} title={m ? (m.code ? nm(m.code) : "Every store") : "Take a finding on"} sub={m ? short(m.kind) : "From that day its number is followed"} foot={m?.undone ? <Button disabled={busy} onClick={() => run({ undone: false })}>Bring it back</Button> : <>
      {m ? <Button variant="ghost" className="mr-auto px-3" disabled={busy} onClick={() => run({ undone: true })}>Take it back</Button> : <Button variant="outline" onClick={close}>Cancel</Button>}<Button disabled={busy || (!m && !picked.length)} onClick={go}>{busy ? "Saving" : "Save"}</Button></>}>
    {m ? <p className="text-[15px] leading-snug text-fu-body">It said: {m.claim}</p> : !q.d ? (q.err ? <Oops t={q.err} again={q.again} /> : <None t="Loading" />) : !rows.length ? <None t="Everything on the list is taken on" icon="check" /> : <>
      <div><p className="mb-1.5 text-[14px] text-muted-foreground">Which finding</p><Select value={K} onValueChange={(x) => { setKind(x); setCodes([]); }}><SelectTrigger aria-label="Which finding" className="h-11 w-full text-[16px]"><SelectValue /></SelectTrigger><SelectContent className="max-h-[60vh]">{kinds.map((x) => <SelectItem key={x} value={x}>{short(x)}</SelectItem>)}</SelectContent></Select></div>
      {solo ? <p className="text-[15px] leading-snug text-fu-body">{mine[0][1] ? nm(mine[0][1]) + ". " : "For every store. "}{mine[0][3]}</p> : <Ticks key={K} rows={mine} v={codes} on={setCodes} />}</>}
    {m?.undone ? <p className="text-[15px] text-fu-body">Taken back {stamp(m.undone)}.</p> : <>
      <div><p className="mb-1.5 text-[14px] text-muted-foreground">Where it stands</p><Seg o={[SAID.on, SAID.fixed]} v={state} on={setState} /></div>
      {isFixed ? <>{m ? Day({ l: "Started", v: since, on: setSince }) : null}{Day({ l: "Fixed on", v: fixed, on: setFixed, min: m ? since : undefined })}</> : Day({ l: "Started", v: since, on: setSince })}
      <Field l="What was changed"><textarea rows={2} value={note} maxLength={400} placeholder="Optional" onChange={(e) => setNote(e.target.value)} className="w-full min-w-0 resize-y rounded-sm border border-input bg-card px-2.5 py-2 text-[16px] leading-snug text-foreground outline-none placeholder:text-fu-faint focus-visible:border-foreground" /></Field>
      <Field l="Your name, shown next to it"><Input value={name} maxLength={60} placeholder="Optional" autoComplete="off" onChange={(e) => setName(e.target.value)} className={line} /></Field>
      <p className="text-[14px] leading-snug text-muted-foreground">Read after {waitFor(m?.kind || K)}, against similar stores nobody is working on. Nothing in the store systems is changed.</p></>}
    <Bad t={err} />
    {m?.log?.length ? <Fold l="What has changed" n={m.log.length}><ul className="flex flex-col gap-1.5 text-[14px] leading-snug text-fu-body">{m.log.map(([at, what, by, said], i) => <li key={i}>{what}, {stamp(at)}{by ? ", by " + by : ""}{said ? <span className="block text-muted-foreground [overflow-wrap:anywhere]">{said}</span> : null}</li>)}</ul></Fold> : null}
  </Drawer>;
}
/** Opens the panel: [open, the panel itself] */
export function useMark(): [(w: Want) => void, React.ReactNode] { const [w, setW] = React.useState<Want | null>(null), n = React.useRef(0); return [(x) => { n.current++; setW(x); }, w ? <MarkPanel key={n.current} want={w} close={() => setW(null)} /> : null]; }
/** On a finding's own screen. Says how many stores are taken on already */
export function MarkButton({ kind }: { kind: Kind }) {
  const [open, panel] = useMark(), d = useResults().d, n = (d?.marks || []).filter((x) => x.kind === kind && !x.undone).length;
  return <>{n ? <Tag icon="check" className="border border-border bg-card">{n + (kind === "fees" || kind === "munchkins" ? " mark" : n === 1 ? " store" : " stores") + " taken on"}</Tag> : null}<Button size="sm" variant="outline" onClick={() => open({ kind })}>We're on it</Button>{panel}</>;
}
