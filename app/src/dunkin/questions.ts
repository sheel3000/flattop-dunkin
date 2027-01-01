// Questions to ask: their shape, the words around them, the plain text to copy, and the one piece of math: hours somebody told us belong to other stores,
// taken out of a store's labor. The labor tables are never touched. Everything here is pure, so app/test/questions.test.ts can check it.

export type QState = "open" | "asked" | "answered";
export type Q = { id: number; kind: string; stores: string[]; question: string; why: string | null; /** what is on file right now, in one sentence */ number: string | null; usd: number | null; who: string | null; state: QState; answer: string | null; /** hours a week that belong to other stores */ hours: number | null; hours_kind: HoursKind | null; /** the payroll question: what was said, store by store. Anything but "paid" keeps the clock out of labor */ paid?: Record<string, "paid" | "not_paid"> | null; clock?: boolean; away: boolean; added: string; asked: string | null; answered: string | null; /** who typed the answer */ by: string; updated: string; /** newest first: when, who, what, the answer it had before */ log: [string, string, string, string | null][] };
export type HoursKind = "manager" | "trainer" | "shared" | "other";
/** Labor on file for a store, a day, over the days the labor finding counts. over: dollars a day over stores with the same visits, when it is listed */
export type OnFile = { days: number; cost: number; hours: number; net: number; over: number | null };
export type QList = { rows: Q[]; labor: Record<string, OnFile>; from: string | null; to: string | null };

export const KIND: Record<string, string> = { labor: "Labor", hour: "Opening hours", visits: "Visits", opened: "New stores nearby", broke: "Sales that fell away", fees: "Kitchen fees", bacon: "Bacon", prices: "Menu prices", munchkins: "Munchkins", cash: "Cash", food: "Food cost", donuts: "Donuts", delivery: "Delivery apps", offers: "Offers", bills: "Bills", data: "Data and logins", other: "Other" };
export const HOURS: Record<HoursKind, string> = { manager: "Floating manager", trainer: "Trainer", shared: "Office or shared crew", other: "Other" };
export const STATES: Record<QState, string> = { open: "Open", asked: "Asked", answered: "Answered" };
/** Open first, then asked, then answered; most dollars first inside each, then the order they were added */
export const order = (a: Q, b: Q) => { const r = { open: 0, asked: 1, answered: 2 }; return r[a.state] - r[b.state] || (b.usd || 0) - (a.usd || 0) || a.id - b.id; };

// ---- the one helper: what is left of a store's labor once the hours that belong elsewhere are out
export type Lent = { /** hours a week, every answer for this store together */ hours: number; kinds: HoursKind[]; /** the newest of those answers */ when: string; by: string; /** the store's own average pay an hour */ pay: number; /** dollars a day that belong elsewhere */ day: number; /** labor a day, as on file and after */ cost: number; after: number; /** share of sales, as on file and after */ pct: number | null; pctAfter: number | null; /** dollars a day over stores with the same visits, as on file and after. Null when the store isn't on that list */ over: number | null; left: number | null; /** the hours cover all of it */ all: boolean };
/** Null when nobody has told us any hours for this store: then nothing on a page changes. Any page with a store's labor a day can use it */
export function lent(code: string, rows: Q[], f: OnFile | undefined): Lent | null {
  const L = rows.filter((q) => q.kind === "labor" && q.state === "answered" && !q.away && q.stores.length === 1 && q.stores[0] === code && q.hours != null && q.hours > 0);
  if (!L.length || !f || !(f.hours > 0) || !(f.cost > 0)) return null;
  const last = L.slice().sort((a, b) => (b.answered || "").localeCompare(a.answered || ""))[0], told = L.reduce((t, q) => t + q.hours!, 0), hours = Math.min(told, f.hours * 7), pay = f.cost / f.hours, day = (hours / 7) * pay, after = f.cost - day, over = f.over;
  return { hours, kinds: [...new Set(L.map((q) => q.hours_kind!))], when: last.answered || "", by: last.by, pay, day, cost: f.cost, after, pct: f.net > 0 ? (100 * f.cost) / f.net : null, pctAfter: f.net > 0 ? (100 * after) / f.net : null, over, left: over == null ? null : Math.max(0, over - day), all: over != null && day >= over };
}

// ---- the payroll question: paid or not, store by store
export type PaidPick = "Don't know" | "Paid" | "Not paid";
const AUTO = /^(Not paid|Paid) at .+$/;
/** The words kept as the answer when only the choices were made. An earlier one of these is dropped, so it can't contradict a new choice */
export function paidAnswer(typed: string, pick: Record<string, PaidPick>, name: (code: string) => string): { answer: string; paid: Record<string, "paid" | "not_paid"> } {
  const E = Object.entries(pick).filter(([, v]) => v !== "Don't know"), text = AUTO.test(typed.trim()) ? "" : typed.trim();
  return { answer: text || E.map(([c, v]) => v + " at " + name(c)).join(". "), paid: Object.fromEntries(E.map(([c, v]) => [c, v === "Paid" ? "paid" as const : "not_paid" as const])) };
}
export const typedOnly = (t: string) => (AUTO.test(t.trim()) ? "" : t);

