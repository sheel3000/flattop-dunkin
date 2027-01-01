// Donuts > Orders: the shapes of the answers and the arithmetic, with nothing that draws. Checked by app/test/donutorders.test.ts.
// A line of an order: the standing order, what was changed for that day on the store's side, what the kitchen added to fill a pack, what was ordered, what was delivered (billed), the price of one piece.

export type Cell = [standing: number, store: number, kitchen: number, ordered: number, delivered: number, price: number | null];
export type Rung = { donuts: number; munchkins: number; /** donuts with a flavor picked beside them */ picked: number; picks: Record<string, number> };
export type SDay = { day: string; on_file: boolean; invoiced: boolean | null; holiday: string | null; rung: Rung | null };
export type SLine = { product: string; code: string; category: string | null; pack: number | null; /** the share of its lines that are whole packs */ fit: number | null; cells: Record<string, Cell> };
export type Sheet = { allowed: boolean; code: string; name: string | null; week: string; first_day: string | null; last_day: string | null; read_at: string | null; days: SDay[]; lines: SLine[] };
export type Row = { code: string; name: string | null; state: string | null; days: number; standing: number; up: number; down: number; kitchen: number; ordered: number; delivered: number; dollars: number; changed_days: number; changed_lines: number };
export type Habit = { code: string; d28: number; c28: number; d90: number; c90: number; up: number; down: number; lines: number; last: string | null; k90: number; round_up: number; round_cost: number; same_weeks: number; moved: number; forecast: number };
export type Orders = { allowed: boolean; from: string; to: string; first_day: string; last_day: string; whole_to: string; read_at: string | null; days: { day: string; stores: number; delivered: number; dollars: number; holiday: string | null; not_invoiced: number }[]; stores: Row[]; habits: { to?: string; from28?: string; from90?: string; stores?: Habit[] } | null };
/** day, standing, store change, delivered, rung up, this flavor picked, donuts with a flavor picked, donuts rung up */
export type HRow = [string, number, number, number, number | null, number | null, number | null, number | null];
export type Hist = { allowed: boolean; store: string; what: string; from: string; to: string; group: "Donuts" | "Munchkins" | null; rows: HRow[]; holidays: Record<string, string>; products: string[] };

/** What came and what was rung up by store and weekday, holidays left out: [store, weekday, days, donuts delivered, donuts rung up, Munchkins delivered, Munchkins rung up] */
export type LRow = [string, number, number, number, number, number, number];
export type Left = { allowed: boolean; from?: string | null; to?: string | null; days?: number; /** how many of each weekday are on file */ weekdays?: Record<string, number>; rows: LRow[] };
export type LSum = { /** stores with both on file */ stores: number; came: number; rung: number; /** the share not rung up, in percent: the most that could be left */ pct: number | null };
/** The share not rung up over some stores' days. what: donuts (with fancies) or Munchkins */
export function leftOf(rows: LRow[], what: "donuts" | "munchkins"): LSum { const i = what === "donuts" ? 3 : 5, came = rows.reduce((t, r) => t + Number(r[i]), 0), rung = rows.reduce((t, r) => t + Number(r[i + 1]), 0); return { stores: new Set(rows.map((r) => r[0])).size, came, rung, pct: came > 0 ? 100 * (1 - rung / came) : null }; }
/** How often a store changes its order, of the days it had one */
export type Often = "most" | "some" | "never";
export const often = (changed: number, days: number): Often => (!changed ? "never" : changed * 2 >= days ? "most" : "some");

