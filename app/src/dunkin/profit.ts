// The arithmetic of Profit > By store. Sums in, sums out: no screen, no state, no imports that run, so app/test/profit.test.ts can read it as it is.
// What is left here is sales less food, paper and labor. It is never called profit: royalty, ad fund, rent, utilities, insurance and payroll taxes are not on file until the owner gives them.

/** A store over a stretch, as the database sends it: [code, sales, days with sales, food, paper, every line of the vendor bills, labor, days with labor, days with a distributor bill, what the delivery apps kept] */
export type Row = [string, number, number, number | null, number | null, number | null, number | null, number, number, number | null];
export type Months = { allowed: boolean; first: string | null; last_day: string | null; months: [string, Row[]][]; /** stores whose opening day is on file: the day each joins a comparison with a year ago, 78 weeks on */ counts?: Record<string, string> };
/** The rows that may be held against a year before the month or stretch that starts on from */
export const settled = (rows: Row[], counts: Months["counts"], from: string): Row[] => rows.filter((r) => !counts?.[r[0]] || counts[r[0]] <= from);
/** What the owner gave. null: not in */
export type Numbers = { royalty: number | null; ad_fund: number | null; payroll_tax: number | null; rent: Record<string, number> };
export const NONE: Numbers = { royalty: null, ad_fund: null, payroll_tax: null, rent: {} };
export const LINE = 28;

/** Days a store may miss and still count, as on Labor and Food cost (between_miss in the database) */
export const miss = (n: number) => (n < 7 ? 0 : n < 28 ? 1 : Math.max(2, Math.floor(n / 15)));
/** Nearly every day has sales and labor, and bills are on file: then its food, its labor and its sales are about the same days */
export const whole = (r: Row | undefined | null, n: number): r is Row => !!r && r[2] >= n - miss(n) && r[7] >= n - miss(n) && (r[5] || 0) > 0 && r[3] != null && r[6] != null;
export const daysIn = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
/** How many months of rent a stretch of days carries: 14 days of November are 14/30 of one */
export function rents(from: string, to: string): number { let n = 0; for (let m = from.slice(0, 7); m <= to.slice(0, 7); ) { const d = daysIn(m), a = m === from.slice(0, 7) ? Number(from.slice(8)) : 1, z = m === to.slice(0, 7) ? Number(to.slice(8)) : d; n += (z - a + 1) / d; const y = Number(m.slice(0, 4)), k = Number(m.slice(5, 7)); m = k === 12 ? y + 1 + "-01" : y + "-" + String(k + 1).padStart(2, "0"); } return n; }

export type Sum = { stores: number; net: number; food: number; paper: number; /** the other lines on the vendor bills: cleaning, goods for resale, the vendors' own fees, tax */ rest: number; labor: number; drops: number;
  /** sales less food, paper and labor */ left: number;
  /** each is null when it isn't in, or isn't in for every store here */ apps: number | null; royalty: number | null; ad: number | null; tax: number | null; rent: number | null; rentIn: number; appsIn: number;
  /** left, less the rest of the bills and whatever of the lines above is in */ after: number };
/** Stores added up. months: how many months of rent the stretch carries */
export function add(rows: Row[], g: Numbers = NONE, months = 1): Sum {
  const t = (i: number) => rows.reduce((a, r) => a + Number(r[i] || 0), 0), net = t(1), food = t(3), paper = t(4), labor = t(6), rest = t(5) - food - paper, left = net - food - paper - labor, n = rows.length;
  const rentIn = rows.filter((r) => g.rent[r[0]] != null).length, appsIn = rows.filter((r) => r[9] != null).length, pc = (p: number | null, of: number) => (p == null ? null : (p / 100) * of);
  const royalty = pc(g.royalty, net), ad = pc(g.ad_fund, net), tax = pc(g.payroll_tax, labor), rent = n && rentIn === n ? rows.reduce((a, r) => a + g.rent[r[0]] * months, 0) : null, apps = appsIn ? t(9) : null;
  return { stores: n, net, food, paper, rest, labor, drops: t(8), left, apps, royalty, ad, tax, rent, rentIn, appsIn, after: left - rest - (apps || 0) - (royalty || 0) - (ad || 0) - (tax || 0) - (rent || 0) };
}
export const pct = (v: number | null | undefined, net: number) => (v == null || !(net > 0) ? null : (100 * v) / net);
/** What is left, as a share of sales */
export const share = (r: Row) => (100 * (r[1] - Number(r[3] || 0) - Number(r[4] || 0) - Number(r[6] || 0))) / r[1];
export const leftOf = (r: Row) => r[1] - Number(r[3] || 0) - Number(r[4] || 0) - Number(r[6] || 0);

