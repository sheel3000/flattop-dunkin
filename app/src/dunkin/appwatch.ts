// The words and sums behind Sales > Delivery > Is it on (pages/AppsOn.tsx). The database hands over the facts (dunkin_app_watch, worked out at 8:29 each morning from our own registers);
// what may be said of them is decided here, so app/test/appwatch.test.ts can check it. No imports that run.
// No app's own site is read: "not on" means no order from that app was ever rung up, and "off" means hours with no order where about 12 would have come.
export type Dark = { code: string; app: string; from: string; h: number; to: string; th: number; missed: number; usd: number; /** it was still going at the last hour on file */ still: boolean };
export type Few = { code: string; n: number; usual: number };
export type Watch = { allowed?: boolean; none?: boolean; from: string; to: string; made_at: string; line: number; avg: Record<string, number>; /** the middle store's orders a day: "21IL", "21Other" */ mid: Record<string, number>; /** [store, days on file of the last 28, DoorDash orders, Uber Eats orders] */ stores: [string, number, number, number][];
  not_on: { code: string; app: string; days: number; usual: number; /** a year of an ordinary store's orders, before the app's fees */ usd: number; ever: boolean }[]; dark: Dark[]; late: Few[]; early: Few[] };
export const APP: Record<string, string> = { "21": "DoorDash", "20": "Uber Eats" };
/** 0 is 12 AM, 13 is 1 PM, 24 is 12 AM again */
export const clock = (h: number): string => ((h % 24) % 12 || 12) + (h % 24 < 12 ? " AM" : " PM");
export const only = (w: Watch, keep: Set<string>): Watch => { const f = <T extends { code: string }>(L: T[] | undefined) => (L || []).filter((x) => keep.has(x.code)); return { ...w, stores: (w.stores || []).filter((s) => keep.has(s[0])), not_on: f(w.not_on), dark: f(w.dark), late: f(w.late), early: f(w.early) }; };
/** Too few days to say anything: a store that opened this month, or one the registers have barely been read for */
export const fresh = (w: Watch): string[] => w.stores.filter((s) => s[1] < 14).map((s) => s[0]);
/** Off right now as far as the registers say, and the times it was off and came back */
export const offNow = (w: Watch) => w.dark.filter((d) => d.still), offBefore = (w: Watch) => w.dark.filter((d) => !d.still);
/** Orders a day for one app, the fewest first. A store that isn't on it, or is too new, is left out: those are named above the list */
export const perDay = (w: Watch, app: string): { code: string; v: number }[] => w.stores.filter((s) => s[1] >= 14 && s[app === "21" ? 2 : 3] > 0).map((s) => ({ code: s[0], v: s[app === "21" ? 2 : 3] / s[1] })).sort((a, b) => b.v - a.v);
export type Say = { k: "off" | "none" | "late" | "early"; app?: string; codes: string[]; bad?: boolean };
/** What is worth doing, in the order to do it: off now, not on at all, starts late, quiet after 2 PM */
export function todo(w: Watch): Say[] {
  const out: Say[] = []; for (const a of ["21", "20"]) { const L = offNow(w).filter((d) => d.app === a).map((d) => d.code); if (L.length) out.push({ k: "off", app: a, codes: L, bad: true }); }
  for (const a of ["21", "20"]) { const L = w.not_on.filter((d) => d.app === a).map((d) => d.code); if (L.length) out.push({ k: "none", app: a, codes: L }); }
  if (w.late.length) out.push({ k: "late", codes: w.late.map((x) => x.code) }); if (w.early.length) out.push({ k: "early", codes: w.early.map((x) => x.code) }); return out;
}
/** One store's own line for its page: nothing when all looks right */
export function forStore(w: Watch, code: string): { t: string; s: string; bad?: boolean }[] {
  const out: { t: string; s: string; bad?: boolean }[] = [], o = offNow(w).filter((d) => d.code === code);
  for (const d of o) out.push({ t: APP[d.app] + " looks switched off", s: "No order since " + clock(d.h) + " on " + d.from.slice(5).replace("-", "/") + ", when about " + Math.round(d.missed) + " would have come", bad: true });
  for (const n of w.not_on.filter((x) => x.code === code)) out.push({ t: "Not on " + APP[n.app], s: "No " + APP[n.app] + " order in " + n.days + " days on file" });
  const l = w.late.find((x) => x.code === code), e = w.early.find((x) => x.code === code);
  if (l) out.push({ t: "Apps may start late", s: one(l.n) + " app orders a day before 7 AM. Usual here: " + one(l.usual) }); if (e) out.push({ t: "Apps may go off early", s: one(e.n) + " app orders a day from 2 to 6 PM. Usual here: " + one(e.usual) }); return out;
}
export const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
