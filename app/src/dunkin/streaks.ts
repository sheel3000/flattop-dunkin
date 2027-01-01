// Comp streaks: what dunkin_streaks answers, and the words and lists the pages make of it. The rules (what a comp is, flat, holidays) live in the
// database, in 20270102100000_comp_streaks.sql; nothing here works a comp out again. No imports that run, so app/test/streaks.test.ts reads this file as it is.

/** One run of weeks or months the same way. s: 1 up, -1 down. flat: flat ones inside it or since. open: it reaches the first one on file, so it may be longer */
export type Run = { s: 1 | -1; n: number; from: string; to: string; flat: number; open: boolean; /** dollars over the year before, added up over the run */ usd: number; comp: number; checks: number | null; avg: number | null; by: "checks" | "avg" | "both" | null };
export type Streak = { cur: Run | null; prev: Run | null; up?: Run | null; down?: Run | null } | null;
export type Now = { days?: number; comp: number; checks: number | null; avg: number | null; stores?: number; up?: number; flat?: number; down?: number } | null;
/** comp, checks, average check, stores, up, flat, down, sales, sales a year before */
export type Cell = [number, number, number, number, number, number, number, number, number] | null;
export type Group = { key: string; weeks: Cell[]; months: Cell[]; ws: string; ms: string; week: Streak; month: Streak; half: { s: 1 | -1; n: number; from: string } | null; now: Now };
export type Near = { code: string; miles: number; opened: string; state: "both" | "one" | "early" };
export type SRow = { code: string; state: string; opened?: string | null; near: Near | null; week: Streak; month?: Streak; up13?: number | null; of13?: number | null; best?: [string, number] | null; /** its best week of sales on file: [week, dollars] */ top?: [string, number] | null; now: Now; w?: (number | null)[]; m?: (number | null)[]; ws?: string; ms?: string };
/** week or month, days, sales, a year before, checks, a year before, comp, checks %, average check % */
export type Line = [string, number, number, number, number | null, number | null, number, number | null, number | null];
export type Waiting = { code: string; state: string; opened: string; first: string };
export type Streaks = { allowed?: boolean; none?: boolean; last: string; band: number; week: string; month: string; weeks: string[]; months: string[]; /** weeks held out: the holiday is in them in only one of the two years */ holidays: Record<string, string>; /** weeks that count with a holiday in both years; true when it was on another weekday */ marks?: Record<string, [string, boolean]>; now: { start: string; days: number; holiday: string | null } | null; groups: Group[]; stores: SRow[]; odds?: [number, number, number, number, number, number][]; waiting: Waiting[]; store?: { code: string; weeks: Line[]; months: Line[] } };
export type Per = "week" | "month";

/** A streak this long is a run: slipping when it is down, worth a word when it ends */
export const RUN = 4;

const DT = (d: string) => new Date(d + "T12:00:00Z"), fmt = (d: string, o: Intl.DateTimeFormatOptions) => DT(d).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** "Feb 16", or "February" for a month */
export const when = (d: string, per: Per = "week") => (per === "month" ? fmt(d, { month: "long" }) : fmt(d, { month: "short", day: "numeric" }));
export const plus = (v: number | null | undefined) => (v == null ? "Not in" : (Math.abs(v) < 0.05 ? "" : v > 0 ? "+" : "\u2212") + Math.abs(v).toFixed(1) + "%");
export const units = (n: number, per: string) => n + " " + per + (n === 1 ? "" : "s");
/** "41 weeks down" */
export const long = (r: Run, per: Per = "week") => units(r.n, per) + (r.s > 0 ? " up" : " down");
/** "since Feb 16", and "every week since Jan 5" when it has never gone the other way on file */
export const since = (r: Run, per: Per = "week") => (r.open ? "since " + when(r.from, per) + " or before" : "since " + when(r.from, per));
/** What moved the sales over the streak, in words */
export function why(r: Run): string {
  const up = r.s > 0;
  if (r.by === "checks") return up ? "More checks" : "Fewer checks";
  if (r.by === "avg") return up ? "Higher average check" + ((r.checks ?? 0) <= -1 ? ", fewer checks" : "") : "Lower average check" + ((r.checks ?? 0) >= 1 ? ", more checks" : "");
  return r.by === "both" ? (up ? "More checks, higher average check" : "Fewer checks, lower average check") : "";
}
/** The flat ones, said and never hidden */
export const flats = (r: Run, per: Per = "week") => (r.flat ? r.flat + " flat " + per + (r.flat === 1 ? "" : "s") + " not counted" : "");
export const nearSay = (n: Near) => (n.state === "early" ? "A store opened " : "Sales dropped after a store opened ") + n.miles + " miles away, " + when(n.opened) + ", " + n.opened.slice(0, 4);

