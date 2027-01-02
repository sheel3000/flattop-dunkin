// What the Buying screens share: the changes table that took the place of five lines inside every tile, and plain names for Crunchtime's own categories.
import * as React from "react";
import { SortTh, type Sort } from "@/components/kit";
import { type View } from "@/dunkin/core";
import { prevName } from "@/dunkin/between";
import { Move } from "@/dunkin/parts";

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
