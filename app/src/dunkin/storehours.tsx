// The cards about a store's hours: every store by weekday (Stores > Hours), one store's own (the store page), and the mark for a store that never closes.
// "Hours" here is when a store rings up (hours.ts). Nothing is judged.
import * as React from "react";
import { BLUE } from "@/lib/palette";
import { lead } from "@/components/takeaway";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Card, CardHead, See, Seg, Tag, Tile, Tiles, type Why } from "@/components/kit";
import { H, cents, go, ids, md, mdY, num, p1, set, useAsk, useS, where } from "@/dunkin/core";
import { None, Oops, SortTable, Wait, type TC } from "@/dunkin/parts";
import { D3, ORDER, byStore, changeWords, edge, lines, plain, tight, words, type HAns, type HStore, type Hours } from "@/dunkin/hours";

const nm = (c: string) => H.by[c]?.short || c;
/** The hours of every store, read once and shared by whatever page asks */
export function useHours() { const q = useAsk<HAns>("dunkin_store_hours", {}), by = React.useMemo(() => byStore(q.d), [q.d]), all = React.useMemo(() => new Set([...by.values()].filter((h) => h.all).map((h) => h.code)), [by]); return { ...q, by, /** open 24 hours every day */ all }; }
export const AllDay = ({ code }: { code: string }) => (useHours().all.has(code) ? <Tag icon="clock">Open 24 hours</Tag> : null);
const HOW = (to: string | null): Why[] => ["When a store rings up: its usual first and last hour with a sale, by weekday. These are not the posted hours, which nobody has given us.", ["How", "The last 8 of each weekday" + (to ? ", to " + mdY(to) : "") + ", without holidays. An hour counts when it rang on at least half of them. A store that rings all night is open 24 hours."], ["About", "The hour at the edge rang on fewer than 8 days in 10, so the door opens or shuts close to it."], ["When hours change", "Seen after about 3 weeks, and then only the days since count."]];
const perOpen = (s: HStore | undefined) => (s && s[2] > 0 ? s[3] / s[2] : null);

