// What to fix, from a store's Google reviews: the words for what dunkin_review_acts() hands back. Every count and rule is in supabase/migrations/20270106100000_review_acts.sql and nowhere else.
// The steps are fixed words, one set for each topic: no model reads a review or writes a step. Nobody is ever named, counted or ranked here: a store and a shift, never a person.
// DO is the one place the steps are written. tools/review_steps_sql.ts copies them into the database function review_steps(), for anything that reads the actions as plain fields; the test checks they agree.
import { TOPICS } from "./topics.ts";
type N = number;
export type St = "new" | "worse" | "same" | "better";
export type Act = { k: string; /** complaints in the last 7 days, the last 30, the 30 before, and the 90 before those 30 */ c7: N; c: N; m: N; p: N; /** two or more in 30 days, or one and three or more in 120. Without it, it is one complaint and no pattern */ clear?: true; st?: St; /** stores with fewer of these in the same days */ less: N };
/** says: the guest names somebody, or says what job it was. Which words, only the review itself shows */
export type Said = { id: string; /** in the store's own time, "2030-01-05T18:20" */ at: string; says?: "name" | "job" };
export type SActs = { read: string; n7: N; l7: N; n30: N; l30: N; w30: N; g90: N; acts: Act[]; praise?: [string, N]; talk?: { n: N; n90: N; rows: Said[] }; said?: Said[]; week?: { k: string; n: N; of: N; since: N; kept: boolean }; month?: { k: string; n: N; of: N; now: N; st: St; kept: boolean } };
export type Ans = { allowed: boolean; none?: boolean; day: string; made_at: string; /** stores read, which a store is held against */ of: N; mid: Record<string, N>; mid_people: [N, N]; kept_from: string | null; left_out?: string[]; stores: Record<string, SActs>; /** Sundays of its saved schedules that hold one of the reviews about people */ sched?: string[] };

export const addDay = (d: string, n: N) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const md = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** "Dec 4 to Jan 2": the last n days */
export const daysTo = (day: string, n: N) => md(addDay(day, 1 - n)) + " to " + md(day);
const s1 = (n: N, w: string) => n + " " + w + (n === 1 ? "" : "s"), none = (n: N) => (n ? String(Math.round(n * 10) / 10) : "none");

