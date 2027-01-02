// What we'd do at a store: the words for what dunkin_store_read() hands back. Which stores, which ingredients and every number are in supabase/migrations/20270103200000_store_read.sql and nowhere else.
// No imports that run, so app/test/storeread.test.ts can read this file as it is. No staff names anywhere: store totals only.
export type Kind = "order" | "ask" | "trim" | "spread";
export type Sure = "measured" | "estimated" | "check";
export type Act = { kind: Kind; sure: Sure; /** a year, the low end */ usd: number; usd_high?: number;
  /** order: cases a week, in the recent half of the finding. p: the product number, as on the bills */ p?: string; name?: string; now?: number; target?: number; used?: number; /** how much more than it uses the middle store buys, % */ mid?: number; /** stores the middle is taken from */ alike?: number; /** hardly rung up under its own name */ mix?: true; /** billed one at a time, so no cases */ unit?: string; now_usd?: number; target_usd?: number;
  /** ask: first hour, and the hour it ends; of 100 drinks, with it */ from?: number; to?: number; what?: "food" | "donut"; rate?: number; like?: number; more?: number; days?: number;
  /** trim, spread */ hours_week?: number; hours?: number; ot?: number; weeks?: number; half?: number };
export type Why = "trim" | "spread" | "clock" | "broke" | "all24" | "new" | "none" | "overtime" | "over" | "fine";
export type SRead = { acts: Act[]; /** low ends added up */ usd?: number; order?: number; ask?: number; people?: number; why: Why; ot?: number; /** its stock is on file, so what it buys was checked */ counted?: true; /** enough days of add-ons to say */ rated?: true };
type Did = { usd: number; lo: number; hi: number; n: number; stores: number | null };
export type Ans = { allowed: boolean; none?: boolean; made_at: string; food: { from: string; to: string }; labor: { from: string; to: string }; asks: { from: string; to: string; days: number }; past: { hours_cut?: Did; hours_added?: Did; overtime_cut?: Did; short_and_overtime?: Did }; stores: Record<string, SRead> };

const n0 = (v: number) => Math.round(v).toLocaleString("en-US"), n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ""), low = (t: string) => (/^(2%|French|American)/.test(t) ? t : t[0].toLowerCase() + t.slice(1));
export const md = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** Dollars an estimate deserves: "$40", "$880", "$4,700", "$12K" */
export const K = (v: number) => (v >= 9950 ? "$" + Math.round(v / 1000) + "K" : "$" + n0(v >= 1000 ? Math.round(v / 100) * 100 : Math.max(10, Math.round(v / 10) * 10)));
const clock = (h: number) => (h % 12 || 12) + (h % 24 < 12 ? " AM" : " PM");
/** "7 to 10 AM", "11 AM to 2 PM" */
export const hours = (a: number, z: number) => { const A = clock(a), Z = clock(z); return A.slice(-2) === Z.slice(-2) ? A.slice(0, -3) + " to " + Z : A + " to " + Z; };

/** What it buys now and what to try, in the shortest stretch that is a whole case less: a week when it takes two cases or more, else 4 weeks, else 13. Never rounds to less than it used */
export function amounts(a: Act): { now: string; next: string | null; per: string } {
  if (a.now_usd != null) return { now: "$" + n0(a.now_usd), next: "$" + n0(a.target_usd || 0), per: "a week" };
  const now = a.now || 0, at = (w: number, step: number): [number, number] => [Math.round((now * w) / step) * step, Math.max(Math.round(((a.target || 0) * w) / step) * step, Math.ceil(((a.used || 0) * w) / step - 1e-6) * step)], word = a.unit ? " " + a.unit : " cases";
  const tries: [number, number, string][] = now >= 2 ? [[1, a.unit ? 1 : 0.1, "a week"], [13, 1, "in 13 weeks"]] : [[4, 1, "in 4 weeks"], [13, 1, "in 13 weeks"]];
  for (const [w, step, per] of tries) { const [x, y] = at(w, step); if (a.mix ? x >= 1 || w === 13 : y < x - 1e-9 && (y >= 1 || w === 13 || (step < 1 && y > 0))) return { now: n1(x) + (x === 1 && !a.unit ? " case" : word), next: a.mix ? null : n1(y), per }; }
  const [x, y] = at(13, 1); return { now: n0(x) + word, next: a.mix ? null : n0(y), per: "in 13 weeks" };
}
/** The move, in the words of a to-do. The same from one day to the next, so a task is never added twice */
export function title(a: Act): string {
  if (a.kind === "order") return a.mix ? "Find out how " + low(a.name!) + (a.name!.endsWith("s") ? " are" : " is") + " rung up" : "Order " + (a.name!.endsWith("s") ? "fewer " : "less ") + low(a.name!);
  if (a.kind === "ask") return a.sure === "check" ? "Find out why so " + (a.what === "food" ? "little food sells" : "few donuts sell") : "Ask for " + (a.what === "food" ? "food" : "a donut") + " with each drink";
  return a.kind === "trim" ? "Trim the schedule" : "Spread the overtime";
}
/** The numbers of it, on one line */
export function line(a: Act): string {
  if (a.kind === "order") { const m = amounts(a); return a.mix ? "Buys about " + m.now + " " + m.per + ", rings up " + ((a.used || 0) < (a.now || 0) / 10 ? "almost none" : "under a third") : "About " + m.now + " " + m.per + " now, try " + m.next; }
  if (a.kind === "ask") return hours(a.from!, a.to!) + ": " + n0(a.rate!) + " of 100 drinks go with " + (a.what === "food" ? "food" : "a donut") + ". Stores like it: " + n0(a.like!);
  return a.kind === "trim" ? "About " + n0(a.hours_week!) + " hours a week less. It uses " + n0(a.hours!) + " now" : n0(a.ot!) + " hours a week. Move it to people under 40, same total";
}
export const worth = (a: Act): [string, string] => [K(a.usd) + (a.usd_high && K(a.usd_high) !== K(a.usd) ? " to " + K(a.usd_high) : ""), "a year"];
export const SURE: Record<Sure, string> = { measured: "Measured", estimated: "Estimated", check: "Worth checking" };

