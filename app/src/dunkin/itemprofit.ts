// What each menu item brings in, costs and keeps: the arithmetic behind Profit > By menu item. Sums come from dunkin_item_profit() and dunkin_item_stores();
// every price, cost and share here is one sum over another, never an average of averages. No imports that run, so app/test/itemprofit.test.ts can read it as it is.
// Measured: dollars rung up, presses, offers, what bills charged. Worked out: what goes in an item (Crunchtime's recipes), and which item an offer or a push of syrup belongs to.

/** [item, category, size, size order, pieces, sold, rung up, its share of offers, cost now in eight parts, the same at July's prices] */
export type Raw = [string, string, string, number, number, number, number, number, number[], number[]];
export type Answer = { allowed?: boolean; from: string | null; to: string | null; days: number; store_days: number; stores: number; on_file: [string, string][] | null; all_on_file: [string, string] | null; rows: Raw[]; /** [extra, where, times, dollars after offers, cost (null: no recipe), offers] */ extras: [string, string, number, number, number | null, number][]; /** [offer, presses, dollars off, [what it is on, rings up at, costs][]] */ offers: [string, number, number, [string, number, number][] | null][]; /** [register name, dollars, why] */ left: [string, number, string][]; out: Record<string, number>; net: number; /** [product, area, July's price, now, units used, dollars more than at July's price, number] */ ups: [string, string, number, number, number, number, string][]; month: string | null; /** the donut kitchen, a month of bills against July 5 to 31: [IL or IN, kind, then pieces, at July's price and as billed for flavors bought in both, pieces and dollars of flavors new since, pieces and dollars of July's that are gone] */ kitchen?: [string, string, number, number, number, number, number, number, number][]; /** the recipes held against a month of bills: recipe and billed dollars by part, and bills no recipe names */ check?: { none?: boolean; month: string; to: string; stores: number; parts: Partial<Record<"food" | "paper" | "donuts", { recipe: number; billed: number; none: number }>> } | null };
export type StoresAns = { allowed?: boolean; none?: boolean; from: string; to: string; days: number; all: number; /** [store, visits in the first half, in the second, days, sales] */ stores: [string, number, number, number, number][]; /** presses in each half, in the stores' order */ fams: Record<string, [number, number][]> };

export const PARTS = ["Cup, lid, box or wrap", "Coffee, espresso, tea, chocolate", "Milk, cream and foam", "Syrup, sugar and drink base", "Bread", "Egg, meat, cheese, filling", "Donuts from the kitchen", "The bottle or bag itself"];
export type Group = "Drinks" | "Food" | "Donuts and bakery" | "Boxes, bottles and beans";
export const GROUPS: Group[] = ["Drinks", "Food", "Donuts and bakery", "Boxes, bottles and beans"];
const IN: Record<string, Group> = { Sandwiches: "Food", "Wake-Up Wraps": "Food", Snacks: "Food", Bagels: "Food", Donuts: "Donuts and bakery", Munchkins: "Donuts and bakery", Bakery: "Donuts and bakery", "Coffee for a group": "Boxes, bottles and beans", Bottles: "Boxes, bottles and beans", "To take home": "Boxes, bottles and beans" };
export const groupOf = (cat: string): Group => IN[cat] || "Drinks";

export type Line = { k: string; name: string; fam: string; cat: string; g: Group; size: string; rank: number; /** times sold */ q: number; /** rung up, its share of offers, and what was left after them */ gross: number; off: number; net: number; cost: number; was: number; kept: number; parts: number[]; partsWas: number[];
  /** for one: rings up at, after offers, costs, keeps */ list: number; price: number; each: number; keep: number; /** share kept, percent */ share: number; /** what one cost at July's prices */ eachWas: number };
