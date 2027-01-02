// What the Buying screens share: the changes table that took the place of five lines inside every tile, and plain names for Crunchtime's own categories.
import * as React from "react";
import { type View } from "@/dunkin/core";
import { prevName } from "@/dunkin/between";
import { Move } from "@/dunkin/parts";

export type MoveRow = { l: string; /** a small line under the name */ s?: string; now?: string; prev: React.ReactNode; year: React.ReactNode };
/** What moved, one thing a row: against the stretch before and against a year ago. now: a heading for the numbers themselves, where nothing above shows them */
export function Moves({ p, rows, now }: { p: View; rows: MoveRow[]; now?: string }) {
  const th = "pb-1.5 pl-2 text-right align-bottom text-[13px] font-normal leading-tight text-muted-foreground";
  return <table data-moves className="w-full text-[15px] tabular-nums max-[23.4rem]:text-[14px]"><thead><tr><th scope="col" className="w-[36%]"><span className="sr-only">What</span></th>{now ? <th scope="col" className={th}>{now}</th> : null}<th scope="col" className={th}>vs {prevName(p).replace(/^the /, "")}</th><th scope="col" className={th}>vs a year ago</th></tr></thead><tbody>{rows.map((r) => <tr key={r.l} className="border-t border-border"><th scope="row" className="py-2 text-left font-normal leading-snug text-foreground">{r.l}{r.s ? <span className="block text-[13px] text-muted-foreground">{r.s}</span> : null}</th>{now ? <td className="pl-2 text-right font-medium text-foreground">{r.now}</td> : null}<td className="pl-2 text-right text-fu-body">{r.prev}</td><td className="pl-2 text-right text-fu-body">{r.year}</td></tr>)}</tbody></table>;
}
/** One change in that table. pts: in points and not percent */
export const moveOf = (v: number | null, t: (v: number) => string) => (v == null ? <span className="text-[14px] text-muted-foreground">Not on file</span> : <Move className="h-auto justify-end" v={v} t={t(v)} />);

/** "DD Food COGS" as people say it: "Dunkin' food". Crunchtime's own name stays behind the "i" */
export const plainCat = (c: string) => { const t = c.replace(/^DD /, "Dunkin' ").replace(/^BR /, "Baskin-Robbins ").replace(/ COGS$/, ""); return t === c ? c : t.replace(/^(Dunkin'|Baskin-Robbins) (.*)$/, (_, a, b) => a + " " + b.toLowerCase()); };
export const CATS: [string, string] = ["The names", "Crunchtime calls these DD Food COGS, BR Paper COGS and so on. DD is Dunkin' and BR is Baskin-Robbins."];
