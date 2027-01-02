// Did a finding's number move after somebody took it on: what dunkin_results() answers, and how it is said. How a mark is read is in supabase/migrations/20270103001000_finding_marks.sql and nowhere else.
// No imports that run, so app/test/results.test.ts can read this file as it is.

export type State = "early" | "moved" | "not" | "unsure";
/** One reading. was and now are in the finding's own unit; change, lo and hi are toward better, after taking off what similar stores did; usd is since the start, to the last day read */
export type Read = { state: State; how: string; unit: string; money: "cost" | "sales" | null; good: number; start: string; last: string | null; to?: string; from?: string; next?: string | null; when?: string; why?: string; book?: boolean; days?: number; was?: number; now?: number; year?: boolean | null; peers?: number; peer_change?: number; change?: number; lo?: number; hi?: number; size?: number; worse?: boolean; usd?: number; usd_lo?: number; usd_hi?: number; usd_day?: number; plain?: boolean; two?: number; weeks?: [number, number | null, number | null][] | number };
export type Mark = { id: number; kind: string; code: string; state: "on" | "fixed"; since: string; fixed_on: string | null; note: string | null; claim: string; usd: number | null; tag: "cost" | "sales" | "ask"; name: string | null; at: string; updated: string; undone: string | null; read: Read | null; read_at: string | null; log: [string, string, string | null, string | null][] };
export type Gone = { kind: string; code: string; from: string; to: string; usd: number | null; v: number; now: number; seen: string };
export type Res = { today: string; kept_from: string | null; again_from: string | null; marks: Mark[]; gone: Gone[]; test: { started: string; last: string; read: string } | null };
/** [finding, store ('' = every store), dollars a year, what it says] */
export type OpenRow = [string, string, number | null, string];

export const STATE: Record<State, string> = { moved: "Moved", not: "Didn't move", unsure: "Can't tell", early: "Too early" };
export const SAID: Record<Mark["state"], string> = { on: "We're on it", fixed: "Fixed" };
export const stateOf = (m: Mark): State => m.read?.state || "early";
const usd = (v: number) => "$" + Math.abs(Math.round(v)).toLocaleString("en-US"), n0 = (v: number) => Math.round(v).toLocaleString("en-US"), d1 = (v: number) => (Math.round(Math.abs(v) * 10) / 10).toFixed(1);
const side = (v: number, up: string, down: string) => (v < 0 ? down : up);

