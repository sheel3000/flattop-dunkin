// Oracle's ways of ordering and of paying for the stretch picked (dunkin_orc_span), all stores together. Shared by How people order and How it was paid.
// Oracle keeps both by month. A single day, or a run of days, is used on its own only when every day in it was read after it closed: those start on Dec 31, 2026.
import * as React from "react";
import { type Why } from "@/components/kit";
import { useAsk, usePeriod } from "@/dunkin/core";
import { monthsName } from "@/dunkin/spans";

/** [name, group, dollars, count, dollars and count where a comparison is on file, the same two then] */
export type OrcRow = [string, string, number, number, number | null, number | null, number | null, number | null];
export type Orc = { basis: "days" | "months"; fell_back: boolean; left_out?: string[]; on_file?: { first: string | null; last: string | null }; touched?: string[]; months: [string, string | null, number | null][]; cmp: { months?: string[]; was?: string[]; from?: string; to?: string; days?: number; store_days: number; was_store_days: number; /** by month: stores open less than 78 weeks are out of both years. false: Oracle's months for them aren't on file yet */ settled?: boolean; new?: string[] } | null; rows: OrcRow[] };
/** By month, the year before is the same months; by closed day, the other stretch is the one before */
export function useOrc(kind: "order_type" | "tender", ok = true) { const p = usePeriod(), q = useAsk<Orc>("dunkin_orc_span", ok ? { p_kind: kind, p_from: p.from, p_to: p.to, p_cmp_from: p.prev.from, p_cmp_to: p.prev.to } : null); return { p, q }; }
/** The months the numbers are for */
export const orcMonths = (d: Orc) => d.months.map((m) => m[0]);
/** Which days or months the numbers are for, and what they are held against, in words */
export const orcWhen = (d: Orc, label: string, short = false) => (d.basis === "days" ? label : monthsName(orcMonths(d), short));
export const orcVs = (d: Orc, prev: string) => (!d.cmp ? "" : d.basis === "days" ? prev : monthsName(d.cmp.was || [], true));
/** True when only some of the months shown have a year before on file */
export const orcSome = (d: Orc) => d.basis === "months" && !!d.cmp && (d.cmp.months || []).length < d.months.length;
/** Said when the months shown aren't quite what was picked */
export const orcWhy = (d: Orc): string => { const T = d.touched || [], on = orcMonths(d), miss = T.filter((x) => !on.includes(x)); return d.basis === "days" ? "" : d.fell_back ? "Nothing is on file for " + monthsName(T) + " yet, so this is the month on file before it." : miss.length ? "On file for " + on.length + " of the " + T.length + " months picked. Missing: " + monthsName(miss) + "." : ""; };
/** How new stores are treated in the change on a year before */
export const orcNew = (d: Orc): Why | "" => (d.basis !== "months" || !d.cmp || !d.cmp.new?.length ? "" : ["New stores", d.cmp.settled ? "The change leaves out " + d.cmp.new.length + " stores open less than 78 weeks, in both years." : d.cmp.new.length + " stores open less than 78 weeks are still in the change. They come out by themselves once Oracle's months are on file for them one by one."]);
/** For behind the "i": why a day or a week shows whole months */
export const orcAbout = (d: Orc, what: string): Why => (d.basis === "months" ? ["By month", "Oracle's " + what + " are on file by month" + (d.on_file?.first ? " from " + monthsName([d.on_file.first]) : "") + ". A day, a week or a range shows the whole months it touches. Single days are kept from Dec 31, 2026 on."] : ["By day", "From Oracle's reading after each of these days closed."]);
