// What to order from National DCP: the arithmetic and the words. The usual is worked out in the database (order_guide_store); here it is grouped, and turned into cases to order when somebody types what is on the shelf.
// No imports that run, so the checks (app/test/orderguide.test.ts) can read this file as it is.
/** product number, name, Crunchtime's category, the case as written, cases on each of the last 8 trucks (oldest first), their average, the usual, price of a case, 1 when it is food or paper, its group when it has one */
export type Item = [string, string, string | null, string | null, number[], number, number, number, number, string | null];
/** why it has no number, name, last day it came, how many of the last 8 trucks it came on, cases on the last truck */
export type Out = ["new" | "going" | "stopped" | "new here" | "now and then", string, string, number, number];
export type One = { code: string; trucks: number; why?: "few" | "quiet" | "no day"; last?: string; next?: string | null; after?: string | null; days?: string[]; dows?: number[]; /** visits: over the last 8 trucks, from today to the next truck, from the next truck to the one after */ v?: [number, number, number] | null; holiday?: [string, string] | null; items?: Item[]; out?: Out[]; made_at?: string };
/** store, next truck, last truck, things with a usual, the usual in dollars, the last truck in dollars, how far trucks swing from their average, the part of it that whole cases force, why there is no guide */
export type StoreRow = [string, string | null, string | null, number | null, number | null, number | null, number | null, number | null, string | null];
/** store, product, last truck, usual, dollars apart */
export type Diff = [string, string, number, number, number];
export type All = { made_at: string; today: string; orders_to: string | null; stores: StoreRow[]; over: Diff[] | null; under: Diff[] | null };
export type Guide = { allowed: boolean; now: string; names: Record<string, string>; all: All | null; store: One | null };

/** The spare on a count: a quarter of what gets used until the truck after */
export const SPARE = 0.25;
/** The test, trucks from Nov 22 to Dec 31, 2026, 46 stores (docs/order_guide.md): rule, short in 100, dollars of a thing left on the shelf when the next truck came */
export const TEST: [string, number, number][] = [["Average of the last 8 trucks", 4.8, 55], ["Average of the last 4", 6.0, 57], ["Same as last time", 14.5, 54], ["A forecast of use, less what should be left", 18.9, 37]];

