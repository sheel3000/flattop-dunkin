// Buying > Prices > To claim: every vendor bill is checked each morning, and what looks wrong is one list. Three things come first, because that is a week's work.
// A row opens a panel: what the bill says next to what it should say, one line on why it may still be right, and three buttons. "Ask the vendor" only makes words to copy: nothing is sent from here.
// What a person presses is saved by dunkin_bill_mark with its history, and every press can be undone. The names and the words are in bills.ts.
import * as React from "react";
import { Card, Drawer, Fold, Page, Seg, SortTh, Tag, Tile, Tiles, type Sort, type Why } from "@/components/kit";
import { sortBy, useTurn } from "@/dunkin/buyparts";
import { Badge } from "@/components/ui/badge-clean";
import { Button } from "@/components/ui/button-clean";
import { Checkbox } from "@/components/ui/checkbox-clean";
import { DatePicker } from "@/components/ui/date-picker-clean";
import { EmptyState } from "@/components/ui/empty-state-clean";
import { FilterMenu, type FilterValue } from "@/components/ui/filter-menu-clean";
import { Icon, type IconName } from "@/components/ui/icons";
import { Popover } from "@/components/ui/popover-clean";
import { Loading, Skeleton } from "@/components/ui/skeleton-clean";
import { TextArea } from "@/components/ui/text-area-clean";
import { TextField } from "@/components/ui/text-field-clean";
import { Toaster, toast } from "@/components/ui/toaster-clean";
import { ToggleGroup } from "@/components/ui/toggle-group-clean";
import { cn } from "@/lib/utils";
import { H, count, db, fmtD, ids, md, mdY, money, num, reread, useAsk, useS } from "@/dunkin/core";
import { NotLoaded, Oops } from "@/dunkin/parts";
import { KIND, ORDER, VENDOR, claim, groups, nice, picked, placeOf, sureness, title, totals, usd, why, type Answer, type Flag, type Group, type Kind, type Line, type Shown, type State } from "@/dunkin/bills";

const nm = (c: string) => H.by[c]?.short || c, ICON: Record<Kind, IconName> = { again: "truck", twice: "invoice", fee2: "truck", unused: "invoice-add", ref2: "invoice", unpaid: "clock", more: "chef-hat", fee: "invoice", closed: "store", books2: "invoice", nobill: "invoice", high: "invoice", missing: "invoice", price: "chart-capsule", jump: "chart-capsule" };
const TABS: [string, Shown][] = [["To ask", "ask"], ["Asked", "asked"], ["Crunchtime", "books"], ["Done", "done"]];
const DID: Record<State, string> = { asked: "Asked", credited: "Credit came", right: "It's right", refused: "Vendor said no" };
const iso = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"), at = (s: string) => new Date(s + "T12:00:00");
const when = (g: Group) => (g.kind === "missing" && !g.L[0].facts.estimate ? "since " + fmtD(g.from, { month: "long", year: "numeric" }) : g.from === g.to ? mdY(g.to) : g.from.slice(0, 7) === g.to.slice(0, 7) ? md(g.from) + (Number(g.to.slice(8)) - Number(g.from.slice(8)) === 1 ? " and " : " to ") + mdY(g.to).replace(/^\S+ /, "") : (g.from.slice(0, 4) === g.to.slice(0, 4) ? md(g.from) : mdY(g.from)) + " to " + mdY(g.to)), where = (g: Group) => (g.codes.length === 1 ? nm(g.codes[0]) : count(g.codes.length, "store"));
type Press = (g: Group, L: Flag[], p: { state?: State; undo?: boolean; day?: string; amount?: number; reason?: string; like?: "store" | "all" }, say: string) => Promise<boolean>;

