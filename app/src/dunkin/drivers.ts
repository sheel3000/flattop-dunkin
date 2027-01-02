// The arithmetic behind Find money > What drives sales (pages/Drivers.tsx). The database hands over one row a store or a month (dunkin_drivers); what is said about them is worked out here,
// so app/test/drivers.test.ts can check it on made-up stores. No imports that run.

/** [month, stores, sales, a year before, visits, a year before, money off, a year before, Crunchtime's daily count, a year before], a store's average day added up */
export type MRow = [string, number, number, number, number, number, number, number, number, number];
/** [code, state, months, visits %, average check %, sales %, average check, menu price against its state, why it is left out] */
export type SRow = [string, string, number, number, number, number, number, number | null, string | null];
export type CheckAns = { none?: boolean; last: string; months: MRow[]; stores: SRow[]; /** [months between, slope, store months]: visits against the check that many months earlier. A minus is later */ lead: [number, number | null, number][]; gap: [string, number][]; hours: { n: number; days: number; now: number | null; was: number | null; sales: number | null; sales0: number | null }; /** [way, sales, orders, sales and orders a year before] */ ways: [string, number | null, number | null, number | null, number | null][] | null; price: { from: string; to: string; stores: number; items: number; mid: number; lo: number; hi: number; within: number; il?: number | null; /** [0 first week or 1 latest, paid items a visit, paid for each, paid a visit] */ visit: [number, number, number, number][] } | null };

const pct = (a: number, b: number) => 100 * (a / b - 1);
export const mid = (v: number[]) => { const q = v.slice().sort((x, y) => x - y), n = q.length; return n ? (n % 2 ? q[(n - 1) / 2] : (q[n / 2 - 1] + q[n / 2]) / 2) : 0; };
/** One month in percent: sales, visits, the check, visits on the daily count, and what was given away as a share of the menu price in both years */
export function monthOf(m: MRow) { const [period, n, net, net0, ck, ck0, off, off0, cc, cc0] = m; return { period, n, sales: pct(net, net0), visits: pct(ck, ck0), check: pct(net / ck, net0 / ck0), before: pct((net + off) / ck, (net0 + off0) / ck0), daily: pct(cc, cc0), dailyCheck: pct(net / cc, net0 / cc0), off: (100 * off) / (net + off), off0: (100 * off0) / (net0 + off0) }; }

