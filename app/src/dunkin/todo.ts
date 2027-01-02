// To do: whose list a task is on, what comes first, and how it is said. What makes a task and what ends one is in the database (todo_found, todo_over) and nowhere else.
// No imports that run, so app/test/todo.test.ts can read this file as it is.
export type Role = "owner" | "scheduler" | "manager" | "office";
export type State = "new" | "doing" | "done" | "cant" | "later" | "closed";
/** [when, who, what, note] */
export type Log = [string, string, string, string | null];
export type Task = { id: string; rule: string | null; /** a row shared with Results */ finding?: boolean; /** a person took it on from Find money */ person?: boolean; codes: string[]; role: Role; /** nobody with this job is in the app, so it comes to the owner */ alone: boolean; title: string; why: string | null; usd: number | null; per: "year" | "week" | "once" | null; kind: "cost" | "sales" | "ask" | null; sure: string | null; sure_why: string | null; link: string | null; /** open questions to answer on the spot */ asks?: { id: number; q: string }[] | null; state: State; how: string | null; until: string | null; reason: string | null; due: string | null; made: string; by: string; updated: string; ended: string | null; ended_why: string | null; seen: boolean; log: Log[] | null };
export type Wait = { rule: string; codes: string[]; role: Role; title: string; usd: number | null; per: Task["per"]; kind: Task["kind"] };
export type Slot = { key: string; label: string; role: Role; /** 1 is Monday */ days: number[]; time: string | null; how: "data" | "typed" | "unknown"; basis: string | null; link: string | null; per_store: boolean; off: boolean; updated: string; ask: { id: number; q: string; state: string; answer: string | null } | null };
export type Rule = { rule: string; on: boolean; looks: string; ends: string; cap: number };
export type Todo = { allowed: boolean; today: string; me: { owner: boolean; job: Role; stores: string[] | null }; on: boolean; run: { day: string; at: string; made: number; ended: number } | null; here: Partial<Record<Role, number>>; tasks: Task[]; waiting: Wait[]; week: Slot[]; /** [routine, day, store or "", id] */ ticks: [string, string, string, number][]; trucks: { to: string; rows: [string, number[], number][] } | null; rules: Rule[] };
/** Whose list is on screen. store: for a store manager */
export type As = { role: Role; store?: string };

export const ROLE: Record<Role, string> = { owner: "Owner", manager: "Store manager", scheduler: "Scheduler", office: "Office" };
export const FOR: Record<Role, string> = { owner: "you", manager: "the store manager", scheduler: "whoever makes the schedule", office: "the office" };
export const DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** What the button to the right page says */
export const OPEN: Record<string, string> = { clock: "See the clock", labor: "See the hours", visits: "See the hours", food: "See food cost", dcp: "See the bills", questions: "Answer them", overtime: "See overtime", munchkins: "See the order", reviews: "Write the replies", schedule: "Open the schedule" };
/** One tap each: why it can't be done. The last one opens a box to type in */
export const REASONS = ["The number is wrong", "Tried it, didn't work", "Needs somebody else", "Doesn't fit this store"];

