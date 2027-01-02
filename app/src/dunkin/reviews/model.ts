// The sums behind the Reviews pages: what dunkin_reviews('overview') hands back, added up for any group of stores. No words from any review are in here.
import { KEYS } from "./topics.ts";
type N = number;
export type Over = { allowed: boolean; today: string; from: string; stores: { code: string; rating: N | null; count: N | null; read: string | null; whole: boolean | null; since: string | null; place: string }[]; left_out: { code: string; why: string; closed: boolean }[];
  months: [string, string, N, N, N, N, N][]; weeks: [string, string, N, N, N, N, N][]; spans: [string, N, N, N, N, N, N, N, N, N, N][]; topics: [string, string, N, N, N, N, N, N][]; replies: [string, N, N, N, N, N][];
  reply_days: { n: N; median: N | null }; kept: [string, string, N, N][]; kept_from: string | null; on_file: { reviews: N; words: N; first: string | null; last: string | null; gone: N }; runs: { at: string; done: string | null; status: string; asked: N; got: N; new: N; note: string | null }[]; timer: boolean; behind: N };
export type Stars = { n: N; sum: N; low: N; three: N; high: N; avg: N | null; /** one and two stars, as a share */ lowPct: N | null };
const fold = (rows: N[][]): Stars => { let n = 0, sum = 0, low = 0, three = 0, high = 0; for (const r of rows) { const t = r[0] + r[1] + r[2] + r[3] + r[4]; n += t; sum += r[0] + 2 * r[1] + 3 * r[2] + 4 * r[3] + 5 * r[4]; low += r[0] + r[1]; three += r[2]; high += r[3] + r[4]; } return { n, sum, low, three, high, avg: n ? sum / n : null, lowPct: n ? (100 * low) / n : null }; };
const five = (r: any[]) => r.slice(2) as N[];
const nextMonth = (m: string, k = 1) => { const [y, q] = m.split("-").map(Number), t = y * 12 + q - 1 + k; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); };
/** Month by month from the first month that is whole, zeros included. The month under way is marked */
export function byMonth(o: Over, on: Set<string>) { const end = o.today.slice(0, 7), out: { m: string; now: boolean; s: Stars }[] = []; for (let m = o.from.slice(0, 7); m <= end && out.length < 60; m = nextMonth(m)) out.push({ m, now: m === end, s: fold(o.months.filter((r) => r[1] === m && on.has(r[0])).map(five)) }); return out; }
const addDay = (d: string, n: N) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export function byWeek(o: Over, on: Set<string>, weeks = 26) { const mon = addDay(o.today, -((new Date(o.today + "T12:00:00Z").getUTCDay() + 6) % 7)), out: { w: string; now: boolean; s: Stars }[] = []; for (let i = weeks - 1; i >= 0; i--) { const w = addDay(mon, -7 * i); out.push({ w, now: !i, s: fold(o.weeks.filter((r) => r[1] === w && on.has(r[0])).map(five)) }); } return out.filter((x) => x.w >= o.from); }
/** The last six whole months against the same six a year before, at the stores with reviews in both: same stores, same season. Missing until both are on file */
export function yearApart(o: Over, on: Set<string>): { now: Stars; was: Stars; from: string; to: string; stores: N } | null {
  const to = nextMonth(o.today.slice(0, 7), -1), from = nextMonth(to, -5), a = nextMonth(from, -12), z = nextMonth(to, -12); if (o.from.slice(0, 7) > a) return null;
  const rows = (x: string, y: string) => o.months.filter((r) => r[1] >= x && r[1] <= y && on.has(r[0]) && fold([five(r)]).n > 0), A = rows(from, to), B = rows(a, z), had = new Set(B.map((r) => r[0])), both = new Set(A.map((r) => r[0]).filter((c) => had.has(c))), take = (L: typeof A) => fold(L.filter((r) => both.has(r[0])).map(five)), now = take(A), was = take(B); return now.n && was.n ? { now, was, from, to, stores: both.size } : null;
}
/** Google's rating for a group: each store's own rating, weighted by how many reviews it has. Google shows a tenth, so this is close, not exact */
export function rating(o: Over, on: Set<string>) { const L = o.stores.filter((s) => on.has(s.code) && s.rating != null), n = L.reduce((t, s) => t + (s.count || 0), 0), v = L.map((s) => s.rating!).sort((a, b) => a - b), m = v.length; return { stores: m, count: n, avg: n ? L.reduce((t, s) => t + s.rating! * (s.count || 0), 0) / n : null, mid: m ? (m % 2 ? v[(m - 1) / 2] : (v[m / 2 - 1] + v[m / 2]) / 2) : null }; }
/** How many stores sit at each tenth */
export function spread(o: Over, on: Set<string>) { const k = o.stores.filter((s) => on.has(s.code) && s.rating != null).map((s) => Math.round(s.rating! * 10)); if (!k.length) return []; const a = Math.min(...k), z = Math.max(...k); return Array.from({ length: z - a + 1 }, (_, i) => ({ v: (a + i) / 10, n: k.filter((x) => x === a + i).length })); }
/** Star averages swing a lot on few reviews: the spread of one review here is about 1.7 stars. A change counts as clear only when it is two and a half times
 *  what luck alone gives: with about 70 stores compared at once, twice would call three of them clear by luck */
