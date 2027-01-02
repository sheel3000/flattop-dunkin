// When each store rings up, by weekday: the one place the app gets a store's hours from (dunkin_store_hours, kept every morning).
// Worked out from sales by hour, never the posted hours. Nothing here imports the app, so app/test/hours.test.ts can check it as it is.

/** [store, Sunday 0 to Saturday 6, first hour, the hour after the last, open all 24, days behind it, share of those days the first hour rang, the last hour] */
export type HRow = [string, number, number, number, boolean, number, number, number];
/** [store, days, hours open a day, checks a day, sales a day, checks midnight to 5 AM, hours worked a day], the last 4 weeks without holidays */
export type HStore = [string, number, number, number, number, number, number | null];
/** [store, what moved, the first day of it, before, after] */
export type HChange = [string, "opens" | "closes" | "night", string, number, number];
export type HAns = { allowed?: boolean; to: string | null; hours: HRow[] | null; stores: HStore[] | null; changes: HChange[] | null; made_at?: string };

export const ORDER = [1, 2, 3, 4, 5, 6, 0], D3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** 5 to "5 AM", 24 to "midnight" */
export const at = (h: number) => (h % 24 === 0 ? "midnight" : h % 24 === 12 ? "noon" : ((h + 11) % 12) + 1 + (h % 24 < 12 ? " AM" : " PM"));
/** "5 AM to 8 PM", "Open 24 hours" */
export const words = (r: HRow | undefined) => (!r ? "Not in yet" : r[4] ? "24 hours" : at(r[2]) + " to " + at(r[3]));
/** the same for a narrow box: "5a-8p" */
export const tight = (r: HRow | undefined) => { const s = (h: number) => (h % 24 === 0 ? "12a" : (((h + 11) % 12) + 1) + (h % 24 < 12 ? "a" : "p")); return !r ? "–" : r[4] ? "24 h" : s(r[2]) + "-" + s(r[3]); };
/** An hour at the edge that rings on some of the days only: the door opens or shuts close to it */
export const edge = (r: HRow | undefined) => !!r && !r[4] && (r[6] < 0.8 || r[7] < 0.8);

export type Hours = { code: string; by: (HRow | undefined)[]; all: boolean; /** hours open a week */ week: number; days: number };
/** Every store with its seven weekdays, Sunday first */
export function byStore(a: HAns | null): Map<string, Hours> {
  const m = new Map<string, Hours>(); for (const r of a?.hours || []) { const h = m.get(r[0]) || { code: r[0], by: Array(7).fill(undefined), all: false, week: 0, days: 0 }; h.by[r[1]] = r; m.set(r[0], h); }
  for (const h of m.values()) { const L = h.by.filter((x): x is HRow => !!x); h.all = L.length === 7 && L.every((x) => x[4]); h.week = L.reduce((t, x) => t + Math.min(24, x[3] - x[2]), 0); h.days = Math.min(...L.map((x) => x[5])); } return m;
}
/** The weekdays that share the same hours, in a line each: "Mon to Fri, 4 AM to 8 PM" */
export function lines(h: Hours | undefined): { d: string; t: string; edge: boolean }[] {
  if (!h) return []; const out: { from: number; to: number; r: HRow | undefined; edge: boolean }[] = [];
  ORDER.forEach((d, i) => { const r = h.by[d], p = out[out.length - 1]; if (p && words(p.r) === words(r)) { p.to = i; p.edge ||= edge(r); } else out.push({ from: i, to: i, r, edge: edge(r) }); });
  return out.map((x) => ({ d: x.from === x.to ? D3[ORDER[x.from]] : x.to - x.from === 6 ? "Every day" : D3[ORDER[x.from]] + (x.to - x.from === 1 ? " and " : " to ") + D3[ORDER[x.to]], t: words(x.r), edge: x.edge }));
}
export const CHANGED = { opens: "Opens", closes: "Closes", night: "Nights" } as const;
/** "Closes around 3 PM since Oct 26. It was 7 PM" */
export const changeWords = (c: HChange, md: (d: string) => string) => (c[1] === "night" ? (c[4] ? "Open overnight since " : "Shut overnight since ") + md(c[2]) : CHANGED[c[1]] + " around " + at(c[4]) + " since " + md(c[2]) + ". It was " + at(c[3]));
/** The list as plain text, to send to someone who can say whether it is right */
export function plain(L: Hours[], name: (c: string) => string, upto: string): string {
  const line = (h: Hours) => name(h.code) + ": " + (h.all ? "24 hours" : lines(h).map((x) => x.d + " " + x.t).join("; ")), day = L.filter((h) => h.all), rest = L.filter((h) => !h.all);
  return ["Store hours to check", "From when each store rings up, to " + upto + ". Not the posted hours.", "", ...(day.length ? ["OPEN 24 HOURS", ...day.map(line), "", "At night: drive-thru only? How many people must be on?", ""] : []), ...(rest.length ? ["EVERY OTHER STORE", ...rest.map(line)] : [])].join("\n").trim() + "\n";
}
