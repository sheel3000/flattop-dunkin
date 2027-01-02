// What the pages share when they show the day, week, month or range picked in the top bar (usePeriod in core.ts): the dates as the database wants them, how finely to cut the
// chart, and the words for what it is held against, for a part period and for days that aren't on file. The sums come from the functions called dunkin_..._between; a share is
// always one sum over another, never an average of shares. Nothing is judged here: a move is gray.
import * as React from "react";
import { Tag } from "@/components/kit";
import { addD, chg, codesArg, fmtD, md, mdY, set, setPeriod, wd, type View } from "@/dunkin/core";
import { holding } from "@/dunkin/period";
import { Move } from "@/dunkin/parts";

export type By = "day" | "week" | "month";
/** A bar a day up to a month, a bar a week up to half a year, a bar a month beyond that */
export const byOf = (p: View): By => (p.days <= 31 ? "day" : p.days <= 190 ? "week" : "month");
/** The dates every dunkin_..._between function takes */
export const datesOf = (p: View) => ({ p_from: p.from, p_to: p.to, p_prev_from: p.prev.from, p_prev_to: p.prev.to, p_year_from: p.year.from, p_year_to: p.year.to });
/** The same with the stores in view */
export const scopedOf = (p: View) => ({ ...datesOf(p), p_codes: codesArg() });

/** A bar's name: short for under it, long for its card. A week or month cut by the start or the end of the stretch says from or through which day */
export const barL = (by: By, b: string, p: View) => (by === "month" ? fmtD(b, { month: "short" }) : by === "week" ? md(b < p.from ? p.from : b) : wd(b).slice(0, 2));
export const barL2 = (by: By, b: string) => (by === "day" ? String(Number(b.slice(8))) : by === "month" ? b.slice(0, 4) : undefined);
export function barName(by: By, b: string, p: View): string {
  if (by === "day") return wd(b) + ", " + mdY(b); const h = holding(by, b), cut = h.from < p.from || h.to > p.to, a = h.from < p.from ? p.from : h.from, z = h.to > p.to ? p.to : h.to;
  return cut ? md(a) + " to " + mdY(z) + " (part)" : by === "week" ? "Week of " + mdY(b) : fmtD(b, { month: "long", year: "numeric" });
}
/** A tap on a bar goes into it: the day, the week or the month becomes what is picked */
export const openBar = (by: By, b: string) => { if (by === "day") set({ day: b }); else setPeriod(holding(by, b)); };

/** What it is held against, by name: "Nov 2026", "Wed, Dec 23", "14 days before" */
export const prevName = (p: View) => (p.k === "range" ? p.days + (p.days === 1 ? " day" : " days") + " before" : p.k === "week" && p.partial ? "the same days a week before" : p.k === "week" ? "the week before" : p.prev.label);
/** Percent up or down from one sum to another */
export const pctOf = (now: number | null | undefined, was: number | null | undefined) => (now == null || !was ? null : (Number(now) / Number(was) - 1) * 100);
/** One over the other, in percent */
export const per = (a: number | null | undefined, b: number | null | undefined) => (a == null || !b ? null : (100 * Number(a)) / Number(b));
/** Points between two shares */
export const ptsOf = (a: number | null, b: number | null) => (a == null || b == null ? null : a - b);
const Line = ({ v, pts, t, none }: { v: number | null; pts?: boolean; t: string; none: string }) => (v == null ? <span className="block">{none}</span> : <span className="flex flex-wrap items-center gap-x-1.5"><Move className="h-auto" v={v} t={pts ? Math.abs(v).toFixed(1) + " pts" : chg(v).replace(/^[+−]/, "")} /><span>vs {t}</span></span>);
/** The two lines under a number: against the stretch before, and against a year ago. A side that isn't on file says so */
export const Held = ({ p, prev, year, pts, more, hush }: { p: View; prev: number | null; year: number | null; /** the moves are in points, not percent */ pts?: boolean; /** one more line first */ more?: React.ReactNode; /** the page says once, on top, that the stretch before can't be compared, so the line is left out here */ hush?: boolean }) => <span className="flex flex-col">{more ? <span className="block">{more}</span> : null}{hush && prev == null ? null : <Line v={prev} pts={pts} t={prevName(p)} none={p.k === "range" ? "The days before aren't on file" : p.k === "week" ? "The week before isn't on file" : p.prev.label + " isn't on file"} />}<Line v={year} pts={pts} t="a year ago" none="A year ago isn't on file" /></span>;

export type Runs = [string, string][];
/** [["2026-09-21", "2026-09-30"]] as "Sep 21 to 30" */
export const runs = (r: Runs | null | undefined, most = 2) => { const L = r || [], one = ([a, z]: [string, string]) => (a === z ? mdY(a) : a.slice(0, 7) === z.slice(0, 7) ? md(a) + " to " + Number(z.slice(8)) + (mdY(z).slice(md(z).length)) : mdY(a) + " to " + mdY(z)); return L.slice(0, most).map(one).join(", ") + (L.length > most ? " and " + (L.length - most) + " more" : ""); };
export const countRuns = (r: Runs | null | undefined) => (r || []).reduce((t, [a, z]) => t + Math.round((Date.parse(z) - Date.parse(a)) / 864e5) + 1, 0);
/** The days of a stretch that fall in none of these runs of days on file */
export function notIn(p: View, have: Runs | null | undefined): Runs { const out: Runs = []; for (let d = p.from; d <= p.to; d = nextDay(d)) { if ((have || []).some(([a, z]) => d >= a && d <= z)) continue; const q = out[out.length - 1]; if (q && nextDay(q[1]) === d) q[1] = d; else out.push([d, d]); } return out; }
/** Kept in sight above the numbers: a period that isn't over says through which day, and days that aren't on file are named */
export const PeriodTags = ({ p, missing, children }: { p: View; missing?: Runs | null; children?: React.ReactNode }) => { const part = p.k !== "day" && p.partial, L = missing && missing.length ? runs(missing) : ""; return part || L || children ? <>{part ? <Tag icon="calendar">{p.partial}, through {wd(p.to)}, {md(p.to)}</Tag> : null}{L ? <Tag icon="clock">Not on file: {L}</Tag> : null}{children}</> : null; };
/** On a card that can't be cut by the days picked: "By week", "By month", "Latest" */
export const Fixed = ({ t }: { t: string }) => <Tag icon="calendar">{t}</Tag>;
/** What the two comparisons are, for behind an "i" */
export const heldWhy = (p: View, same: string): [string, string] => ["Held against", p.label + " next to " + p.prev.label + " and " + p.year.label + ". " + same];
/** The day after the last one of a stretch, or any other step, without a time zone */
export const nextDay = (d: string) => addD(d, 1);