// ---- the list as plain text, to paste into a message or read out on a call
export function plain(rows: Q[], name: (code: string) => string, day: string): string {
  const L = rows.filter((q) => q.state === "open" && !q.away).sort(order), out = ["Questions to ask, " + day, ""]; let n = 0;
  for (const k of [...new Set(L.map((q) => q.kind))]) {
    out.push((KIND[k] || "Other").toUpperCase());
    // the same question at several stores is asked once, with its stores under it
    const same = new Map<string, Q[]>(); for (const q of L.filter((x) => x.kind === k)) same.set(q.question, (same.get(q.question) || []).concat(q));
    for (const [t, qs] of same) {
      out.push(++n + ". " + t);
      for (const q of qs) { const where = q.stores.length ? (q.stores.length > 4 ? q.stores.length + " stores: " : "") + q.stores.map(name).join("; ") : ""; if (where) out.push("   " + where); if (q.number) out.push("   " + (where ? "  " : "") + q.number + "."); if (q.who) out.push("   Who could answer: " + q.who); }
    }
    out.push("");
  }
  return out.join("\n").trim() + "\n";
}

// ---- what the data itself says about a store over on labor
export type Sign = { code: string; group: string; days: number; hours: number; usual_hours: number; by_day: number[] | null; people: number; usual_people: number; pay: number; pay_mid: number; ot: number; ot_mid: number; open: number | null; open_mid: number | null; shut: number; shut_last: string | null; full: number; near: number; near_over: number | null; looks: "clock" | "night" | "pay" | "mixed" | "block" | "crew" };
/** In a few words, and then in one line. Always shown after "Looks like", never as a fact */
export const LOOKS: Record<Sign["looks"], [string, string]> = {
  clock: ["a clock-in left running", "The clock shows whole 24-hour days. Ask about this one first."],
  night: ["an overnight crew", "It sells all night and most stores don't, so it needs more hours."],
  pay: ["higher pay, not more hours", "Managers on the clock would look like this."],
  mixed: ["more hours at higher pay", "Managers or trainers on the clock would look like this."],
  block: ["a fixed block of extra hours", "The same extra every day, at a bit higher pay. Shared people would look like this."],
  crew: ["more crew on each shift", "Pay an hour is near the middle store, which fits crew hours."],
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], c2 = (n: number) => "$" + n.toFixed(2), h1 = (n: number) => (Math.round(n * 10) / 10).toString();
/** What it rests on, strongest first: a label and its numbers */
export function evidence(s: Sign): [string, string][] {
  const x = s.hours - s.usual_hours, d = s.by_day && s.by_day.length === 7 ? s.by_day : null, lo = d ? Math.min(...d) : 0, hi = d ? Math.max(...d) : 0, out: [string, string][] = [];
  if (s.full > 1) out.push(["Whole days of overtime", "A full 24 hours (clocked as 23.98) on " + s.full + " of " + s.days + " days"]);
  if (s.shut > 1) out.push(["Hours while shut", "20 or more on " + s.shut + " days with almost no sales"]);
  out.push(["Hours a day", h1(s.hours) + ", usual " + h1(s.usual_hours)]);
  if (d && x > 2) out.push(["Extra by weekday", h1(lo) + " on " + DAYS[d.indexOf(lo)] + " to " + h1(hi) + " on " + DAYS[d.indexOf(hi)]]);
  out.push(["Pay an hour, before overtime", c2(s.pay) + ", middle store " + c2(s.pay_mid)]);
  out.push(["People a day", h1(s.people) + ", usual " + h1(s.usual_people)]);
  if (s.ot_mid > 0) out.push(["Overtime", Math.round(s.ot) + "% of hours, middle store " + Math.round(s.ot_mid) + "%"]);
  if (s.open != null && s.open_mid != null && Math.abs(s.open - s.open_mid) >= 2) out.push(["Hours with sales", h1(s.open) + " a day, middle store " + h1(s.open_mid)]);
  if (s.near && s.near_over != null) out.push(["Sister stores within 8 miles", s.near + (s.near === 1 ? " store" : " stores") + ", $" + Math.abs(Math.round(s.near_over)).toLocaleString("en-US") + " a day " + (s.near_over < 0 ? "under" : "over") + " usual together"]);
  return out;
}