function Row({ g, on }: { g: Group; on: () => void }) {
  return <li className="border-t border-border first:border-t-0"><button type="button" data-claim={g.grp} onClick={on} className="-mx-2 flex min-h-[64px] w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-accent">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-fu-track text-fu-body"><Icon name={ICON[g.kind]} size={18} /></span>
    <span className="min-w-0 flex-1"><b className="block text-[15px] font-medium leading-snug text-foreground">{title(g)}</b><span className="block text-[14px] leading-snug text-muted-foreground"><span className="max-sm:block">{where(g)}<span className="max-sm:hidden">, </span></span><span className="max-sm:block">{when(g)}</span></span></span>
    <span className="shrink-0 text-right"><b className="block text-[15px] font-medium tabular-nums text-foreground">{money(g.state === "credited" ? g.got : g.amount)}</b><span className="block text-[13px] text-muted-foreground">{g.gone && g.state === "asked" ? "Looks settled" : g.state ? DID[g.state] : g.side === "books" ? VENDOR[g.vendor] : sureness(g)}</span></span>
    <Icon name="chevron-right" size={18} className="-ml-1 shrink-0 text-fu-faint" /></button></li>;
}
const List = ({ L, on }: { L: Group[]; on: (g: Group) => void }) => <ul>{L.map((g) => <Row key={g.grp + (g.state || "") + g.old} g={g} on={() => on(g)} />)}</ul>;
/** Long lists start short: the biggest are on top */
function Short({ L, on, first = 8 }: { L: Group[]; on: (g: Group) => void; first?: number }) {
  const [show, more] = useTurn(L, L.length - first <= 2 ? L.length : first, "on this list");
  return <><List L={show} on={on} />{more}</>;
}

