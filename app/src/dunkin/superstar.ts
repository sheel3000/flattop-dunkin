// Superstar stores: the types and the words for what dunkin_superstar() hands back. What makes an area "in shape", every number and every sentence about a store are in the database (star_make, star_words) and nowhere else,
// so a page, a print and a text say the same. No imports that run, so app/test/superstar.test.ts can read this file as it is. Stores are counted here, never people.
export type Area = "labor" | "sales" | "reviews" | "ordering" | "waste";
export type State = "ok" | "one" | "work" | "cant";
export type Role = "manager" | "scheduler" | "district" | "owner";
/** [when, who, what, note, from where, the number then] */
export type Log = [string, string, string, string | null, string | null, string | null];
type Look = { on: string; v: "there" | "moved" | "still" | "none"; /** the number in words */ say?: string };
export type Action = { id: number; code: string; area: Area; kind: string; title: string; line?: string; why?: string; how: string[]; dont?: string; dollars?: string; sure?: "measured" | "estimated" | "check"; sure_why?: string; /** a year */ usd?: number; usd_high?: number; role: Role; /** it counts against the area. Left out: worth checking */ counts: boolean;
  state: "open" | "on" | "done" | "cant" | "over"; reason?: string; due: string; made: string; given?: string; given_to?: Role; seen?: string; answered?: string; done?: string; again?: number; question?: string; /** the number when it began, and where it should get to */ was?: string; goal?: string; two?: Look; four?: Look; /** the two days the number is looked at */ looks?: [string, string]; ended?: string; ended_why?: string; log?: Log[] };
export type Plan = { allowed: boolean; none?: boolean; why?: string; role: string; code: string; name: string; tz: string; ok: number; cant: number; areas: Record<Area, { s: State; n: number; say: string; num?: number; unit?: string }>; actions: Action[]; text: string; day: string; days: Record<string, unknown>; marks: Marks; made_at: string; /** [week, areas in shape] */ weeks: [string, number][] };
export type Marks = { stars: number; donuts: number; munchkins: number; food: number; on: string };
export type Row = { ok: number; cant?: number; star?: true; areas: Record<Area, [State, string]>; /** the first thing to do in an area */ top?: Partial<Record<Area, [string, string | null, number | null, number | null]>> };
/** [week, stores with all five, stores, stores by how many areas are in shape (0 to 5), stores in shape by area] */
export type Week = [string, number, number, number[], Record<Area, number>];
export type Settings = { sending: boolean; remind_days: number; up_days: number; owner_days: number; quiet_from: string; quiet_to: string; week_cap: number; updated_at: string };
export type Group = { allowed: boolean; none?: boolean; role: string; stores: Record<string, Row>; five: number; star: number; day: string; days: Record<string, unknown>; marks: Marks; made_at: string; weeks: Week[]; settings: Settings; asks: Action[]; told: Action[]; count: { open: number; given: number; on: number; done: number; moved: number; still: number } };
export type Msg = { kind: "daily" | "weekly" | "monthly" | "reminder" | "escalation"; code: string | null; to: Role; body: string; n?: number; because: string; at: string; tz: string };
export type Msgs = { allowed: boolean; sending: boolean; monday: string; today: string; rows: Msg[]; daily: Msg[]; held: number; sent: number };

export const AREAS: Area[] = ["labor", "sales", "reviews", "ordering", "waste"];
export const NAME: Record<Area, string> = { labor: "Labor", sales: "Sales", reviews: "Reviews", ordering: "Ordering", waste: "Waste" };
export const SAY: Record<State, string> = { ok: "In shape", one: "One thing to fix", work: "Needs work", cant: "Can't tell yet" };
export const WHO: Record<Role, string> = { manager: "the store manager", scheduler: "whoever makes the schedule", district: "the district person", owner: "you" };
export const SURE = { measured: "Measured", estimated: "Estimated", check: "Worth checking" } as const;
/** What makes an area in shape, said once for everybody */
export const RULES = (m: Marks): [string, string][] => [
  ["Labor", "Not on the trim list, and no steady overtime: under 20 hours a week, or not six weeks running."],
  ["Sales", "Level with a year ago or up, over the last four whole weeks. And about as many drinks leave with food or a donut as at the 12 stores nearest in visits."],
  ["Reviews", m.stars + " stars or more over six months, and no pile of complaints about one thing. Half the stores reach " + m.stars + "."],
  ["Ordering", "Food bought at 28% of sales or less, and no coffee, syrup, cups or bottles bought well past what the register used."],
  ["Waste", "Of 100 that came, " + m.donuts + " donuts and " + m.munchkins + " Munchkins rung up, as half the stores do. And no milk, bread or hot food bought well past what was used. Nobody counts waste, so this is the most it could be."],
  ["One or two", "One clear thing open is \"one thing to fix\". Two or more is \"needs work\". Something only worth checking never counts."],
  ["The marks stay put", "They are where the middle store stood on " + md(m.on) + ". If they moved with the stores, half would always be under."],
  ["Superstar", "All five in shape, four weeks in a row."]];
