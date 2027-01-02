// Selling more at one store: the words for what dunkin_sellmore() hands back. Every number, who a store is held against and every alert are in supabase/migrations/20270108100000 to 20270108102000 and nowhere else.
// No imports that run but storeread's words, so app/test/sellmore.test.ts can read this file as it is.
import { K, hours, md } from "./storeread.ts";

/** [the week's Monday or the month's first, this store, stores like it, this store a year before] */
export type Pt = [string, number, number | null, number | null];
export type Cause = "menu" | "near" | "app" | "taste";
export type Topic = { k: string; name: string; unit: string; say?: string; rate: number; like?: number; /** rate less like */ gap?: number; state?: "below" | "level" | "ahead"; /** kept a year if half the gap closed */ usd?: number; cause?: Cause; /** first of the three hours with the most missed, and the rates in them */ from?: number; hrate?: number; hlike?: number;
  trend: "better" | "worse" | "flat" | "too short"; /** the last weeks, the ones before, and what is left after the other stores' move */ was?: number; now?: number; moved?: number; span?: number; z?: number; moved12?: number; z12?: number; /** what one week is off another by chance */ wobble?: number; steps?: string[]; w?: Pt[]; m?: Pt[] };
export type Alert = { kind: "slide" | "stopped" | "new"; topic: string; since: string; t: string; says: string; checks: string[] };
export type Sell = { allowed: boolean; none?: boolean; made_at: string; code: string; dt: boolean; alike: number; ladder: Topic[] | null; groups: Topic[] | null; alerts: Alert[]; /** [item, what stores like it sell a week] */ missing: [string, number][]; /** food pieces for every 100 drinks, and at stores like it */ per100: [number, number | null] | null; asks: { from: string; to: string; days: number }; items: { from: string; to: string }; week: string };
/** [store, topic, its name, its unit, before, now, moved, in wobbles, weeks on each side] */
export type MoveRow = [string, string, string, string, number, number, number, number, number];
export type AllSell = { allowed: boolean; none?: boolean; made_at: string; stores: number; /** stores with enough weeks in a row */ judged: number; tests: number; week: string; items: { from: string; to: string }; moves: MoveRow[]; /** [store, kind, topic, since, title, words] */ alerts: [string, Alert["kind"], string, string, string, string][] };

