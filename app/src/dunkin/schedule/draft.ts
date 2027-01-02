// Draft the week: people (or jobs to hand out later) put on the hours the store needs, in this browser, with plain code and no service.
// How it works: every quarter hour of the week has a number of people needed. The program adds, one at a time, the shift that helps most
// for what it costs, among shifts the person is allowed to work; then it takes a few out and puts them back better, several hundred times.
// It uses the same made-up dice every time, so the same week in gives the same week out. What it may never do is in `room`; everything
// else is a price. Names pass through and go nowhere else. No screen in it: app/test/draft.test.ts checks every rule on its own.
import { DAY3, clock, hoursOf, readCell, type Row, type Shift } from "../schedule.ts";
import { SCHOOL, isUnder16, stretches, youngRule, type YoungRule } from "./law.ts";
import { JOB, LEAST, cellText, dayNeeds, demandDay, hm, nameKey, overnight, shiftsIn, type Demand, type Least, type RosterPerson } from "./model.ts";

const Q = 15, DQ = 96, NQ = 8 * DQ, WEEKQ = 7 * DQ, DAY = 1440;

// ---- a shift marked as fixed: the word is in the shift's own note, so it is saved with the week, seen on the sheet and can be typed there
const FIXED = /(^|\s)fixed(?=\s|$)/i;
export const isFixed = (x: Shift) => !!x.note && FIXED.test(x.note);
export const setFixed = (x: Shift, on: boolean): Shift => { const rest = (x.note || "").replace(FIXED, " ").replace(/\s+/g, " ").trim(), note = on ? (rest ? rest + " " : "") + "fixed" : rest; return note ? { s: x.s, e: x.e, note } : { s: x.s, e: x.e }; };
/** The note without the word, for the card and for paper */
export const plainNote = (note: string | undefined) => (note || "").replace(FIXED, " ").replace(/\s+/g, " ").trim();

/** One shift on the week marked to keep, or let go again */
export function keepShift(rows: Row[], at: { i: number; d: number; k: number }, on: boolean): Row[] | null { const r = rows[at.i], L = r ? shiftsIn(r.c[at.d]) : []; if (!L[at.k] || readCell(r.c[at.d]).kind !== "work") return null; const c = cellText(L.map((x, k) => (k === at.k ? setFixed(x, on) : x))); return rows.map((q, i) => (i === at.i ? { ...q, c: q.c.map((t, d) => (d === at.d ? c : t)) } : q)); }

// ---- the store's own rules for a draft. Every one can be changed
export type Rules = { /** hours */ short: number; long: number; /** most days a week */ days: number; /** hours between two days' shifts */ rest: number; /** minutes someone is in before the door opens and after it shuts */ early: number; late: number; over40: boolean };
export const RULES: Rules = { short: 4, long: 8, days: 5, rest: 10, early: 30, late: 30, over40: false };
const within = (v: any, lo: number, hi: number, or: number) => (typeof v === "number" && isFinite(v) && v >= lo && v <= hi ? v : or);
export function tidyRules(x: any, learned: Partial<Rules> = {}): Rules {
  const d = { ...RULES, ...learned }, r = { short: within(x?.short, 2, 10, d.short), long: within(x?.long, 3, 12, d.long), days: Math.round(within(x?.days, 1, 6, d.days)), rest: within(x?.rest, 8, 14, d.rest), early: within(x?.early, 0, 120, d.early), late: within(x?.late, 0, 120, d.late), over40: typeof x?.over40 === "boolean" ? x.over40 : d.over40 };
  return r.long < r.short ? { ...r, long: r.short } : r;
}

// ---- what the sheets on file say about how people work here
export type Learned = { shifts: number; weeks: number; /** how often each start is used, minutes from midnight */ starts: Map<number, number>; lengths: { short: number; usual: number; long: number } | null; /** by name key */ who: Map<string, { hours: number; start: number; weeks: number }> };
const mid = (a: number[], at = 0.5) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(at * s.length))] : 0; };
export function learn(weeks: Row[][]): Learned {
  const starts = new Map<number, number>(), lens: number[] = [], by = new Map<string, { h: number; w: Set<number>; s: number[] }>(); let used = 0;
  weeks.forEach((rows, n) => { let any = false; for (const r of rows) { const k = nameKey(r.n); for (const t of r.c) for (const x of shiftsIn(t)) { any = true; starts.set(x.s, (starts.get(x.s) || 0) + 1); lens.push(hoursOf(x)); if (!k || SLOT.test(r.n.trim())) continue; const b = by.get(k) || { h: 0, w: new Set<number>(), s: [] }; b.h += hoursOf(x); b.w.add(n); b.s.push(x.s); by.set(k, b); } } if (any) used++; });
  const half = (v: number) => Math.round(v * 2) / 2;
  // under 15 shifts is too few to call it a habit
  return { shifts: lens.length, weeks: used, starts, lengths: lens.length >= 15 ? { short: Math.max(3, half(mid(lens, 0.1))), usual: half(mid(lens)), long: Math.min(10, half(mid(lens, 0.9))) } : null, who: new Map(Array.from(by, ([k, b]) => [k, { hours: b.h / b.w.size, start: mid(b.s), weeks: b.w.size }])) };
}