/** The stores that count in both stretches: [this one, the other one]. A change is always the same stores */
export function both(now: Row[], was: Row[] | null | undefined, nNow: number, nWas: number): [Row[], Row[]] | null { if (!was) return null; const by = new Map(was.map((r) => [r[0], r])), A = now.filter((r) => whole(r, nNow) && whole(by.get(r[0]), nWas)); return A.length ? [A, A.map((r) => by.get(r[0])!)] : null; }

/** From what was left then to what is left now, in dollars: more sales add to it, more food, paper or labor take from it. The steps add up exactly */
export const bridge = (now: Sum, was: Sum) => ({ from: was.left, sales: now.net - was.net, food: was.food - now.food, paper: was.paper - now.paper, labor: was.labor - now.labor, to: now.left });

const mid = (v: number[]) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
/** Several months of one store as one row. null when any of them isn't whole */
export function joinMonths(M: [string, Row[]][], code: string, keys: string[]): Row | null { const L = keys.map((k) => M.find((m) => m[0] === k)?.[1].find((r) => r[0] === code)); if (!L.every((r, i) => whole(r, daysIn(keys[i])))) return null; const R = L as Row[], s = (i: number) => R.reduce((a, r) => a + Number(r[i] || 0), 0); return [code, s(1), s(2), s(3), s(4), s(5), s(6), s(7), s(8), R.some((r) => r[9] != null) ? s(9) : null]; }

export type Peer = { code: string; share: number; /** the middle of the stores it is held against */ mid: number; /** points over (+) or under (-) it */ gap: number; /** the gap in dollars over the stretch */ usd: number; /** points of sales more (+) than the middle */ food: number; labor: number; n: number };
/** Each store against the ten stores nearest to it in sales in the same state (Michigan has four, so it goes with Indiana). Stores that never close (open, from the store hours) sell at hours the others don't, so they are left out on both sides */
export function peers(rows: Row[], state: (code: string) => string | null, open: Set<string> = new Set(), most = 10, least = 6): Peer[] {
  const P = rows.filter((r) => !open.has(r[0]) && r[1] > 0), il = (c: string) => state(c) === "IL", fp = (r: Row) => (100 * (Number(r[3]) + Number(r[4]))) / r[1], lb = (r: Row) => (100 * Number(r[6])) / r[1];
  return P.flatMap((r) => { const N = P.filter((x) => x !== r && il(x[0]) === il(r[0])).sort((a, b) => Math.abs(Math.log(a[1] / r[1])) - Math.abs(Math.log(b[1] / r[1]))).slice(0, most); if (N.length < least) return []; const m = mid(N.map(share)), gap = share(r) - m; return [{ code: r[0], share: share(r), mid: m, gap, usd: (gap / 100) * r[1], food: fp(r) - mid(N.map(fp)), labor: lb(r) - mid(N.map(lb)), n: N.length }]; });
}
/** What makes most of a store's gap, in plain words. Says both when neither carries two thirds of it */
export function mostly(p: Pick<Peer, "gap" | "food" | "labor">): string { const s = p.gap < 0 ? 1 : -1, f = Math.max(0, s * p.food), l = Math.max(0, s * p.labor), t = f + l; return !t ? "" : f / t >= 2 / 3 ? "mostly food and paper" : l / t >= 2 / 3 ? "mostly labor" : "food and labor both"; }