export const md = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const day = (t: string) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
const K = (v: number) => (v >= 9950 ? "$" + Math.round(v / 1000) + "K" : "$" + Math.round(v >= 1000 ? Math.round(v / 100) * 100 : Math.max(10, Math.round(v / 10) * 10)).toLocaleString("en-US"));
/** ["$5,400 to $12K", "a year"]. Lost sales are said as sales, and the most it could be says so */
export function worth(a: Pick<Action, "usd" | "usd_high" | "kind">): [string, string] | null {
  const lo = a.usd, hi = a.usd_high; if (!lo && !hi) return null;
  if (a.kind === "visits" || a.kind === "check") return [K(hi!), "sales a year"]; if (!lo) return ["Up to " + K(hi!), "a year"];
  return [K(lo) + (hi && K(hi) !== K(lo) ? " to " + K(hi) : ""), "a year"];
}
const RANK: Record<State, number> = { work: 0, one: 1, cant: 2, ok: 3 };
/** An action somebody still has to do something about */
export const live = (a: Action) => !a.ended;
/** The five areas, worst first. In each: what counts, biggest first, then what is only worth checking */
export const order = (p: Plan): { k: Area; s: State; say: string; acts: Action[]; maybe: Action[] }[] => AREAS.map((k) => ({ k, s: p.areas[k].s, say: p.areas[k].say, acts: p.actions.filter((a) => a.area === k && live(a) && (a.counts || a.state !== "open" || !!a.given)), maybe: p.actions.filter((a) => a.area === k && live(a) && !a.counts && a.state === "open" && !a.given) })).sort((a, b) => RANK[a.s] - RANK[b.s]);
/** "1 of 5 in shape", and what the rest is */
export const head = (p: { ok: number }) => (p.ok === 5 ? "All five in shape" : p.ok + " of 5 in shape");
/** Where a thing stands, in two or three words, and how it is colored. null: nobody was told and nothing was said */
export function stand(a: Action, today: string): { t: string; tone: "info" | "success" | "warning" | "neutral" } | null {
  if (a.question) return { t: "A question", tone: "warning" }; if (a.state === "cant") return { t: "Can't", tone: "warning" };
  if (a.four && a.ended) return a.four.v === "none" ? { t: "Can't tell", tone: "neutral" } : { t: "It moved", tone: "success" };
  if (a.state === "done") return a.two?.v === "there" || a.two?.v === "moved" ? { t: "It moved", tone: "success" } : a.two?.v === "still" ? { t: "Done, hasn't moved", tone: "warning" } : { t: "Done, too early", tone: "neutral" };
  if (a.state === "on") return { t: "On it", tone: "info" }; if (a.again && a.four?.v === "still") return { t: "Said done, hasn't moved", tone: "warning" };
  if (a.given) { const n = Math.round((Date.parse(today) - Date.parse(a.given.slice(0, 10))) / 864e5); return { t: n < 1 ? "Told today" : "Told " + n + (n === 1 ? " day ago" : " days ago"), tone: "neutral" }; }
  return null;
}
/** One sentence on what the number did */
export function moved(a: Action): string | null {
  const L = a.four || a.two; if (L && L.v !== "none") return (L.v === "still" ? "Said done, and the number hasn't moved: " : L.v === "there" ? "It got there: " : "It moved: ") + (a.was ? a.was + " then, " : "") + (L.say || "") + " now.";
  if (L && a.four) return "Too little is on file to tell."; if (a.looks) return "Too early to tell. We look at the number on " + md(a.looks[0]) + " and again on " + md(a.looks[1]) + "."; return null;
}
/** When nobody answers: who hears next, and the day. Told is when the wait began */
export function ladder(from: string, s: Settings): { who: string; what: string; on: string }[] { const at = (n: number) => day(new Date(Date.parse(from) + n * 864e5).toISOString()); return [{ who: "The same person", what: "One reminder", on: at(s.remind_days) }, { who: "District or operations person", what: "Asked to follow up", on: at(s.up_days) }, { who: "You", what: "On your weekly list", on: at(s.owner_days) }]; }
/** What somebody would send by hand today */
export const asText = (a: Action, store: string) => [store, a.title + ".", a.line ? a.line + "." : "", ...a.how.map((x, i) => i + 1 + ". " + x), "By " + md(a.due) + "."].filter(Boolean).join("\n");
/** What is left at a store, for a list: "Left: reviews" */
export const left = (r: Row) => { const L = AREAS.filter((a) => r.areas[a][0] === "one" || r.areas[a][0] === "work"), C = AREAS.filter((a) => r.areas[a][0] === "cant"), j = (x: Area[]) => x.map((a) => NAME[a].toLowerCase()).join(", "); return [L.length ? "To fix: " + j(L) : "", C.length ? "Can't tell: " + j(C) : ""].filter(Boolean).join(". "); };
/** Every store in a view, closest to five first. area: only stores where it isn't in shape, needs work first and then the most dollars */
export function list(g: Group, area: Area | null, far: boolean): [string, Row][] {
  const usd = (r: Row) => { const t = area && r.top?.[area]; return t ? (t[3] ?? t[2] ?? 0) : 0; }, E = Object.entries(g.stores).filter(([, r]) => !area || r.areas[area][0] === "one" || r.areas[area][0] === "work");
  E.sort(([a, x], [b, y]) => (area ? RANK[x.areas[area][0]] - RANK[y.areas[area][0]] || usd(y) - usd(x) : y.ok - x.ok || (x.cant || 0) - (y.cant || 0)) || a.localeCompare(b)); return far ? E.reverse() : E;
}
/** Messages a week: how many people would get one, and how many each */
export const load = (m: Msgs) => { const to = new Set(m.rows.map((r) => r.to + (r.code || ""))); return { n: m.rows.length, people: to.size, managers: m.rows.filter((r) => r.to === "manager").length, most: Math.max(0, ...[...to].map((t) => m.rows.filter((r) => r.to + (r.code || "") === t).length)) }; };
export const FAIL: Record<string, string> = { reason: "Pick a reason first.", note: "Type a few words first.", gone: "That one isn't there any more.", over: "That one is finished.", owner: "Only an owner can do that.", long: "That is too long.", order: "Each step has to come after the one before it." };