const add = (a: number[], b: number[]) => a.map((x, i) => x + (b[i] || 0)), sum = (a: number[]) => a.reduce((t, x) => t + x, 0);
function line(k: string, name: string, L: Raw[]): Line {
  const s = (i: 5 | 6 | 7) => L.reduce((t, r) => t + Number(r[i]), 0), q = s(5), gross = s(6), off = s(7), net = gross - off, parts = L.reduce((t, r) => add(t, r[8]), Array(8).fill(0) as number[]), partsWas = L.reduce((t, r) => add(t, r[9]), Array(8).fill(0) as number[]), cost = sum(parts), was = sum(partsWas), one = (v: number) => (q ? v / q : 0);
  return { k, name, fam: L[0][0], cat: L[0][1], g: groupOf(L[0][1]), size: L.length === 1 ? L[0][2] : "", rank: L[0][3], q, gross, off, net, cost, was, kept: net - cost, parts, partsWas, list: one(gross), price: one(net), each: one(cost), keep: one(net - cost), share: net > 0 ? (100 * (net - cost)) / net : 0, eachWas: one(was) };
}
const PIECE = (r: Raw) => { const n = r[2]; return r[1] === "Munchkins" ? (n === "One" ? "1 Munchkin" : n.replace(" count", "") + " Munchkins") : n === "One" ? "Donut" : n === "Dozen" ? "Dozen donuts" : n === "Half dozen" ? "Half dozen donuts" : n + " donuts"; };
const boxed = (r: Raw) => r[0] === "Donuts" || r[0] === "Munchkins";
const by = <T,>(L: T[], f: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of L) { const k = f(x), a = m.get(k); if (a) a.push(x); else m.set(k, [x]); } return m; };
/** One line an item, its sizes together. A dozen donuts isn't a big donut, so donuts and Munchkins stay by count */
export const items = (rows: Raw[]): Line[] => [...by(rows, (r) => (boxed(r) ? r[0] + "|" + r[2] : r[0]))].map(([k, L]) => line(k, boxed(L[0]) ? PIECE(L[0]) : L[0][0], L)).sort((a, b) => b.kept - a.kept);
/** One line an item and size, smallest first */
export const sizesOf = (rows: Raw[], fam: string): Line[] => rows.filter((r) => r[0] === fam && !boxed(r)).map((r) => line(r[0] + "|" + r[2], r[2] || r[0], [r])).filter((l) => l.q >= 1).sort((a, b) => a.rank - b.rank);
export const total = (L: Line[]) => { const net = L.reduce((t, x) => t + x.net, 0), cost = L.reduce((t, x) => t + x.cost, 0), off = L.reduce((t, x) => t + x.off, 0); return { net, cost, off, kept: net - cost, share: net ? (100 * (net - cost)) / net : 0 }; };

// ---- four kinds of item, the way owners sort a menu. Inside a group only: a latte always keeps more dollars than a hash brown, and that says nothing about either
export type Kind = "both" | "sells" | "keeps" | "neither";
export const KIND: Record<Kind, { l: string; d: string }> = { both: { l: "Sells a lot, keeps a lot", d: "Look after these" }, sells: { l: "Sells a lot, keeps less", d: "A cent of cost or price counts most here" }, keeps: { l: "Sells less, keeps a lot", d: "Worth putting in front of guests" }, neither: { l: "Sells less, keeps less", d: "Do they earn their place?" } };
export const A_LOT = 0.7, FEW = 0.5;
export type Four = { g: Group; /** times sold that count as a lot, and dollars kept on one that count as a lot */ lot: number; keep: number; kinds: Record<Kind, Line[]>; /** sold less than once every two days a store */ few: number };
/** A lot sold: at least 70% of an even share of the group's sales. A lot kept: more on one than the group keeps on its average sale. The usual way a menu is sorted */
export function four(L: Line[], g: Group, storeDays: number): Four {
  const all = L.filter((x) => x.g === g), on = all.filter((x) => x.q >= FEW * storeDays), q = on.reduce((t, x) => t + x.q, 0), lot = on.length ? (A_LOT * q) / on.length : 0, keep = q ? on.reduce((t, x) => t + x.kept, 0) / q : 0, kinds: Record<Kind, Line[]> = { both: [], sells: [], keeps: [], neither: [] };
  for (const x of on) kinds[x.q >= lot ? (x.keep >= keep ? "both" : "sells") : x.keep >= keep ? "keeps" : "neither"].push(x);
  for (const k of Object.keys(kinds) as Kind[]) kinds[k].sort((a, b) => b.kept - a.kept);
  return { g, lot, keep, kinds, few: all.length - on.length };
}
export const kindOf = (f: Four, k: string): Kind | null => (Object.keys(f.kinds) as Kind[]).find((x) => f.kinds[x].some((l) => l.k === k)) || null;