/** The finding's own number, before and since */
export function numbers(r: Read): string {
  if (r.unit === "weeks") return r.weeks ? "Two ran together in " + (r.two || 0) + " of the " + r.weeks + (r.weeks === 1 ? " week" : " weeks") + " since" : "";
  if (r.was == null || r.now == null) return "";
  const a = r.was, b = r.now;
  switch (r.unit) {
    case "labor": return "Labor ran " + usd(a) + " a day " + side(a, "over", "under") + " stores with the same visits before, " + usd(b) + " " + side(b, "over", "under") + " since";
    case "hour": return "That hour " + side(a, "lost", "made") + " about " + usd(a) + " a day before" + (Math.round(b) === 0 ? " and is at nothing since" : ", " + side(b, "lost", "made") + " " + usd(b) + " since");
    case "donuts": return n0(a) + " donuts a day came and weren't rung up before, " + n0(b) + " since";
    case "share": return "A deposit was keyed on " + n0(100 * a) + "% of days before, " + n0(100 * b) + "% since";
    case "visits": case "sales": {
      const w = r.unit === "visits" ? "Visits in those hours" : "Sales"; if (r.year) return w + " ran " + d1(a) + "% " + side(a, "over", "under") + " a year ago before, " + d1(b) + "% " + side(b, "over", "under") + " since";
      return r.unit === "visits" ? n0(a) + " visits a day in those hours before, " + n0(b) + " since" : usd(a) + " a day before, " + usd(b) + " since"; }
    case "points": return "Prices sat " + d1(a) + "% " + side(a, "over", "under") + " the state's other stores before, " + d1(b) + "% " + side(b, "over", "under") + " now";
    case "percent": return "Bought " + d1(a) + "% " + side(a, "more", "less") + " than stores that ring up the same before, " + d1(b) + "% " + side(b, "more", "less") + " since";
    default: return r.how === "bill" ? usd(a) + " a year on the bills before, " + usd(b) + " a year now" : usd(a) + " a year on the finding before, " + usd(b) + " a year now";
  }
}
/** What similar stores did over the same days */
export function peers(r: Read): string {
  if (r.plain) return r.how === "bill" ? "It is a line on a bill, so there is nothing to hold it against" : "";
  if (!r.peers || r.peer_change == null) return ""; const v = r.peer_change, who = r.peers + " similar stores ", flat = who + "stayed level";
  switch (r.unit) {
    case "labor": case "hour": return Math.round(v) === 0 ? flat : who + "went " + side(v, "up ", "down ") + usd(v) + " a day";
    case "donuts": return Math.round(v) === 0 ? flat : who + "went " + side(v, "up ", "down ") + n0(Math.abs(v)) + " a day";
    case "share": return Math.abs(v) < 0.005 ? flat : who + "went " + side(v, "up ", "down ") + n0(100 * Math.abs(v)) + " points";
    case "usd": return Math.round(v) === 0 ? flat : who + "went " + side(v, "up ", "down ") + usd(v);
    default: return Math.abs(v) < 0.05 ? flat : who + "went " + side(v, "up ", "down ") + d1(v) + (r.unit === "points" || r.unit === "percent" ? " points" : "%");
  }
}
/** The dollars since, when there is a clear move: never for a reading that can't tell */
export function dollarsSince(r: Read): { v: number; range: string } | null {
  if (r.state !== "moved" || r.usd == null || !r.money) return null;
  return { v: r.usd, range: r.plain || r.usd_lo == null || r.usd_hi == null || r.usd_lo === r.usd_hi ? "" : usd(r.usd_lo) + " to " + usd(r.usd_hi) };
}
/** Why there is no answer, in a few words. day: how a date is written */
export function why(r: Read | null, day: (d: string) => string): string {
  if (!r) return "First read tomorrow morning";
  if (r.state === "early") return (r.book ? "Needs Crunchtime's book for the weeks after. On file to " + (r.last ? day(r.last) : "no day yet") + ", so about " + day(r.when!) : "Can be read from " + day(r.when!));
  if (r.state !== "unsure") return "";
  return r.why === "no_before" ? "Its number wasn't kept before that day, so there is no before" : r.why === "few_days" ? "Too few days on file to read it" : r.why === "no_peers" ? "Too few similar stores left to hold it against" : r.why === "not_judged" ? "The finding couldn't judge this store in the days since" : "The change is small next to how much stores like it swing";
}
/** What the three counts and the dollars come to. Cost and sales are never added together */
export function totals(M: Mark[]) {
  const on = M.filter((m) => !m.undone), n = (s: State) => on.filter((m) => stateOf(m) === s).length, sum = (k: "cost" | "sales") => { const L = on.map((m) => m.read).filter((r): r is Read => !!r && r.state === "moved" && r.money === k && r.usd != null); return L.length ? { n: L.length, v: L.reduce((t, r) => t + r.usd!, 0), lo: L.reduce((t, r) => t + (r.usd_lo ?? r.usd!), 0), hi: L.reduce((t, r) => t + (r.usd_hi ?? r.usd!), 0) } : null; };
  return { all: on.length, moved: n("moved"), not: n("not"), unsure: n("unsure"), early: n("early"), cost: sum("cost"), sales: sum("sales") };
}
export const ORDER: State[] = ["moved", "not", "unsure", "early"];
/** The next day something can be read, over all marks */
export const nextRead = (M: Mark[], today: string): string | null => M.filter((m) => !m.undone && m.read).map((m) => m.read!.when && m.read!.state === "early" ? m.read!.when : m.read!.next || "").filter((d) => d > today).sort()[0] || null;
/** Found, and nobody has earned it: what Find money lists, by kind of money */
export function found(rows: { tag: "cost" | "sales" | "ask"; usd: number | null }[]) { const t = (k: string) => rows.filter((r) => r.tag === k).reduce((a, r) => a + (r.usd || 0), 0); return { cost: t("cost"), sales: t("sales"), ask: t("ask"), n: rows.length }; }
/** The findings that can be read after four weeks, which makes them the ones to start with */
export const QUICK = ["labor", "hour", "orders", "prices", "fees"];
export const startWith = (rows: OpenRow[], n = 4): OpenRow[] => { const out: OpenRow[] = []; for (const k of QUICK) { const r = rows.filter((x) => x[0] === k && x[2] != null).sort((a, b) => b[2]! - a[2]!)[0]; if (r) out.push(r); } return out.slice(0, n); };
/** What somebody can change comes first; what only happened to a store comes last */
export const byUse = (kinds: string[]): string[] => { const L = [...QUICK, "use", "bacon", "visits", "cash", "munchkins", "broke", "opened"], n = (k: string) => { const i = L.indexOf(k); return i < 0 ? 50 : i; }; return kinds.slice().sort((a, b) => n(a) - n(b)); };
export const WAIT: Record<string, string> = { bacon: "about 12 weeks, once Crunchtime's book is in", use: "about 12 weeks, once Crunchtime's book is in", munchkins: "12 weeks", prices: "2 weeks", fees: "the next two bills" };
export const waitFor = (kind: string) => WAIT[kind] || "4 weeks";
/** The same, in days */
export const DAYS_TO = (kind: string) => (["bacon", "use", "munchkins"].includes(kind) ? 84 : kind === "prices" || kind === "fees" ? 14 : 28);
/** What the save answered, in words. Nothing when it worked */
export const FAIL: Record<string, string> = { date: "Pick a day from the last 180 days, not in the future. Fixed can't be before the day it was started.", note: "That note is too long. 400 letters at most.", finding: "One of those stores isn't on that finding any more. Close this and open it again.", already: "One of those stores is already marked for this finding.", changed: "Someone else just changed this. Close it and open it again to see theirs.", gone: "That mark isn't on file.", state: "Pick one: we're on it, or fixed.", shape: "It didn't save. Check what you picked." };
