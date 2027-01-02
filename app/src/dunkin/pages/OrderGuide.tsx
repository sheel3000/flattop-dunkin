// Buying > Orders > What to order: each store's usual National DCP order for the next truck. Tap a thing to say what's on the shelf, or the number you want; copy the list and order the usual way.
// Nothing is ordered or sent from here. What a person puts in stays in this browser until the truck has come. The store picked is in the address (#/orders/guide?store=..).
import * as React from "react";
import { Card, Fold, Page, Seg, SortTh, Tag, copy, type Sort, type Why } from "@/components/kit";
import { sortBy } from "@/dunkin/buyparts";
import { Dumbbell } from "@/components/look";
import { Button } from "@/components/ui/button-clean";
import { Combobox } from "@/components/ui/combobox-clean";
import { EmptyState } from "@/components/ui/empty-state-clean";
import { Icon } from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/number-input-clean";
import { Loading, Skeleton } from "@/components/ui/skeleton-clean";
import { Toaster, toast } from "@/components/ui/toaster-clean";
import { cn } from "@/lib/utils";
import { H, S, count, md, mdY, money, num, street, useAsk, useS, wd } from "@/dunkin/core";
import { csv } from "@/dunkin/donutorders";
import { Note, SortTable, type TC } from "@/dunkin/parts";
import { TableCard, Tags } from "@/dunkin/parts2";
import { GROUPS, NOTHING, OUT, TEST, first, lines, listText, missing, named, put, read, sheet, total, type All, type Guide, type Line, type Mine, type One } from "@/dunkin/orderguide";

const store = () => { const c = new URLSearchParams(location.hash.split("?")[1] || "").get("store"); return c && /^\d{5,7}$/.test(c) ? c : null; }, open = (c: string | null) => { location.hash = "#/orders/guide" + (c ? "?store=" + c : ""); document.getElementById("main")?.scrollTo(0, 0); };
const inView = (c: string) => S.scope.type === "all" || (H.by[c]?.state || "No state") === S.scope.value, nm = (c: string, N: Record<string, string>) => H.by[c]?.short || street(N[c] || c), day = (d: string) => wd(d, "long") + ", " + md(d), q1 = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? num(v) : v.toFixed(1));
const keep = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* only this visit */ } } }, LAST = "ft-order-store", HERE = "orderguide", /* the parts firm up their own edge when picked: the app's blue outline inside it is one too many */ PLAIN = "[&_input]:!outline-none", big = { "--h": "44px" } as React.CSSProperties;
const say = (t: string, undo?: () => void) => toast(t, { toaster: HERE, action: undo ? { label: "Undo", onClick: undo } : undefined });

const USUAL: [string, string] = ["The usual", "The average of the last 8 trucks, rounded to a case. Anything on 4 or more of them gets a number. Cases are what National DCP billed: its bills don't say what was asked for."];
const COUNTED: [string, string] = ["When you say what's on the shelf", "What gets used until the truck after, from cases a visit over the last 8 trucks and the visits forecast, plus a quarter spare, less what's still there when this truck comes. Worked out, not tried in a store yet."];
const CANT: [string, string] = ["What it can't see", "Nobody's shelf count is on file. Crunchtime's stock is a running book, not a count, and it runs high: half of these things show over 2.6 weeks on hand, milk over 3. So it isn't used."];