/** As a manager would say it: 18, 5.6, 1.81 a check */
export const n = (k: string, v: number, near = v) => (k === "items" ? v.toFixed(2) : Math.abs(near) < 10 ? v.toFixed(1) : String(Math.round(v)));
const of = (t: Topic, v: number) => n(t.k, v, t.like ?? t.rate) + " " + t.unit;
/** "18 of 100 drinks. Stores like it: 37". When both round to the same, one decimal more */
export function line(t: Topic): string { if (t.like == null) return of(t, t.rate); const a = n(t.k, t.rate, t.like), b = n(t.k, t.like, t.like); return a === b && Math.abs(t.gap || 0) >= 0.1 ? t.rate.toFixed(1) + " " + t.unit + ". Stores like it: " + t.like.toFixed(1) : a + " " + t.unit + ". Stores like it: " + b; }
/** Under this many dollars a year a gap isn't what the card says first */
export const WORTH = 300;
/** What the card says first: where it loses the most, in the three hours it loses it */
export function lead(d: Sell): string | null {
  const L = d.ladder || [], t = L.find((x) => x.state === "below" && (x.usd || 0) >= WORTH && x.from != null && x.hrate != null && x.hlike != null);
  if (!t) { const up = L.filter((x) => x.state === "ahead" && ["food", "donut"].includes(x.k)).map((x) => (x.k === "food" ? "food" : "donuts")).sort().reverse(); return !L.length || L.some((x) => !x.state) ? null : up.length ? "Ahead of stores like it on " + up.join(" and ") + " with a drink" : "It adds on about as much as stores like it"; }
  const h = hours(t.from!, t.from! + 3), am = t.from! >= 5 && t.from! <= 9, when = am ? "" : ", " + h, x = Math.round(t.hrate!), y = Math.round(t.hlike!);
  return (t.k === "cup" ? x + " of 100 " + (am ? "morning " : "") + "cups are large or bigger" + when : (t.k === "food" ? "Food goes" : "A donut goes") + " with " + x + " of 100 " + (am ? "morning " : "") + "drinks" + when) + ". Stores like it: " + y;
}
export const CAUSE: Record<Cause, [string, string]> = {
  menu: ["Likely the menu", "It hardly sells here at all. That is more likely the menu, the equipment or the button it is rung up under than the crew."],
  near: ["Likely the area", "Your other stores within 8 miles are behind on it too. That is more likely the area than the crew."],
  app: ["Partly who comes", "Guests who order in the app, whom nobody asks, add less here too. So part of it is who comes, not what is asked."],
  taste: ["Guests choose this", "A guest who takes this drink leaves another, so it isn't extra money. Nothing for the crew to push."],
};
export const TREND: Record<Topic["trend"], string> = { better: "Climbing", worse: "Slipping", flat: "Flat", "too short": "Too new to say" };
const weeks = (x: number) => ["", "one", "two", "three", "four", "five"][x] || String(x);
/** In wobbles: past this a move is real. The same line as "Slipping or climbing" and the trend word in the database */
export const REAL = 3.3;
/** Better, worse or flat, in words, against its own normal wobble and after what moved at every store */
export function trendSay(t: Topic): string {
  const by = (v: number) => n(t.k, Math.abs(v), t.k === "items" ? 1 : Math.abs(v) < 10 ? 1 : 99), s = t.span || 0;
  if (t.trend === "too short") { const k = (t.w || []).length; return "Too new to say. It takes six full weeks in a row on file" + (k && k < 6 ? ", and " + (k === 1 ? "one is" : weeks(k) + " are") + " in." : "."); }
  if (t.trend === "flat") return "Flat over the last " + s * 2 + " weeks." + (t.wobble ? " One week is often " + by(t.wobble) + " off the next by chance, so small steps mean nothing." : "");
  const far = Math.abs(t.z || 0) >= REAL; return (t.trend === "better" ? "Better" : "Worse") + " by " + by((far ? t.moved : t.moved12) || 0) + (far ? " in " + weeks(s) + " weeks" : " than three months ago") + ", after taking off what other stores did. That is more than its normal wobble.";
}
/** Points in a row with no week or month left out: one that isn't on file is a gap in the line, not a step */
export function inRow(P: Pt[], span: "w" | "m", most = 13): { at: string; v: number | null; like: number | null; year: number | null }[] {
  if (!P.length) return []; const M = new Map(P.map((p) => [p[0], p])), out: ReturnType<typeof inRow> = []; let d = P[P.length - 1][0]; const first = P[0][0];
  while (d >= first && out.length < most) { const p = M.get(d); out.unshift({ at: d, v: p ? p[1] : null, like: p ? p[2] : null, year: p ? p[3] : null }); const x = new Date(d + "T12:00:00Z"); if (span === "w") x.setUTCDate(x.getUTCDate() - 7); else x.setUTCMonth(x.getUTCMonth() - 1); d = x.toISOString().slice(0, 10); }
  while (out.length && out[0].v == null) out.shift(); return out;
}
export const label = (d: string, span: "w" | "m") => (span === "w" ? md(d) : new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }));
export const worth = (t: Topic): string | null => (t.state === "below" && t.usd != null && t.usd >= 5 ? K(t.usd) : null);
/** The move as a task. Food and a donut carry the plan card's own words, so the same job never lands on the list twice */
export const task = (t: Topic) => ({ title: t.k === "food" ? "Ask for food with each drink" : t.k === "donut" ? "Ask for a donut with each drink" : t.k === "cup" ? "Ask for the larger cup" : "Sell more " + (/^Wake/.test(t.name) ? t.name : t.name.toLowerCase()), role: "manager" as const, why: (line(t) + ". " + (t.steps?.[0] || "")).slice(0, 600) });
export const taskOf = (a: Alert) => ({ title: a.t, role: "manager" as const, why: (a.says + " " + a.checks[0]).slice(0, 600) });
/** One line for a store's move in the last month, with what it would be had it moved as the others did: "Food with a drink: 34 then 29 of 100 drinks. Moving like the others, it would be 33" */
export const moveLine = (m: MoveRow) => m[2] + ": " + n(m[1], m[4]) + " then " + n(m[1], m[5]) + " " + m[3] + ". Moving like other stores, it would be " + n(m[1], m[5] - m[6], m[5]);