export type Do = { /** a few words for a filter */ short: string; /** the to-do. No numbers in it, so it is the same from one day to the next and is never added twice */ title: string; steps: string[] };
export const DO: Record<string, Do> = {
  people: { short: "People", title: "Talk to the crew about how guests are treated", steps: ["Read the reviews first. Then ask the shift what happened, before you say what you think.", "Agree on three things with everyone: look up and say hello, say how long it will take, say thank you.", "Work the counter or the window yourself for 15 minutes at the time of day these were written. Tell people what they did well, too."] },
  wait: { short: "Waiting", title: "Cut the wait in the busiest hour", steps: ["In the busiest hour, time ten guests from order to hand-off. Write it down.", "See where they stand still: the speaker, the drinks or the oven. For that hour, move one person there from a quieter job. Same total hours.", "Before the rush, fill cups, lids, ice and bagels. If it will be long, say so right away."] },
  order: { short: "Wrong orders", title: "Check every order before it goes out", steps: ["Read every order back, with size, milk and sugar.", "Before the bag is handed over, one person looks inside and counts it against the ticket.", "For a week, write down each order that comes back and what was wrong. Start with what comes up most."] },
  food: { short: "Food", title: "Stop stale, cold or burnt food", steps: ["At open, mid-morning and 2 PM, check the times in the case and the warmer. Take out what is past its time.", "Run one sandwich through the oven and check the middle is hot. If it burns, clean the oven and check its setting.", "In slow hours, toast and heat to order, not ahead."] },
  drink: { short: "Drinks", title: "Taste and measure the drinks", steps: ["Taste one hot and one iced coffee at open and at 2 PM.", "Watch five drinks being made against the recipe card: ice, sugar, swirls and shots.", "Put out fresh coffee on time, and clean the brewers and the ice bin every night."] },
  out: { short: "Out of items", title: "Find out what runs out, and when", steps: ["For a week, write down what runs out and at what time.", "For each one, ask: was too little ordered, or was it baked or thawed too late?", "Change the order or the bake time for that item only, not the whole order."] },
  money: { short: "Charges", title: "Go over charges and refunds", steps: ["Check that the menu boards match the register, extras too.", "Where a guest gives the day, look the sale up at the register and see what was charged.", "Make sure someone on every shift can fix a charge on the spot, and that guests are offered a receipt."] },
  app: { short: "App", title: "Get app orders right and on time", steps: ["Place a mobile order yourself. Time it, and see what goes wrong.", "At the start of each shift, check that app orders come through and someone is watching for them.", "Keep one place for app orders, names facing out. Turn off an item in the app when it runs out."] },
  clean: { short: "Clean", title: "Walk the store the way a guest does", steps: ["Walk in like a guest: lot, door, tables, floor, restroom, counter. Write down what you see.", "On every shift, have someone check the restroom and the lobby every two hours.", "Look again at the time of day these were written."] },
  hours: { short: "Closed", title: "Be open when Google says the store is open", steps: ["Check that the hours on Google, in the app and on the door say the same.", "Look at the first and last sale on those days: did it open late or close early?", "If only the drive-thru is open, or you have to close, put it on the door and on Google that day."] },
};
export const lowOf = (k: string) => TOPICS.find((t) => t.k === k)?.low || k, highOf = (k: string) => TOPICS.find((t) => t.k === k)?.high || k;
export const lower = (t: string) => t[0].toLowerCase() + t.slice(1);
export const ST: Record<St, string> = { new: "New this month", worse: "Worse than before", same: "No clear change", better: "Better than before" };

/** Fewer reviews than this in a week say nothing by themselves */
export const FEW = 5, MOST = 3;
/** The card's first line for each view */
export const headline = (s: SActs, week: boolean): string => { const a = week ? weekActs(s)[0] : s.acts.find((x) => x.clear); return week ? (a ? "Read what came in this week" : s.n7 ? "No clear complaint this week" : "No new reviews this week") : a ? "Start with " + lower(lowOf(a.k)) : s.acts.length ? "Nothing clear to fix yet" : s.l30 ? "Low stars, but no clear reason" : "Nothing to fix from reviews"; };
export const counted = (s: SActs, week: boolean) => { const n = week ? s.n7 : s.n30, l = week ? s.l7 : s.l30; return !n ? "no reviews" : n === 1 ? "1 review, with " + (l ? "1 or 2 stars" : "3 stars or more") : n + " reviews, " + (l || "none") + " with 1 or 2 stars"; };
/** The line under a complaint: against its own 3 months before, and the middle store */
export const against = (a: Act, mid: N) => (a.p ? a.p + " in the 3 months before" : "None in the 3 months before") + ". Middle store: " + none(mid);
/** Where it stands among the stores, in words */
export const standing = (a: Act, of: N) => (a.less >= of - 1 ? "No other store has as many this month." : a.less > of / 2 ? "More than " + a.less + " of " + of + " stores this month." : "Many stores have as many this month.");
export const clears = (s: SActs) => s.acts.filter((a) => a.clear).slice(0, MOST);
export const singles = (s: SActs) => s.acts.filter((a) => !a.clear);
/** What came in this week, most first */
export const weekActs = (s: SActs) => s.acts.filter((a) => a.c7 > 0).sort((a, b) => b.c7 - a.c7 || b.c - a.c).slice(0, MOST);
export const weekLine = (a: Act) => (a.clear ? "On the month's list too: " + a.c + " in 30 days" : "The only one in 30 days, so not a pattern yet");