export const SPREAD = 1.7, ENOUGH = 10;
export const isClear = (diff: N, n1: N, n0: N) => n1 >= ENOUGH && n0 >= ENOUGH && Math.abs(diff) >= 2.5 * SPREAD * Math.sqrt(1 / n1 + 1 / n0);
export type Row = { code: string; rating: N | null; count: N; read: string | null; n30: N; low30: N; n90: N; low90: N; /** the last 182 days */ n: N; avg: N | null; low: N; lowPct: N | null; /** the 182 before */ n0: N; avg0: N | null; low0: N; /** half a year on the half before, only with 10 or more reviews on both */ chg: N | null; clear: boolean; answered: N; year: N; top: { k: string; n: N } | null };
export function rowsFor(o: Over, on: Set<string>): Row[] {
  const sp = new Map(o.spans.map((r) => [r[0], r])), rp = new Map(o.replies.map((r) => [r[0], r])), tp = new Map<string, { k: string; n: N }>();
  for (const [c, k, l90] of o.topics) { const t = tp.get(c); if (l90 && (!t || l90 > t.n || (l90 === t.n && KEYS.indexOf(k) < KEYS.indexOf(t.k)))) tp.set(c, { k, n: l90 }); }
  return o.stores.filter((s) => on.has(s.code)).map((s) => { const r = sp.get(s.code), q = rp.get(s.code), v = (i: N) => (r ? (r[i] as N) : 0), n = v(5), n0 = v(8), avg = n ? v(6) / n : null, avg0 = n0 ? v(9) / n0 : null, chg = n >= ENOUGH && n0 >= ENOUGH ? avg! - avg0! : null;
    return { code: s.code, rating: s.rating, count: s.count || 0, read: s.read, n30: v(1), low30: v(2), n90: v(3), low90: v(4), n, avg, low: v(7), lowPct: n ? (100 * v(7)) / n : null, n0, avg0, low0: v(10), chg, clear: chg != null && isClear(chg, n, n0), answered: q ? q[3] : 0, year: q ? q[2] : 0, top: tp.get(s.code) || null }; });
}
export type Need = { row: Row; /** the plain reasons, strongest first */ why: string[]; weight: N };
/** Stores to look at first: three or more low reviews in 30 days, one complaint three or more times in 90 days, or new reviews clearly lower than the half-year before */
export function needs(rows: Row[], name: (k: string) => string): Need[] {
  return rows.map((row) => { const why: string[] = []; let w = 0;
    if (row.low30 >= 3) { why.push(row.low30 + " low reviews in 30 days"); w += row.low30 * 2; }
    if (row.top && row.top.n >= 3) { why.push(name(row.top.k) + ", " + row.top.n + " times in 90 days"); w += row.top.n; }
    if (row.clear && row.chg! < 0) { why.push("New ones fell from " + row.avg0!.toFixed(1) + " to " + row.avg!.toFixed(1)); w += 4; }
    return { row, why, weight: w }; }).filter((x) => x.why.length).sort((a, b) => b.weight - a.weight || b.row.low90 - a.row.low90 || a.row.code.localeCompare(b.row.code));
}
export type TopicSum = { k: string; now: N; was: N; year: N; stores: { code: string; n: N; year: N }[] };
/** How often each topic comes up, most often first: 90 days, the 90 before, and the year. side: what went wrong, or what went well */
export function topicSums(o: Over, on: Set<string>, side: "low" | "high"): TopicSum[] { const i = side === "low" ? 2 : 5, T = new Map<string, TopicSum>(); for (const r of o.topics) { if (!on.has(r[0])) continue; const now = r[i] as N, was = r[i + 1] as N, year = r[i + 2] as N; if (!year) continue; const t = T.get(r[1]) || { k: r[1], now: 0, was: 0, year: 0, stores: [] }; t.now += now; t.was += was; t.year += year; t.stores.push({ code: r[0], n: now, year }); T.set(r[1], t); } return [...T.values()].map((t) => ({ ...t, stores: t.stores.sort((a, b) => b.n - a.n || b.year - a.year || a.code.localeCompare(b.code)) })).sort((a, b) => b.now - a.now || b.year - a.year); }
export function replySums(o: Over, on: Set<string>) { let all = 0, year = 0, done = 0, low = 0, lowDone = 0; for (const r of o.replies) if (on.has(r[0])) { all += r[1]; year += r[2]; done += r[3]; low += r[4]; lowDone += r[5]; } return { all, year, done, low, lowDone, pct: year ? (100 * done) / year : null }; }
/** Do two lists of numbers rise and fall together? Ranks, so one odd store can't carry it. -1 to 1 */
export function together(a: N[], b: N[]): N | null {
  if (a.length < 20 || a.length !== b.length) return null; const rk = (v: N[]) => { const o = v.map((_, i) => i).sort((x, y) => v[x] - v[y]), r = Array<N>(v.length); for (let i = 0; i < o.length; ) { let j = i; while (j + 1 < o.length && v[o[j + 1]] === v[o[i]]) j++; for (let q = i; q <= j; q++) r[o[q]] = (i + j) / 2; i = j + 1; } return r; };
  const x = rk(a), y = rk(b), m = (x.length - 1) / 2; let s = 0, sx = 0, sy = 0; for (let i = 0; i < x.length; i++) { s += (x[i] - m) * (y[i] - m); sx += (x[i] - m) ** 2; sy += (y[i] - m) ** 2; } return sx && sy ? s / Math.sqrt(sx * sy) : null;
}
/** What r has to reach before it is called a link at all: about one chance in a hundred that luck gives it, since several are looked at side by side */
export const linkLine = (n: N) => 2.6 / Math.sqrt(Math.max(4, n) - 1);
