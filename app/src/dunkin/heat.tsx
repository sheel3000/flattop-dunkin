// Heat maps for the Dunkin' pages, drawn with Flattop's own Heat: one color, darker is more, with a legend and a value on hover or tap.
import * as React from "react";
import { Heat } from "@/components/charts";
import { Seg } from "@/components/kit";
import { H, S, hour, md, money, num, set, wd } from "@/dunkin/core";
import { None, Shade, shade, tiny } from "@/dunkin/parts";

/** One day's 24 hours for the stores in view: [checks, dollars] each, or nothing when that day isn't on file */
export type DayHours = { checks: number[]; amount: number[] } | null | undefined;
/** Hours down the side, days across: when the sales and the checks come in. undefined is still loading, null is not on file */
export function HourHeat({ days, get, note, quiet, name }: { /** what a column is called when it isn't one day, such as an ordinary Monday: short for over it, long for its card */ name?: (d: string, long?: boolean) => string; days: string[]; get: (d: string) => DayHours; note?: string; /** the card says how to read it behind its own "i" */ quiet?: boolean }) {
  const [m, setM] = React.useState("Checks"), [still, setStill] = React.useState(false), D = days.map((d) => ({ d, x: get(d) })), ready = D.filter((q) => q.x), pick = (x: NonNullable<DayHours>) => (m === "Checks" ? x.checks : x.amount);
  if (D.some((q) => q.x === undefined)) return <div className="h-[420px] animate-pulse rounded-lg bg-fu-track-soft" />;
  if (!ready.length) return <None t={"Sales by hour aren't on file for " + (days.length && !name ? md(days[0]) + " to " + md(days[days.length - 1]) : "these days")} />;
  const any = (h: number) => ready.some((q) => q.x!.amount[h] > 0 || q.x!.checks[h] > 0); let a = 0, z = 23; while (a < 23 && !any(a)) a++; while (z > a && !any(z)) z--;
  // on a phone the boxes are tall enough for a thumb, so the hours with under a tenth of the busiest hour's checks wait behind a tap
  const wide = innerWidth >= 640, every = Array.from({ length: z - a + 1 }, (_, i) => a + i), sum = every.map((h) => ready.reduce((t, q) => t + q.x!.checks[h], 0)), loud = sum.map((v) => v >= Math.max(...sum) / 10), from = loud.indexOf(true), to = loud.lastIndexOf(true), calm = from < 0 ? 0 : every.length - (to - from + 1), fold = !wide && calm > 3;
  const hs = fold && !still ? every.slice(from, to + 1) : every, all = ready.flatMap((q) => hs.map((h) => pick(q.x!)[h])), hi = Math.max(1, ...all);
  return <><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><Seg o={["Checks", "Sales"]} v={m} on={setM} /><Shade lo="Quieter" hi="Busier" /></div>
    <Heat name="Net sales" top h={wide ? 32 : 44} head={wide ? 92 : 50} min={!wide && D.length > 7 ? 44 : undefined} rows={hs.map((h) => ({ k: String(h), l: hour(h) }))} cols={D.map((q) => (name ? name(q.d) : wd(q.d) + (wide ? " " : "\n") + Number(q.d.slice(8))))} onPick={(_, c) => { if (!name && H.all.includes(D[c].d)) set({ day: D[c].d }); }}
      cell={(r, c) => { const x = D[c].x, h = hs[r]; if (!x) return { t: 0, plain: true, dim: true, s: "–", tip: "Not on file" }; const v = pick(x)[h]; return { t: v > 0 ? shade(v, 0, hi) : 0, s: v > 0 ? (m === "Checks" ? num(v) : tiny(v)) : "", tip: hour(h) + " to " + hour((h + 1) % 24) + ", " + (name ? name(D[c].d, true) : wd(D[c].d) + " " + md(D[c].d)) + ": " + num(x.checks[h]) + " checks, " + money(x.amount[h]) }; }} />
    {fold ? <button type="button" aria-expanded={still} onClick={() => setStill(!still)} className="h-11 self-start pt-1 text-[15px] font-medium text-muted-foreground hover:text-foreground">{still ? "Hide the quiet hours" : "Show the " + calm + " quiet hours"}</button> : null}
    {!wide && D.length > 7 ? <p className="pt-1 text-[14px] text-muted-foreground">Swipe sideways for more days.</p> : null}
    {quiet ? null : <p className="pt-3 text-[14px] text-muted-foreground">{m === "Checks" ? "Checks rung in each hour." : "Net sales in each hour, in dollars (K is thousands)."} Darker is busier. {S.day ? "Tap a day's column to move to it. " : ""}{note || ""}</p>}</>;
}
/** Rows of [store, day, hour, checks, dollars] into one day's 24 hours for some stores */
export function hoursOf(rows: [string, string, number, number, number][] | undefined, day: string, on?: Set<string>): DayHours { if (!rows) return undefined; const checks = Array(24).fill(0), amount = Array(24).fill(0); let any = false; for (const r of rows) if (r[1] === day && (!on || on.has(r[0]))) { checks[r[2]] += Number(r[3]) || 0; amount[r[2]] += Number(r[4]) || 0; any = true; } return any ? { checks, amount } : null; }
