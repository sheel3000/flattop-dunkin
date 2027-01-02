// What the Sales and Guests pages share to answer for any stretch of days: two reads (the stretch beside the one before, and beside the one a year before when that is on file),
// the switch between them, and the words for what is on file. The sums are the database's (dunkin_*_span); nothing is added up from a part and called a whole.
import * as React from "react";
import { Seg, Tag } from "@/components/kit";
import { Move, None } from "@/dunkin/parts";
import { H, S, chg, fmtD, md, mdY, num, set, useAsk, usePeriod, type View } from "@/dunkin/core";

export type Side = "prev" | "year";
/** Days on file on both sides have to cover at least half of what is on file here: one matching day says nothing about a year */
export const fair = (matched: number | null | undefined, here: number) => !!matched && here > 0 && matched * 2 >= here;
export const pctUp = (now: number | null | undefined, was: number | null | undefined) => (now == null || !was ? null : 100 * (now / was - 1));
/** The state in view as the span functions take it, or null for every store */
export const stateArg = () => (S.scope.type === "state" ? S.scope.value : null);

/** One question asked twice: beside the stretch before, then beside a year before when the source goes back that far. d is the answer for the side picked */
export function useSides<T extends { on_file?: { first?: string | null } | null }>(fn: string, p: View, args: Record<string, any>, ok: (d: T) => boolean, /** the first day on file, when the answer itself doesn't say */ since?: string) {
  const base = { ...args, p_from: p.from, p_to: p.to }, a = useAsk<T>(fn, { ...base, p_cmp_from: p.prev.from, p_cmp_to: p.prev.to }), first = a.d?.on_file?.first || since, y = useAsk<T>(fn, a.d && first && p.year.to >= first ? { ...base, p_cmp_from: p.year.from, p_cmp_to: p.year.to } : null);
  const [pick, setPick] = React.useState<Side>("prev"), has = { prev: !!a.d && ok(a.d), year: !!y.d && ok(y.d) }, side: Side | null = has[pick] ? pick : has.prev ? "prev" : has.year ? "year" : null;
  return { d: side === "year" ? y.d : a.d, err: a.err, again: a.again, side, with: side ? p[side] : null, both: has.prev && has.year, setPick };
}
/** What the stretch just before is called: a day and a week are held against the week before, a month against the month before */
export const beforeWord = (k: string) => (k === "month" ? "Month before" : k === "range" ? "Days before" : "Week before");
/** What to hold the numbers against: the stretch before, or a year ago. Shown only when both can be answered */
export const SidePick = ({ q }: { q: { side: Side | null; both: boolean; setPick: (s: Side) => void } }) => { const was = beforeWord(usePeriod().k); return q.both ? <Seg o={[was, "Year ago"]} v={q.side === "year" ? "Year ago" : was} on={(x) => q.setPick(x === "Year ago" ? "year" : "prev")} /> : null; };
/** "+3.2%" beside its arrow, and what it is held against */
export const Against = ({ v, on }: { v: number | null; on: string }) => (v == null ? null : <><Move className="h-auto" v={v} t={chg(v)} /> <span>on {on}</span></>);

/** "on Fri, Jan 2, 2026" for a day, "in Nov 2026" for anything longer, for the middle of a sentence */
export const inOn = (vs: string) => (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(vs) && !/ to /.test(vs) ? "on " : "in ") + vs;

/** "On file for 14 of 31 days", only when it isn't all of them */
export const OnFile = ({ n, of }: { n: number; of: number }) => (n < of ? <Tag icon="calendar">On file for {num(n)} of {num(of)} days</Tag> : null);
/** A stretch with nothing on file: says which days there are, and goes to the latest of them */
export const NoDays = ({ what, f, p }: { what: string; f?: { first?: string | null; last?: string | null } | null; p: View }) => { const last = f?.last && H.all.includes(f.last) && (f.last < p.from || f.last > p.to) ? f.last : ""; return <><None icon="calendar" t={what + " aren't on file for " + (p.days === 1 ? "this day" : "these days")} s={f?.first && f.last ? "On file between " + mdY(f.first) + " and " + mdY(f.last) + "." : "No days are on file yet."} />{last ? <button type="button" onClick={() => set({ day: last })} className="mx-auto h-11 rounded-full border border-input px-4 text-[15px] font-medium text-foreground hover:bg-accent">Show {md(last)}</button> : null}</>; };

// ---- what is on file by month only
export const monthName = (m: string, short = false) => fmtD(m.slice(0, 7) + "-15", { month: short ? "short" : "long", year: "numeric" });
/** "December 2026", "October to December 2026", "November 2025 to January 2026", or named one by one when a month between them is missing */
export function monthsName(L: string[], short = false): string {
  const M = L.slice().sort(), a = M[0], z = M[M.length - 1]; if (!M.length) return ""; if (M.length === 1) return monthName(a, short);
  const run = (Number(z.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(z.slice(5, 7)) - Number(a.slice(5, 7)) + 1 === M.length, one = a.slice(0, 4) === z.slice(0, 4), f = (m: string, y: boolean) => (y ? monthName(m, short) : fmtD(m + "-15", { month: short ? "short" : "long" }));
  return run ? f(a, !one) + " to " + f(z, true) : M.length > 4 ? M.length + " months, " + f(a, !one) + " to " + f(z, true) : M.map((m, i) => f(m, !one || i === M.length - 1)).join(", ");
}
/** The months a stretch touches */
export function touched(p: { from: string; to: string }): string[] { const out: string[] = []; for (let m = p.from.slice(0, 7); m <= p.to.slice(0, 7) && out.length < 60; ) { out.push(m); const y = Number(m.slice(0, 4)), q = Number(m.slice(5, 7)); m = q === 12 ? y + 1 + "-01" : y + "-" + String(q + 1).padStart(2, "0"); } return out; }
/** The months on file to show for a stretch: those it touches, or the latest before it. near is true for the second */
export function monthsFor(p: { from: string; to: string }, have: string[]): { m: string[]; near: boolean } { const T = touched(p), m = have.filter((x) => T.includes(x)).sort(); if (m.length) return { m, near: false }; const b = have.filter((x) => x <= p.to.slice(0, 7)).sort().pop(); return { m: b ? [b] : [], near: !!b }; }
/** Said on a card that only comes by month whenever that isn't exactly what was picked */
export const ByMonth = ({ m, p }: { m: string[]; p: View }) => (p.k === "month" && !p.partial && m.length === 1 && m[0] === p.from.slice(0, 7) ? null : <Tag icon="calendar">By month</Tag>);
