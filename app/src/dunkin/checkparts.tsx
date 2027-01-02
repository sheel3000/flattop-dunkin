// The morning check on screen: a card of plain lines on Settings > Data, and the small "Being checked" on a page whose numbers lean on a check that failed.
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icons";
import { Card, Drawer, Fold } from "@/components/kit";
import { CheckCtx } from "@/components/places";
import { cn } from "@/lib/utils";
import { R, go, md, useAsk, useS, wd } from "@/dunkin/core";
import { Wait } from "@/dunkin/parts";
import { inOrder, leans, spaced, verdict, type Checks, type Line } from "@/dunkin/checks";

const useChecks = () => useAsk<Checks>("dunkin_number_checks", R.over ? {} : null);
const at = (t: string) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
const since = (x: Line, morning?: string | null) => (x.state === "off" && x.since ? (x.since === morning ? "Since this morning" : "Since " + wd(x.since) + ", " + md(x.since)) : x.state === "wait" ? "Not in yet" : "");
const MARK = { ok: ["check", "text-fu-positive-text", "Right"], off: ["alert", "text-fu-negative-text", "Off"], note: ["info", "text-muted-foreground", "Small"], wait: ["clock", "text-muted-foreground", "Not in yet"] } as const;
const Row = ({ x, morning }: { x: Line; morning?: string | null }) => { const [ic, c, w] = MARK[x.state], s = since(x, morning); return <li data-check={x.k} data-state={x.state} className="flex break-inside-avoid items-start gap-3 border-b border-border py-2.5 last:border-b-0"><Icon name={ic} size={18} className={cn("mt-0.5 shrink-0", c)} /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><span className="sr-only">{w}: </span><span className={cn("block text-[15px] leading-snug", x.state === "off" ? "font-medium text-foreground" : "text-foreground")}>{spaced(x.says)}</span>{s ? <span className="block text-[13px] text-muted-foreground">{s}</span> : null}</span></li>; };

export function ChecksCard() {
  const q = useChecks(), d = q.d;
  if (!d) return q.err ? null : <Wait h={220} />;
  if (d.allowed === false || !(d.lines || []).length) return null;
  const v = verdict(d), L = inOrder(d.lines!), right = L.filter((x) => x.state === "ok"), rest = L.filter((x) => x.state !== "ok"), old = (d.mornings || []).filter((m) => m.day !== d.morning && m.off.length);
  return <Card title="Checked this morning" data-checks sub={wd(d.morning!, "long") + ", " + md(d.morning!) + (d.made_at ? " at " + at(d.made_at) : "")} right={<Badge variant={v.bad ? "destructive" : "success"}>{v.t}</Badge>} info={["Every morning at 8:27 Central, after the reads and before most people look, the numbers are held against each other.", ["Red", "Something is off. The pages that lean on it show \"Being checked\" until it is right. It is asked again each hour until 11:27."], ["Gray", "Small, or not in yet. Nothing to do."], ["Two systems", "Sales, labor, food and items come from Crunchtime. Visits and the average check come from Oracle, the registers. Each is held against the other."]]}>
    {/* what needs a look stays open; what is right is counted, and read on a tap */}{rest.length ? <ul className="lg:columns-2 lg:gap-x-10">{rest.map((x) => <Row key={x.k} x={x} morning={d.morning} />)}</ul> : null}
    {right.length ? <Fold l="Checked and right" n={right.length}><ul className="lg:columns-2 lg:gap-x-10">{right.map((x) => <Row key={x.k} x={x} morning={d.morning} />)}</ul></Fold> : null}
    {old.length ? <div className="mt-3"><Fold l="Mornings with something off" n={old.length}>{old.map((m) => <div key={m.day} className="border-b border-border py-2.5 last:border-b-0"><b className="block text-[15px] font-medium text-foreground">{wd(m.day)}, {md(m.day)}</b>{m.off.map(([k, t]) => <span key={k} className="block text-[14px] leading-snug text-muted-foreground">{spaced(t)}</span>)}</div>)}</Fold></div> : null}</Card>;
}

/** Puts the tag in every page's head. It is nothing at all when what the page leans on is right */
export function Checked({ page, sub, children }: { page: string; sub: string; children: React.ReactNode }) {
  useS(); const d = useChecks().d, L = leans(d?.lines, page, sub), [open, setOpen] = React.useState(false);
  return <CheckCtx.Provider value={L.length ? <button type="button" data-being-checked onClick={() => setOpen(true)} className="inline-flex min-h-7 items-center gap-1 rounded-full bg-fu-negative-soft py-0.5 pl-2.5 pr-1.5 text-[13px] font-medium leading-tight text-fu-negative-text">Being checked<Icon name="chevron-right" size={14} className="shrink-0" /></button> : null}>{children}
    <Drawer open={open && L.length > 0} onClose={() => setOpen(false)} title="Being checked" sub="Something behind this page didn't match this morning"><ul>{L.map((x) => <Row key={x.k} x={x} morning={d?.morning} />)}</ul><p className="text-[15px] leading-relaxed">Wait before you act on this page, or repeat its numbers. It clears by itself when they match again.</p><button type="button" onClick={() => { setOpen(false); go("data"); }} className="h-11 self-start text-[15px] font-medium text-foreground underline underline-offset-4">All of this morning's checks</button></Drawer></CheckCtx.Provider>;
}