// ---- a size up
export type Step = { fam: string; cat: string; from: Line; to: Line; /** what the guest pays more, what it costs more, what is kept of it */ pay: number; cost: number; keep: number };
/** Medium to large, at what each rings up at before offers: an offer on a medium isn't part of the price of a step up */
export const steps = (rows: Raw[], a = "Medium", z = "Large"): Step[] => [...new Set(rows.filter((r) => r[2] === a).map((r) => r[0]))].map((fam) => { const L = sizesOf(rows, fam), from = L.find((x) => x.size === a), to = L.find((x) => x.size === z); return from && to ? { fam, cat: from.cat, from, to, pay: to.list - from.list, cost: to.each - from.each, keep: to.list - from.list - (to.each - from.each) } : null; }).filter((x): x is Step => !!x).sort((x, y) => y.from.q - x.from.q);
/** If this share of the smaller size had been the bigger one, a year. An estimate: nobody has tried it */
export const stepYear = (S: Step[], days: number, one = 0.1) => (days ? (S.reduce((t, s) => t + s.from.q * one * s.keep, 0) * 365) / days : 0);

// ---- offers
export type Offer = { name: string; uses: number; given: number; /** one: rings up at, the guest pays, costs, keeps */ list: number; pays: number; cost: number; keep: number; free: boolean };
const NAMES: [RegExp, string][] = [[/meal deal/i, "$6 meal deal"], [/LR7490/, "Free coffee or tea, for points"], [/LR7493/, "Free specialty drink, for points"], [/LR7243/, "Free drink that isn't coffee, for points"], [/LR5147/, "Free hot or iced coffee, for points"], [/LR7489/, "Free bites or bagel, for points"], [/LR7488/, "Free bakery item, for points"], [/LR5144/, "Free breakfast sandwich, for points"], [/LR5149/, "Free donut, for points"], [/LR5150/, "Free 3 Munchkins, for points"], [/LR5188/, "Free hash browns, for points"], [/RN7211/, "Free donut with a drink"], [/Peppermint Mocha or/, "Free signature latte with a purchase"], [/Cookie Butter Cloud/i, "Free Cookie Butter Cloud Latte with a purchase"], [/RN7244/, "$2 medium coffee"], [/RT7415/, "$2 medium coffee"], [/RT7072/, "$2 coffee, any size"], [/RL7602/, "$1 medium coffee"], [/RL7604/, "$3 medium espresso drink"], [/RT7221/, "$1 off espresso drinks"], [/RT7250|RT7225|Free M(d|edium)\.? (Hot|Ice)|RN7247/i, "Free medium coffee"], [/RT7481/, "$1 hash browns"], [/BOGO Ha/i, "Free second hash browns"], [/3 Lbs/i, "3 pounds of coffee"], [/Kcups/i, "2 boxes of K-Cups"], [/Free Bagel/i, "Free bagel with cream cheese"], [/Free (Classic )?Donut/i, "Free donut, other coupons"], [/\$3 Med Refresher/, "$3 medium Refresher"]];
export const offerName = (n: string) => NAMES.find(([r]) => r.test(n))?.[1] || n.replace(/^(LR|RN|RT|RL|DN|LSM|D|BR|B)\d+\s*/, "").trim() || n;
/** Offers on an item of their own. The $6 meal deal is rung on three lines, one on each item, so three presses are one deal. Money off a whole order can't be put against one item: those are counted in "whole" */
export function offers(a: Answer): { on: Offer[]; whole: number } {
  let whole = 0; const on: Offer[] = [];
  for (const [name, L] of by(a.offers.filter((o) => { const t = o[3] && o[3][0] ? o[3][0][0] : ""; if (!t || t === "all" || t === "br" || t === "drinks") { whole += Number(o[2]); return false; } return true; }), (o) => offerName(o[0]))) {
    const n = L[0][3]!.length, press = L.reduce((t, o) => t + Number(o[1]), 0), given = L.reduce((t, o) => t + Number(o[2]), 0), uses = press / n; if (uses < 20) continue;
    const w = (i: 1 | 2) => L.reduce((t, o) => t + Number(o[1]) * o[3]!.reduce((q, x) => q + Number(x[i]), 0), 0) / press, off = given / uses, free = /^free/i.test(name);
    // what was given away can be a bigger or smaller one than the average: a free item is taken at what it rang up at
    const list = free ? off : Math.max(w(1), off), cost = free ? (w(2) * off) / w(1) : w(2); on.push({ name, uses, given, list, pays: list - off, cost, keep: list - off - cost, free });
  }
  return { on: on.sort((x, y) => y.given - x.given), whole };
}