/** The middle day: the lower of the two when there is an even number, as on Money back and in donut_usual_refresh() */
export const middle = (v: number[]): number | null => { const a = v.slice().sort((x, y) => x - y); return a.length ? a[Math.ceil(a.length / 2) - 1] : null; };
const ORDER = ["Donuts", "Donuts: Custom", "Fancies", "Munchkins"];
/** The sheet's parts in a steady order: donuts, fancies, Munchkins, then bakery */
export function parts(lines: SLine[]): { name: string; lines: SLine[] }[] {
  const at = (c: string) => (ORDER.includes(c) ? ORDER.indexOf(c) : ORDER.length), by = new Map<string, SLine[]>();
  for (const l of lines) { const c = l.category || "Other"; by.set(c, (by.get(c) || []).concat(l)); }
  return [...by].map(([name, L]) => ({ name, lines: L.slice().sort((a, b) => a.product.localeCompare(b.product)) })).sort((a, b) => at(a.name) - at(b.name) || a.name.localeCompare(b.name));
}
export const pcs = (L: SLine[], day?: string) => L.reduce((t, l) => t + (day ? [l.cells[day]] : Object.values(l.cells)).reduce((s, c) => s + (c ? c[4] : 0), 0), 0);
export const cost = (L: SLine[], day?: string) => L.reduce((t, l) => t + (day ? [l.cells[day]] : Object.values(l.cells)).reduce((s, c) => s + (c ? c[4] * (c[5] || 0) : 0), 0), 0);
/** How many packs, or null when this product doesn't come in whole packs of one size */
export const packs = (l: SLine, n: number): number | null => (l.pack && (l.fit ?? 0) >= 0.97 && n % l.pack === 0 ? n / l.pack : null);
/** What made the delivery differ from the standing order. "store" wins over "pack" when both did */
export const why = (c: Cell): "" | "store" | "pack" | "short" => (c[1] ? "store" : c[2] ? "pack" : c[3] !== c[4] ? "short" : "");

/** The usual for one weekday: the middle of its last 8 weeks, holidays left out. rung and left use only the days the register is on file too */
export function usual(h: Hist, dow: number) {
  const from = new Date(new Date(h.to + "T12:00:00Z").getTime() - 55 * 864e5).toISOString().slice(0, 10), R = h.rows.filter((r) => isoDow(r[0]) === dow && r[0] >= from && !h.holidays[r[0]]), own = h.what !== "Donuts" && h.what !== "Munchkins", took = own ? R.filter((r) => r[3] > 0) : R, reg = took.filter((r) => (own ? r[5] : r[4]) != null), of = (r: HRow) => Number(own ? r[5] : r[4]);
  return { days: took.length, of: R.length, delivered: middle(took.map((r) => r[3])), regDays: reg.length, rung: middle(reg.map(of)), left: own ? null : middle(reg.map((r) => r[3] - of(r))), /** of the donuts rung up on those days, the share that carried a flavor */ flavored: share(reg.reduce((t, r) => t + (r[6] || 0), 0), reg.reduce((t, r) => t + (r[7] || 0), 0)) };
}
export const share = (a: number, b: number): number | null => (b > 0 ? (100 * a) / b : null);
/** 1 is Monday, 7 is Sunday */
export const isoDow = (d: string) => ((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7) + 1;

/** The sheet as rows of plain cells: what was delivered with its totals, then the standing order under it */
export function table(d: Sheet, store: string): (string | number)[][] {
  const D = d.days.map((x) => x.day), head = (t: string) => [t, "Category", "Pack", ...D, "Week"], out: (string | number)[][] = [[store, "Week of " + d.week], head("Delivered")], r2 = (v: number) => Math.round(v * 100) / 100;
  for (const p of parts(d.lines)) for (const l of p.lines) out.push([l.product, p.name, l.pack ?? "", ...D.map((x) => l.cells[x]?.[4] ?? ""), pcs([l])]);
  out.push(["All pieces", "", "", ...D.map((x) => pcs(d.lines, x)), pcs(d.lines)], ["Cost, dollars", "", "", ...D.map((x) => r2(cost(d.lines, x))), r2(cost(d.lines))]);
  if (d.days.some((x) => x.rung)) for (const [t, k] of [["Donuts and fancies rung up", "donuts"], ["Munchkins rung up", "munchkins"]] as const) out.push([t, "", "", ...d.days.map((x) => x.rung?.[k] ?? ""), d.days.reduce((s, x) => s + (x.rung?.[k] || 0), 0)]);
  out.push([], head("Standing order")); for (const p of parts(d.lines)) for (const l of p.lines) out.push([l.product, p.name, l.pack ?? "", ...D.map((x) => l.cells[x]?.[0] ?? ""), Object.values(l.cells).reduce((s, c) => s + c[0], 0)]);
  return out;
}
/** A name that starts like a formula is kept as words when a spreadsheet opens it */
const safe = (v: string | number) => (typeof v === "string" && /^[=+\-@\t]/.test(v) ? "'" + v : String(v));
export const csv = (T: (string | number)[][]) => T.map((r) => r.map((v) => { const s = safe(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
export const tsv = (T: (string | number)[][]) => T.map((r) => r.map((v) => safe(v).replace(/[\t\n]/g, " ")).join("\t")).join("\n");
