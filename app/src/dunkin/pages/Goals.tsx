// Profit > Goals: a target a store and month for sales, visits, labor and food, and whether the month is ahead, on pace or behind: month to date plus the store's own forecast for the rest.
// The page only suggests. One button takes every suggestion; a tap on a store changes its own. A suggested number says so until an owner takes it. Food is 28% everywhere because that is the one target the owner gave. Arithmetic and words: goals.ts.
import * as React from "react";
import { Badge } from "@/components/ui/badge-clean";
import { Button } from "@/components/ui/button-clean";
import { EmptyState } from "@/components/ui/empty-state-clean";
import { Icon } from "@/components/ui/icons";
import { NumberInput } from "@/components/ui/number-input-clean";
import { toast } from "@/components/ui/toaster-clean";
import { Card, Chips, Drawer, Page, Seg, type Why } from "@/components/kit";
import { H, S, db, go, ids, md, num, reread, useAsk, useS, where } from "@/dunkin/core";
import { Against } from "@/components/look";
import { Oops, SortTable, Wait, type TC } from "@/dunkin/parts";
import { TableCard } from "@/dunkin/parts2";
import { STACKED } from "@/dunkin/money/parts";
import { TALL, who } from "@/dunkin/money/mark";
import { PaceTag, headText, monthOf } from "@/dunkin/goalparts";
import { DAYS, FAIL, NAME, PACE, WHATS, because, goalOf, group, heading, pace, setOf, write, type GAns, type Pace, type Raw, type What } from "@/dunkin/goals";

const ABOUT: Why[] = ["Month to date plus the store's own forecast for the rest of the month, against its goal.",
  ["Ahead, on pace, behind", "Ahead or behind only when the goal is outside where the month can still land. Nothing is called before 7 days are in, 14 for food."],
  ["Sales", "Suggested: the store's own forecast on the first morning of the month, and 1% to 5% more. That is half the way to what the top third of the 12 most similar stores is heading for on a year ago."],
  ["Visits", "The same step up as sales, on this year's forecast. Last year's visits aren't used: Crunchtime counted them differently before late February 2026."],
  ["Labor", "What the store would spend at the visits expected. If it runs over stores with the same visits, half of that gap is taken off. Tried on three months, the guess missed by 1.1 to 1.4 points."],
  ["Food", "28% is the owner's target. He hasn't said if it counts paper, so both are shown. Ahead means under it both ways, behind means food alone is over. Until the month is done, the rest is taken at the store's last 13 weeks."]];