// ---- since July
/** Items whose cost moved because a price did, dollars over these days: the same recipes at July's prices and at today's */
export type Moved = { x: Line; usd: number; one: number; /** the part that moved most */ part: number };
export const moved = (L: Line[]): Moved[] => L.map((x) => { const d = x.parts.map((v, i) => v - x.partsWas[i]), part = d.reduce((b, v, i) => (Math.abs(v) > Math.abs(d[b]) ? i : b), 0); return { x, usd: x.cost - x.was, one: x.each - x.eachWas, part }; }).filter((m) => Math.abs(m.usd) >= 1).sort((a, b) => b.usd - a.usd);
const CLEAN: [RegExp, string][] = [[/^Box, Donut Dozen$/, "Dozen donut box"], [/^Box, Donut Half Dozen$/, "Half dozen donut box"], [/^Coffee, Beans Original$/, "Coffee beans"], [/^Coffee, Iced$/, "Iced coffee packs"], [/^Bev Base, Matcha Powder$/, "Matcha powder"], [/^Syrup, Pumpable Coffee$/, "Coffee syrup"], [/^Dairy, Whipped Cream$/, "Whipped cream"], [/^Hashbrowns$/, "Hash browns"], [/^Box, Munchkin (\d+)$/, "Box for $1 Munchkins"], [/^Egg, Fried$/, "Fried eggs"], [/^Dairy, Coffee Milk$/, "Coffee milk"], [/^Dairy, (.*)$/, "$1"], [/^Meat, Sausage Turkey$/, "Turkey sausage"], [/^Meat, (.*)$/, "$1"], [/^Croissant, Plain$/, "Croissants"], [/^(Swirl|Syrup|Sweetener|Cheese|Bagel|Bev Prep|Bev Base|Coffee|Tea|Cup|Lid|Muffin|Juice|Flavor Shot|Condiment|Cream Cheese), (.*)$/, "$2, $1"]];
export function productName(n: string): string { const t = n.replace(/\s*\(Deplete\)$/i, ""), hit = CLEAN.find(([r]) => r.test(t)), s = hit ? t.replace(hit[0], hit[1]) : t, m = /^(.*), ([A-Z][a-z ]+)$/.exec(s); return hit && m && /^\$2/.test(hit[1]) ? m[1] + " " + m[2].toLowerCase().replace("bev prep", "").replace("bev base", "").trim() : s; }
const KITCHEN: Record<string, string> = { donut: "Donuts from the kitchen", munchkin: "Munchkins from the kitchen", fancy: "Coffee rolls and fritters" };
const AREA = (a: string) => (a === "IL" ? "Illinois" : "Indiana and Michigan") as "Illinois" | "Indiana and Michigan";
export type Price = { name: string; /** the two price lists moved differently: each has a line */ area: "" | "Illinois" | "Indiana and Michigan"; was: number; now: number; pct: number; usd: number };
/** Products that cost more or less than in July, most dollars first. One line when both areas pay the same, two when they don't */
export function prices(a: Answer): Price[] {
  const out: Price[] = [];
  for (const [, L] of by(a.ups, (u) => productName(u[0]))) {
    const A = [...by(L, (u) => u[1])].map(([area, M]) => { const usd = M.reduce((t, u) => t + Number(u[5]), 0), top = M.slice().sort((x, y) => Math.abs(y[5]) - Math.abs(x[5]))[0]; return { area, usd, was: Number(top[2]), now: Number(top[3]), pct: 100 * (top[3] / top[2] - 1) }; }), name = productName(L[0][0]);
    if (A.length < 2 ? Math.abs(A[0].pct) < 2 : Math.abs(A[0].pct - A[1].pct) < 2) { const t = A.slice().sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd))[0]; out.push({ name, area: "", was: t.was, now: t.now, pct: t.pct, usd: A.reduce((s, x) => s + x.usd, 0) }); } else for (const x of A) out.push({ name, area: AREA(x.area), was: x.was, now: x.now, pct: x.pct, usd: x.usd });
  }
  // the kitchen: only flavors bought in July and now. A holiday kind that costs more isn't a rise
  for (const [area, kind, u, was, bill] of a.kitchen || []) if (Number(u) > 0 && Number(was) > 0) out.push({ name: KITCHEN[kind] || kind, area: AREA(area), was: was / u, now: bill / u, pct: 100 * (bill / was - 1), usd: bill - was });
  return out.filter((p) => Math.abs(p.pct) >= 1).sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd));
}