// ---- the week as people needed, quarter hour by quarter hour
export type Grid = { need: Int8Array; /** the fewest on, whatever the visits */ least: Int8Array; /** the store rings up then. Setting up and closing down are needed but not open */ open: Uint8Array; /** hours, this week only */ hours: number; /** where the need comes from */ from: "visits" | "hours" | "guess" };
export function buildGrid(D: Demand | null, ds: string[], per: number | null, least: Least, rules: Rules): Grid {
  const need = new Int8Array(NQ), low = new Int8Array(NQ), open = new Uint8Array(NQ), none = Array(24).fill(0); let from: Grid["from"] = "guess";
  const days = ds.map((d) => demandDay(D, d)), known = days.some((x) => x && (x.open || x.hours.length)); if (known) from = per ? "visits" : "hours";
  days.forEach((x, d) => { const L = dayNeeds(x, none, per, least), opened = new Set(x?.open?.hours || []);
    for (let h = 0; h < 24; h++) { const isOpen = known ? opened.has(h) || (L[h].need || 0) >= 1 || (!per && L[h].checks >= 1) : h >= 5 && h < 21; if (!isOpen) continue; const f = x?.open?.all && overnight(h) ? least.night : least.on, n = Math.max(f, L[h].need || 0);
      for (let q = 0; q < 4; q++) { const at = d * DQ + h * 4 + q; need[at] = Math.min(24, n); low[at] = f; open[at] = 1; } } });
  // Saturday night runs on into the next Sunday where this Sunday's early hours are open too
  if (open[WEEKQ - 1]) for (let q = 0; q < 32 && open[q]; q++) { need[WEEKQ + q] = need[q]; low[WEEKQ + q] = low[q]; open[WEEKQ + q] = 1; }
  // setting up before the door opens and closing down after it shuts
  const e = Math.round(rules.early / Q), l = Math.round(rules.late / Q), was = open.slice();
  for (let q = 1; q < NQ; q++) { if (was[q] && !was[q - 1]) for (let k = 1; k <= e && q - k >= 0 && !was[q - k]; k++) need[q - k] = low[q - k] = Math.max(need[q - k], low[q]); if (!was[q] && was[q - 1] && q !== WEEKQ + 32) for (let k = 0; k < l && q + k < NQ && !was[q + k]; k++) need[q + k] = low[q + k] = Math.max(need[q + k], low[q - 1]); }
  let sum = 0; for (let q = 0; q < WEEKQ; q++) sum += need[q]; return { need, least: low, open, hours: sum / 4, from };
}
/** Visits one person handles in an hour, set so the week comes to the hours this store usually works for that many visits. Its plain average can't be used hour by hour:
 *  it already holds the slow hours with one person on, setting up and cleaning up, so with those added on top again a week came out 4 to 10% too long at five real stores */
export function evenPer(D: Demand | null, ds: string[], usual: number | null): number | null {
  if (!D || !usual || usual <= 0) return usual; const visits = ds.reduce((t, d) => t + (demandDay(D, d)?.checks || 0), 0), goal = visits / usual; if (!goal) return usual;
  const at = (v: number) => buildGrid(D, ds, v, LEAST, RULES).hours; let lo = usual * 0.7, hi = usual * 2; if (at(hi) > goal) return Math.round(hi * 10) / 10; for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (at(m) > goal) lo = m; else hi = m; } return Math.round(hi * 10) / 10;
}
/** People on, by quarter hour, from the sheet and last Saturday night. Minors are counted in both and apart */
export function onGrid(rows: Row[], before: Row[], minor: (name: string) => boolean = () => false): { on: Int16Array; young: Int16Array } {
  const on = new Int16Array(NQ), young = new Int16Array(NQ), put = (a: number, z: number, m: boolean) => { for (let q = Math.max(0, Math.ceil(a / Q)); q < Math.min(NQ, Math.floor(z / Q)); q++) { on[q]++; if (m) young[q]++; } };
  for (const r of before) for (const x of shiftsIn(r.c[6] || "")) if (x.e > DAY) put(0, x.e - DAY, minor(r.n));
  for (const r of rows) r.c.forEach((t, d) => { for (const x of shiftsIn(t)) put(d * DAY + x.s, d * DAY + x.e, minor(r.n)); }); return { on, young };
}

// ---- who can be put where
/** Jobs to hand out: "Opener 1", "Mid 2", "Closer 1", "Night 1", "Open shift 1" */
export const SLOT = JOB;
type Put = { p: number; d: number; s: number; e: number; /** was there before and stays */ kept: boolean };
type Pers = { key: string; name: string; row: number; slot: boolean; cap: number; target: number; days: number; minor: boolean; role: string; start: number | null; /** per day: first and last minute, or nothing for a day off */ win: ([number, number] | null)[]; young: (YoungRule | null)[]; /** last week's shifts, minutes from this Sunday's midnight */ was: { a: number; z: number }[] };
export type Mode = "week" | "last" | "gaps" | "open";
export type Ask = { rows: Row[]; before: Row[]; /** other sheets on file, newest first, last week included */ sheets: Row[][]; roster: RosterPerson[]; D: Demand | null; ds: string[]; per: number | null; least?: Least; rules?: Rules; state: string | null; schoolOut: boolean; /** the first day that may change, 0 to 7: days already worked stay as they are */ from?: number; mode?: Mode; rounds?: number };
export type Drafted = { rows: Row[]; /** shifts put on, and shifts that were there and stayed */ added: number; kept: number; /** people, or jobs to hand out because there is no list of people */ by: "people" | "jobs"; people: number; grid: Grid; ms: number };

