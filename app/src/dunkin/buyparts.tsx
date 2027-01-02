// What the Buying screens share: the changes table that took the place of five lines inside every tile, and plain names for Crunchtime's own categories.
import * as React from "react";
import { SortTh, type Sort } from "@/components/kit";
import { Combobox } from "@/components/ui/combobox-clean";
import { H, STATE, type View } from "@/dunkin/core";
import { prevName } from "@/dunkin/between";
import { LONG, Move, Turn } from "@/dunkin/parts";

export type MoveRow = { l: string; /** a small line under the name */ s?: string; now?: string; nowV?: number | null; prev: number | null; year: number | null };
/** Rows in the order of the heading tapped. Names run A to Z, and a row with nothing on file goes last either way */
export function sortBy<R>(rows: R[], val: (r: R) => string | number | null | undefined, d: 1 | -1): R[] { return rows.slice().sort((a, b) => { const p = val(a), q = val(b); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : (typeof p === "string" ? p.localeCompare(String(q)) : p - Number(q)) * d; }); }
/** What moved, one thing a row: against the stretch before and against a year ago. now: a heading for the numbers themselves, where nothing above shows them. It starts in the order given; a heading sorts it */
export function Moves({ p, rows, now, t }: { p: View; rows: MoveRow[]; now?: string; /** how a change is written, without its sign */ t: (v: number) => string }) {
  type K = "" | "l" | "now" | "prev" | "year"; const [by, setBy] = React.useState<Sort<K>>({ k: "", d: -1 }), L = by.k ? sortBy(rows, (r) => (by.k === "l" ? r.l : by.k === "now" ? r.nowV : by.k === "prev" ? r.prev : r.year), by.d) : rows, c = "text-[13px] text-muted-foreground [&_button]:whitespace-normal [&_button]:text-right [&_button]:leading-tight", up = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return <table data-moves className="w-full text-[15px] tabular-nums max-[23.4rem]:text-[14px]"><thead><tr><SortTh<K> f="l" l={"What"} first={1} left by={by} on={setBy} c="w-[34%] pl-0 text-[13px] text-muted-foreground" />{now ? <SortTh<K> f="now" l={now} by={by} on={setBy} c={c} /> : null}<SortTh<K> f="prev" l={"vs " + prevName(p).replace(/^the /, "")} by={by} on={setBy} c={c} /><SortTh<K> f="year" l="vs a year ago" by={by} on={setBy} c={c + " pr-0"} /></tr></thead><tbody>{L.map((r) => <tr key={r.l} className="border-t border-border"><th scope="row" className="py-2 text-left font-normal leading-snug text-foreground">{up(r.l)}{r.s ? <span className="block text-[13px] text-muted-foreground">{r.s}</span> : null}</th>{now ? <td className="px-2 text-right font-medium text-foreground">{r.now}</td> : null}<td className="px-2 text-right text-fu-body">{move(r.prev, t)}</td><td className="pl-2 text-right text-fu-body">{move(r.year, t)}</td></tr>)}</tbody></table>;
}
const move = (v: number | null, t: (v: number) => string) => (v == null ? <span className="text-[14px] text-muted-foreground">Not on file</span> : <Move className="h-auto justify-end" v={v} t={t(v)} />);

/** "DD Food COGS" as people say it: "Dunkin' food". Crunchtime's own name stays behind the "i" */
export const plainCat = (c: string) => { const t = c.replace(/^DD /, "Dunkin' ").replace(/^BR /, "Baskin-Robbins ").replace(/ COGS$/, ""); return t === c ? c : t.replace(/^(Dunkin'|Baskin-Robbins) (.*)$/, (_, a, b) => a + " " + b.toLowerCase()); };
export const CATS: [string, string] = ["The names", "Crunchtime calls these DD Food COGS, BR Paper COGS and so on. DD is Dunkin' and BR is Baskin-Robbins."];

/** A long list a few rows at a time: the rows to draw, and what goes under them. Over LONG rows it is the shared arrows (flip adds a look at the other end, for rows that start with the highest); a shorter one opens on a tap */
export function useTurn<R>(rows: R[], per: number, word: string, flip?: boolean): [R[], React.ReactNode] {
  const [at, setAt] = React.useState(0), [low, setLow] = React.useState(false), [all, setAll] = React.useState(false), long = rows.length > LONG, L = low && flip ? rows.slice().reverse() : rows, pg = Math.min(at, Math.max(0, Math.ceil(rows.length / per) - 1));
  return [long ? L.slice(pg * per, (pg + 1) * per) : all ? L : L.slice(0, per), long ? <Turn className="mt-auto pt-3" at={pg} per={per} n={rows.length} word={word} on={setAt} low={low} flip={flip ? () => { setLow(!low); setAt(0); } : undefined} /> : rows.length > per ? <button type="button" onClick={() => setAll(!all)} className="mt-auto h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{all ? "Show fewer" : "Show all " + rows.length + " " + word}</button> : null];
}

/** One store out of a hundred: type a street, a town or a number, or open the list, which goes by state */
export const StorePick = ({ codes, name, on, label = "Which store?" }: { codes: string[]; name: (code: string) => string; on: (code: string) => void; label?: string }) => <div className="min-w-0 flex-1 [&_[class$=foot]]:!hidden [&_input]:!outline-none"><Combobox multiple={false} label={label} placeholder="Street, town or number" emptyText="No store matches that" value={[]} onChange={(v) => { if (v[0]) on(v[0]); }} options={codes.map((c) => ({ value: c, label: name(c), hint: H.by[c]?.city || "", group: STATE[H.by[c]?.state || ""] || "Other", keywords: c + " " + (H.by[c]?.no || "") + " " + (H.by[c]?.city || "") })).sort((x, y) => x.group.localeCompare(y.group) || x.label.localeCompare(y.label))} /></div>;