const KEEP = new Set(["Dairy", "Meat", "Bev Prep", "Bev Base", "Bev Topping", "Condiment", "Cleaning", "Equipment", "Bagel Topping", "Fancy"]);
/** "Dairy, Coffee Milk" is Coffee Milk; "Lid, Hot Optima" stays as it is */
export const named = (n: string) => { const s = n.replace(/\s*\(Deplete\)/i, "").trim(), i = s.indexOf(", "); return i > 0 && KEEP.has(s.slice(0, i)) ? s.slice(i + 2) : s; };
export const GROUPS = ["Hot food", "Bread and bagels", "Coffee and tea", "Milk and foam", "Syrups and cold drinks", "Bottles", "Donut supplies", "Cups, lids and paper", "Supplies and retail"];
export function group(x: Item): string {
  const [, n, cat, , , , , , food, g] = x; if (!food) return "Supplies and retail";
  const own: Record<string, string> = { "Hot food": "Hot food", Bread: "Bread and bagels", Coffee: "Coffee and tea", "Milk and foam": "Milk and foam", "Cold drinks": "Syrups and cold drinks", Bottles: "Bottles", Cups: "Cups, lids and paper" }; if (g && own[g]) return own[g];
  if (cat === "DD Paper COGS") return "Cups, lids and paper";
  return /^(Donut|Munchkin|Fancy|Icing|Filling|Finishing|Shortening)/.test(n) ? "Donut supplies" : /^(Bagel|Croissant|Muffin|English|Tortilla|Carrier|Cream Cheese|Bread)/.test(n) ? "Bread and bagels" : /^(Coffee|Tea|Creamer)/.test(n) ? "Coffee and tea" : /^(Dairy|Milk)/.test(n) ? "Milk and foam" : /^(Juice|Water|Soda|Gatorade)/.test(n) ? "Bottles" : /^(Swirl|Syrup|Flavor|Sweetener|Bev|Coolatta|Hot Chocolate)/.test(n) ? "Syrups and cold drinks" : "Hot food";
}
const up = (v: number) => Math.max(0, Math.ceil(v - 0.05));
/** Cases used from the next truck to the one after, and from today to the next truck. Null without the store's visits */
export function uses(x: Item, v: One["v"]): { then: number; first: number } | null { return v && v[0] > 0 ? { then: ((x[5] * 8) / v[0]) * v[2], first: ((x[5] * 8) / v[0]) * v[1] } : null; }
/** What to order when `have` cases are on the shelf today: what gets used until the truck after, a quarter spare, less what is still there when the truck comes */
export function order(x: Item, have: number | null, v: One["v"]): number { const u = have == null ? null : uses(x, v); return u ? up(u.then * (1 + SPARE) - Math.max(0, have! - u.first)) : x[6]; }
const c1 = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1)), cs = (v: number) => c1(v) + (c1(v) === "1" ? " case" : " cases");
/** Why, in few words */
export function why(x: Item, have: number | null, v: One["v"]): string {
  const u = have == null ? null : uses(x, v), q = x[4], lo = Math.min(...q), hi = Math.max(...q), last = q[q.length - 1];
  if (u) return "Uses about " + c1(u.then) + " by the truck after. " + (have! > u.first ? c1(have! - u.first) + " still there when this one comes" : "None left when this one comes");
  if (last - x[6] >= 2) return "Last truck brought " + cs(last - x[6]) + " more than usual";
  if (x[6] - last >= 2) return "Last truck brought " + cs(x[6] - last) + " less than usual";
  return lo === hi ? "The same every truck" : "Between " + c1(lo) + " and " + c1(hi) + " a truck";
}
/** from: the usual, a shelf count, or the person's own number */
export type Line = { x: Item; g: string; n: string; have: number | null; q: number; from: "usual" | "count" | "yours"; usd: number; why: string; /** the last truck was two cases or more from the usual */ look: number };
/** What a person put in for one truck, by product: cases on the shelf, or the number they want */
export type Mine = { have: Record<string, number>; want: Record<string, number> };
export const NOTHING: Mine = { have: {}, want: {} };
export const lines = (o: One, m: Mine = NOTHING): Line[] => (o.items || []).map((x): Line => { const h = m.have[x[0]] ?? null, w = m.want[x[0]] ?? null, q = w ?? order(x, h, o.v), d = (x[4][7] - x[6]) * x[7]; return { x, g: group(x), n: named(x[1]), have: h, q, from: w != null ? "yours" : h != null && o.v ? "count" : "usual", usd: q * x[7], why: why(x, h, o.v), look: Math.abs(x[4][7] - x[6]) >= 2 ? Math.abs(d) : 0 }; }).sort((a, b) => GROUPS.indexOf(a.g) - GROUPS.indexOf(b.g) || b.x[5] * b.x[7] - a.x[5] * a.x[7]);
export const first = (L: Line[]) => L.filter((l) => l.look > 0).sort((a, b) => b.look - a.look);
/** One thing changed, the rest kept. Null takes it out */
export function put(m: Mine, k: keyof Mine, p: string, v: number | null): Mine { const x = { ...m[k] }; if (v == null) delete x[p]; else x[p] = v; return { ...m, [k]: x }; }
/** What was kept in the browser for this truck, if it still reads as numbers */
export function read(t: string | null): Mine { try { const j = JSON.parse(t || "{}"), ok = (r: unknown) => Object.fromEntries(Object.entries(r && typeof r === "object" ? r : {}).filter(([k, v]) => /^\w{1,12}$/.test(k) && typeof v === "number" && v >= 0 && v < 1000)) as Record<string, number>; return { have: ok(j.have), want: ok(j.want) }; } catch { return NOTHING; } }
export const total = (L: Line[]) => L.reduce((t, l) => t + l.usd, 0);
/** The sheet, for a spreadsheet */
export const sheet = (o: One, store: string, L: Line[]): (string | number)[][] => [["Store", "Next truck", "Group", "Product number", "Product", "Case", "Last truck", "Usual", "On the shelf", "Order", "From", "Price a case", "Dollars"], ...L.map((l) => [store, o.next || "", l.g, l.x[0], l.n, l.x[3] || "", l.x[4][7], l.x[6], l.have ?? "", l.q, l.from, Number(l.x[7].toFixed(2)), Number(l.usd.toFixed(2))])];
/** The list, to paste in a message. Things at zero are left out */
export const listText = (head: string, L: Line[]) => [head, ...GROUPS.flatMap((g) => { const R = L.filter((l) => l.g === g && l.q > 0); return R.length ? ["", g, ...R.map((l) => l.q + "  " + l.n + (l.from === "count" ? " (from a count)" : ""))] : []; })].join("\n");
/** A truck that should have come since the last one on file, and isn't on file yet */
export function missing(o: One, now: string): boolean { if (!o.last || !o.dows?.length) return false; const d = (Date.parse(now + "T12:00:00Z") - Date.parse(o.last + "T12:00:00Z")) / 864e5; return d >= Math.ceil(7 / o.dows.length); }
export const OUT: [Out[0], string, string][] = [["new", "New, or for a season", "It reached the stores in the last ten weeks, or far more of it is coming than before. An average would be too low."], ["going", "Going away", "All stores together take under half of what they did."], ["stopped", "Stopped at this store", "None on the last 4 trucks."], ["new here", "New at this store", "First came on one of the last 4 trucks."], ["now and then", "Now and then", "On fewer than 4 of the last 8 trucks. An average doesn't work here: in the test it was short one time in four."]];