const daysOf = (L: Put[], p: number) => L.filter((x) => x.p === p);
/** Hours each person should land near: what they usually get, or a fair share of what is left, never past what they can work */
export function shareHours(total: number, L: { cap: number; usual: number | null }[]): number[] {
  const t = L.map((x) => (x.usual == null ? 0 : Math.min(x.usual, x.cap))), fill = (idx: number[], amount: number) => { let left = amount, open = idx.slice(); while (left > 0.01 && open.length) { const each = left / open.length, next: number[] = []; for (const i of open) { const add = Math.min(each, L[i].cap - t[i]); t[i] += add; left -= add; if (L[i].cap - t[i] > 0.01) next.push(i); } if (next.length === open.length && left < 0.01) break; open = next; } return left; };
  const known = t.reduce((a, b) => a + b, 0), fresh = L.map((_, i) => i).filter((i) => L[i].usual == null); let left = total - known;
  if (left > 0 && fresh.length) left = fill(fresh, left);
  if (left > 0.01) fill(L.map((_, i) => i), left); else if (total < known) { const k = total / known; L.forEach((_, i) => { t[i] *= k; }); }
  return t;
}
function crew(a: Ask, rules: Rules, seen: Learned, hours: number, jobs: boolean): Pers[] {
  const out: Pers[] = [], at = new Map<string, number>(), was = new Map<string, { a: number; z: number }[]>(), usual: (number | null)[] = [];
  for (const r of a.before) { const k = nameKey(r.n); if (!k) continue; r.c.forEach((t, d) => shiftsIn(t).forEach((x) => { const L = was.get(k) || []; L.push({ a: (d - 7) * DAY + x.s, z: (d - 7) * DAY + x.e }); was.set(k, L); })); }
  const add = (name: string, row: number, p: RosterPerson | null) => {
    const key = nameKey(name) || "#" + row; if (at.has(key)) return; at.set(key, out.length);
    const young = a.ds.map((d) => youngRule(p, a.state, d, a.schoolOut)), slot = SLOT.test(name.trim());
    const win = a.ds.map((day, d): [number, number] | null => { const w = p?.avail[d] || null; let lo = 0, hi = 2 * DAY; if (w) { const f = hm(w.from), t = hm(w.to); if (f != null && t != null) { if (f === t) return null; lo = f; hi = t < f ? t + DAY : t; } }
      const y = young[d]; if (y) { lo = Math.max(lo, y.from); hi = Math.min(hi, y.to); }
      // a minor is kept out of school hours: by law under 16, and at 16 or 17 unless someone wrote down hours for that day
      const wd = new Date(day + "T12:00:00Z").getUTCDay(); if (p?.minor && !a.schoolOut && wd >= 1 && wd <= 5 && (isUnder16(p) || !w) && lo < SCHOOL.to) lo = SCHOOL.to; return hi - lo >= 60 ? [lo, hi] : null; });
    const most = Math.max(40, rules.over40 || p?.over40 ? 60 : 40), cap = Math.min(p?.max_hours ?? most, most, young[0]?.maxWeek ?? most), here = win.filter(Boolean).length;
    usual.push(p?.usual_hours ?? seen.who.get(key)?.hours ?? null);
    out.push({ key, name, row, slot, cap: slot ? 40 : Math.min(cap, here * rules.long, rules.days * rules.long), target: 0, days: Math.min(rules.days, young[0]?.maxDays ?? 7), minor: !!p?.minor, role: (p?.role || "").toLowerCase(), start: slot ? null : seen.who.get(key)?.start ?? null, win, young, was: was.get(key) || [] });
  };
  const find = (n: string) => a.roster.find((p) => nameKey(p.name) === nameKey(n)) || null;
  a.rows.forEach((r, i) => { if (r.n.trim() || r.c.some((x) => x.trim())) add(r.n, i, find(r.n)); });
  if (a.mode !== "open") { for (const p of a.roster) if (nameKey(p.name)) add(p.name, -1, p); if (!a.roster.length && !jobs) for (const r of a.before.length ? a.before : a.sheets[0] || []) if (nameKey(r.n) && !SLOT.test(r.n.trim())) add(r.n.trim(), -1, null); }
  const goal = shareHours(hours, out.map((x, i) => ({ cap: x.cap, usual: usual[i] }))); out.forEach((x, i) => { x.target = goal[i]; });
  if (jobs || a.mode === "open") { const n = Math.min(40, Math.ceil(hours / 28) + 6); for (let i = 0; i < n; i++) out.push({ key: "+" + i, name: "", row: -1, slot: true, cap: 40, target: 38, days: rules.days, minor: false, role: "", start: null, win: a.ds.map(() => [0, 2 * DAY] as [number, number]), young: a.ds.map(() => null), was: [] }); }
  return out;
}

/** The stretch of a day this person could still be put on, in minutes from the day's midnight, or why not. These are the rules a draft never breaks */
export type No = "off" | "day" | "full" | "rest";
function room(p: Pers, mine: Put[], d: number, rules: Rules): { lo: number; hi: number; left: number } | No {
  const w = p.win[d]; if (!w) return "off"; if (mine.some((x) => x.d === d)) return "day";
  let h = 0, lo = w[0], hi = w[1], prev = -Infinity, next = Infinity; const on = new Set<number>([d]); for (const x of mine) { h += (x.e - x.s) / 60; on.add(x.d); if (x.d < d) prev = Math.max(prev, x.d * DAY + x.e); else next = Math.min(next, x.d * DAY + x.s); }
  const left = Math.min(p.cap - h, p.young[d] ? Math.min(8, p.young[d]!.maxDay) : 99); if (on.size > p.days || left < Math.min(rules.short, 3)) return "full";
  for (const x of p.was) { prev = Math.max(prev, x.z); on.add(Math.floor(x.a / DAY)); }
  let run = 1; for (let k = d - 1; on.has(k); k--) run++; for (let k = d + 1; on.has(k); k++) run++; if (run > 6) return "full";
  lo = Math.max(lo, prev + rules.rest * 60 - d * DAY); hi = Math.min(hi, next - rules.rest * 60 - d * DAY);
  return hi - lo >= Math.min(rules.short, 3) * 60 ? { lo, hi, left } : "rest";
}

