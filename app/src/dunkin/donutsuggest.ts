// Donuts > Orders > Suggested: the shapes of the answers, the arithmetic and the words, with nothing that draws. Checked by app/test/donutsuggest.test.ts.
// The numbers come from supabase/migrations/20270102120000 to 121500. A suggestion is only ever shown: nothing in this app places, changes or sends an order.
export type Grp = "Donuts" | "Munchkins";
/** standing: the store's own order was best there. last, mid: a plain rule was. model: the forecast */
export type Rule = "model" | "standing" | "last20" | "last40" | "mid20" | "mid40";
export type Held = "sold out" | "step" | "smallest" | "named day" | null;
export type Sure = "good" | "fair" | "thin";
/** store, group, pieces it takes now, suggested, price of one, expected to sell, low, high, lowest and highest of the last four, rule, held, sure, one pack of each kind, kinds, same weekdays on file */
export type SRow = [string, Grp, number, number, number, number, number | null, number | null, number | null, number | null, Rule, Held, Sure, number | null, number | null, number];
export type TRule = { g: Grp; lead: number; times: number; rule: Rule | "shown"; n: number; order: number; left: number; short: number; /** percent of days */ short_days: number; /** dollars a store and day */ cost: number; stores: number; /** stores where what is shown cost less than this */ better: number; worse: number };
/** group, store, days, cost a day as shown, as standing, as the middle of the last 8 and 20%, pieces short a day, days short */
export type TStore = [Grp, string, number, number, number, number, number, number];
export type Test = { from: string; to: string; days: number; clean: boolean; history_from: string; history_days: number; out: Record<string, number>; rules: TRule[]; stores: TStore[]; /** the same score with the days that rang up as much as came */ big?: { g: Grp; times: number; n: number; shown: number; standing: number; short_days: number; short_days_standing: number; stores: number; better: number }[] | null; special: { g: Grp; day: string; name: string; n: number; sold: number; came: number; expect: number; suggested: number; short_days: number }[] | null; made_at?: string; /** donuts are scored with flavors counted */ by_type?: boolean; /** by cost: the saving over the order as it came, and how far a day can move it */ range?: Record<string, [number, number]>; /** how near the flavor split comes to the flavors picked, in percent on the wrong flavor */ mix?: { stores: number; picks: number; today: number; ours: number; chance: number; better: number } };
/** flavor, takes now, likely to sell, suggested, left now, short now, stores taking fewer, stores taking more, stores where the register can be read for it */
export type Kind = [string, number, number, number, number, number, number, number, number];
export type Score = { from: string | null; to: string | null; rows: { day: string; g: Grp; stores: number; out: number; ours: number | null; theirs: number | null; sold: number | null; cost_ours: number | null; cost_theirs: number | null; short: number }[] };
export type Day = { day: string; name: string | null };
export type Sug = { allowed: boolean; day: string | null; today: string; times: number; holiday: string | null; days: Day[] | null; made_at: string | null; known_to: string | null; orders_to: string | null; rows: SRow[]; kinds?: Kind[]; names: Record<string, string>; set: Record<string, number>; test: Test | null; /** no savings on the page while the test is done again */ retest?: boolean; score: Score; question: { id: number; state: string; answer: string | null } | null };
export type Line = { code: string; product: string; category: string; pack: number; price: number | null; standing: number; now: number; suggested: number; picked?: number | null; share: "picked" | "counted" | "today"; /** its last day, when it is over by then */ over?: string; /** it starts by then and wasn't there last time */ new?: boolean; /** pieces it is likely to sell. Donuts only, with the four after it */ want?: number; left?: number; short?: number; left_now?: number; short_now?: number };
/** day, came, sold, left, counted by a person, may have sold out */
export type LeftDay = [string, number, number, number, boolean, boolean];
export type Group = { grp: Grp; day: string; lead: number; known_to: string; days_known: number; same_days: number; expect: number; low: number | null; high: number | null; visits: number | null; per100: number | null; move: number | null; move_why: string | null; sold_low: number | null; sold_high: number | null; lefts: LeftDay[] | null; usual: number; standing: number | null; kinds: number | null; smallest: number | null; price: number | null; suggested: number; rule: Rule; held: Held; sure: Sure; lines: Line[]; came: number | null; sold: number | null };
export type One = { allowed: boolean; code: string; name: string | null; day: string | null; today: string; holiday: string | null; days: Day[] | null; orders_to: string | null; groups: Group[]; kinds: { days: number; from: string | null; picks: Record<string, number> | null }; score: [string, Grp, number, number, number, boolean, number, number][]; test: Record<string, TStore> | null };