export type Words = { /** first step first */ steps: string[]; /** what nobody can see from here */ dont: string; dollars: string; sure: string; who: "manager" | "scheduler" };
const HABIT = "Stores that bought less before were back to the old order 12 weeks later. Look again then.";
export function words(a: Act, d: Ans): Words {
  if (a.kind === "order") {
    const m = amounts(a), it = low(a.name!), shelf = "Nobody can see the shelf from here. ", other = "Stock lent to another store, or sold under another button, looks the same as waste.";
    if (a.mix) return { who: "manager", steps: ["Ask how " + it + (it.endsWith("s") ? " are" : " is") + " rung up. Ring one, and see which button it lands on.", "If it is the right button, count what is thrown out or given away for a week.", "Leave the order alone until you know."], dont: shelf + "It could be sold under another button, given away or thrown out.", dollars: "What it pays a year for what is never rung up, past the middle store. It is only money back if it isn't being sold.", sure: "What was bought is on the bills. The register shows so little of it that the register is the likelier reason." };
    return { who: "manager", steps: ["For a week, check portions against the recipe and write down what is thrown out.", a.now_usd != null ? "Then cut the next order: about " + m.next + " a week, down from " + m.now + "." : "Then cut the next order: about " + m.next + " " + m.per + ", down from " + m.now + ".", HABIT],
      dont: shelf + other, dollars: a.now_usd != null ? "From the bacon finding: what it pays a year past the middle store of its state." : "What it pays a year past the middle store, from the smaller of two stretches.",
      sure: a.now_usd != null ? "This store's stock isn't on file. We held its bacon bills against two weeks of what it rang up." : (a.sure === "check" ? (a.mid! >= 40 ? "Most stores buy far more of this than they ring up, so the register may be missing some. " : "It is over in two stretches, but luck or an odd week could explain it. ") : "Over in two separate stretches. ") + "The register says it used about " + n0(a.used! * 13) + " " + (a.unit || "cases") + " in 13 weeks and it bought " + n0(a.now! * 13) + ". The middle store buys " + n0(a.mid!) + "% more than it uses, and we left it that much." };
  }
  if (a.kind === "ask") { const w = a.what === "food" ? "food" : "a donut", hr = hours(a.from!, a.to!);
    return { who: "manager", steps: [a.sure === "check" ? "Check first: is the oven working, is the whole menu on, and is food rung up at the register?" : "Listen at the window for ten minutes, " + hr + ". Does anyone ask?", "Ask one thing with every drink: " + (a.what === "food" ? "\"Hash browns or a sandwich with that?\"" : "\"Want a donut with that?\""), "Look again in four weeks: " + n0(a.like!) + " of 100 is what stores like it sell."], dont: "We can't tell whether anyone asks now, or whether its guests want less. Nobody has tried this as a test here yet.",
      dollars: "Kept after food cost. " + (a.usd_high ? "The low end is those three hours coming up to stores like it, about " + n1(a.more!) + " more a day. The high end is the whole day." : "If it came up to stores like it."), sure: "The register's count, " + md(d.asks.from) + " to " + md(d.asks.to) + ", next to the 12 stores nearest in visits. That it would rise by asking is our guess." }; }
  const added = d.past.hours_added, no = added ? " Adding hours isn't the answer: it was done " + added.n + " times here and lost about $" + n0(-added.usd) + " a day." : "";
  if (a.kind === "trim") { const c = d.past.hours_cut; return { who: "scheduler", steps: ["Ask first: does anyone clocked in here train, bake or cover for another store?", (a.ot ? "Start with the overtime, " + n0(a.ot) + " hours a week. " : "") + "Take half of it out of the next schedule, about " + n0(a.hours_week! / 2) + " hours, and the rest four weeks later.", "Stop if visits run 6% down for three weeks."], dont: "We can't see who the extra hours belong to. Training, baking or shared crew would look the same.",
      dollars: "After the sales you'd likely lose. Stores kept between 17 and 42 cents of each labor dollar they cut.", sure: "Over stores like it for two quarters running. " + (c ? "Stores cut hours " + c.n + " times and kept about $" + n0(c.usd) + " a day ($" + n0(c.lo) + " to $" + n0(c.hi) + "). " : "") + "Past 13 weeks we can't tell." }; }
  return { who: "scheduler", steps: ["See who works past 40 hours, and who has room under 40.", "On the next schedule, offer those shifts to the people with room. Same total hours, about " + n0(a.hours!) + " a week.", "Look again in eight weeks: overtime down, total hours no higher."], dont: "We can't see who wants more hours. If nobody has room, leave it: hiring and training aren't in the dollars.",
    dollars: "Each hour moved saves the extra half, about $" + n1(a.half!) + ". Where stores did this and kept total hours level, the labor bill fell about 2%, and 0.3% at the least.", sure: "Labor is at or under stores like it, with overtime in " + n0(a.weeks!) + " of the last 14 weeks. Only 7 stores have done it, but they agree." + no };
}
/** What we'd say about hours where there is no move. Adding hours is never one */
export function people(s: SRead, d: Ans): { t: string; s: string; wait?: boolean } | null {
  const add = d.past.hours_added, lost = add ? "adding hours lost about $" + n0(-add.usd) + " a day" : "adding hours hasn't paid";
  switch (s.why) {
    case "trim": case "spread": return null;
    case "clock": return { t: "No change to hours yet", s: "A manager clock here runs around the clock. Payroll has to say what it is first.", wait: true };
    case "broke": return { t: "No change to hours yet", s: "Sales broke away from the other stores. Find out why first.", wait: true };
    case "all24": return { t: "Leave the hours alone", s: "It is open 24 hours, and too few others are to hold it against." };
    case "new": return { t: "Leave the hours alone", s: "It opened under 78 weeks ago and is still settling." };
    case "overtime": return { t: "Leave the total hours alone", s: "But overtime runs " + n0(s.ot || 0) + " hours a week. Ask who works past 40, and why." };
    case "over": return { t: "Leave the hours alone for now", s: "Labor runs a little over stores like it, but not clearly enough to act on." };
    case "none": return { t: "We can't say on hours", s: "Too little labor is on file to hold it against others." };
    case "fine": return { t: "Leave the hours alone", s: "Nothing says it has too many. In past changes, " + lost + "." };
  }
}
/** What was looked at where there is no move at all */
export const looked = (s: SRead) => [s.counted ? "What it buys is close to what it rings up" : "Its stock isn't on file, so we couldn't check what it buys", s.rated ? "add-ons are about level with stores like it, or ahead" : "add-ons have too few days to judge"].join(". ").replace(/\. a/, ". A") + ".";

export const VIEWS = ["Everything", "Order less", "Ask for more", "People"] as const;
export type View = (typeof VIEWS)[number];
const IN: Record<View, Kind[]> = { Everything: ["order", "ask", "trim", "spread"], "Order less": ["order"], "Ask for more": ["ask"], People: ["trim", "spread"] };
export type Row = { code: string; /** low ends of what is in view */ usd: number; first: Act; n: number };
/** Every store with a move in this view, most dollars first */
export const rows = (d: Ans, v: View): Row[] => Object.entries(d.stores).flatMap(([code, s]) => { const L = s.acts.filter((a) => IN[v].includes(a.kind)); return L.length ? [{ code, usd: L.reduce((t, a) => t + a.usd, 0), first: L[0], n: L.length }] : []; }).sort((a, b) => b.usd - a.usd || a.code.localeCompare(b.code));
export const nothing = (d: Ans) => Object.entries(d.stores).filter(([, s]) => !s.acts.length).map(([c]) => c);
/** The move as a task on the to-do list */
export const task = (a: Act, d: Ans) => { const w = words(a, d); return { title: title(a), role: w.who, why: (line(a) + ". " + w.steps[0]).slice(0, 600) }; };