const MS = 864e5, T = (d: string) => Date.parse(d.slice(0, 10) + "T12:00:00Z");
export const add = (d: string, n: number) => new Date(T(d) + n * MS).toISOString().slice(0, 10);
export const gap = (a: string, b: string) => Math.round((T(b) - T(a)) / MS);
/** 1 is Monday, 7 is Sunday */
export const dow = (d: string) => ((new Date(T(d)).getUTCDay() + 6) % 7) + 1;
const short = (d: string) => new Date(T(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const open = (t: Task) => t.state === "new" || t.state === "doing";
export const late = (t: Task, today: string) => open(t) && !!t.due && t.due < today;
/** "Today", "Tomorrow", "Thursday", "Jan 14", "2 days late" */
export function dueWords(t: Task, today: string): string {
  if (!t.due) return ""; const n = gap(today, t.due);
  return n < 0 ? (n === -1 ? "1 day late" : -n + " days late") : n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? DAY[dow(t.due) - 1] : short(t.due);
}
/** Late first, then what is due today, then as the database has it: biggest first */
export function inOrder(L: Task[], today: string): Task[] { const r = (t: Task) => (late(t, today) ? 0 : t.due === today ? 1 : 2); return L.map((t, i) => ({ t, i })).sort((a, b) => r(a.t) - r(b.t) || a.i - b.i).map((x) => x.t); }
/** Somebody other than the one looking said it can't be done */
const theirs = (t: Task) => { const l = [...(t.log || [])].reverse().find((x) => x[2] === "Can't"); return !!l && l[1] !== "You"; };

export type List = { /** what this person has to do, in order */ needs: Task[]; /** somebody is on it, or has it and it isn't late */ moving: Task[]; /** put off, with a day */ later: Task[]; ended: Task[]; waiting: Wait[] };
/** One person's list. The owner gets their own, what nobody else is there to take, what is late at anybody, and what somebody couldn't do. What is moving is kept apart */
export function listFor(d: Todo, as: As): List {
  const own = as.role === "owner", at = (codes: string[]) => !as.store || codes.includes(as.store), mine = (r: Role, codes: string[]) => r === as.role && (as.role !== "manager" || at(codes)), L = own ? d.tasks : d.tasks.filter((t) => mine(t.role, t.codes));
  const yours = (t: Task) => !own || t.role === "owner" || t.alone, need = (t: Task) => (t.state === "new" && yours(t)) || late(t, d.today) || (own && t.state === "cant" && !t.seen && theirs(t));
  return { needs: inOrder(L.filter(need), d.today), moving: L.filter((t) => open(t) && !need(t)), later: L.filter((t) => t.state === "later").sort((a, b) => ((a.until || "") < (b.until || "") ? -1 : 1)), ended: L.filter((t) => (t.state === "done" || t.state === "closed" || t.state === "cant") && !need(t)).sort((a, b) => ((a.ended || "") > (b.ended || "") ? -1 : 1)), waiting: own ? d.waiting : d.waiting.filter((w) => mine(w.role, w.codes)) };
}
/** How a task that is over is said. What came right by itself is nobody's win */
export const overWords = (t: Task) => (t.state === "done" ? "Done" : t.state === "cant" ? "Can't: " + (t.reason || "no reason given") : t.how === "came_right" ? "Fixed itself. " + (t.ended_why || "") : t.ended_why || "Over");
const kUsd = (v: number) => (v >= 99500 ? "$" + Math.round(v / 1000) + "K" : v >= 1000 ? "$" + (v / 1000).toFixed(1).replace(/\.0$/, "") + "K" : "$" + Math.round(v));
/** ["$2.7K", "a year"]. Money to ask about is never called a gain */
export const worth = (t: Pick<Task, "usd" | "per" | "kind">): [string, string] | null => (t.usd == null ? null : [kUsd(t.usd), t.kind === "ask" ? "to ask about" : t.kind === "sales" ? "sales a year" : t.per === "week" ? "this week" : t.per === "once" ? "once" : "a year"]);
/** The store it is at, said by name: one, a few by number, or every store */
export const where = (codes: string[], name: (c: string) => string) => (!codes.length ? "All stores" : codes.length === 1 ? name(codes[0]) : codes.length === 2 ? name(codes[0]) + " and " + name(codes[1]) : codes.length + " stores");

/** A question that a Yes or a No answers */
export const yesNo = (q: string) => /^(Does|Do|Is|Are|Can|Could|Did|Has|Have)\b/.test(q) && !/ or /.test(q);
/** Put off until: the choices, one tap each */
export function laters(today: string): { l: string; d: string }[] { const mon = add(today, 8 - dow(today)); return [{ l: "Tomorrow", d: add(today, 1) }, { l: "Monday", d: mon }, { l: "In two weeks", d: add(today, 14) }, { l: "In a month", d: add(today, 30) }].filter((x, i, L) => L.findIndex((y) => y.d === x.d) === i); }
/** What puts a task back to how it was */
export function back(t: Task): Record<string, unknown> { return t.state === "later" && t.until ? { state: "later", until: t.until } : t.state === "cant" ? { state: "cant", reason: t.reason } : { state: t.state === "closed" ? "new" : t.state }; }

/** The routine on a day, for one job: what is due, and if it is ticked */
export type Today = { s: Slot; done: boolean };
export function routine(d: Todo, as: As, day: string): Today[] {
  const w = dow(day), code = as.role === "manager" ? as.store || "" : "";
  return d.week.filter((s) => !s.off && s.role === as.role && (s.per_store ? !!code && !!d.trucks?.rows.find((r) => r[0] === code)?.[1].includes(w) : s.days.includes(w)) && (as.role !== "manager" || !!code)).map((s) => ({ s, done: d.ticks.some((k) => k[0] === s.key && k[1] === day && k[2] === code) }));
}
/** Stores whose truck comes on that weekday */
export const trucksOn = (d: Todo, w: number, only?: string[]) => (d.trucks?.rows || []).filter((r) => r[1].includes(w) && (!only || only.includes(r[0]))).map((r) => r[0]);
/** "15:00" is "3 PM" */
export const clock = (t: string | null) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
export const blanks = (d: Todo) => d.week.filter((s) => !s.off && s.how === "unknown");

/** The morning message: what it would say to this person. Nothing sends it. Five lines at the most, then how many more */
export function morning(d: Todo, as: As, name: (c: string) => string): { subject: string; lines: string[] } | null {
  const L = listFor(d, as).needs, R = routine(d, as, d.today).filter((x) => !x.done); if (!L.length && !R.length) return null;
  const n = L.filter((t) => late(t, d.today)).length, first = L.slice(0, 5), due = L.filter((t) => t.due === d.today).length;
  return { subject: (L.length ? L.length + (L.length === 1 ? " thing needs you" : " things need you") : "Today's routine") + (n ? ", " + n + " late" : due ? ", " + due + " today" : ""), lines: [...R.map((x) => "Today: " + x.s.label + (x.s.time ? " by " + clock(x.s.time) : "")), ...first.map((t, i) => i + 1 + ". " + (t.codes.length ? where(t.codes, name) + ": " : "") + t.title + ". " + (late(t, d.today) ? dueWords(t, d.today).replace(/^./, (x) => x.toUpperCase()) : "By " + dueWords(t, d.today).replace(/^T(oday|omorrow)/, "t$1")) + "."), ...(L.length > 5 ? ["And " + (L.length - 5) + " more on your list."] : [])] };
}
/** One task as plain text, to paste in a message to whoever does it */
export const asText = (t: Task, name: (c: string) => string) => [t.codes.length > 2 ? t.codes.map(name).join(", ") : where(t.codes, name), t.title + ".", ...(t.asks || []).map((a) => a.q), t.why || "", t.due ? "By " + DAY[dow(t.due) - 1] + ", " + short(t.due) + "." : ""].filter(Boolean).join("\n");
export const FAIL: Record<string, string> = { reason: "Pick a reason first.", until: "Pick a day after today.", date: "Pick a day from today on.", changed: "Someone else just changed this one. Here is theirs.", gone: "That one isn't on your list any more.", already: "The same thing is on the list again already.", owner: "Only an owner can do that.", title: "Say what to do, in a few words.", stores: "One of those stores isn't on file.", label: "Give it a name first.", days: "Pick at least one day.", time: "That time doesn't work.", long: "That note is too long." };