// ---- one finding, side by side
const HEAD: Partial<Record<Kind, [string, string]>> = { again: ["First bill", "Billed again"], twice: ["First bill", "Second bill"], more: ["Ordered", "Billed"], price: ["Other stores' price", "This bill"], jump: ["Price before and after", "This bill"] };
function Lines({ f, rows }: { f: Flag; rows: Line[] }) {
  const h = HEAD[f.kind] || ["First bill", "This bill"], x = f.facts, c = (q: number | null, v: number | null) => <><span className="block tabular-nums text-foreground">{q == null ? "–" : num(q)}</span>{v == null ? null : <span className="block text-[13px] tabular-nums text-muted-foreground">{usd(v)}</span>}</>, more = rows.length - 8, [all, setAll] = React.useState(false), [by, setBy] = React.useState<Sort<"" | "l" | "a" | "b">>({ k: "", d: -1 }), /* the bill's own order until a heading is tapped, then every line, not only the ones showing */ T = by.k ? sortBy(rows, (r) => (by.k === "l" ? nice(r[0]) : by.k === "a" ? r[2] ?? r[1] : r[4] ?? r[3]), by.d) : rows;
  return <div><table data-lines className="w-full table-fixed text-[15px]"><thead><tr className="text-[14px] text-muted-foreground"><SortTh f="l" l="Item" first={1} left by={by} on={setBy} c="w-[40%] pl-0" />{h.map((t, i) => <SortTh key={t} f={i ? "b" : "a"} l={t} by={by} on={setBy} c={"[&_button]:whitespace-normal [&_button]:text-right [&_button]:leading-tight" + (i ? " pr-0" : "")} />)}</tr>{x.first || f.bill ? <tr className="text-right text-[13px] text-muted-foreground"><td /><td className="px-2 pb-2">{x.first}</td><td className="pb-2 pl-2">{f.bill}</td></tr> : null}</thead>
    <tbody>{(all ? T : T.slice(0, more > 2 ? 8 : T.length)).map((r, i) => <tr key={i} className="border-t border-border align-top"><td className="py-2 pr-2 leading-snug [overflow-wrap:anywhere]">{nice(r[0])}</td><td className="px-2 py-2 text-right">{c(r[1], r[2])}</td><td className="py-2 pl-2 text-right">{c(r[3], r[4])}</td></tr>)}</tbody></table>
    {!all && more > 2 ? <Button variant="ghost" size="lg" onClick={() => setAll(true)}>{"Show " + num(more) + " more items"}</Button> : null}</div>;
}
/** Says, should say, the difference: the whole story in one line of three */
function Three({ f, n }: { f: Flag; n: number }) {
  const o: [string, string][] = f.kind === "unused" ? [["Credit given", usd(f.amount)], ["Used", "$0.00"], ["Still yours", usd(f.amount)]] : f.kind === "unpaid" ? [["Bill", usd(f.says)], ["Due", mdY(f.facts.due)], ["Paid", "Not yet"]] : f.kind === "missing" ? [["In Crunchtime", "$0.00"], [f.facts.estimate ? "Should be about" : "Should be", usd(f.should)], ["Missing", usd(f.amount)]] : f.side === "books" ? [["Crunchtime has", usd(f.says)], ["Vendor billed", usd(f.should)], ["Too much", usd(f.amount)]] : f.kind === "twice" ? [["Billed", usd(2 * f.amount)], ["Should be", usd(f.amount)], ["To ask for", usd(f.amount)]] : [["Bill says", usd(f.says)], ["Should be", usd(f.should)], ["To ask for", usd(f.amount)]];
  return n > 1 ? null : <dl className="grid grid-cols-3 gap-2 rounded-xl bg-fu-track p-3">{o.map(([l, v], i) => <div key={l} className="min-w-0"><dt className="text-[13px] leading-tight text-muted-foreground">{l}</dt><dd className={cn("text-[15px] tabular-nums text-foreground", i === 2 && "font-medium")}>{v}</dd></div>)}</dl>;
}
type Step = "" | "ask" | "right" | "credit";
function Panel({ g, press, close }: { g: Group; press: Press; close: () => void }) {
  const [step, setStep] = React.useState<Step>(""), [off, setOff] = React.useState<Set<string>>(() => new Set()), L = g.L.filter((f) => !off.has(f.id)), sum = Math.round(L.reduce((t, f) => t + f.amount, 0) * 100) / 100, one = g.L.length === 1, f = g.L[0], K = KIND[g.kind];
  const { d } = useAsk<{ rows: Line[] | null; history: { at: string; name: string | null; what: string; amount: number | null; reason: string | null }[] }>("dunkin_bill", { p_id: f.id }), [busy, setBusy] = React.useState(false), today = new Date();
  const words = React.useMemo(() => claim(g, L, nm, one && d?.rows ? { [f.id]: d.rows } : {}), [g, off, d]), [text, setText] = React.useState<string | null>(null), [why1, setWhy] = React.useState<string | null>(null), [other, setOther] = React.useState(""), [like, setLike] = React.useState<"one" | "store" | "all">("one"), [typed, setTyped] = React.useState<string | null>(null), [on, setOn] = React.useState<Date>(today), [whole, setWhole] = React.useState(false);
  const books = g.side === "books", amt = typed == null ? sum : Math.round((Number(typed) || 0) * 100) / 100, reason = why1 === "Something else" ? other.trim() : why1;
  const save = async (p: Parameters<Press>[2], say: string) => { setBusy(true); const ok = await press(g, L, p, say); setBusy(false); if (ok) close(); };
  const copy = async (then?: () => void) => { try { await navigator.clipboard.writeText(text ?? words); then?.(); } catch { toast.error("This browser didn't allow the copy. Press and hold the words to copy them.", { toaster: "claims" }); } };
  const back = <Button variant="ghost" size="lg" onClick={() => setStep("")}>Back</Button>, B = "min-h-11 flex-1 sm:flex-none";
  const foot = step === "ask" ? <>{back}<Button size="lg" className={B} loading={busy} disabled={!L.length} onClick={() => copy(() => (books ? (toast.success("Copied", { toaster: "claims" }), setStep("")) : save({ state: "asked" }, "Copied, and marked as asked")))}>{books ? "Copy" : "Copy and mark as asked"}</Button></>
    : step === "credit" ? <>{back}<Button size="lg" className={B} loading={busy} disabled={!(amt > 0)} onClick={() => save({ state: "credited", amount: amt, day: iso(on) }, usd(amt) + " came back")}>{"Save " + usd(amt)}</Button></>
    : step === "right" ? <>{back}<Button size="lg" className={B} loading={busy} disabled={!reason} onClick={() => save({ state: "right", reason: reason!, ...(like === "one" ? {} : { like }) }, like === "one" ? (books ? "Saved" : "Marked as right") : "Got it. These won't be listed again")}>Save</Button></>
    : g.state && g.state !== "asked" ? <Button variant="secondary" size="lg" className={B} loading={busy} onClick={() => save({ undo: true }, "Back to where it was")}>Take this back</Button>
    : g.state === "asked" ? <><Button variant="ghost" size="lg" loading={busy} onClick={() => save({ state: "refused" }, "Marked: the vendor said no")}>They said no</Button><Button variant="secondary" size="lg" className={B} onClick={() => setStep("ask")}>Words again</Button><Button size="lg" className={B} onClick={() => setStep("credit")}>Credit came</Button></>
    : books ? <><Button variant="secondary" size="lg" className={B} onClick={() => setStep("right")}>Done with it</Button><Button size="lg" className={B} onClick={() => setStep("ask")}>Words for the office</Button></>
    : <><Button variant="secondary" size="lg" className={B} onClick={() => setStep("right")}>It's right</Button>{g.side === "owe" ? null : <Button variant="secondary" size="lg" className={B} onClick={() => setStep("credit")}>Credit came</Button>}<Button size="lg" className="min-h-11 max-sm:order-first max-sm:w-full" onClick={() => setStep("ask")}>Ask the vendor</Button></>;
  return <Drawer open wide onClose={close} title={step === "ask" ? (books ? "Words for the office" : "Ask " + VENDOR[g.vendor]) : step === "right" ? (books ? "What happened to it?" : "Why is it right?") : step === "credit" ? "What came back?" : title(g)} sub={step ? title(g) + ", " + where(g) : VENDOR[g.vendor] + ", " + where(g) + ", " + when(g)} foot={foot}>
    {step === "ask" ? <><TextArea aria-label="The words to send" value={text ?? words} onChange={(e) => setText(e.target.value)} minRows={10} maxRows={18} /><p className="text-[14px] leading-snug text-muted-foreground">Nothing is sent from here. Paste it into your email or the vendor's credit form.</p></>
    : step === "credit" ? <div className="grid gap-4 sm:grid-cols-2"><TextField label="Amount" prefix="$" size="lg" inputMode="decimal" value={typed ?? sum.toFixed(2)} onChange={(e) => setTyped(e.target.value.replace(/[^0-9.]/g, ""))} hint={"It was " + usd(sum)} /><DatePicker label="Day" size="lg" value={on} onChange={setOn} max={today} /></div>
    : step === "right" ? <><div role="group" aria-label="Reason"><ToggleGroup type="single" size="lg" value={why1} onChange={setWhy} items={K.reasons.concat("Something else").map((r) => ({ value: r, label: r }))} /></div>
      {why1 === "Something else" ? <TextField label="In a few words" value={other} maxLength={200} autoFocus onChange={(e) => setOther(e.target.value)} /> : null}
      {reason && !books ? <div><h3 className="mb-2 text-[15px] font-medium text-foreground">And the next ones like it?</h3><ToggleGroup type="single" size="lg" aria-label="And the next ones like it?" value={like} onChange={(v) => setLike(v || "one")} items={[{ value: "one", label: "Keep showing them" }, ...(g.codes.length === 1 ? [{ value: "store" as const, label: "Not for this store" }] : []), { value: "all", label: "Not for any store" }]} /></div> : null}</>
    : <>
      <div className="flex flex-wrap items-center gap-2">{g.state ? <Badge tone={g.state === "credited" ? "success" : "neutral"}>{DID[g.state] + (g.state === "credited" ? " " + usd(g.got) : g.asked_on ? " " + mdY(g.asked_on) : "")}</Badge> : books ? <Badge>Nothing to claim</Badge> : <Badge tone={g.sure >= 0.5 ? "info" : "neutral"}>{sureness(g)}</Badge>}{one ? null : <span className="text-[15px] tabular-nums text-foreground">{usd(sum)} in {num(L.length)}{L.length < g.L.length ? " of " + num(g.L.length) : ""}</span>}</div>
      <p className="text-[15px] leading-relaxed text-fu-body">{why(g)}</p>
      <Three f={f} n={g.L.length} />
      <p className="rounded-xl bg-fu-track px-4 py-3 text-[14px] leading-snug text-fu-body"><b className="font-medium text-foreground">{books ? "What it does. " : "It may still be right. "}</b>{K.maybe}</p>
      {one && !d ? <Loading><Skeleton height={16} /><Skeleton className="mt-3" height={16} width="70%" /></Loading> : one && d?.rows?.length ? <Lines f={f} rows={d.rows} /> : null}
      {one && g.kind === "fee2" && f.facts.bills ? <dl className="text-[15px]">{(f.facts.bills as [string, string, number][]).map((b) => <div key={b[1]} className="flex justify-between gap-3 border-t border-border py-2"><dt>Delivery {mdY(b[0])}, invoice {b[1]}</dt><dd className="tabular-nums text-foreground">{usd(b[2])}</dd></div>)}<div className="flex justify-between gap-3 border-t border-border py-2"><dt>The fee, {mdY(f.day)}, invoice {f.bill}</dt><dd className="tabular-nums text-foreground">{usd(f.amount)}</dd></div></dl> : null}
      {one ? null : <div><ul data-bills>{(whole || g.L.length <= 10 ? g.L : g.L.slice(0, 8)).map((x) => <li key={x.id} className="flex min-h-11 items-center gap-3 border-t border-border py-2 first:border-t-0">{g.state || g.side === "owe" ? null : <Checkbox aria-label={"Include " + (x.bill || nm(x.code))} checked={!off.has(x.id)} onChange={() => { const n = new Set(off); if (!n.delete(x.id)) n.add(x.id); setOff(n); setText(null); setTyped(null); }} />}
        <span className="min-w-0 flex-1 text-[15px] leading-snug"><span className="block text-foreground">{g.codes.length > 1 ? nm(x.code) : x.bill ? (g.kind === "closed" ? "Order " : g.kind === "unused" ? "Credit " : "Bill ") + x.bill : mdY(x.day)}</span><span className="block text-[14px] text-muted-foreground">{[mdY(x.day), g.codes.length > 1 ? x.bill : "", x.facts.bills && typeof x.facts.bills === "number" ? count(x.facts.bills, "bill") : ""].filter(Boolean).join(", ")}</span></span><span className="tabular-nums text-foreground">{usd(x.amount)}</span></li>)}</ul>{whole || g.L.length <= 10 ? null : <Button variant="secondary" size="lg" className="mt-2 w-full" onClick={() => setWhole(true)}>{"Show all " + num(g.L.length)}</Button>}</div>}
      {d?.history?.length ? <Fold l="What was done" n={d.history.length}><ul>{d.history.map((h, i) => <li key={i} className="border-t border-border py-2 text-[14px] leading-snug first:border-t-0"><span className="text-foreground">{h.what}{h.what === "Credit came" && h.amount ? ", " + usd(h.amount) : ""}</span> <span className="text-muted-foreground">{mdY(h.at.slice(0, 10))}{h.reason ? ". " + h.reason : ""}</span></li>)}</ul></Fold> : null}
    </>}
  </Drawer>;
}