/** When it was written, in words a schedule is read by */
export const partOf = (at: string) => { const h = Number(at.slice(11, 13)); return h < 5 ? "overnight" : h < 11 ? "morning" : h < 14 ? "midday" : h < 17 ? "afternoon" : h < 21 ? "evening" : "late evening"; };
export const writtenOn = (at: string) => new Date(at.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) + ", " + partOf(at);
/** "3 of 5 were written in the evening", only when three or more and more than half agree */
export function together(rows: Said[]): string | null { const c = new Map<string, N>(); for (const r of rows) c.set(partOf(r.at), (c.get(partOf(r.at)) || 0) + 1); const [k, n] = [...c].sort((a, b) => b[1] - a[1])[0] || ["", 0]; return n >= 3 && n > rows.length / 2 ? (n === rows.length ? "All " + n : n + " of " + rows.length) + " were written " + (k === "overnight" ? k : k === "midday" ? "around midday" : "in the " + k) + "." : null; }
export const SAYS = { name: "A guest names someone: read it", job: "A guest says what job it was: read it" } as const;
/** Flagged ones first, then the newest */
export const readFirst = (rows: Said[]) => { const w = (r: Said) => (r.says === "name" ? 0 : r.says ? 1 : 2); return rows.slice().sort((a, b) => w(a) - w(b) || b.at.localeCompare(a.at)); };
export const FAIR = ["This is the guest's side. Ask for the crew's side first.", "One review isn't proof, and most guests never write one.", "Talk to the whole shift before you talk to one person.", "Nothing here is a reason to discipline anyone by itself."];

/** A week ago's first thing to fix, and what has come in since */
export const weekSay = (w: NonNullable<SActs["week"]>, n7: N) => (w.since ? s1(w.since, "new complaint") + " since, in " + s1(n7, "review") : n7 ? "No new complaint since, in " + s1(n7, "review") : "No reviews since, so we can't tell yet");
export const monthSay = (m: NonNullable<SActs["month"]>) => m.n + " in 30 days then, " + none(m.now) + " in the last 30";
export const MOVE: Record<St, string> = { better: "Better", worse: "Worse", same: "No clear change", new: "New" };

export type Row = { code: string; a: Act; of: N; more: N };
/** Every store with something clear, most complaints first. k: only this topic */
export const rows = (d: Ans, k = ""): Row[] => Object.entries(d.stores).flatMap(([code, s]) => { const L = s.acts.filter((a) => a.clear), a = k ? L.find((x) => x.k === k) : L[0]; return a ? [{ code, a, of: s.n30, more: L.length - 1 }] : []; }).sort((x, y) => y.a.c - x.a.c || y.a.p - x.a.p || x.code.localeCompare(y.code));
export const topicsIn = (d: Ans): { k: string; n: N }[] => Object.keys(DO).map((k) => ({ k, n: rows(d, k).length })).filter((t) => t.n).sort((a, b) => b.n - a.n);
export type Check = { code: string; k: string; say: string; /** what it is called in a tile */ at: string; bad: boolean };
export const WEEK = ["Still coming", "None since", "No reviews since"], MONTH = ["Worse", "No clear change", "Better"];
/** Last week's or last month's first thing to fix, the ones that didn't improve first */
export function checks(d: Ans, week: boolean): Check[] {
  const order = week ? WEEK : MONTH;
  return Object.entries(d.stores).flatMap(([code, s]): Check[] => (week ? (s.week ? [{ code, k: s.week.k, say: weekSay(s.week, s.n7), at: s.week.since ? WEEK[0] : s.n7 ? WEEK[1] : WEEK[2], bad: s.week.since > 0 }] : []) : s.month ? [{ code, k: s.month.k, say: monthSay(s.month), at: MOVE[s.month.st], bad: s.month.st === "worse" }] : [])).sort((a, b) => order.indexOf(a.at) - order.indexOf(b.at) || a.code.localeCompare(b.code));
}
/** The move as a task on the to-do list */
export const task = (a: Act, s: SActs, day: string) => ({ title: DO[a.k].title, role: "manager" as const, why: (lowOf(a.k) + ": " + a.c + " of " + s1(s.n30, "Google review") + ", " + daysTo(day, 30) + ". " + DO[a.k].steps[0]).slice(0, 600) });
