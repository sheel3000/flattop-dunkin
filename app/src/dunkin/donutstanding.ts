// What to change on a store's standing donut order: the arithmetic and the words. The rule itself is donut_trim in the database (docs/donut_test_plan.md); nothing here decides anything.
export type Grp = "Donuts" | "Munchkins";
/** day, came, rung up, raised by the store */
export type Week = [string, number, number, boolean];
/** name, pieces in a pack, pieces it takes now, pieces off, pieces off without the limit of a fifth, price of one */
export type Kind = [string, number, number, number, number, number | null];
/** store, weekday (1 is Monday), group, same weekdays on file, the middle one rung up, pieces it takes, pieces off, off without the limit, pieces more, why, last four, kinds */
export type Row = [string, number, Grp, number, number, number, number, number, number, string, Week[], Kind[] | null];
/** store, group, days on file, came, rung up, the most of an order it ever rang up, times it raised its own order in 4 weeks */
export type StoreRow = [string, Grp, number, number, number, number | null, number | null];
export type Standing = { allowed: boolean; today: string; made_at?: string; from?: string; register_to?: string | null; orders_to?: string | null; rows: Row[]; stores?: StoreRow[] | null; named?: [string, string][] | null; names: Record<string, string>; question?: { id: number; state: string; answer: string | null } | null };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], n0 = (v: number) => Math.round(v).toLocaleString("en-US");
export const dayName = (w: number) => DAYS[w - 1];
/** "Monday to Thursday", "Monday and Wednesday", "Every day" */
export function dayWords(W: number[]) {
  const S = [...W].sort((a, b) => a - b); if (S.length === 7) return "Every day"; const runs: number[][] = []; for (const w of S) { const r = runs[runs.length - 1]; if (r && r[r.length - 1] === w - 1) r.push(w); else runs.push([w]); }
  const T = runs.flatMap((r) => (r.length > 2 ? [dayName(r[0]) + " to " + dayName(r[r.length - 1])] : r.map(dayName))); return T.length < 2 ? T.join("") : T.slice(0, -1).join(", ") + " and " + T[T.length - 1];
}
export const short = (p: string) => p.replace(/ Munchkins?$/, "");
const many = (n: number, one: string, more = one + "s") => n0(n) + " " + (n === 1 ? one : more);
/** dollars at the kitchen's price for the packs off, a week */
export const off = (R: Row[], all = false) => R.reduce((t, r) => t + (r[11] || []).reduce((s, k) => s + (all ? k[4] : k[3]) * (k[5] || 0), 0), 0);
export const packsOff = (R: Row[], all = false) => R.reduce((t, r) => t + (all ? r[7] : r[6]) / 120, 0);
export type Change = { days: number[]; /** "Glazed 2 packs to 1" */ lines: string[]; rows: Row[]; usd: number };
/** the weekdays that get the same change, put together. Days without one come last, in one line */
export function changes(R: Row[]): { change: Change[]; same: number[] } {
  const M = new Map<string, Change>(), same: number[] = [];
  for (const r of [...R].sort((a, b) => a[1] - b[1])) {
    const m = r[2] === "Munchkins", L = (r[11] || []).filter((k) => k[3] > 0).sort((a, b) => b[3] * (b[5] || 0) - a[3] * (a[5] || 0) || (a[0] < b[0] ? -1 : 1)).map((k) => short(k[0]) + " " + (k[1] === 6 ? many(k[2] / 6, "half dozen", "half dozens") : m ? many(k[2] / k[1], "pack") : n0(k[2] / k[1]) + " dozen") + " to " + n0((k[2] - k[3]) / k[1]));
    if (r[8] > 0) L.push("A dozen more of what runs out first"); if (!L.length) { same.push(r[1]); continue; }
    const key = L.join("|"), c = M.get(key) || { days: [], lines: L, rows: [], usd: 0 }; c.days.push(r[1]); c.rows.push(r); c.usd += off([r]); M.set(key, c);
  }
  return { change: [...M.values()].sort((a, b) => b.usd - a.usd || a.days[0] - b.days[0]), same };
}
/** "Rang up 391 to 480 of 960, last 4 times": the numbers behind a change */
export function proof(R: Row[]) { const W = R.flatMap((r) => r[10]); if (!W.length) return ""; const x = W.map((w) => w[2]), q = W.map((w) => w[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...q), d = Math.max(...q); return "Rang up " + n0(a) + (b > a ? " to " + n0(b) : "") + " of " + n0(c) + (d > c ? " to " + n0(d) : "") + (W.length > 1 ? ", last " + W.length + " times" : ""); }
/** the risk, in words, for one store's Munchkins: how often the last weeks rang up more than what would have come with the packs off */
export function risk(R: Row[]) {
  const C = R.filter((r) => r[6] > 0); if (!C.length) return ""; const W = C.flatMap((r) => r[10].map((w) => w[2] > w[1] - r[6])), over = W.filter(Boolean).length;
  return over ? "On " + over + " of the last " + W.length + " of these days it rang up more than would have come." : "On none of the last " + W.length + " of these days did it ring up more than would have come. One kind can still run out.";
}
export type SRow = { code: string; packs: number; usd: number; all: number; came: number; rang: number; share: number | null };
export function byStore(d: Standing, view: (c: string) => boolean): SRow[] {
  const C = [...new Set(d.rows.map((r) => r[0]))].filter(view); return C.map((code) => { const R = d.rows.filter((r) => r[0] === code && r[2] === "Munchkins"), s = (d.stores || []).find((x) => x[0] === code && x[1] === "Munchkins"); return { code, packs: packsOff(R), usd: off(R), all: off(R, true), came: s ? s[3] / s[2] : 0, rang: s ? s[4] / s[2] : 0, share: s && s[3] ? (100 * s[4]) / s[3] : null }; }).sort((a, b) => b.usd - a.usd || (a.code < b.code ? -1 : 1));
}
/** donuts: the stores that ring up least of what comes. Numbers to ask about, no cut */
export function asking(d: Standing, view: (c: string) => boolean, n = 10) { return (d.stores || []).filter((s) => s[1] === "Donuts" && view(s[0]) && s[2] >= 14).map((s) => ({ code: s[0], came: s[3] / s[2], rang: s[4] / s[2], share: (100 * s[4]) / s[3], most: s[5] == null ? null : 100 * s[5] })).sort((a, b) => a.share - b.share).slice(0, n); }
/** the changes of one store as plain text, to paste in a message */
export function listText(name: string, M: Row[], D: Row[]) {
  const part = (t: string, R: Row[]) => { const c = changes(R); return c.change.length ? [t, ...c.change.map((x) => dayWords(x.days) + ": " + x.lines.join(". ") + "."), ...(c.same.length ? [dayWords(c.same) + ": no change."] : [])] : [t, "No change."]; };
  return [name + ", standing order", "A suggestion, being tested. Nothing was sent.", "", ...part("Munchkins", M), "", ...(changes(D).change.length ? part("Donuts", D) : ["Donuts", "Leave them as they are."])].join("\n");
}
/** the stores to start with: on the tests' list, and with a pack to take off now */
export const startSet = (list: string[], T: SRow[]) => new Set(T.filter((r) => r.packs > 0 && list.includes(r.code)).map((r) => r.code));
/** the quiet line under a store's name */
export function subLine(M: Row[], start: boolean, night: boolean) { const c = packsOff(M) ? changes(M).change[0] : undefined; return [start ? "Start here" : "", night ? "Open 24 hours" : "", c ? dayWords(c.days) + ": " + c.lines[0] : "No change"].filter(Boolean).join(". "); }