/** Stores on a line: each against its own state's middle, so Illinois isn't held against Indiana. small: how much smaller than average the lost orders would have to be to draw the same line with no price in it */
export function lineOf(L: SRow[]) {
  const by = new Map<string, SRow[]>(); for (const s of L) { const g = s[1] === "IL" ? "IL" : "Other"; by.set(g, (by.get(g) || []).concat([s])); }
  const P = [...by.values()].flatMap((g) => { const v = g.reduce((t, s) => t + s[3], 0) / g.length, a = g.reduce((t, s) => t + s[4], 0) / g.length; return g.map((s) => ({ v: s[3] - v, a: s[4] - a })); });
  const aa = P.reduce((t, p) => t + p.a * p.a, 0), vv = P.reduce((t, p) => t + p.v * p.v, 0), av = P.reduce((t, p) => t + p.a * p.v, 0), n = P.length; if (n < 20 || !aa || !vv) return null;
  const slope = av / aa, r = av / Math.sqrt(aa * vv), se = Math.sqrt(((1 - r * r) / (n - 1 - by.size)) * (vv / aa)), A = L.reduce((t, s) => t + s[4], 0) / n, V = L.reduce((t, s) => t + s[3], 0) / n;
  return { n, slope, se, lo: slope - 2 * se, hi: slope + 2 * se, small: Math.max(0, (-100 * av) / vv), at: (x: number) => V + slope * (x - A) };
}
export type Group = { k: string; n: number; lo: number; hi: number; check: number; visits: number; sales: number };
/** Four even groups by how much the check rose, each with its middle store */
export function fours(L: SRow[]): Group[] { const q = L.slice().sort((a, b) => a[4] - b[4]), N = ["Rose least", "A little more", "More", "Rose most"]; return q.length < 20 ? [] : N.map((k, i) => { const g = q.slice(Math.round((i * q.length) / 4), Math.round(((i + 1) * q.length) / 4)); return { k, n: g.length, lo: g[0][4], hi: g[g.length - 1][4], check: mid(g.map((s) => s[4])), visits: mid(g.map((s) => s[3])), sales: mid(g.map((s) => s[5])) }; }); }
/** Above the middle store on the check: who lost the most visits, and who lost none */
export function ends(L: SRow[]) { const m = mid(L.map((s) => s[4])), up = L.filter((s) => s[4] > m); return { lost: up.filter((s) => s[3] <= -5).sort((a, b) => a[3] - b[3]), held: up.filter((s) => s[3] >= 0).sort((a, b) => b[4] - a[4]), mid: m }; }
/** The change in the average order, split into a shift between ways of ordering and what happened within each way */
export function shift(ways: CheckAns["ways"]) {
  const W = (ways || []).filter((w): w is [string, number, number, number, number] => w.slice(1).every((x) => x != null) && w[2]! > 0 && w[4]! > 0), c = W.reduce((t, w) => t + w[2], 0), c0 = W.reduce((t, w) => t + w[4], 0); if (!c || !c0) return null;
  const a = W.reduce((t, w) => t + w[1], 0) / c, a0 = W.reduce((t, w) => t + w[3], 0) / c0, mix = W.reduce((t, w) => t + (w[2] / c - w[4] / c0) * (w[3] / w[4] - a0), 0);
  return { all: pct(a, a0), mix: (100 * mix) / a0, within: pct(a, a0) - (100 * mix) / a0, rows: W.map((w) => ({ k: w[0], orders: pct(w[2], w[4]), check: pct(w[1] / w[2], w[3] / w[4]), avg: w[1] / w[2], share: (100 * w[2]) / c, was: (100 * w[4]) / c0 })) };
}
/** What the daily count left out: the middle week before the step and since */
export const STEP = "2026-02-23";
export const leftOut = (g: [string, number][]) => ({ was: mid(g.filter((x) => x[0] < STEP).map((x) => x[1])), now: mid(g.filter((x) => x[0] >= STEP).map((x) => x[1])) });

// ---- the kitchen screen and waiting
/** [code, state, visits a day, days with a time, middle day's seconds on the screen, share of days under 5 minutes, visits % on a year before, reviews in a year, stars, one and two star reviews about waiting, left out of comparisons] */
export type VRow = [string, string, number, number, number | null, number | null, number | null, number, number | null, number, boolean];
export type SpeedAns = { none?: boolean; from: string; to: string; days: number; stores: VRow[]; /** [0 quiet, 1 usual, 2 busy, store days, screen time against the store's own middle day in %] */ busy: [number, number, number][]; /** [third by screen time, store days, visits the next day, visits a week on, give or take one] */ after: [number, number, number, number, number][] };
/** A time is believed when it is under 5 minutes on 7 days in 10: the same rule as the kitchen screen card on Today so far */
export const believed = (s: VRow) => s[3] >= 10 && (s[5] || 0) >= 0.7;
export const timed = (L: VRow[]) => L.filter((s) => s[3] >= 10 && s[4] != null);
export const BANDS: [string, number, number][] = [["Under 10 minutes", 0, 600], ["10 to 20 minutes", 600, 1200], ["Over 20 minutes", 1200, 1e9]];
export const bands = (L: VRow[]) => BANDS.map(([k, a, z]) => { const g = timed(L).filter((s) => s[4]! >= a && s[4]! < z), v = g.filter((s) => s[6] != null && !s[10]), r = g.reduce((t, s) => t + s[7], 0); return { k, n: g.length, visits: v.length > 4 ? mid(v.map((s) => s[6]!)) : null, stars: r ? g.reduce((t, s) => t + (s[8] || 0) * s[7], 0) / r : null, wait: r ? (100 * g.reduce((t, s) => t + s[9], 0)) / r : null }; });
/** Stores with enough reviews to say, most complaints about waiting first */
export const waits = (L: VRow[], least = 15) => L.filter((s) => s[7] >= least).map((s) => ({ s, share: (100 * s[9]) / s[7] })).sort((a, b) => b.share - a.share || b.s[9] - a.s[9]);
/** Visits on a year before at the third of stores with the most complaints about waiting, and at the third with the fewest */
export function thirds(L: VRow[]) { const W = waits(L).filter((x) => x.s[6] != null && !x.s[10]), k = Math.floor(W.length / 3); return k < 5 ? null : { n: k, most: mid(W.slice(0, k).map((x) => x.s[6]!)), least: mid(W.slice(-k).map((x) => x.s[6]!)) }; }
/** Middle minutes on the screen by state and by size: three even groups of stores by visits a day */
export function grid(L: VRow[]) { const T = timed(L), q = T.map((s) => s[2]).sort((a, b) => a - b), a = q[Math.floor(q.length / 3)] || 0, z = q[Math.floor((2 * q.length) / 3)] || 0, B: [string, (s: VRow) => boolean][] = [["Under " + Math.round(a), (s) => s[2] < a], [Math.round(a) + " to " + Math.round(z), (s) => s[2] >= a && s[2] < z], [Math.round(z) + " or more", (s) => s[2] >= z]]; return { cols: B.map((b) => b[0]), rows: [...new Set(T.map((s) => s[1]))].sort().map((st) => ({ st, v: B.map(([, f]) => { const g = T.filter((s) => s[1] === st && f(s)); return { n: g.length, sec: g.length ? mid(g.map((s) => s[4]!)) : null }; }) })) }; }