/** Runs of u and d in a sign string. What is flat, a holiday or empty neither makes nor ends one */
export function runs(g: string): { s: 1 | -1; n: number; a: number; z: number }[] {
  const out: { s: 1 | -1; n: number; a: number; z: number }[] = [];
  for (let i = 0; i < g.length; i++) { const s = g[i] === "u" ? 1 : g[i] === "d" ? -1 : 0; if (!s) continue; const l = out[out.length - 1]; if (l && l.s === s) { l.n++; l.z = i; } else out.push({ s, n: 1, a: i, z: i }); }
  return out;
}
/** The line worth saying about where a streak stands, or nothing: "First week up since Aug 3", "Longest run up since July" */
export function milestone(g: string, at: string[], per: Per = "week"): string {
  const R = runs(g), c = R[R.length - 1], way = (s: number) => (s > 0 ? "up" : "down"); if (!c || R.length < 2) return "";
  const same = R.slice(0, -1).filter((r) => r.s === c.s);
  if (c.n === 1) { const gap = R[R.length - 2].n, l = same[same.length - 1]; return gap >= RUN && l ? "First " + per + " " + way(c.s) + " since " + when(at[l.z], per) : gap >= RUN ? "First " + per + " " + way(c.s) + " on file" : ""; }
  if (c.n < 3) return "";
  const l = same.filter((r) => r.n >= c.n).pop();
  return l ? (c.a - l.z > 8 || per === "month" ? "Longest run " + way(c.s) + " since " + when(at[l.z], "month") : "") : "Longest run " + way(c.s) + " on file";
}
/** Weeks in a row with fewer than half of the stores up, or with half or more */
export const halfSay = (h: Group["half"]) => (h ? (h.n === 1 ? (h.s > 0 ? "Half or more up last week" : "Fewer than half up last week") : h.n + " weeks with " + (h.s > 0 ? "half or more up" : "fewer than half up")) : "");

const cur = (r: SRow) => r.week?.cur || null;
/** Up two weeks or more, after four or more down */
export const turned = (L: SRow[]) => L.filter((r) => { const c = cur(r), p = r.week?.prev; return !!c && !!p && c.s > 0 && c.n >= 2 && c.n <= 6 && p.n >= RUN; }).sort((a, b) => b.week!.prev!.n - a.week!.prev!.n);
/** Up one week so far, after four or more down */
export const onceUp = (L: SRow[]) => L.filter((r) => { const c = cur(r), p = r.week?.prev; return !!c && !!p && c.s > 0 && c.n === 1 && p.n >= RUN; }).sort((a, b) => b.week!.prev!.n - a.week!.prev!.n);
/** Down four weeks or more, the longest first */
export const slipping = (L: SRow[]) => longest(L, -1).filter((r) => cur(r)!.n >= RUN);
/** A run up of four weeks or more that the last whole week ended */
export const justEnded = (L: SRow[], week: string) => L.filter((r) => { const c = cur(r), p = r.week?.prev; return !!c && !!p && c.s < 0 && c.n === 1 && c.to === week && p.n >= RUN; }).sort((a, b) => b.week!.prev!.n - a.week!.prev!.n);
/** Stores whose best week of sales on file is one of the last four whole weeks */
export const records = (L: SRow[], weeks: string[]) => { const late = weeks.slice(-4); return L.filter((r) => !!r.top && late.includes(r.top[0])).sort((a, b) => b.top![1] - a.top![1]); };
export const longest = (L: SRow[], s: 1 | -1) => L.filter((r) => cur(r)?.s === s).sort((a, b) => cur(b)!.n - cur(a)!.n || s * (cur(b)!.comp - cur(a)!.comp));
/** Streaks of four weeks or more that this week, so far, goes against. From the third day on, and never in a week a holiday tilts */
export const atRisk = (d: Streaks, L: SRow[]) => (!d.now || d.now.holiday || d.now.days < 3 ? [] : L.filter((r) => { const c = cur(r); return !!c && c.n >= RUN && !!r.now && (r.now.days || 0) >= 3 && Math.abs(r.now.comp) > d.band && Math.sign(r.now.comp) !== c.s; }).sort((a, b) => cur(b)!.n - cur(a)!.n));
/** A store still held against its own first half-year after opening, when sales often run high or low */
export const young = (r: SRow, week: string) => !!r.opened && (DT(week).getTime() - DT(r.opened).getTime()) / 864e5 < 364 + 182;
/** What a holiday does to a week, in words, or nothing */
export const holidaySay = (d: Pick<Streaks, "holidays" | "marks">, week: string) => { const h = d.holidays[week], m = d.marks?.[week]; return h ? h + " was in this week in only one of the two years, so it isn't counted." : m ? m[0] + " week in both years" + (m[1] ? ", on another weekday" : "") + ". It counts." : ""; };
/** The best, the worst and the widest of the group's weeks or months that count */
export function peaks(cells: Cell[], signs: string, at: string[]) {
  const L = cells.map((c, i) => ({ c, d: at[i], g: signs[i] })).filter((x): x is { c: NonNullable<Cell>; d: string; g: string } => !!x.c && x.g !== "h" && x.g !== "."); if (!L.length) return null;
  const top = (f: (c: NonNullable<Cell>) => number) => L.reduce((a, x) => (f(x.c) > f(a.c) ? x : a));
  return { best: top((c) => c[0]), worst: top((c) => -c[0]), wide: top((c) => c[4] / Math.max(1, c[3])) };
}