/** The unbroken stretch of work on each side of a day, never a full 24 hours off in it: where the one before began and ended, and the one after. Minutes from this Sunday's midnight */
type Side = [number, number, number, number];
const FREE: Side = [0, -Infinity, Infinity, 0];
function sides(p: Pers, mine: Put[], d: number): Side {
  if (p.was.length + mine.length < 5) return FREE; const S = stretches(p.was.concat(mine.filter((x) => x.d !== d).map((x) => ({ a: x.d * DAY + x.s, z: x.d * DAY + x.e })))), at = d * DAY;
  // the day's own shift goes between two stretches, or inside one that a day off would have split
  const L = S.filter((x) => x.a < at), R = S.filter((x) => x.a >= at), l = L[L.length - 1], r = R[0], inside = l && l.z > at + DAY ? l : null;
  return inside ? [inside.a, at, at + DAY, inside.z] : [l ? l.a : 0, l ? l.z : -Infinity, r ? r.a : Infinity, r ? r.z : 0];
}
/** Seven days with no full day off, last week counted. Nights can do it with a date skipped, so the hours themselves are looked at */
const tooLong = (k: Side, d: number, s: number, e: number) => { const a = d * DAY + s, z = d * DAY + e; return (k[2] - z < DAY ? k[3] : z) - (a - k[1] < DAY ? k[0] : a) > 6 * DAY; };