/** The store page's card */
export function StoreHoursCard({ code }: { code: string }) {
  const q = useHours(), h = q.by.get(code), s = (q.d?.stores || []).find((x) => x[0] === code), ch = (q.d?.changes || []).filter((c) => c[0] === code);
  if (!q.d) return q.err ? null : <Wait h={180} />;
  if (!h) return <Card title="Hours" info={HOW(q.d.to)}><None icon="clock" t="Not enough days yet" s="It takes two of the same weekday with sales." /></Card>;
  const L = lines(h), lab = s && s[6] != null && s[2] > 0 ? s[6] / s[2] : null;
  return <Card data-store-hours title="Hours" sub="When it rings up, not the posted hours" tags={h.all ? <Tag icon="clock">Open 24 hours</Tag> : undefined} info={HOW(q.d.to)} right={<See label="Every store's hours" onClick={() => go("stores", "hours")}>All stores</See>}>
    <dl className="grid gap-x-10 sm:grid-cols-2">{L.map((x) => <div key={x.d} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2 border-b border-border py-2.5 text-[15px]"><dt className="text-muted-foreground">{x.d}</dt><dd className="text-right font-medium tabular-nums text-foreground">{x.edge ? "About " : ""}{x.t === "24 hours" ? "Open 24 hours" : x.t}</dd><dd className="col-span-2">{(() => { const r = h.by[D3.indexOf(x.d === "Every day" ? "Mon" : x.d.slice(0, 3))]; return r ? <Band from={r[2]} to={r[3]} all={r[4]} /> : null; })()}</dd></div>)}</dl>
    {ch.map((c) => <p key={c[1] + c[2]} className="pt-3 text-[15px] text-fu-body">{changeWords(c, md)}.</p>)}
    {s ? <div className="mt-4"><Tiles n={(h.all ? 4 : 3) as 3 | 4}><Tile l="Checks an open hour" v={p1(perOpen(s)).replace("%", "")} d={num(s[3]) + " a day"} /><Tile l="Sales an open hour" v={s[2] > 0 ? cents(s[4] / s[2]) : "–"} d="last 4 weeks" /><Tile l="People on, on average" v={lab == null ? "Not in yet" : lab.toFixed(1)} d={s[6] == null ? undefined : num(s[6]) + " hours worked a day"} />{h.all ? <Tile l="Midnight to 5 AM" v={num(s[5])} d="checks a night" /> : null}</Tiles></div> : null}
  </Card>;
}

/** One day as a line from midnight to midnight, noon ticked: the blue part is when it rings up */
const Band = ({ from, to, all }: { from: number; to: number; all: boolean }) => { const z = Math.min(24, to), over = Math.max(0, to - 24), P = (h: number) => (h / 24) * 100 + "%", b = "absolute inset-y-0 rounded-[3px]"; return <span aria-hidden="true" className="relative block h-2 w-full rounded-[3px] bg-fu-track"><i className={b} style={{ left: all ? 0 : P(from), width: all ? "100%" : P(Math.max(0.5, z - from)), background: BLUE }} />{over && !all ? <i className={b} style={{ left: 0, width: P(over), background: BLUE }} /> : null}<i className="absolute -inset-y-[3px] left-1/2 w-[1.5px] -translate-x-1/2 bg-fu-axis" /></span>; };
/** Every weekday pattern of one store: the days, the hours, and the line for them */
const Bands = ({ h }: { h: Hours }) => <span className="mt-1 flex max-w-[260px] flex-col gap-1.5">{lines(h).map((x) => { const r = h.by[D3.indexOf(x.d === "Every day" ? "Mon" : x.d.slice(0, 3))]; return <span key={x.d} className="block"><span className="block whitespace-nowrap pb-1">{x.d + " " + x.t}</span>{r ? <Band from={r[2]} to={r[3]} all={r[4]} /> : null}</span>; })}</span>;
const BandKey = () => <span className="inline-flex items-center gap-2 text-[14px] text-muted-foreground"><span className="w-16"><Band from={5} to={20} all={false} /></span>Midnight to midnight, the tick is noon</span>;

type Row = { h: Hours; s?: HStore };
const SHOW = ["All", "24 hours", "Changed"];
/** Stores > Hours */
export function HoursTab() {
  useS(); const q = useHours(), [show, setShow] = React.useState("All"), [said, setSaid] = React.useState(""), view = new Set(ids());
  if (!q.d) return q.err ? <Oops t={q.err} again={q.again} /> : <Wait h={420} />;
  const ST = new Map((q.d.stores || []).map((s) => [s[0], s] as [string, HStore])), ch = (q.d.changes || []).filter((c) => view.has(c[0])), moved = new Set(ch.map((c) => c[0])), every: Row[] = [...q.by.values()].filter((h) => view.has(h.code)).map((h) => ({ h, s: ST.get(h.code) })), night = every.filter((r) => r.h.all), rows = show === "24 hours" ? night : show === "Changed" ? every.filter((r) => moved.has(r.h.code)) : every;
  if (!every.length) return <Card title="Store hours"><None icon="clock" t="Not in yet" s="Hours are worked out each morning once the sales are in." /></Card>;
  const missing = ids().filter((c) => !q.by.has(c)), day = (d: number): TC<Row> => ({ k: "d" + d, l: D3[d], get: (r) => r.h.by[d]?.[2] ?? null, fmt: (_, r) => <span title={words(r.h.by[d])} className={r.h.by[d]?.[4] ? "font-medium" : undefined}>{edge(r.h.by[d]) ? "~" : ""}{tight(r.h.by[d])}</span>, text: () => "", phone: false });
  const cols: TC<Row>[] = [...ORDER.map(day), { k: "week", l: "Hours a week", s: "Hours a week", get: (r) => r.h.week, fmt: (v) => num(v), phone: true }, { k: "per", l: "Checks an open hour", s: "Checks an hour", get: (r) => perOpen(r.s), fmt: (v) => v.toFixed(1), phone: true, bar: true }];
  const copy = async () => { try { await navigator.clipboard.writeText(plain(every.map((r) => r.h).sort((a, b) => nm(a.code).localeCompare(nm(b.code))), (c) => c + " " + nm(c), q.d!.to ? mdY(q.d!.to) : "")); setSaid("Copied"); } catch { setSaid("Couldn't copy"); } setTimeout(() => setSaid(""), 2500); };
  return <>
    {night.length > 1 ? <NightCard rows={night} to={q.d.to} /> : null}
    {ch.length ? <Card title="Hours that changed" sub="Seen in the sales, not told to us"><ul>{ch.map((c) => <li key={c[0] + c[1] + c[2]} className="border-t border-border first:border-t-0"><button type="button" onClick={() => set({ peek: c[0] })} className="flex w-full flex-col py-2.5 text-left hover:bg-fu-sunken"><b className="text-[15px] font-medium text-foreground">{nm(c[0])}</b><span className="text-[14px] text-muted-foreground">{changeWords(c, md)}</span></button></li>)}</ul></Card> : null}
    <Card data-hours-table className="overflow-hidden p-0 sm:p-0"><CardHead className="p-4 sm:px-5" title="Store hours" sub={"When each store rings up" + (q.d.to ? ", to " + md(q.d.to) : "")} info={[...HOW(q.d.to), ["~", "About: an hour at the edge that doesn't ring every time."], missing.length ? ["Not in yet", missing.map(nm).join(", ") + ". Too few days with sales."] : ""]} right={<Button variant="outline" size="sm" onClick={copy}><Icon name="copy" size={16} />{said || "Copy the list"}</Button>} />
      <div className="px-4 pb-3 sm:px-5"><Seg o={SHOW} v={show} on={setShow} /><div className="mt-3 sm:hidden"><BandKey /></div></div>
      {rows.length ? <SortTable key={show} rows={rows} cols={cols} id={(r) => r.h.code} name={(r) => nm(r.h.code)} sub={(r) => { const s = H.by[r.h.code]; return !s ? "" : innerWidth < 640 ? [s.city, s.state].filter(Boolean).join(", ") : where(s); }} note={(r) => (innerWidth < 640 ? <Bands h={r.h} /> : null)} nameL="Store" first="name" show={innerWidth < 640 ? 8 : 20} word="stores" onPick={(r) => set({ peek: r.h.code })} /> : <None icon="clock" t={show === "Changed" ? "No store has changed its hours" : "No store here is open 24 hours"} s={show === "Changed" ? "In the weeks of hours on file." : undefined} />}</Card></>;
}
/** The stores that never close, next to each other: most other stores shut at night, so they aren't the ones to hold these against */
function NightCard({ rows, to }: { rows: Row[]; to: string | null }) {
  const cols: TC<Row>[] = [{ k: "k", l: "Checks a day", s: "Checks a day", get: (r) => r.s?.[3] ?? null, fmt: (v) => num(v), phone: true }, { k: "n", l: "Midnight to 5 AM", s: "At night", get: (r) => r.s?.[5] ?? null, fmt: (v) => num(v), phone: true }, { k: "l", l: "Hours worked a day", s: "Hours worked", get: (r) => r.s?.[6] ?? null, fmt: (v) => num(v), phone: true }, { k: "c", l: "Checks a labor hour", s: "Per labor hour", get: (r) => (r.s && r.s[6] ? r.s[3] / r.s[6] : null), fmt: (v) => v.toFixed(1), bar: true }];
  return <Card data-night-card className="overflow-hidden p-0 sm:p-0"><CardHead className="p-4 sm:px-5" title="Open 24 hours" say={lead(rows.map((r) => ({ k: nm(r.h.code), v: r.s?.[5] })), (x) => x.k + " is the busiest at night")} sub={num(rows.length) + " stores next to each other, a usual day"} info={["Stores that ring up all night. They need people on when few come in, so they are shown next to each other and marked wherever stores are compared.", ["Days", "The last 4 weeks" + (to ? ", to " + mdY(to) : "") + ", without holidays."], "Not judged."]} />
    <SortTable rows={rows} cols={cols} id={(r) => r.h.code} name={(r) => nm(r.h.code)} sub={(r) => H.by[r.h.code]?.city || ""} nameL="Store" first="k" word="stores" onPick={(r) => set({ peek: r.h.code })} /></Card>;
}