// ---- overnight
export type NStore = { code: string; rate: number; /** food, paper and drinks bought, as a share of sales */ buy: number | null; nights: Record<string, number>; /** [hour, wk sat or sun, sales, visits] */ hours: [number, string, number, number][]; /** sales from midnight to 4 in each half of the stretch */ a: number | null; b: number | null; /** the register's labor dollars an hour, midnight to 4, on the one night on file */ crew: number | null; early: number | null; peers: number | null; mid: number | null; peers_mid: number | null; above: number | null; n: number | null };
/** [code, wk sat or sun, open or close, hour, sales in it, one more hour on the careful side, in the middle, two people, stores it is read from, days a year, dollars a year] */
export type Edge = [string, string, "open" | "close", number, number, number, number, number, number, number, number];
export type NightAns = { none?: boolean; from: string; to: string; half: string; keep: number; floor: number; night: string | null; stores: NStore[]; looked: Record<string, number> | null; edges: Edge[] };
export type Nights = "All nights" | "Sunday to Thursday" | "Friday and Saturday";
/** The hours after midnight of Saturday and Sunday are Friday's and Saturday's nights */
const on = (g: string, w: Nights) => w === "All nights" || (w === "Friday and Saturday") === (g !== "wk");
export function hourOf(s: NStore, h: number, w: Nights = "All nights") { let n = 0, sales = 0, visits = 0; for (const g of Object.keys(s.nights)) if (on(g, w)) n += s.nights[g]; for (const x of s.hours) if (x[0] === h && on(x[1], w)) { sales += x[2] * s.nights[x[1]]; visits += x[3] * s.nights[x[1]]; } return { sales: n ? sales / n : 0, visits: n ? visits / n : 0 }; }
export const NIGHT = [0, 1, 2, 3];
/** What is left of a sales dollar: after the store's own food and paper, or after the fees too, which are assumed */
export const keptOf = (s: NStore, d: NightAns, fees: boolean) => (fees || s.buy == null ? d.keep : 1 - s.buy);
/** Midnight to 4 at one store with this many people on. need: visits an hour that pay for them at the store's own night check */
export function nightOf(s: NStore, d: NightAns, crew: number, fees: boolean, w: Nights = "All nights") {
  const H = NIGHT.map((h) => hourOf(s, h, w)), sales = H.reduce((t, x) => t + x.sales, 0), visits = H.reduce((t, x) => t + x.visits, 0), rate = Math.max(d.floor, s.rate), cost = crew * rate * NIGHT.length, k = keptOf(s, d, fees), left = k * sales - cost, one = visits ? sales / visits : 0;
  return { sales, visits: visits / NIGHT.length, cost, left, year: left * 365, need: one ? (crew * rate) / k / one : null, rings: (crew * rate) / k, pays: left >= 0 };
}
/** How many people each store's nights can pay for, 0 to 3, after every cost */
export const crewPaid = (s: NStore, d: NightAns, fees = true) => [3, 2, 1].find((c) => nightOf(s, d, c, fees).pays) || 0;