// ---- what was checked, the zeros too
function Checked({ d }: { d: Answer }) {
  const c = d.run?.checks || {}, L = ORDER.filter((k) => c[k]), none = L.filter((k) => !c[k].found), some = L.filter((k) => c[k].found), line = (k: Kind) => num(c[k].read) + (k === "price" || k === "jump" ? " lines" : k === "unused" ? " credits" : k === "fee" ? " fees" : k === "more" ? " orders" : " bills");
  const row = (k: Kind) => <li key={k} className="flex min-h-11 items-center gap-3 border-t border-border py-2 first:border-t-0"><Icon name={c[k].found ? "invoice" : "check"} size={18} className="shrink-0 text-fu-faint" /><span className="min-w-0 flex-1 text-[15px] leading-snug text-foreground">{KIND[k].check}<span className="block text-[14px] text-muted-foreground">{line(k)}</span></span><span className="shrink-0 text-[14px] tabular-nums text-muted-foreground">{c[k].found ? num(c[k].found) : "Nothing found"}</span></li>;
  return <Card title="What gets checked" sub={"Every morning. " + (none.length ? count(none.length, "check") + " found nothing" : "Every check found something") + " on " + (d.run ? mdY(d.run.at.slice(0, 10)) : "the last run")} info={["Bills on file from " + mdY(d.years.dcp) + " at National DCP and the donut kitchen, and from " + mdY(d.years.ct) + " in Crunchtime.", ["Prices", "Checked each morning on the last five weeks. When the checks were first set up, every price since July 2025 was read, and no store was found paying a price of its own."], ["What can't be checked", "No system here records what was missing when a truck was unloaded. DCP's invoices show the same cases shipped as ordered on every line, so a short case only shows once DCP credits it."], ["National DCP", "Its list was last read on " + (c.dcp_read ? mdY(c.dcp_read) : "an earlier day") + ". A credit newer than that isn't here yet."]]}>
    <Fold l="See every check" n={L.length}><ul>{some.concat(none).map(row)}</ul></Fold>
    {d.rules.length ? <Fold l="Left alone, because you said so" n={d.rules.length}><ul>{d.rules.map((r) => <li key={r.id} className="border-t border-border py-2 text-[15px] leading-snug first:border-t-0"><span className="text-foreground">{KIND[r.kind].what}, {r.code ? nm(r.code) : "every store"}</span><span className="block text-[14px] text-muted-foreground">{r.reason}. {mdY(r.at.slice(0, 10))}. To bring these back, open the one marked under Done and take it back.</span></li>)}</ul></Fold> : null}
  </Card>;
}
const NONE: Record<Shown, [string, string]> = { ask: ["Nothing to ask about", "Bills are checked every morning. What looks wrong shows up here."], asked: ["Nothing asked yet", "After you ask a vendor, it waits here until the credit comes."], books: ["Nothing to fix", "Bills entered twice or missing in Crunchtime show up here."], done: ["Nothing done yet", "What came back, and what turned out to be right, is kept here."] };
export function Claims() {
  useS(); const { d, err, again } = useAsk<Answer>("dunkin_bills", {}), [tab, setTab] = React.useState<Shown>("ask"), [filter, setFilter] = React.useState<FilterValue>({}), [open, setOpen] = React.useState<Group | null>(null), [show, setShow] = React.useState(false), [over, setOver] = React.useState<Record<string, Partial<Flag>>>({});
  React.useEffect(() => { setOver({}); }, [d]);
  const view = new Set(ids()), all = React.useMemo(() => (d?.flags || []).map((f) => (over[f.id] ? { ...f, ...over[f.id] } : f)), [d, over]), F = all.filter((f) => view.has(f.code));
  const press: Press = async (g, L, p, say) => {
    const idsOf = L.map((f) => f.id), was = over, sum = L.reduce((t, f) => t + f.amount, 0) || 1, T = d!.today;
    // the row moves at once; the save goes on behind it, and a save that fails puts the row back
    setOver({ ...over, ...Object.fromEntries(L.map((f) => [f.id, p.undo ? { state: undefined, asked_on: undefined, asked: undefined, got: undefined, got_on: undefined } : { state: p.state, reason: p.reason, ...(p.state === "asked" ? { asked_on: T, asked: f.amount, got: undefined } : p.state === "credited" ? { got: (p.amount! * f.amount) / sum, got_on: p.day, asked_on: f.asked_on || p.day, asked: f.asked || f.amount } : {}) }])) });
    try {
      const { data, error } = await db.rpc("dunkin_bill_mark", { p: { ids: idsOf, ...p } }), r = data as any;
      if (error || !r?.saved) throw new Error(r?.why || "");
      reread("dunkin_bills"); for (const i of idsOf.slice(0, 1)) reread("dunkin_bill");
      toast.success(say, { id: "claims", toaster: "claims", duration: 7000, action: p.undo ? undefined : { label: "Undo", onClick: () => { press(g, L, { undo: true }, "Back to where it was"); } } }); return true;
    } catch { setOver(was); toast.error("That wasn't saved. Try again in a minute.", { toaster: "claims" }); return false; }
  };
  const head = { title: "To claim", sub: "Bills that look wrong, and the words to ask about them", info: ["Every bill from National DCP and the donut kitchen is checked against the vendor's other bills, its credits, the other stores and Crunchtime.", ["Almost sure, likely, worth asking", "Our reading, from what is on the bills and the credits vendors gave before. The list runs by dollars times how sure."], "A bill here is a question, not a mistake by anyone."] as Why[] };
  if (!d) return <Page {...head}>{err ? <Oops t={err} again={again} /> : <Loading><Tiles n={3}>{[0, 1, 2].map((i) => <Card key={i}><Skeleton height={14} width="60%" /><Skeleton className="mt-3" height={22} width="40%" /></Card>)}</Tiles><Card className="mt-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="my-4" height={36} />)}</Card></Loading>}</Page>;
  if (!d.run) return <Page {...head}><NotLoaded title="To claim" what="The bills haven't been checked yet. The first check runs tomorrow morning." /></Page>;
  const on = Object.values(filter).some((v) => v.length), G = groups(picked(F, { vendor: filter.vendor, store: filter.store, kind: filter.kind }), d.today), by = (s: Shown) => G.filter((g) => placeOf(g) === s), A = by(tab), owe = tab === "ask" && !on ? A.filter((g) => g.side === "owe") : [], now = A.filter((g) => !g.old && !owe.includes(g)), old = A.filter((g) => g.old), T = totals(F), T0 = groups(F, d.today), n = (s: Shown) => T0.filter((g) => placeOf(g) === s && !g.old).length;
  const opts = (k: (f: Flag) => string, l: (v: string) => string) => [...new Set(F.map(k))].map((v) => ({ id: v, label: l(v) })).sort((a, b) => a.label.localeCompare(b.label));
  const year = F.filter((f) => f.side === "claim" && !f.state && !T0.some((g) => g.old && g.L.includes(f))).reduce((t, f) => t + f.amount, 0);
  return <Page {...head} right={<div className="relative"><Button variant="secondary" size="lg" className="min-h-10" aria-expanded={show} onClick={() => setShow(!show)}>{"Filter" + (on ? ", " + num(Object.values(filter).flat().length) : "")}</Button><Popover open={show} onClose={() => setShow(false)} align="end" unstyled aria-label="Filter" className="w-[300px] max-w-[calc(100vw-32px)] max-h-[60vh] overflow-y-auto rounded-xl shadow-fu-overlay"><FilterMenu title="Filter" value={filter} onChange={setFilter} groups={[{ id: "vendor", label: "Vendor", options: opts((f) => f.vendor, (v) => VENDOR[v] || v) }, { id: "kind", label: "Kind", options: opts((f) => f.kind, (v) => KIND[v as Kind].what) }, { id: "store", label: "Store", options: opts((f) => f.code, nm) }]} /></Popover></div>}>
    <Tiles n={3} className="grid-cols-3 max-md:[&>*:last-child]:col-span-1"><Tile l="Worth asking" v={money(year)} /><Tile l="Asked" v={money(T.asked)} /><Tile l="Came back" v={money(T.got)} /></Tiles>
    <Seg className="max-sm:[&_button]:px-2 max-sm:[&_button]:text-[14px]" o={TABS.map((t) => t[0])} v={TABS.find((t) => t[1] === tab)![0]} on={(v) => setTab(TABS.find((t) => t[0] === v)![1])} />
    {!A.length ? <Card><EmptyState bare title={on ? "Nothing with this filter" : NONE[tab][0]} text={on ? undefined : NONE[tab][1]} action={on ? <Button variant="secondary" onClick={() => setFilter({})}>Show all</Button> : undefined} /></Card>
      : tab === "ask" ? <>
        {now.length ? <Card title={on ? "To ask" : "Start with these"} sub={on ? undefined : "Three are enough for one week"}><List L={on ? now : now.slice(0, 3)} on={setOpen} /></Card> : null}
        {!on && now.length > 3 ? <Card title="After that" sub="By dollars and how sure we are" right={<Tag>{num(now.length - 3)}</Tag>}><Short L={now.slice(3)} on={setOpen} first={6} /></Card> : null}
        {owe.length ? <Card title="May still be owed" sub="Not money back: ask before it is drawn"><List L={owe} on={setOpen} /></Card> : null}
        {old.length ? <Card><div className="-my-2 [&>div]:border-t-0"><Fold l="Older than a year" n={old.length} start={!now.length}><p className="pb-2 text-[14px] leading-snug text-muted-foreground">It may be too late to claim these. Ask the vendor how far back it goes.</p><Short L={old} on={setOpen} /></Fold></div></Card> : null}</>
      : <Card title={tab === "books" ? "Fix in Crunchtime" : tab === "asked" ? "Waiting for the vendor" : "Done"} sub={tab === "books" ? "No money back, but food cost reads wrong until they're fixed" : undefined}><Short L={A} on={setOpen} /></Card>}
    <Checked d={d} />
    {open ? <Panel key={open.grp + (open.state || "")} g={open} press={press} close={() => setOpen(null)} /> : null}
    <Toaster id="claims" position={innerWidth < 640 ? "top-center" : "bottom-left"} />
  </Page>;
}