// ---- who sells more of it
/** Open round the clock: their night guests buy other things, so they are shown and never held against the rest */
export const ROUND = new Set(["306321", "344422", "350816", "355183", "356841", "358568"]);
export type StoreRate = { code: string; /** visits a day */ visits: number; /** sold for each 100 visits, all days and each half */ rate: number; r1: number; r2: number; /** the middle of the stores its size */ mid: number; band: number; /** under the middle in both halves */ low: boolean; /** dollars a year to the middle */ usd: number; round: boolean };
export type Reach = { fam: string; rows: StoreRate[]; low: number; usd: number; mid: number; top: StoreRate | null };
const median = (v: number[]) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
/** Stores are held against the middle store of their own size (visits a day, in bands of eight or more, each state's stores apart: areaOf). A store is counted low only when it is under that middle in
 *  both halves of the four weeks, and then for the smaller of the two gaps, so a slow fortnight doesn't count. keep: dollars kept on one. An estimate: it takes the extra ones as sold on top, to guests already there */
export function reach(s: StoresAns, fam: string, keep: number, areaOf: (code: string) => string): Reach | null {
  const F = s.fams?.[fam]; if (!F || !s.stores?.length) return null;
  const R = s.stores.map(([code, v1, v2, n], i): StoreRate => ({ code, visits: (Number(v1) + Number(v2)) / n, rate: (100 * (Number(F[i][0]) + Number(F[i][1]))) / (Number(v1) + Number(v2) || 1), r1: (100 * Number(F[i][0])) / (Number(v1) || 1), r2: (100 * Number(F[i][1])) / (Number(v2) || 1), mid: 0, band: 0, low: false, usd: 0, round: ROUND.has(code) }));
  for (const [, L] of by(R.filter((r) => !r.round), (r) => areaOf(r.code))) {
    const A = L.sort((a, b) => a.visits - b.visits), k = Math.max(1, Math.min(4, Math.floor(A.length / 8)));
    for (let b = 0; b < k; b++) { const B = A.slice(Math.round((b * A.length) / k), Math.round(((b + 1) * A.length) / k)), m = median(B.map((r) => r.rate)), m1 = median(B.map((r) => r.r1)), m2 = median(B.map((r) => r.r2)); for (const r of B) { const gap = Math.min(m1 - r.r1, m2 - r.r2); r.band = b; r.mid = m; r.low = B.length >= 8 && gap > 0; r.usd = r.low ? (gap / 100) * r.visits * keep * 365 : 0; } }
  }
  const all = median(R.map((r) => r.rate)); for (const r of R) if (r.round) r.mid = all;
  const low = R.filter((r) => r.low), on = R.filter((r) => !r.round).sort((a, b) => b.rate - a.rate); return { fam, rows: R.sort((a, b) => b.rate - a.rate), low: low.length, usd: low.reduce((t, r) => t + r.usd, 0), mid: all, top: on[0] || null };
}

// ---- extras
export type Extra = { name: string; uses: number; /** one: the guest pays (after offers), costs, keeps. null: no recipe on file */ pays: number; cost: number | null; keep: number | null; net: number; kept: number | null };
/** Oat milk, a shot, cold foam: lines of their own. A swapped milk costs what it costs over the milk it replaces. Buttons with no charge and no cost ("see cashier") aren't extras */
export const extras = (a: Answer): Extra[] => a.extras.filter((e) => Number(e[2]) >= 100 && (Number(e[3]) > 1 || Number(e[4]) > 1)).map(([n, where, q, net, cost]) => ({ name: n + (where ? " " + where : ""), uses: Number(q), pays: net / q, cost: cost == null ? null : cost / q, keep: cost == null ? null : (net - cost) / q, net: Number(net), kept: cost == null ? null : net - cost })).sort((x, y) => y.uses - x.uses);

/** The donut kitchen's rise at the Indiana and Michigan stores, all its lines together, dollars a month. null when there is none */
export const kitchenRise = (P: Price[]): { usd: number; top: Price } | null => { const L = P.filter((x) => x.area === "Indiana and Michigan" && x.usd > 0 && /kitchen|Coffee rolls/.test(x.name)); return L.length ? { usd: L.reduce((t, x) => t + x.usd, 0), top: L[0] } : null; };
/** Kinds the kitchen has sold Indiana and Michigan only since July, against July's specials they took the place of: what they cost more at today's count. Another donut, not a higher price, so it is never added to the rise */
export const newKinds = (a: Answer): { usd: number; bill: number; now: number; was: number } | null => { const L = (a.kitchen || []).filter((k) => k[0] === "IN" && Number(k[5]) > 0 && Number(k[7]) > 0), m = L.find((k) => k[1] === "munchkin"); return m ? { usd: L.reduce((t, k) => t + Number(k[6]) - (k[5] * k[8]) / k[7], 0), bill: L.reduce((t, k) => t + Number(k[6]), 0), now: m[6] / m[5], was: m[8] / m[7] } : null; };