// ---- the prices, for an hour. Only how they compare matters
const SHORT1 = 10, SHORT2 = 3, OVER1 = 6, OVER2 = 2, NOBODY = 150, ALONE = 60, SHIFT = 3, FAIR = 0.2;
const tops = 26;
function prices(g: Grid, from: number): Float32Array { const c = new Float32Array(NQ * tops); for (let q = from * DQ; q < NQ; q++) for (let on = 0; on < tops; on++) { const u = g.need[q] - on, o = -u, f = g.least[q] - on; c[q * tops + on] = ((u > 0 ? SHORT1 * u + SHORT2 * u * u : OVER1 * o + OVER2 * o * o) + (f > 0 ? NOBODY * f : 0)) / 4; } return c; }
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function draftWeek(a0: Ask): Drafted {
  const t0 = Date.now(), a = { ...a0 }, rules = a.rules || RULES, least = a.least || LEAST, mode = a.mode || "week", from = Math.max(0, Math.min(7, a.from || 0)), seen = learn(a.sheets), grid = buildGrid(a.D, a.ds, a.per, least, rules);
  // a job line from an earlier draft is not a person: it goes, unless something on it stays
  const stays = (r: Row) => r.c.some((t, d) => d < from || readCell(t).kind === "bad" || shiftsIn(t).some(isFixed));
  if (mode === "week" || mode === "last") a.rows = a.rows.filter((r) => !SLOT.test(r.n.trim()) || stays(r));
  const names = a.rows.some((r) => nameKey(r.n) && !SLOT.test(r.n.trim())), jobs = mode !== "open" && !a.roster.length && !names && !(a.before.length ? a.before : a.sheets[0] || []).some((r) => nameKey(r.n) && !SLOT.test(r.n.trim()) && r.c.some((t) => shiftsIn(t).length));
  const P = crew(a, rules, seen, grid.hours, jobs), by = new Map(P.map((p, i) => [p.key, i])), L: Put[] = [], rows = a.rows.map((r) => ({ n: r.n, c: r.c.slice() }));
  // what stays: fixed shifts, days already worked, and in "only the gaps" everything. A day marked off and a box that wasn't read are left alone
  rows.forEach((r, i) => { const p = by.get(nameKey(r.n) || "#" + i)!; if (p == null) return; r.c.forEach((t, d) => { const kind = readCell(t).kind; if (kind === "off" || kind === "bad") P[p].win[d] = null; const all = shiftsIn(t), keep = all.filter((x) => mode === "gaps" || mode === "open" || d < from || isFixed(x)); for (const x of keep) L.push({ p, d, s: x.s, e: x.e, kept: true }); if (kind === "work" && keep.length < all.length) r.c[d] = cellText(keep); }); });
  for (const p of P) for (let d = 0; d < from; d++) p.win[d] = null;
  // last week's shifts as the start, each only if it breaks nothing this week
  if (mode === "last") for (const r of a.before) { const p = by.get(nameKey(r.n)) ?? (nameKey(r.n) && !SLOT.test(r.n.trim()) && !a.roster.length ? by.get(nameKey(r.n)) : undefined); if (p == null) continue; r.c.forEach((t, d) => { if (d < from) return; for (const x of shiftsIn(t)) { const two = L.find((y) => y.p === p && y.d === d && !y.kept), m = daysOf(L, p), v = two ? null : room(P[p], m, d, { ...rules, short: 2, days: 6 }); if (!two && v && typeof v === "object" && x.s >= v.lo && x.e <= v.hi && (x.e - x.s) / 60 <= v.left && !tooLong(sides(P[p], m, d), d, x.s, x.e)) L.push({ p, d, s: x.s, e: x.e, kept: false }); } }); }
  const locked = L.length;

  const cost = prices(grid, from), on = new Int16Array(NQ), kids = new Int16Array(NQ), { on: on0, young: kid0 } = onGrid([], a.before, (n) => !!a.roster.find((p) => nameKey(p.name) === nameKey(n))?.minor);
  const mark = (x: Put, by: 1 | -1) => { const z = Math.min(NQ, Math.floor((x.d * DAY + x.e) / Q)), m = P[x.p].minor; for (let q = Math.ceil((x.d * DAY + x.s) / Q); q < z; q++) { on[q] += by; if (m) kids[q] += by; } };
  const reset = (M: Put[]) => { on.set(on0); kids.set(kid0); for (const x of M) mark(x, 1); };
  reset(L);
  // the starts worth trying each day: on the half hour while the store is staffed, and the ones this store's own sheets use
  const common = Array.from(seen.starts).filter(([s, n]) => s % Q === 0 && n >= Math.max(3, seen.shifts * 0.03)).map(([s]) => s), lens: number[] = []; for (let h = rules.short; h <= rules.long + 1e-9; h += 0.5) lens.push(h);
  for (const n of [3, 2]) if (P.some((p) => p.young.some((y) => y?.maxDay === 3)) && !lens.includes(n)) lens.unshift(n);
  const first = (d: number) => { for (let q = d * DQ; q < (d + 1) * DQ; q++) if (grid.need[q] && (q === 0 || !grid.need[q - 1])) return (q - d * DQ) * Q; return null; };
  const starts = a.ds.map((_, d) => { const s = new Set<number>(common); for (let m = 0; m < DAY; m += 30) s.add(m); const f = first(d); if (f != null) s.add(f); const day0 = d === 0; return Array.from(s).filter((m) => { const q = d * DQ + m / Q; if (!grid.need[q] && !(common.includes(m) && grid.need[q + 4])) return false;
    // nobody is asked to start in the middle of the night, except on the first morning when last Saturday's night isn't covered
    return m >= 210 || (day0 && m === 0 && on0[0] < grid.need[0]) || common.includes(m) || m === f; }).sort((x, y) => x - y); });
  const odd = (s: number) => (common.length ? (common.includes(s) ? 0 : 6) : s % 60 ? 0.3 : 0), usualLen = seen.lengths?.usual ?? 8, fits = (p: Pers, s: number, e: number, d: number) => {
    let c = 0; if (p.start != null) c += Math.min(6, (Math.abs(s - p.start) / 60) * 0.9); if (!p.role) return c; const f = first(d); if (p.role.includes("open") && f != null && s > f + 90) c += 2.5; if (p.role.includes("clos") && e < 1080) c += 2.5; if (p.role.includes("night") && s < 1140) c += 4; return c; };
  const own = (p: Pers, h: number, n: number) => (p.slot ? (n ? 3 + 0.3 * Math.max(0, p.target - h) : 0) : FAIR * (h - p.target) * (h - p.target));

  const pre = new Float64Array(NQ + 1), preKid = new Float64Array(NQ + 1), fresh = () => { for (let q = 0; q < NQ; q++) { const k = q * tops + Math.min(on[q], tops - 2), g = cost[k] - cost[k + 1], alone = q >= from * DQ && on[q] === kids[q]; pre[q + 1] = pre[q] + g + (alone && kids[q] ? ALONE / 4 : 0); preKid[q + 1] = preKid[q] + g - (alone && !kids[q] ? ALONE / 4 : 0); } };
  /** A week reads better with a few shift times used again and again. A pair of times nobody else has yet costs a little */
  const shape = (s: number, e: number) => s * 2000 + (e - s), newness = (n: number) => (n <= 0 ? 1.6 : n === 1 ? 0.5 : 0);
  /** The same person, about the same time each day. A job to hand out more so: it should read as one job */
  const sway = (p: Pers, s: number, e: number, s0: number, e0: number) => { const h = Math.abs(s - s0) / 60 + Math.abs(e - s - e0 + s0) / 120; return p.slot ? Math.min(12, h * 2.2) : Math.min(7, h * 1.1); };
  const K = lens.length, table = starts.map((S) => new Float64Array(S.length * K)), tableKid = starts.map((S) => new Float64Array(S.length * K)), peak = starts.map(() => new Float64Array(K)), peakKid = starts.map(() => new Float64Array(K)), anyKid = P.some((p) => p.minor);
  /** The one shift that helps most for its price, or nothing when none is worth it */
  const best = (M: Put[]): Put | null => {
    fresh(); const shapes = new Map<number, number>(); for (const x of M) shapes.set(shape(x.s, x.e), (shapes.get(shape(x.s, x.e)) || 0) + 1);
    // what each start and length is worth to the store, whoever works it, and the best of each length for a quick no
    for (let d = from; d < 7; d++) { const S = starts[d], T = table[d], T2 = tableKid[d]; peak[d].fill(-1e9); peakKid[d].fill(-1e9); for (let j = 0; j < S.length; j++) { const q = d * DQ + S[j] / Q, o = odd(S[j]); for (let k = 0; k < K; k++) { const z = Math.min(NQ, q + lens[k] * 4), c = o + newness(shapes.get(S[j] * 2000 + lens[k] * 60) || 0), v = pre[z] - pre[q] - c; T[j * K + k] = v; if (v > peak[d][k]) peak[d][k] = v; if (anyKid) { const w = preKid[z] - preKid[q] - c; T2[j * K + k] = w; if (w > peakKid[d][k]) peakKid[d][k] = w; } } } }
    let top = 0.05, pick: Put | null = null, empty = false; const own1 = P.map(() => [] as Put[]); for (const x of M) own1[x.p].push(x);
    const pay = new Float64Array(K);
    for (let p = 0; p < P.length; p++) { const me = P[p], mine = own1[p], n = mine.length; if (me.slot && !n) { if (empty) continue; empty = true; } let h0 = 0, s0 = 0, e0 = 0; for (const x of mine) { h0 += (x.e - x.s) / 60; s0 += x.s / n; e0 += x.e / n; }
      const was = own(me, h0, n), T = me.minor ? tableKid : table, high = me.minor ? peakKid : peak; for (let k = 0; k < K; k++) pay[k] = was - own(me, h0 + lens[k], n + 1) - SHIFT - Math.abs(lens[k] - usualLen) * 0.15;
      for (let d = from; d < 7; d++) { let may = false; for (let k = 0; k < K; k++) if (high[d][k] + pay[k] > top) { may = true; break; } if (!may) continue; const r = room(me, mine, d, rules); if (typeof r === "string") continue; const S = starts[d], V = T[d], near = sides(me, mine, d);
        for (let j = 0; j < S.length; j++) { const s = S[j]; if (s < r.lo) continue; if (s > r.hi) break;
          for (let k = 0; k < K; k++) { const h = lens[k], e = s + h * 60; if (h > r.left + 1e-9 || e > r.hi) break; const v = V[j * K + k] + pay[k]; if (v <= top || (h < rules.short && me.young[d]?.maxDay !== 3)) continue; const w = v - fits(me, s, e, d) - (n ? sway(me, s, e, s0, e0) : 0); if (w > top && !tooLong(near, d, s, e)) { top = w; pick = { p, d, s, e, kept: false }; } } } } }
    return pick;
  };
  const price = (M: Put[]) => {
    let t = 0; for (let q = from * DQ; q < NQ; q++) { t += cost[q * tops + Math.min(on[q], tops - 1)]; if (kids[q] && on[q] === kids[q]) t += ALONE / 4; }
    const h = new Float64Array(P.length), n = new Int16Array(P.length), s = new Float64Array(P.length), e = new Float64Array(P.length), shapes = new Map<number, number>();
    for (const x of M) { h[x.p] += (x.e - x.s) / 60; n[x.p]++; s[x.p] += x.s; e[x.p] += x.e; const k = shape(x.s, x.e); shapes.set(k, (shapes.get(k) || 0) + 1); if (!x.kept) t += SHIFT + odd(x.s) + Math.abs((x.e - x.s) / 60 - usualLen) * 0.15 + fits(P[x.p], x.s, x.e, x.d); }
    for (const x of M) if (n[x.p] > 1) t += sway(P[x.p], x.s, x.e, s[x.p] / n[x.p], e[x.p] / n[x.p]); for (const k of shapes.values()) t += newness(0) + (k > 1 ? newness(1) : 0);
    for (let p = 0; p < P.length; p++) t += own(P[p], h[p], n[p]); return t; };
  const fillUp = (M: Put[], most = 400) => { for (let n = 0; n < most; n++) { const x = best(M); if (!x) break; M.push(x); mark(x, 1); } };

  fillUp(L);
  // take a few out, put them back better. Only shifts this draft put on can move
  const roll = dice(7), movable = mode === "gaps" || mode === "open" || mode === "last" ? locked : L.filter((x) => x.kept).length;
  let now = L, cNow = price(now), top = now.slice(), cTop = cNow; const rounds = a.rounds ?? 200;
  for (let n = 0; n < rounds && now.length > movable; n++) {
    const free = now.length - movable, one = now[movable + Math.floor(roll() * free)], how = roll(), k = 2 + Math.floor(roll() * 3), out = new Set<Put>([one]);
    const like = now.slice(movable).filter((x) => x !== one && (how < 0.45 ? x.d === one.d : how < 0.7 ? x.p === one.p : how < 0.85 ? Math.abs(x.s - one.s) <= 60 : true)); while (out.size < k && like.length) out.add(like.splice(Math.floor(roll() * like.length), 1)[0]);
    const next = now.filter((x) => !out.has(x)); for (const x of out) mark(x, -1); fillUp(next, k + 2);
    const c = price(next), heat = 3 * (1 - n / rounds); if (c < cNow + heat * roll() * roll()) { now = next; cNow = c; if (c < cTop - 1e-6) { cTop = c; top = next.slice(); } } else reset(now);
  }
  // the same shifts, better shared out: two people trade a day, or one gives a shift to somebody who is off. The store's cover doesn't move, so this is quick
  const dear = (p: number, mine: Put[]) => { const me = P[p], k = mine.length; let h = 0, s0 = 0, e0 = 0, t = 0; for (const x of mine) { h += (x.e - x.s) / 60; s0 += x.s / k; e0 += x.e / k; if (!x.kept) t += fits(me, x.s, x.e, x.d); } if (k > 1) for (const x of mine) t += sway(me, x.s, x.e, s0, e0); return t + own(me, h, k); };
  const pinned = new Set(top.slice(0, movable)), loose = top.slice(movable), hands = P.map((_, p) => top.filter((x) => x.p === p)), people1 = P.map((_, i) => i).filter((i) => !P[i].slot);
  const takes = (p: number, mine: Put[], x: Put) => { const v = room(P[p], mine, x.d, rules); return typeof v === "object" && ((x.e - x.s) / 60 >= rules.short || P[p].young[x.d]?.maxDay === 3) && x.s >= v.lo && x.e <= v.hi && (x.e - x.s) / 60 <= v.left + 1e-9 && !tooLong(sides(P[p], mine, x.d), x.d, x.s, x.e); }, TRADES = 9000;
  if (people1.length > 1 && loose.length) for (let n = 0; n < TRADES; n++) { const x = loose[Math.floor(roll() * loose.length)], q = people1[Math.floor(roll() * people1.length)], p = x.p; if (q === p || P[p].minor !== P[q].minor || P[p].slot) continue; const y = hands[q].find((z) => z.d === x.d); if (y && pinned.has(y)) continue;
    const A = hands[p].filter((z) => z !== x), B = hands[q].filter((z) => z !== y); if (!takes(q, B, x) || (y && !takes(p, A, y))) continue; const x2 = { ...x, p: q }, y2 = y ? { ...y, p } : null, A2 = y2 ? A.concat([y2]) : A, B2 = B.concat([x2]);
    const gain = dear(p, hands[p]) + dear(q, hands[q]) - dear(p, A2) - dear(q, B2); if (gain < -1.5 * Math.max(0, 0.7 - n / TRADES) * roll()) continue; hands[p] = A2; hands[q] = B2; loose[loose.indexOf(x)] = x2; if (y && y2) loose[loose.indexOf(y)] = y2; }
  top = hands.flat(); reset(top);

  // a minor left with no adult on for any part of a shift comes off it. The hole is said instead
  for (let k = top.length - 1; k >= 0; k--) { const x = top[k]; if (x.kept || !P[x.p].minor) continue; let alone = false; for (let q = Math.ceil((x.d * DAY + x.s) / Q); q < Math.min(NQ, Math.floor((x.d * DAY + x.e) / Q)); q++) if (on[q] === kids[q]) alone = true; if (alone) { mark(x, -1); top.splice(k, 1); } }

  // jobs to hand out are sorted again so each line is one job: about the same start every day, five days and 40 hours at most
  if (jobs || mode === "open") { const ids = P.map((_, i) => i).filter((i) => P[i].slot && !P[i].name), free = top.filter((x) => !x.kept && ids.includes(x.p)), lines: Put[][] = [], clear = (G: Put[], x: Put) => G.length < rules.days && G.reduce((t, y) => t + y.e - y.s, x.e - x.s) <= 2400 && G.every((y) => y.d !== x.d && (y.d < x.d ? x.d * DAY + x.s - y.d * DAY - y.e : y.d * DAY + y.s - x.d * DAY - x.e) >= rules.rest * 60);
    for (const x of free.slice().sort((m, n) => m.s - n.s || (n.e - n.s) - (m.e - m.s) || m.d - n.d)) { let pick: Put[] | null = null, near = 76; for (const G of lines) { const gap = Math.abs(G[0].s - x.s) + Math.abs(mid(G.map((y) => y.e - y.s)) - (x.e - x.s)) / 8; if (gap < near && clear(G, x)) { near = gap; pick = G; } } if (pick) pick.push(x); else lines.push([x]); }
    // a job of a day or two is hard to hand out: its shifts go to jobs up to three hours away where there is room
    for (const G of lines.slice().sort((m, n) => m.length - n.length)) { if (G.length > 2) break; const went: [Put[], Put][] = []; for (const x of G) { const to = lines.filter((H) => H !== G && H.length && Math.abs(mid(H.map((y) => y.s)) - x.s) <= 180 && clear(H, x)).sort((m, n) => Math.abs(mid(m.map((y) => y.s)) - x.s) - Math.abs(mid(n.map((y) => y.s)) - x.s) || n.length - m.length)[0]; if (to) { to.push(x); went.push([to, x]); } } if (went.length === G.length) G.length = 0; else for (const [H, x] of went) H.splice(H.indexOf(x), 1); }
    for (let k = lines.length - 1; k >= 0; k--) if (!lines[k].length) lines.splice(k, 1);
    if (lines.length <= ids.length) { const rest = top.filter((x) => !free.includes(x)); top = rest.concat(lines.flatMap((G, i) => G.map((x) => ({ ...x, p: ids[i] })))); } }

  // jobs get a name from when they mostly start and end
  const used = new Set(rows.map((r) => nameKey(r.n))), called = new Map<number, string>();
  const kindOf = (p: number) => { const M = daysOf(top, p), s = mid(M.map((x) => x.s)), e = mid(M.map((x) => x.e)), f = mid(M.map((x) => first(x.d) ?? 300)); return mode === "open" ? "Open shift" : s >= 1140 || (s < 180 && f === 0) ? "Night" : s <= f + 60 || s <= 360 ? "Opener" : e >= 1140 ? "Closer" : "Mid"; };
  const fresh1 = P.map((_, i) => i).filter((i) => P[i].slot && !P[i].name && top.some((x) => x.p === i)), rank = ["Opener", "Mid", "Closer", "Night", "Open shift"], info = fresh1.map((i) => ({ i, k: kindOf(i), s: mid(daysOf(top, i).map((x) => x.s)) })).sort((x, y) => rank.indexOf(x.k) - rank.indexOf(y.k) || x.s - y.s || x.i - y.i);
  for (const x of info) { let n = 1; while (used.has(nameKey(x.k + " " + n))) n++; used.add(nameKey(x.k + " " + n)); called.set(x.i, x.k + " " + n); }
  const order = P.map((_, i) => i).filter((i) => !fresh1.includes(i)).concat(info.map((x) => x.i));
  for (const p of order) { const M = top.filter((x) => x.p === p && !x.kept); if (!M.length) continue; let i = P[p].row; if (i < 0 || i >= rows.length) { i = rows.length; rows.push({ n: called.get(p) || P[p].name, c: ["", "", "", "", "", "", ""] }); } for (const x of M) rows[i].c[x.d] = cellText(shiftsIn(rows[i].c[x.d]).concat([{ s: x.s, e: x.e }])); }
  return { rows, added: top.filter((x) => !x.kept).length, kept: top.filter((x) => x.kept).length, by: jobs ? "jobs" : "people", people: new Set(top.map((x) => x.p)).size, grid, ms: Date.now() - t0 };
}