const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekday = (d: string) => LONG[(new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7];
const n0 = (v: number) => Math.round(v).toLocaleString("en-US");
export const PACK: Record<Grp, number> = { Donuts: 12, Munchkins: 120 };
/** In the packs the kitchen sends: dozens of donuts (a half for six coffee rolls or fritters), boxes of 120 Munchkins */
export const packs = (v: number, g: Grp) => { const p = v / PACK[g]; return Math.abs(p - Math.round(p)) < 0.01 ? n0(p) : (Math.round(p * 2) / 2).toLocaleString("en-US"); };
export const unit = (g: Grp, n: number | string) => (g === "Donuts" ? "dozen" : Number(n) === 1 ? "pack" : "packs");
export const said = (v: number, g: Grp) => { const p = packs(v, g); return p + " " + unit(g, p); };

export type Both = { code: string; d?: SRow; m?: SRow; /** dollars a day, under zero when it is less */ usd: number; change: boolean };
/** One row a store, its two groups side by side */
export function byStore(rows: SRow[]): Both[] {
  const by = new Map<string, Both>();
  for (const r of rows) { const b = by.get(r[0]) || { code: r[0], usd: 0, change: false }; if (r[1] === "Donuts") b.d = r; else b.m = r; b.usd += (r[3] - r[2]) * r[4]; if (Math.abs(r[3] - r[2]) >= PACK[r[1]] / 2) b.change = true; by.set(r[0], b); }
  return [...by.values()];
}
export const total = (rows: SRow[], g: Grp) => rows.filter((r) => r[1] === g).reduce((t, r) => ({ now: t.now + r[2], sug: t.sug + r[3], usd: t.usd + (r[3] - r[2]) * r[4] }), { now: 0, sug: 0, usd: 0 });
/** Stores whose order is already one pack of every kind, and what one pack less would save them a day */
export function kindsLever(rows: SRow[], g: Grp) { const R = rows.filter((r) => r[1] === g), at = R.filter((r) => r[13] != null && r[2] <= r[13]! * 1.02), price = at.length ? at.reduce((t, r) => t + r[4], 0) / at.length : 0; return { of: R.length, at: at.length, usd: price * PACK[g] }; }

export const RULE: Record<Rule, string> = { model: "The forecast", standing: "The standing order", last20: "Last week plus 20%", last40: "Last week plus 40%", mid20: "Middle of the last 8 plus 20%", mid40: "Middle of the last 8 plus 40%" };
/** Why this number, in one or two short lines. Only what is on file is said */
export function why(g: Pick<Group, "day" | "sold_low" | "sold_high" | "lefts" | "rule" | "held" | "move" | "move_why">, holiday: string | null): string[] {
  const d = weekday(g.day) + "s", L = g.lefts || [], out: string[] = [];
  if (g.sold_low != null && g.sold_high != null) {
    const a = L[0], b = L[1], left = a && !a[5] ? (a[3] > 0 ? n0(a[3]) : "None") + " left" + (a[4] ? " by count" : "") + " last time" + (b && !b[5] && b[3] > 0 ? ", " + n0(b[3]) + " the time before" : "") + "." : a && a[5] ? "May have sold out last time." : "";
    out.push((L.length < 2 ? "The last " + weekday(g.day) + " on file sold " + n0(g.sold_low) + ". " : d + " sold " + (g.sold_low === g.sold_high ? n0(g.sold_low) : n0(g.sold_low) + " to " + n0(g.sold_high)) + ". ") + left);
  } else out.push("No " + weekday(g.day) + " on file yet, so this leans on its other days.");
  if (g.move && g.move_why) out.push(g.move_why === "snow" ? "Snow is forecast: visits " + (g.move < 0 ? "down" : "up") + " about " + Math.abs(Math.round(g.move)) + "%." : g.move_why + ": about " + Math.abs(Math.round(g.move)) + "% " + (g.move < 0 ? "under" : "over") + " a usual day, going by last year.");
  if (g.held === "named day") out.push((holiday || "A day like no other") + ": kept at what it takes now.");
  else if (g.held === "sold out") out.push("It may have sold out lately, so never less than now.");
  else if (g.held === "step") out.push("No more than a fifth off until leftovers are counted.");
  else if (g.held === "smallest") out.push("One pack of each kind already. Only fewer kinds would bring it down.");
  if (g.rule === "standing" && g.held !== "named day") out.push("Its own order did best in the test, so it stays."); else if (g.rule !== "model" && g.rule !== "standing") out.push("A plain rule did better here in the test: " + RULE[g.rule].toLowerCase() + ".");
  return out.map((x) => x.trim());
}
export const SURE: Record<Sure, string> = { good: "High confidence", fair: "Medium confidence", thin: "Low confidence" };
export const sureWhy = (g: Pick<Group, "sure" | "same_days" | "day">, holiday: string | null) => (holiday ? holiday + " comes once a year" : g.same_days + " " + weekday(g.day) + (g.same_days === 1 ? "" : "s") + " on file");
/** The slowest flavor by name at the register, when it is well under the others. Asked as a question, never as advice */
export function slow(g: Group, days: number): { product: string; week: number; pack: number } | null {
  if (g.grp !== "Donuts" || days < 14) return null;
  const L = g.lines.filter((l) => !l.over && !l.new && l.share !== "today" && l.picked != null && l.category !== "Fancies").sort((a, b) => a.picked! - b.picked!); if (L.length < 6) return null;
  const mid = L[Math.floor(L.length / 2)].picked!; return L[0].picked! < 0.35 * mid ? { product: L[0].product, week: (L[0].picked! / days) * 7, pack: L[0].pack } : null;
}
/** The test in the three costs of running short: what is shown against the store's standing order and the best plain rule */
export function verdict(t: Test, g: Grp, times: number, lead = 1) {
  const R = t.rules.filter((r) => r.g === g && r.times === times && r.lead === lead), at = (k: string) => R.find((r) => r.rule === k), ours = at("shown"), own = at("standing"), plain = R.filter((r) => ["last20", "last40", "mid20", "mid40"].includes(r.rule)).sort((a, b) => a.cost - b.cost)[0];
  return ours && own && plain ? { ours, own, plain, saves: own.cost - ours.cost, overPlain: plain.cost - ours.cost } : null;
}
/** The order as plain lines, to read out or type in by hand */
export function sheetText(o: One, name: string, day: string): string {
  const out = [name + ", " + day, "Suggestion from Flattop. Nothing was sent.", ""];
  for (const g of o.groups) { out.push(g.grp.toUpperCase() + ": " + said(g.suggested, g.grp) + " (now " + said(g.usual, g.grp) + ")"); for (const l of g.lines) if (l.suggested) out.push(l.product + ": " + l.suggested + (l.suggested !== l.now ? " (now " + l.now + ")" : "")); out.push(""); }
  return out.join("\n").trim() + "\n";
}
/** What is missing, what we do meanwhile, and who can close it */
export const GAPS: { gap: string; now: string; who: string }[] = [
  { gap: "What running short costs", now: "We count $1.60, its price. The donut wasn't paid for, so the loss is less: being retested", who: "Bud" },
  { gap: "Cut-off time and days ahead", now: "We work out one to six days ahead. One or two days ahead tests the same", who: "Tarek" },
  { gap: "What is left at close", now: "Delivered minus rung up, the most it could be. No order drops more than a fifth", who: "Store managers, by counting" },
  { gap: "Which flavor sold", now: "Flavors picked at the register: about one donut in three, and five kinds not at all", who: "Counts at open and close" },
  { gap: "If people take another flavor", now: "We count half of them. Nobody has measured it", who: "Store managers" },
  { gap: "Flavors a store must carry", now: "Every kind it takes today keeps one pack", who: "Bud or Dunkin'" },
  { gap: "The least on the shelf at close", now: "None is set. Stores that sell out are never given less", who: "Bud" },
  { gap: "Free donut days and big pre-orders", now: "They look like any busy day, so the next order comes out too high", who: "Tarek or the office" },
  { gap: "Who changes an order", now: "The page only shows. Nobody is told and nothing is sent", who: "Bud or Tarek" },
  { gap: "Orders read by hand", now: "Supplyit has no morning read, so the newest orders can be days old", who: "Us" },
];

// ---- by type
export type Verdict = { l: Line; /** share of what it is likely to sell, and of what it takes now, in percent */ sells: number; takes: number; /** pieces over (or, under zero, short) with what it takes now */ over: number; say: "more" | "fewer" | "ask" | "keep" | "unknown"; sure: Sure };
/** One row a flavor, the biggest move first. Estimates: nobody counts what is left of a flavor */
export function byType(g: Group): Verdict[] {
  const L = g.lines.filter((l) => !l.over && l.want != null), w = L.reduce((t, l) => t + l.want!, 0) || 1, n = L.reduce((t, l) => t + l.now, 0) || 1;
  return L.map((l): Verdict => {
    const d = l.suggested - l.now, say = l.share === "today" ? "unknown" : d >= l.pack / 2 ? "more" : d <= -l.pack / 2 ? "fewer" : l.now <= l.pack && l.want! < 0.4 * l.pack ? "ask" : "keep";
    return { l, sells: (100 * l.want!) / w, takes: (100 * l.now) / n, over: l.now - l.want!, say, sure: l.share === "counted" ? "good" : (l.picked || 0) >= 60 ? "good" : (l.picked || 0) >= 25 ? "fair" : "thin" };
  }).sort((a, b) => RANK[a.say] - RANK[b.say] || Math.abs(b.over) - Math.abs(a.over));
}
const RANK = { more: 0, fewer: 1, ask: 2, keep: 3, unknown: 4 };
export const SAY: Record<Verdict["say"], string> = { more: "More", fewer: "Fewer", ask: "Ask", keep: "Keep", unknown: "Can't tell" };
export const typeWhy = (v: Verdict) => (v.say === "unknown" ? (v.l.new ? "New, so it keeps its standing order" : "The register doesn't name it") : "Likely sells " + n0(v.l.want!) + ", takes " + n0(v.l.now) + (v.say === "ask" ? ": a whole pack for that few" : ""));
/** All stores: the flavors with the most too many, and those nearest to running out */
export function overUnder(K: Kind[]) { const R = K.filter((k) => k[8] > 0); return { over: R.filter((k) => k[3] < k[1]).sort((a, b) => b[1] - b[3] - (a[1] - a[3])).slice(0, 6), under: R.filter((k) => k[3] > k[1]).sort((a, b) => b[3] - b[1] - (a[3] - a[1])).slice(0, 6) }; }