type Item = { code: string; what: What; goal: number | null | "suggested" };
async function send(month: string, items: Item[]): Promise<string> {
  try { const name = who.get().trim(), { data, error } = await db.rpc("dunkin_goal_save", { p: { month, items, ...(name ? { name } : {}) } }), d = data as { saved?: boolean; why?: string } | null; if (error || !d) return "It didn't save. Try again in a minute."; return d.saved ? "" : FAIL[d.why || ""] || FAIL.shape; } catch { return "It didn't save. Check your connection."; }
}
/** Saves at once and says so, with Undo back to what was there */
async function save(d: GAns, items: Item[], said: string): Promise<boolean> {
  const set = setOf(d), was: Item[] = items.map((i) => ({ code: i.code, what: i.what, goal: set[i.code]?.[i.what]?.[2] ?? null })), bad = await send(d.month, items); if (bad) { toast.error(bad); return false; }
  reread("dunkin_goals"); toast.success(said, { action: { label: "Undo", onClick: () => { send(d.month, was).then((e) => { reread("dunkin_goals"); if (e) toast.error(e); else toast("Undone"); }); } } }); return true;
}
/** One store's four goals. Each is a number that can be typed over; the suggestion and why sit under it */
function StorePanel({ d, r, can, close }: { d: GAns; r: Raw; can: boolean; close: () => void }) {
  const set = setOf(d), code = r[0], st = H.by[code], now = (w: What) => goalOf(d, set, r, w), [v, setV] = React.useState<Record<What, number | null>>(() => Object.fromEntries(WHATS.map((w) => [w, now(w).v])) as Record<What, number | null>), [busy, setBusy] = React.useState(false);
  const items: Item[] = WHATS.filter((w) => now(w).how === "suggested" ? v[w] != null : v[w] !== now(w).v).map((what) => ({ code, what, goal: now(what).how === "suggested" && v[what] === now(what).v ? "suggested" : v[what] })), fresh = WHATS.some((w) => now(w).how === "suggested");
  return <Drawer open onClose={close} title={st?.short || code} sub={(st ? where(st) + ". " : "") + monthOf(d.month)} foot={can ? <><Button size="lg" variant="ghost" style={TALL} className="mr-auto" onClick={() => { close(); go("store", code); }}>Open store</Button><Button size="lg" style={TALL} loading={busy} disabled={!items.length} onClick={async () => { setBusy(true); const ok = await save(d, items, "Goals set: " + (st?.short || code)); setBusy(false); if (ok) close(); }}>{fresh ? "Use these" : "Save"}</Button></> : <Button size="lg" variant="secondary" style={TALL} onClick={() => { close(); go("store", code); }}>Open store</Button>}>
    {WHATS.map((w) => { const g = now(w), money = w === "sales", pct = w === "labor" || w === "food"; return <section key={w} data-goal={w} className="border-t border-border pt-4 first:border-t-0 first:pt-0"><div className="mb-1.5 flex items-center justify-between gap-3"><h3 className="text-[15px] font-medium text-foreground">{NAME[w]}</h3>{g.how === "suggested" ? <Badge size="md">Suggested</Badge> : g.how === "given" ? <Badge size="md">Owner's target</Badge> : g.how === "set" ? <PaceTag p={pace(r, w, g.v)} /> : null}</div>
      {can ? <NumberInput size="lg" aria-label={"Goal for " + NAME[w]} prefix={money ? "$" : undefined} unit={pct ? "%" : undefined} min={0} step={money ? 1000 : pct ? 0.5 : 100} value={v[w]} formatOptions={{ maximumFractionDigits: pct ? 1 : 0 }} onValueChange={(x) => setV({ ...v, [w]: x })} /> : <p className="text-[21px] font-medium tabular-nums text-foreground">{write(w, g.v)}</p>}
      <p className="mt-1.5 text-[14px] leading-snug text-muted-foreground">{g.how === "set" ? "Heading for " + headText(r, w) + "." : because(r, w, d.food) + (g.how === "given" ? " Heading for " + headText(r, w) + "." : "")}</p></section>; })}</Drawer>;
}
const FILTER = ["All", PACE.behind, PACE.on, PACE.ahead] as const;
export function Goals() {
  useS(); const [month, setMonth] = React.useState(""), q = useAsk<GAns>("dunkin_goals", month ? { p_month: month } : {}), d = q.d, [w0, setW] = React.useState<string>(NAME.sales), w = WHATS.find((x) => NAME[x] === w0)!, [f, setF] = React.useState<string>("All"), [at, setAt] = React.useState(""), [busy, setBusy] = React.useState(false);
  const page = (kids: React.ReactNode, right?: React.ReactNode) => <Page title="Goals" sub={d ? monthOf(d.month) : "A target for each store"} info={ABOUT} right={right}>{kids}</Page>;
  if (!d) return page(q.err ? <Oops t={q.err} again={q.again} /> : <><Wait h={90} /><Wait h={420} /></>);
  const view = new Set(ids()), rows = (d.stores || []).filter((r) => view.has(r[0])), months = d.months.length > 1 ? <Seg o={d.months.map((m) => monthOf(m, false))} v={monthOf(d.month, false)} on={(t) => { const m = d.months.find((x) => monthOf(x, false) === t)!; setMonth(m + "-01"); setF("All"); }} /> : undefined;
  if (!rows.length) return page(<EmptyState title="Ready tomorrow morning" text="Goals need the month's forecast, made each morning by 8:30 AM Central" icon={<Icon name="clock" size={18} />} />, months);
  const set = setOf(d), now = H.LATEST.slice(0, 7), can = d.owner && d.month.slice(0, 7) >= now, of = (r: Raw) => goalOf(d, set, r, w), pc = (r: Raw): Pace | null => { const g = of(r); return g.how === "suggested" ? null : pace(r, w, g.v); }, tally = (p: Pace) => rows.filter((r) => pc(r) === p).length, nSet = rows.filter((r) => set[r[0]]?.[w]).length, left = rows.flatMap((r) => WHATS.filter((x) => goalOf(d, set, r, x).how === "suggested").map((what): Item => ({ code: r[0], what, goal: "suggested" }))), none = !d.goals.length;
  const days = Math.max(...rows.map((r) => r[5])), all = days + Math.max(...rows.map((r) => r[8])), early = days < DAYS[w], real = w === "food" || nSet > 0, G = group(d, rows, w, real), L = w === "labor" || w === "food", off = G ? (L ? G.v - G.goal : (G.v / G.goal - 1) * 100) : 0, sales = none ? group(d, rows, "sales") : null, gn = real ? (w === "food" ? "Target" : "Goal") : "Suggested goal", pts = (v: number) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1));
  const show = f === "All" ? rows : rows.filter((r) => { const p = pc(r); return p && PACE[p] === f; }), gap = (r: Raw) => { const h = heading(r, w), g = of(r).v; return !h || g == null ? null : L ? h.v - g : (h.v / g - 1) * 100; }, RANK: Pace[] = ["behind", "paper", "early", "on", "ahead"], judged = real && !early;
  const COLS: TC<Raw>[] = [{ k: "goal", l: "Goal", get: (r) => of(r).v, fmt: (v) => write(w, v), phone: true }, { k: "head", l: "Heading for", s: "Heading", get: (r) => heading(r, w)?.v ?? null, fmt: (v) => write(w, v), phone: true }, ...(w === "food" ? [{ k: "both", l: "With paper", get: (r: Raw) => heading(r, w)?.both ?? null, fmt: (v: number) => write(w, v) }] : []),
    { k: "gap", l: L ? "Points off" : "Off goal", s: L ? "Points" : "Off", get: gap, fmt: (v) => pts(v) + (L ? "" : "%"), phone: !judged }, ...(judged ? [{ k: "pace", l: "Pace", get: (r: Raw) => { const p = pc(r); return p ? RANK.indexOf(p) : null; }, fmt: (_: number, r: Raw) => <PaceTag p={pc(r)} />, text: (v: number) => PACE[RANK[v]] }] : [])];
  const takeAll = async () => { setBusy(true); await save(d, left, monthOf(d.month, false) + " goals set at " + num(new Set(left.map((x) => x.code)).size) + " stores"); setBusy(false); }, pick = at ? rows.find((r) => r[0] === at) : undefined;
  return page(<>
    {can && left.length ? <Card><div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><div className="min-w-0 flex-1 basis-[240px]"><h2 className="text-[17px] font-medium leading-snug text-foreground">{none ? monthOf(d.month, false) + " goals are ready" : count2(left)}</h2><p className="text-[14px] leading-snug text-muted-foreground">{none && sales ? "Sales, visits and labor for " + num(rows.length) + " stores. Sales add up to " + write("sales", sales.goal) + ", " + pts((sales.goal / sales.v - 1) * 100) + "% on the forecast" : "Take them as they are, or tap a store to change one"}</p></div><Button size="lg" style={TALL} className="max-sm:w-full" loading={busy} onClick={takeAll}>{none ? "Use these goals" : "Use the rest"}</Button></div></Card> : null}
    <Seg o={WHATS.map((x) => NAME[x])} v={w0} on={(t) => { setW(t); setF("All"); }} />
    <Card title={NAME[w] + ", " + monthOf(d.month)} say={G ? (Math.abs(off) < 0.05 ? "Heading for the " + gn.toLowerCase() : "Heading " + pts(Math.abs(off)).replace("+", "") + (L ? " points" : "%") + (off < 0 ? " under" : " over") + " the " + gn.toLowerCase()) : null} sub={days + " of " + all + " days in" + (early ? ", pace from day " + DAYS[w] : d.last ? ", through " + md(d.last) : "")}>
      {G ? <Against un={gn} rows={[{ k: w, name: "Heading for", v: G.v, t: write(w, G.v), was: G.goal, wt: write(w, G.goal) }]} /> : <p className="text-[15px] text-fu-body">Heading for: not in yet</p>}
      <p className="mt-1 text-[14px] leading-snug text-muted-foreground">{(real && w !== "food" ? num(nSet) + " of " + num(rows.length) + " stores set" : num(rows.length) + " stores") + (w === "food" && G?.both != null ? ". " + write(w, G.both) + " with paper" : "")}</p></Card>
    <TableCard title="Every store" sub={judged ? (["behind", "on", "ahead", "paper"] as Pace[]).filter((p) => tally(p)).map((p) => tally(p) + " " + (p === "paper" ? "depend on paper" : PACE[p].toLowerCase())).join(", ") : real ? "Ahead or behind shows from day " + DAYS[w] : "Suggested. Nothing is judged until you use them"} tools={judged ? <div><Chips label="Pace" o={FILTER.filter((x) => x === "All" || rows.some((r) => { const p = pc(r); return p && PACE[p] === x; }))} v={f} on={setF} n={(x) => (x === "All" ? rows.length : rows.filter((r) => { const p = pc(r); return p && PACE[p] === x; }).length)} /></div> : undefined}>
      <div className={judged ? undefined : STACKED}><SortTable key={w + f + d.month + judged} rows={show} cols={COLS} id={(r) => r[0]} name={(r) => H.by[r[0]]?.short || r[0]} sub={(r) => (judged && innerWidth < 640 && pc(r) ? PACE[pc(r)!] : H.by[r[0]] ? where(H.by[r[0]]) : "") + (!none && of(r).how === "suggested" ? ". Suggested" : "")} nameL="Store" first="gap" up={!L} show={innerWidth < 640 ? 10 : 20} word="stores" onPick={(r) => setAt(r[0])} /></div></TableCard>
    {pick ? <StorePanel key={at} d={d} r={pick} can={can} close={() => setAt("")} /> : null}{S.scope.type === "all" ? null : <p className="px-1 text-[14px] text-muted-foreground">Only the stores in view.</p>}</>, months);
}
const count2 = (L: Item[]) => { const n = new Set(L.map((x) => x.code)).size; return num(L.length) + (L.length === 1 ? " goal isn't" : " goals aren't") + " set yet, at " + num(n) + (n === 1 ? " store" : " stores"); };