/** The test, said plainly. Shut until somebody asks */
function Tested() {
  const [by, setBy] = React.useState<Sort<"l" | "s" | "d">>({ k: "s", d: 1 }), T = by.k === "l" ? sortBy(TEST, (r) => r[0], by.d) : sortBy(TEST, (r) => (by.k === "s" ? r[1] : r[2]), by.d), th = "text-[13px] text-muted-foreground [&_button]:whitespace-normal [&_button]:text-right [&_button]:leading-tight";
  return <Card><div className="-my-2 [&>div]:border-t-0"><Fold l="How good is the usual?">
  <p className="pb-3 text-[15px] leading-snug text-fu-body">Good enough to start from. Short about 5 times in 100, so look at the shelf too. Four ways were held against six weeks they hadn't seen:</p>
  <table className="w-full text-[15px]"><thead className="text-[13px] text-muted-foreground"><tr className="border-b border-border"><SortTh f="l" l="Way of ordering" first={1} left by={by} on={setBy} c="pl-0 text-[13px]" /><SortTh f="s" l="Short, in 100" first={-1} by={by} on={setBy} c={th + " w-24"} /><SortTh f="d" l="Left, each" by={by} on={setBy} c={th + " w-24 pr-0"} /></tr></thead>
    <tbody>{T.map(([l, s, d]) => { const i = l === TEST[0][0] ? 0 : 1; return <tr key={l} className="border-b border-border last:border-b-0"><th scope="row" className={cn("py-2.5 pr-2 text-left leading-snug", i ? "font-normal text-fu-body" : "font-medium text-foreground")}>{l}{i ? "" : ", used here"}</th><td className="px-2 py-2.5 text-right tabular-nums text-foreground">{s.toFixed(1)}</td><td className="py-2.5 text-right tabular-nums text-foreground">{money(d)}</td></tr>; })}</tbody></table>
  <p className="pt-3 text-[14px] leading-snug text-muted-foreground">46 stores, trucks from November 22 to December 31, 2026, 61 steady food and paper items. What was used comes from the register and the recipes. Nobody counted a shelf, so short means the arithmetic ran under zero. It says nothing bad about the stores' own orders. With a shelf count, worked out on the same weeks: short about 2 in 100, with about a quarter less on the shelf.</p></Fold></div></Card>;
}