// ---- how a week stands against the need, for a draft and for every change made by hand afterwards
export type Gap = { d: number; /** minutes from the day's midnight */ s: number; e: number; /** people short at the worst */ by: number; /** under the fewest the store wants on */ bare: boolean; /** nobody at all */ none: boolean };
export type Cover = { need: number; /** hours of need with someone on it */ met: number; short: number; over: number; /** percent of the need met */ pct: number | null; gaps: Gap[]; /** open hours with fewer on than the smallest crew */ bare: number };
export function cover(rows: Row[], before: Row[], g: Grid, from = 0): Cover {
  const { on } = onGrid(rows, before), gaps: Gap[] = []; let need = 0, met = 0, over = 0, bare = 0, cur: Gap | null = null;
  for (let q = from * DQ; q < WEEKQ; q++) { const n = g.need[q], u = n - on[q], low = on[q] < g.least[q], d = Math.floor(q / DQ), s = (q - d * DQ) * Q; need += n; met += Math.min(n, on[q]); over += Math.max(0, -u); if (low) bare++;
    if (u > 0) { if (cur && cur.d === d && cur.e === s && cur.bare === low) { cur.e = s + Q; cur.by = Math.max(cur.by, u); cur.none &&= on[q] === 0; } else gaps.push((cur = { d, s, e: s + Q, by: u, bare: low, none: on[q] === 0 })); } else cur = null; }
  return { need: need / 4, met: met / 4, short: (need - met) / 4, over: over / 4, pct: need ? (met / need) * 100 : null, bare: bare / 4, gaps: gaps.sort((x, y) => Number(y.bare) - Number(x.bare) || (y.e - y.s) * y.by - (x.e - x.s) * x.by) };
}
/** Why nobody is on it: how many can't work then, already work that day, are at their hours or days, or need their rest */
export function whyGap(gap: Gap, a: Ask): { can: number; of: number; off: number; day: number; full: number; rest: number } {
  const rules = a.rules || RULES, P = crew({ ...a, mode: "gaps" }, rules, learn([]), 0, false).filter((p) => !p.slot && p.name), n = { can: 0, of: P.length, off: 0, day: 0, full: 0, rest: 0 }, L: Put[] = [];
  a.rows.forEach((r, i) => { const p = P.findIndex((x) => x.key === (nameKey(r.n) || "#" + i)); if (p < 0) return; r.c.forEach((t, d) => { const k = readCell(t).kind; if (k === "off" || k === "bad") P[p].win[d] = null; shiftsIn(t).forEach((x) => L.push({ p, d, s: x.s, e: x.e, kept: true })); }); });
  P.forEach((p, i) => { const mine = daysOf(L, i), w = p.win[gap.d], at = (gap.s + gap.e) / 2; if (!w || at < w[0] || at > w[1]) { if (mine.some((x) => x.d === gap.d)) n.day++; else n.off++; return; } const r = room(p, mine, gap.d, rules); if (typeof r === "string") n[r]++; else if (at < r.lo || at > r.hi) n.rest++; else n.can++; });
  return n;
}
export const gapWhen = (g: Gap) => DAY3[g.d] + " " + clock(g.s, true) + " to " + clock(g.e, true);
/** "Sat 2 PM to 6 PM: 1 short. Of 12 people, 5 can't work then, 4 already work that day and 3 are at their hours." */
export function gapWords(g: Gap, w: ReturnType<typeof whyGap> | null): string {
  const head = gapWhen(g) + ": " + (g.none ? "nobody on" : g.by + " short"); if (!w || !w.of) return head + ".";
  const say = (k: number, one: string, many: string) => (k ? k + " " + (k === 1 ? one : many) : ""), L = [say(w.off, "can't work then", "can't work then"), say(w.day, "already works that day", "already work that day"), say(w.full, "is at the most hours or days", "are at the most hours or days"), say(w.rest, "would be short on rest", "would be short on rest")].filter(Boolean);
  if (w.can) return head + ". " + w.can + (w.can === 1 ? " person" : " people") + (g.e - g.s >= 180 ? " could take it." : " could, but a whole shift there would put too many on around it.");
  return head + ". Of " + w.of + (w.of === 1 ? " person, " : " people, ") + (L.length > 1 ? L.slice(0, -1).join(", ") + " and " + L[L.length - 1] : L[0] || "nobody is free") + ".";
}