export type Slide = { code: string; /** share left, oldest first */ v: number[]; drop: number; /** points against the same month a year before, or null */ year: number | null; /** points of the drop that came from each */ food: number; labor: number };
/** Stores whose share left fell three months in a row, up to and with the month given. of: how many stores have all four months */
export function slides(M: [string, Row[]][], month: string, counts?: Months["counts"]): { of: number; keys: string[]; L: Slide[] } {
  const at = M.findIndex((m) => m[0] === month); if (at < 3) return { of: 0, keys: [], L: [] }; const W = M.slice(at - 3, at + 1), keys = W.map((m) => m[0]), ly = M.find((m) => m[0] === Number(month.slice(0, 4)) - 1 + month.slice(4)); let of = 0; const L: Slide[] = [];
  for (const r of W[3][1]) { const q = W.map((m) => m[1].find((x) => x[0] === r[0])); if (!q.every((x, i) => whole(x, daysIn(keys[i])))) continue; of++; const Q = q as Row[], v = Q.map(share); if (!(v[0] > v[1] && v[1] > v[2] && v[2] > v[3])) continue; const y = settled(ly?.[1] || [], counts, month + "-01").find((x) => x[0] === r[0]), a = Q[0], z = Q[3], of1 = (x: Row, i: number[]) => (100 * i.reduce((t, k) => t + Number(x[k] || 0), 0)) / x[1];
    L.push({ code: r[0], v, drop: v[0] - v[3], year: whole(y, daysIn(month)) ? v[3] - share(y) : null, food: of1(z, [3, 4]) - of1(a, [3, 4]), labor: of1(z, [6]) - of1(a, [6]) }); }
  return { of, keys, L: L.sort((a, b) => b.drop - a.drop) };
}
/** Three falls in a row happen to one series of plain luck in 24: 1 over 4 x 3 x 2 x 1 */
export const byLuck = (of: number) => Math.round(of / 24);

/** The last n months up to one, by key: months("2026-12", 3) is October to December */
export const monthsTo = (m: string, n: number, back = 0) => Array.from({ length: n }, (_, i) => { const k = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 - back - (n - 1 - i); return Math.floor(k / 12) + "-" + String((k % 12) + 1).padStart(2, "0"); });
/** The whole months on file: every one whose last day is in */
export const wholeMonths = (d: Months) => d.months.filter((m) => d.last_day != null && m[0] + "-" + daysIn(m[0]) <= d.last_day);

/** A number typed into a box: "" clears it. Takes $, commas and %. undefined: it can't be read */
export function typed(t: string, most: number): number | null | undefined { const s = t.replace(/[$,%\s]/g, ""); if (!s) return null; if (!/^\d+(\.\d+)?$/.test(s)) return undefined; const v = Math.round(Number(s) * 100) / 100; return v <= most ? v : undefined; }
/** What is still to come out, by name. rent counts as in only when every store here has one */
export function missing(s: Sum): string[] { return [s.royalty == null && "royalty", s.ad == null && "ad fund", s.rent == null && "rent", s.tax == null && "payroll taxes", s.apps == null && "what delivery apps keep", "card fees", "utilities", "insurance"].filter((x): x is string => !!x); }
export const listWords = (L: string[]) => (L.length > 1 ? L.slice(0, -1).join(", ") + " and " + L[L.length - 1] : L[0] || "");
/** Rents pasted from a spreadsheet: a store number and a dollar amount on each line, whatever stands between them. An address has numbers in it too, so an amount counts only as the last cell of a row,
 *  after a $ sign, or right behind the store number. skipped: the lines that couldn't be read, as they came */
export function pasted(text: string, codes: string[], most = 200000): { found: Record<string, number>; skipped: string[] } {
  const on = new Set(codes), found: Record<string, number> = {}, skipped: string[] = [], twice = new Set<string>();
  for (const line of text.split(/\r?\n/)) { const t = line.trim(); if (!t) continue; const code = (t.match(/\d{6}/g) || []).find((x) => on.has(x)), cell = t.includes("\t") ? t.split("\t").map((x) => x.trim()).filter(Boolean).pop()! : (/\$\s?[\d,]+(?:\.\d+)?\s*$/.exec(t) || /^\D*\d{6}[\s,;:]+([\d,]+(?:\.\d+)?)\s*$/.exec(t) || [])[code && /\$\s?[\d,.]+\s*$/.test(t) ? 0 : 1], v = cell && cell !== code ? typed(cell, most) : undefined;
    if (!code || v == null || twice.has(code)) { skipped.push(t); continue; } if (found[code] != null && found[code] !== v) { twice.add(code); delete found[code]; skipped.push(t); continue; } found[code] = v; }
  return { found, skipped };
}