type Row = { code: string; next: string; usual: number; last: number; swing: number | null };
const COLS: TC<Row>[] = [
  { k: "next", l: "Next truck", s: "Truck", get: (r) => Date.parse(r.next) / 864e5, fmt: (_, r) => wd(r.next) + ", " + md(r.next), phone: true },
  { k: "usual", l: "Usual order", s: "Usual", get: (r) => r.usual, fmt: (v) => <b className="font-medium">{money(v)}</b>, text: (v) => money(v), phone: true, adds: true },
  { k: "last", l: "Last truck, same things", get: (r) => r.last, fmt: (v) => money(v), adds: true },
  { k: "swing", l: "Swing", get: (r) => r.swing, fmt: (v) => Math.round(v) + "%" },
];
function Every({ d, a }: { d: Guide; a: All }) {
  const [way, setWay] = React.useState("More than usual"), N = d.names, V = a.stores.filter((r) => inView(r[0])), R: Row[] = V.filter((r) => !r[8] && r[3] && r[1]).map((r) => ({ code: r[0], next: r[1]!, usual: r[4] || 0, last: r[5] || 0, swing: r[6] == null || r[7] == null ? null : 100 * Math.max(0, r[6] - r[7]) })), none = V.filter((r) => r[8]), D = ((way === "More than usual" ? a.over : a.under) || []).filter((x) => inView(x[0])), mine = R.find((r) => r.code === keep.get(LAST));
  return <>
    <Card><div className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className={cn("min-w-0 flex-1 [&_[class$=foot]]:!hidden", PLAIN)}><Combobox multiple={false} label="Which store?" placeholder="Street or number" emptyText="No store matches that" value={[]} onChange={(v) => { if (v[0]) open(v[0]); }} options={R.map((r) => ({ value: r.code, label: nm(r.code, N), hint: H.by[r.code]?.city || "", keywords: r.code + " " + (H.by[r.code]?.no || "") })).sort((x, y) => x.label.localeCompare(y.label))} /></div>
      {mine ? <Button size="lg" style={big} onClick={() => open(mine.code)}>{"Open " + nm(mine.code, N)}</Button> : null}</div></Card>
    <Card title="Worth a look at the shelf" sub="Cases on the last truck against the usual, biggest dollars first" right={<Seg o={["More than usual", "Less"]} v={way} on={setWay} />} info={[["Why look", "More came than usual, so there may be plenty. Or less came, so it may run low. It can also be right: a big order, a switch to another product, or a thing sent on another bill."], ["Two cases or more", "Only things two cases or more from the usual are listed, biggest dollars first."]]}>
      {D.length ? <Dumbbell key={way} an="Usual" bn="Last truck" first={5} word="things" rows={D.slice(0, 40).map(([c, p, l, u, usd]) => ({ k: c + p, name: named(p) + ", " + nm(c, N), a: u, b: l, at: q1(u), bt: q1(l), g: money(Math.abs(usd)) + (usd > 0 ? " more" : " less"), run: () => open(c) }))} /> : <EmptyState bare title="Nothing stands out" text="No last truck was two cases or more from the usual." />}</Card>
    <TableCard title="Every store" sub="The next truck first" info={[USUAL, ["Swing", "How far a store's trucks move from their own average, as a share of dollars, past what whole cases force. Food and paper only. A high one isn't wrong by itself: small stores swing more."]]}>
      <SortTable rows={R} cols={COLS} id={(r) => r.code} name={(r) => nm(r.code, N)} sub={(r) => H.by[r.code]?.city || ""} nameL="Store" first="next" up show={8} word="stores" onPick={(r) => open(r.code)} /></TableCard>
    {none.length ? <p className="px-1 text-[14px] leading-snug text-muted-foreground">No list yet for {none.map((r) => nm(r[0], N)).join(", ")}: too few trucks on file, or no steady truck day.</p> : null}
    <Tested /></>;
}
/** One thing. Shut: its name, why, and the number. Open: what's on the shelf, or the number you want */
function Thing({ l, on, can, onOpen, onPut, onNext, last }: { l: Line; on: boolean; can: boolean; onOpen: () => void; onPut: (k: keyof Mine, v: number | null) => void; onNext: () => void; last: boolean }) {
  const box = React.useRef<HTMLDivElement>(null), mine = l.from !== "usual"; React.useEffect(() => { if (on) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [on]);
  return <div ref={box} data-thing={l.x[0]} className={cn("scroll-mb-40 border-b border-border last:border-b-0", on && "bg-fu-sunken")}>
    <button type="button" aria-expanded={on} onClick={onOpen} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-fu-sunken sm:px-5"><span className="min-w-0 flex-1"><span className="block text-[16px] font-medium leading-tight text-foreground [overflow-wrap:anywhere]">{l.n}</span><span className="mt-0.5 block text-[14px] leading-tight text-muted-foreground">{l.why}</span></span>
      <span className="shrink-0 text-right"><b data-order={l.x[0]} className="block text-[20px] font-medium leading-none tabular-nums text-foreground">{num(l.q)}</b><span className="mt-1 block text-[13px] leading-none text-muted-foreground">{l.from === "usual" ? "usual" : l.from === "count" ? "from count" : "yours"}</span></span><Icon name="chevron-down" size={16} className={cn("shrink-0 text-muted-foreground transition-transform", on && "rotate-180")} /></button>
    {on ? <div className="flex flex-col gap-3 px-4 pb-4 sm:px-5"><div className={cn("grid grid-cols-2 gap-3 sm:max-w-[420px]", PLAIN)}>
      <NumberInput label="On the shelf" size="lg" min={0} max={99} step={1} placeholder="Cases" disabled={!can} value={l.have} onValueChange={(v) => onPut("have", v)} formatOptions={{ maximumFractionDigits: 1 }} />
      <NumberInput label="Order" size="lg" min={0} max={99} step={1} value={l.q} onValueChange={(v) => { if (v !== l.q) onPut("want", v); }} formatOptions={{ maximumFractionDigits: 0 }} /></div>
      <p className="text-[14px] leading-snug text-muted-foreground">{l.x[3] || "Case"}, {"$" + l.x[7].toFixed(2)} each. Usual {num(l.x[6])}. Last 8 trucks: {l.x[4].map(q1).join(", ")}.{can ? "" : " A shelf count can't be used today: the visits forecast isn't in."}</p>
      <div className="flex gap-2"><Button variant="secondary" size="lg" style={big} onClick={onNext}>{last ? "Done" : "Next thing"}</Button>{mine ? <Button variant="ghost" size="lg" style={big} onClick={() => { onPut("want", null); onPut("have", null); }}>Back to usual</Button> : null}</div></div> : null}</div>;
}
function Store({ d, code }: { d: Guide; code: string }) {
  const o = d.store as One | null, name = nm(code, d.names), key = "ft-order-" + code + "-" + (o?.next || ""), [m, setM] = React.useState<Mine>(() => read(keep.get(key))), [see, setSee] = React.useState<string | null>(null), [at, setAt] = React.useState<string | null>(null), now = React.useRef(m);
  React.useEffect(() => { keep.set(LAST, code); }, [code]);
  if (!o || o.why || !o.items?.length || !o.next) return <EmptyState title={"No list for " + name + " yet"} text={o?.why === "few" ? "It needs 8 National DCP trucks on file. It has " + o.trucks + "." : o?.why === "quiet" ? "Its last truck on file is from " + mdY(o.last!) + "." : o?.why === "no day" ? "Its trucks don't come on a steady weekday." : "It is worked out each morning at 8:14."} action={<Button variant="secondary" onClick={() => open(null)}>Pick another store</Button>} />;
  const save = (x: Mine) => { now.current = x; setM(x); keep.set(key, Object.keys(x.have).length + Object.keys(x.want).length ? JSON.stringify(x) : null); }, L = lines(o, m), F = first(L), tab = see || (F.length ? "Look first" : "Everything"), T = tab === "Look first" ? F : L, n = L.filter((l) => l.from !== "usual").length, go1 = (l: Line) => { const i = T.findIndex((x) => x.x[0] === l.x[0]); setAt(T[i + 1]?.x[0] || null); };
  const row = (l: Line) => <Thing key={l.x[0]} l={l} on={at === l.x[0]} can={!!o.v} last={T[T.length - 1] === l} onOpen={() => setAt(at === l.x[0] ? null : l.x[0])} onNext={() => go1(l)} onPut={(k, v) => save(k === "have" ? put(put(now.current, "want", l.x[0], null), "have", l.x[0], v) : put(now.current, k, l.x[0], v))} />;
  const head = name + ", truck of " + day(o.next), file = () => { const u = URL.createObjectURL(new Blob(["\ufeff" + csv(sheet(o, code + " " + name, L))], { type: "text/csv;charset=utf-8" })), e = document.createElement("a"); e.href = u; e.download = "order-" + code + "-" + o.next + ".csv"; e.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); say("Sheet downloaded"); }, clear = () => { const was = now.current; save(NOTHING); say("Back to the usual", () => save(was)); };
  const note = missing(o, d.now) ? "A truck was due since " + md(o.last!) + " and isn't on file yet. If it came, count what it brought." : o.holiday && o.holiday[0] > d.now ? o.holiday[1] + " is " + md(o.holiday[0]) + ". Your truck may come a day early or late." : "", outs = OUT.map(([k, l, w]) => ({ k, l, w, R: (o.out || []).filter((x) => x[0] === k) })).filter((x) => x.R.length);
  return <>
    <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="text-[24px] font-medium leading-tight text-foreground">{name}</h2><p className="mt-0.5 text-[16px] leading-snug text-fu-body">Truck {wd(o.next) + ", " + md(o.next)}{o.after ? ", to last until " + wd(o.after) + ", " + md(o.after) : ""}</p></div><Button variant="secondary" size="lg" style={big} onClick={() => open(null)}>Stores</Button></div>
    {note ? <Note>{note}</Note> : null}
    <TableCard title={tab === "Look first" ? "Look at these on the shelf" : "The whole order"} sub={tab === "Look first" ? "Last truck was off. " + num(L.length - F.length) + " more are at the usual" : "Tap a thing to change it"} right={F.length ? <Seg o={["Look first", "Everything"]} v={tab} on={(v) => { setSee(v); setAt(null); }} /> : undefined} info={[USUAL, COUNTED, CANT, ["Supplies and retail", "The same average, but they weren't in the test."], ["What you put in", "It stays in this browser until the truck has come. Nobody else sees it."]] as Why[]}>
      <div className="border-t border-border">{tab === "Look first" ? T.map(row) : GROUPS.map((g) => { const R = T.filter((l) => l.g === g); return R.length ? <section key={g}><h3 className="border-b border-border px-4 pb-2 pt-5 text-[14px] font-medium text-muted-foreground sm:px-5">{g}</h3>{R.map(row)}</section> : null; })}</div></TableCard>
    {outs.length ? <Card><div className="-my-2 [&>div]:border-t-0"><Fold l="Not on the list: order by eye" n={(o.out || []).length}>{outs.map(({ k, l, w, R }) => <div key={k} className="pb-4"><p className="text-[15px] font-medium text-foreground">{l}</p><p className="pb-1 text-[14px] leading-snug text-muted-foreground">{w}</p>{R.map((x) => <div key={x[1] + x[2]} className="flex items-baseline gap-3 border-b border-border py-2 last:border-b-0"><span className="min-w-0 flex-1 text-[15px] text-foreground">{named(x[1])}</span><span className="shrink-0 text-right text-[14px] text-muted-foreground">last {md(x[2])}</span></div>)}</div>)}</Fold></div></Card> : null}
    <Tested />
    <div data-bar className="sticky bottom-3 z-20 flex items-center gap-2 rounded-2xl border border-border bg-card p-2 pl-4 shadow-lg lg:bottom-4"><p className="min-w-0 flex-1 text-[16px] font-medium leading-tight tabular-nums text-foreground">{money(total(L))}<span className="block text-[13px] font-normal text-muted-foreground">{n ? count(n, "change") : count(L.filter((l) => l.q > 0).length, "thing")}</span></p>
      {n ? <Button variant="ghost" size="lg" style={big} onClick={clear}>Reset</Button> : null}<Button variant="secondary" size="lg" style={big} aria-label="Download the sheet" icon={<Icon name="download" size={18} />} onClick={file} /><Button size="lg" style={big} onClick={() => copy(listText(head, L), () => say("Order copied. Now key it into National DCP"))}>Copy order</Button></div></>;
}
const Wait = () => <Loading label="Loading what to order" className="flex flex-col gap-4"><Skeleton height={76} radius={16} /><Skeleton height={320} radius={16} /></Loading>;
export function OrderGuide() {
  useS(); const c = store(), a = useAsk<Guide>("dunkin_order_guide", { p_store: c }), d = a.d;
  return <Page title="Orders" sub="What to order from National DCP" info={[USUAL, COUNTED, CANT, "Milk and bread come on these trucks, so they're here. Donuts have their own page. Baskin-Robbins ice cream at seven stores comes from another vendor about once a month, too rarely to learn from."]}>
    <div className="flex flex-col gap-4">{!d ? a.err ? <EmptyState title="That didn't load" text="What to order couldn't be read just now." action={<Button variant="secondary" onClick={a.again}>Try again</Button>} /> : <Wait /> : !d.all ? <EmptyState title="Nothing yet" text="It is worked out each morning at 8:14." /> : <>{c ? <Store key={c} d={d} code={c} /> : <Every d={d} a={d.all} />}<Tags><Tag icon="info">Nothing is ordered or sent from here</Tag><Tag icon="calendar">Bills to {d.all.orders_to ? md(d.all.orders_to) : "the last load"}</Tag></Tags></>}</div><Toaster id={HERE} position="top-center" /></Page>;
}
